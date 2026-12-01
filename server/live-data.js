/* 真实数据桥：把 LiteLLM 网关的模型清单与 spend logs 归一化成前端快照
   - 零依赖，Node 18+ 原生 fetch
   - 只在服务端持有网关密钥，前端永远拿不到 Key
   - 失败时抛错，由 /api/snapshot 返回 502，前端自动回退演示数据
*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ENV_FILES = [path.join(ROOT, '.env'), path.join(__dirname, '.env')];

function loadEnv() {
  ENV_FILES.forEach(file => {
    if (!fs.existsSync(file)) return;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach(line => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (!m || line.trim().startsWith('#')) return;
      const key = m[1];
      let value = m[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[key] == null) process.env[key] = value;
    });
  });
}

loadEnv();

const TZ = process.env.APP_TZ || 'Asia/Shanghai';
const USD_TO_CNY = Number(process.env.USD_TO_CNY) || 7.2;
const CACHE_MS = (Number(process.env.LIVE_CACHE_SECONDS) || 60) * 1000;

const SOURCE = (process.env.DATA_SOURCE || 'demo').toLowerCase();
const GATEWAY_URL = (process.env.LLM_GATEWAY_URL || '').replace(/\/+$/, '');
const GATEWAY_KEY = process.env.LLM_GATEWAY_KEY || '';
const SNAPSHOT_FILE = process.env.SNAPSHOT_FILE
  ? path.resolve(ROOT, process.env.SNAPSHOT_FILE)
  : path.join(ROOT, 'data', 'live-snapshot.json');

let cache = { at: 0, data: null };
let lastError = null;

const PROVIDER_HOSTS = [
  [/api\.openai\.com/i, 'OpenAI'],
  [/api\.anthropic\.com/i, 'Anthropic'],
  [/generativelanguage|googleapis/i, 'Gemini'],
  [/deepseek/i, 'DeepSeek'],
  [/dashscope|aliyuncs/i, '通义千问'],
  [/moonshot/i, 'Kimi'],
  [/bigmodel|zhipu/i, '智谱'],
  [/minimax/i, 'MiniMax'],
  [/volces|ark\.cn/i, '豆包'],
  [/localhost|127\.0\.0\.1|192\.168/i, '自建微调']
];

function providerFromBase(base = '') {
  for (const [re, name] of PROVIDER_HOSTS) if (re.test(base)) return name;
  return null;
}

function providerFromName(name = '') {
  const s = name.toLowerCase();
  if (s.includes('claude')) return 'Anthropic';
  if (s.includes('gemini')) return 'Gemini';
  if (s.includes('gpt') || s.includes('o3') || s.includes('o4')) return 'OpenAI';
  if (s.includes('deepseek')) return 'DeepSeek';
  if (s.includes('qwen') || s.includes('qwq')) return '通义千问';
  if (s.includes('kimi') || s.includes('moonshot')) return 'Kimi';
  if (s.includes('glm')) return '智谱';
  if (s.includes('minimax') || s.includes('abab')) return 'MiniMax';
  if (s.includes('doubao') || s.includes('seed')) return '豆包';
  if (s.includes('ft-') || s.includes('embed') || s.includes('rerank') || s.includes('parser')) return '自建微调';
  return null;
}

function numbers(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toMs(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return value < 1e11 ? value * 1000 : value;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parts(date) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const map = {};
  f.forEach(p => { if (p.type !== 'literal') map[p.type] = p.value; });
  return map;
}

function dayKey(date) {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function queryTime(date) {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function startOfMonth(now) {
  const p = parts(now);
  return new Date(`${p.year}-${p.month}-01T00:00:00+08:00`);
}

function percentile(values, q) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[idx];
}

async function gatewayFetch(pathname, params = {}) {
  const url = new URL(GATEWAY_URL + pathname);
  Object.entries(params).forEach(([k, v]) => {
    if (v != null && v !== '') url.searchParams.set(k, String(v));
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.LIVE_TIMEOUT_MS) || 12000);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${GATEWAY_KEY}`, Accept: 'application/json' },
      signal: ctrl.signal
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`网关 ${res.status} · ${text.slice(0, 180)}`);
    try { return JSON.parse(text); }
    catch { throw new Error('网关返回的不是 JSON'); }
  } finally {
    clearTimeout(timer);
  }
}

async function fetchModels() {
  const json = await gatewayFetch('/v1/models');
  const list = Array.isArray(json) ? json : (json.data || []);
  return list.map(item => ({
    name: item.model_name || item.id || item.model || '',
    id: item.id || '',
    provider: providerFromBase(item.api_base || '') || providerFromName(item.model_name || item.id || '')
  })).filter(x => x.name);
}

async function fetchSpendLogs(now) {
  const start = startOfMonth(now);
  const pages = [];
  let page = 1;
  let totalPages = 1;

  while (page <= Math.min(totalPages, Number(process.env.LIVE_MAX_PAGES) || 10)) {
    const json = await gatewayFetch('/spend/logs/v2', {
      start_date: queryTime(start),
      end_date: queryTime(now),
      page,
      page_size: 1000
    });
    const rows = Array.isArray(json) ? json : (json.data || []);
    pages.push(...rows);
    totalPages = Number(json.total_pages) || 1;
    if (!rows.length) break;
    page += 1;
  }
  return pages;
}

function normalizeLog(row) {
  const started = toMs(row.startTime || row.start_time || row.start_time_iso || row.created_at);
  const ended = toMs(row.endTime || row.end_time || row.end_time_iso);
  const latency = ended > started && started ? ended - started : numbers(row.latency_ms || row.latency);
  const failed = /fail|error|exception/i.test(String(row.status || row.status_code || '')) ||
    Boolean(row.exception);
  return {
    model: row.model_group || row.model || row.model_name || '',
    rawModel: row.model || '',
    provider: providerFromBase(row.api_base || '') || providerFromName(row.model_group || row.model || ''),
    tokens: numbers(row.total_tokens),
    spendUsd: numbers(row.spend),
    started,
    latency,
    failed,
    status: row.status || ''
  };
}

function buildSnapshot(models, rows, now) {
  const monthStart = startOfMonth(now).getTime();
  const todayKey = dayKey(now);
  const dayMs = 24 * 3600 * 1000;
  const byModel = new Map();

  const ensure = name => {
    if (!byModel.has(name)) {
      byModel.set(name, {
        name,
        tokensMonth: 0,
        tokensToday: 0,
        costMonthUsd: 0,
        costTodayUsd: 0,
        requests24h: 0,
        errors24h: 0,
        hourly: new Array(24).fill(0),
        latencies: [],
        lastAt: 0
      });
    }
    return byModel.get(name);
  };

  rows.forEach(row => {
    if (!row.model) return;
    const b = ensure(row.model);
    b.tokensMonth += row.tokens;
    b.costMonthUsd += row.spendUsd;
    if (row.started) {
      b.lastAt = Math.max(b.lastAt, row.started);
      if (dayKey(new Date(row.started)) === todayKey) {
        b.tokensToday += row.tokens;
        b.costTodayUsd += row.spendUsd;
      }
      const age = now.getTime() - row.started;
      if (age >= 0 && age < dayMs) {
        const slot = 23 - Math.floor(age / 3600000);
        if (slot >= 0) b.hourly[slot] += row.tokens;
        b.requests24h += 1;
        if (row.failed) b.errors24h += 1;
        if (row.latency > 0) b.latencies.push(row.latency);
      }
    }
  });

  const available = new Map();
  models.forEach(m => {
    const key = m.name;
    if (!available.has(key)) available.set(key, { name: key, provider: m.provider || providerFromName(key) });
  });

  const out = [];
  const emitted = new Set();
  const push = (name, rec, isAvailable) => {
    if (emitted.has(name)) return;
    emitted.add(name);
    const b = rec || ensure(name);
    const rpm24 = b.requests24h / 1440;
    const p95 = percentile(b.latencies, .95);
    const errRate = b.requests24h ? (b.errors24h / b.requests24h) * 100 : 0;
    const provider = (available.get(name) || {}).provider || providerFromName(name);
    out.push({
      name,
      provider,
      available: isAvailable,
      tokensToday: Math.round(b.tokensToday),
      tokensMonth: Math.round(b.tokensMonth),
      hourly: b.hourly.map(v => Math.round(v)),
      requests24h: b.requests24h,
      rpm: Math.round(rpm24 * 100) / 100,
      p95: Math.round(p95),
      errRate: Math.round(errRate * 100) / 100,
      costMonthCny: Math.round(b.costMonthUsd * USD_TO_CNY * 100) / 100,
      costTodayCny: Math.round(b.costTodayUsd * USD_TO_CNY * 100) / 100,
      updated: b.lastAt ? queryTime(new Date(b.lastAt)) : '—'
    });
  };

  available.forEach((v, k) => push(k, byModel.get(k), true));
  byModel.forEach((v, k) => { if (!emitted.has(k)) push(k, v, false); });

  const totals = out.reduce((a, x) => {
    a.tokensToday += x.tokensToday;
    a.tokensMonth += x.tokensMonth;
    a.costMonthCny += x.costMonthCny;
    a.costTodayCny += x.costTodayCny;
    a.requests24h += x.requests24h;
    return a;
  }, { tokensToday: 0, tokensMonth: 0, costMonthCny: 0, costTodayCny: 0, requests24h: 0 });

  return {
    source: `gateway:litellm`,
    live: true,
    generatedAt: queryTime(now),
    timezone: TZ,
    stats: {
      models: out.length,
      available: available.size,
      tokensToday: totals.tokensToday,
      tokensMonth: totals.tokensMonth,
      costMonthCny: Math.round(totals.costMonthCny),
      costTodayCny: Math.round(totals.costTodayCny),
      requests24h: totals.requests24h
    },
    models: out
  };
}

function readSnapshotFile() {
  if (!fs.existsSync(SNAPSHOT_FILE)) {
    throw new Error(`快照文件不存在：${SNAPSHOT_FILE}`);
  }
  const data = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
  const models = Array.isArray(data) ? data : data.models;
  if (!Array.isArray(models)) throw new Error('快照缺少 models 数组');
  return {
    source: data.source || 'file',
    live: true,
    generatedAt: data.generatedAt || queryTime(new Date()),
    timezone: data.timezone || TZ,
    stats: data.stats || {
      models: models.length,
      available: models.filter(m => m.available !== false).length,
      tokensToday: models.reduce((s, m) => s + numbers(m.tokensToday), 0),
      tokensMonth: models.reduce((s, m) => s + numbers(m.tokensMonth || m.usedMonth), 0),
      costMonthCny: models.reduce((s, m) => s + numbers(m.costMonthCny), 0),
      costTodayCny: models.reduce((s, m) => s + numbers(m.costTodayCny), 0),
      requests24h: models.reduce((s, m) => s + numbers(m.requests24h), 0)
    },
    models: models.map(m => ({
      ...m,
      name: m.name || m.model || m.modelGroup,
      tokensToday: numbers(m.tokensToday),
      tokensMonth: numbers(m.tokensMonth || m.usedMonth),
      hourly: Array.isArray(m.hourly) ? m.hourly.slice(0, 24).map(numbers) : new Array(24).fill(0),
      available: m.available !== false,
      provider: m.provider || providerFromName(m.name)
    })).filter(m => m.name)
  };
}

async function buildLive() {
  if (SOURCE === 'demo') {
    return { source: 'demo', live: false, configured: false, models: [], stats: {}, generatedAt: queryTime(new Date()) };
  }
  if (SOURCE === 'file') return readSnapshotFile();
  if (SOURCE === 'litellm' || SOURCE === 'gateway') {
    if (!GATEWAY_URL || !GATEWAY_KEY) throw new Error('缺少 LLM_GATEWAY_URL 或 LLM_GATEWAY_KEY');
    const now = new Date();
    const [models, rows] = await Promise.all([fetchModels(), fetchSpendLogs(now)]);
    return buildSnapshot(models, rows.map(normalizeLog), now);
  }
  throw new Error(`未知 DATA_SOURCE：${SOURCE}`);
}

async function getSnapshot({ force = false } = {}) {
  const fresh = cache.data && Date.now() - cache.at < CACHE_MS;
  if (fresh && !force) return { ...cache.data, cached: true };
  try {
    const data = await buildLive();
    cache = { at: Date.now(), data };
    lastError = null;
    return { ...data, cached: false };
  } catch (err) {
    lastError = err.message;
    throw err;
  }
}

function health() {
  const configured = SOURCE === 'litellm' || SOURCE === 'gateway'
    ? Boolean(GATEWAY_URL && GATEWAY_KEY)
    : SOURCE === 'file' ? fs.existsSync(SNAPSHOT_FILE) : true;
  return {
    ok: true,
    source: SOURCE,
    configured,
    gateway: GATEWAY_URL ? GATEWAY_URL.replace(/\/\/[^/]+/, '//***') : null,
    snapshotFile: SOURCE === 'file' ? SNAPSHOT_FILE : null,
    cacheAge: cache.data ? Math.round((Date.now() - cache.at) / 1000) : null,
    lastError,
    timezone: TZ
  };
}

module.exports = { getSnapshot, health, loadEnv, SOURCE };
