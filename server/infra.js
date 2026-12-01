/* 基础设施接入：数据中心 → 网盘/对象存储；算力中心 → SSH/Agent/GPU
   - 零依赖：本地磁盘、WebDAV、SSH、HTTP Agent
   - 前端只拿归一化指标，不拿账号密码
*/

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { loadEnv } = require('./live-data');
const { getJson } = require('./providers/http');
const { nowText, num } = require('./providers/util');

loadEnv();

const ROOT = path.resolve(__dirname, '..');
const execFileAsync = promisify(execFile);
const CACHE_MS = (Number(process.env.INFRA_CACHE_SECONDS) || 90) * 1000;
const TIMEOUT = Number(process.env.INFRA_TIMEOUT_MS) || 15000;

let cache = { at: 0, data: null };
let inflight = null;

const XML_ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const decode = s => String(s || '').replace(/&(amp|lt|gt|quot|#39);/g, m => XML_ENTITIES[m]);

function absoluteStoragePath() {
  const configured = process.env.STORAGE_LOCAL_PATH;
  if (!configured) return null;
  return path.isAbsolute(configured) ? configured : path.resolve(ROOT, configured);
}

async function localStorage() {
  const target = absoluteStoragePath();
  if (!target) throw new Error('缺少 STORAGE_LOCAL_PATH');
  const stat = await fs.promises.stat(target).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(`本地目录不存在：${target}`);
  const fsStat = await fs.promises.statfs(target);
  const totalBytes = Number(fsStat.bsize) * Number(fsStat.blocks);
  const freeBytes = Number(fsStat.bsize) * Number(fsStat.bavail);
  const usedBytes = Math.max(0, totalBytes - freeBytes);

  const entries = await fs.promises.readdir(target, { withFileTypes: true }).catch(() => []);
  const items = [];
  for (const entry of entries.slice(0, 12)) {
    const full = path.join(target, entry.name);
    const info = await fs.promises.stat(full).catch(() => null);
    items.push({
      name: entry.name,
      dir: entry.isDirectory(),
      size: info?.isFile() ? info.size : null,
      modified: info ? info.mtime.toISOString() : null
    });
  }

  return {
    mode: 'local',
    provider: '本地磁盘',
    endpoint: target,
    totalBytes,
    usedBytes,
    freeBytes,
    usedRatio: totalBytes ? usedBytes / totalBytes : null,
    fileCount: entries.filter(e => e.isFile()).length,
    topLevelCount: entries.length,
    items,
    notes: [
      '容量按该目录所在磁盘卷统计；文件列表只列当前目录前 12 项',
      '网盘先挂载成本地盘符，或用 WebDAV 接入'
    ]
  };
}

function xmlTag(block, tag) {
  const re = new RegExp(`<(?:[a-zA-Z0-9]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[a-zA-Z0-9]+:)?${tag}>`, 'i');
  const match = block.match(re);
  return match ? decode(match[1].trim()) : '';
}

function parseWebDav(xml) {
  const blocks = xml.match(/<(?:[a-zA-Z0-9]+:)?response\b[\s\S]*?<\/(?:[a-zA-Z0-9]+:)?response>/gi) || [];
  return blocks.map(block => {
    const href = xmlTag(block, 'href');
    const name = xmlTag(block, 'displayname') || href.split('/').filter(Boolean).pop() || href;
    const size = num(xmlTag(block, 'getcontentlength'));
    const modified = xmlTag(block, 'getlastmodified') || null;
    const collection = /<(?:[a-zA-Z0-9]+:)?collection\b/i.test(block);
    return { href, name, dir: collection, size, modified };
  });
}

async function webdavStorage() {
  const base = process.env.STORAGE_WEBDAV_URL;
  if (!base) throw new Error('缺少 STORAGE_WEBDAV_URL');
  const user = process.env.STORAGE_WEBDAV_USER || '';
  const pass = process.env.STORAGE_WEBDAV_PASS || '';
  const sub = process.env.STORAGE_WEBDAV_PATH || '/';
  const url = new URL(base);
  if (sub && sub !== '/') {
    const prefix = url.pathname.replace(/\/+$/, '');
    url.pathname = `${prefix}/${String(sub).replace(/^\/+/, '')}`.replace(/\/+$/, '') + '/';
  } else {
    url.pathname = url.pathname.replace(/\/+$/, '') + '/';
  }

  const headers = {
    Depth: '1',
    'Content-Type': 'application/xml; charset=utf-8'
  };
  if (user) headers.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
  const body = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:displayname/><d:getcontentlength/><d:getlastmodified/><d:resourcetype/>
  </d:prop>
</d:propfind>`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  let res;
  try {
    res = await fetch(url, { method: 'PROPFIND', headers, body, signal: ctrl.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`WebDAV 请求超时（${TIMEOUT}ms）`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`WebDAV HTTP ${res.status} · ${text.slice(0, 120)}`);

  const items = parseWebDav(text);
  const files = items.filter(x => !x.dir);
  return {
    mode: 'webdav',
    provider: 'WebDAV 网盘',
    endpoint: url.toString(),
    totalBytes: null,
    usedBytes: files.reduce((sum, x) => sum + (x.size || 0), 0),
    freeBytes: null,
    usedRatio: null,
    fileCount: files.length,
    topLevelCount: items.length,
    items: items.slice(0, 12),
    notes: ['WebDAV 不返回配额；这里显示目录内可见文件总大小']
  };
}

async function storageStatus() {
  const mode = (process.env.STORAGE_MODE || (process.env.STORAGE_WEBDAV_URL ? 'webdav' : process.env.STORAGE_LOCAL_PATH ? 'local' : 'none')).toLowerCase();
  if (mode === 'none') {
    return {
      configured: false, status: 'unconfigured', mode: 'none',
      provider: '未接入', endpoint: null,
      totalBytes: null, usedBytes: null, freeBytes: null, usedRatio: null,
      fileCount: null, items: [], notes: ['设置 STORAGE_MODE=webdav 或 local 后重启服务']
    };
  }
  if (mode !== 'webdav' && mode !== 'local') {
    return { configured: false, status: 'error', mode, error: `未知 STORAGE_MODE：${mode}`, items: [] };
  }
  try {
    const data = await (mode === 'webdav' ? webdavStorage() : localStorage());
    return { configured: true, status: 'ok', ...data };
  } catch (err) {
    return {
      configured: true, status: 'error', mode,
      provider: mode === 'webdav' ? 'WebDAV 网盘' : '本地磁盘',
      endpoint: mode === 'webdav' ? process.env.STORAGE_WEBDAV_URL || null : absoluteStoragePath(),
      error: err.message, items: []
    };
  }
}

/* ---------------- 算力中心 ---------------- */

const REMOTE_CMD = [
  "printf '__GPU__\\n'",
  "(nvidia-smi --query-gpu=index,name,memory.total,memory.used,utilization.gpu,temperature.gpu,power.draw --format=csv,noheader,nounits 2>/dev/null || echo NOGPU)",
  "printf '__CPU__\\n'",
  "(nproc 2>/dev/null; lscpu 2>/dev/null | grep -m1 'Model name' | cut -d: -f2- || true)",
  "printf '__MEM__\\n'",
  "free -b 2>/dev/null || true",
  "printf '__DISK__\\n'",
  "df -B1 / 2>/dev/null || true",
  "printf '__UP__\\n'",
  "uptime -p 2>/dev/null || uptime 2>/dev/null || true"
].join('; ');

function parseGpu(text) {
  const lines = String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (lines[0] === 'NOGPU') return [];
  return lines.map(line => {
    const [index, name, total, used, util, temp, power] = line.split(',').map(x => x.trim());
    return {
      index: num(index, 0),
      name: name || 'GPU',
      memoryTotalMiB: num(total),
      memoryUsedMiB: num(used),
      utilization: num(util),
      temperature: num(temp),
      powerW: num(power)
    };
  });
}

function section(text, name) {
  const marker = `__${name}__`;
  const start = text.indexOf(marker);
  if (start < 0) return '';
  const after = text.slice(start + marker.length);
  const next = after.search(/__[A-Z]+__/);
  return (next < 0 ? after : after.slice(0, next)).trim();
}

function parseSsh(text) {
  const gpu = section(text, 'GPU');
  const cpu = section(text, 'CPU');
  const mem = section(text, 'MEM');
  const disk = section(text, 'DISK');
  const up = section(text, 'UP');

  const cpuLines = cpu.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const cores = num(cpuLines[0], null);
  const cpuModel = cpuLines.slice(1).join(' ').replace(/\s+/g, ' ').trim() || null;

  let memTotal = null, memUsed = null, memFree = null, memAvailable = null;
  const memLine = mem.split(/\r?\n/).find(x => /^Mem:/i.test(x.trim()));
  if (memLine) {
    const parts = memLine.trim().split(/\s+/);
    memTotal = num(parts[1]);
    memUsed = num(parts[2]);
    memFree = num(parts[3]);
    memAvailable = num(parts[6]);
  }

  let diskTotal = null, diskUsed = null, diskFree = null;
  const diskLine = disk.split(/\r?\n/).find(x => /\s\/$/.test(x.trim()));
  if (diskLine) {
    const parts = diskLine.trim().split(/\s+/);
    diskTotal = num(parts[1]);
    diskUsed = num(parts[2]);
    diskFree = num(parts[3]);
  }

  return {
    cpu: { cores, model: cpuModel },
    memory: { totalBytes: memTotal, usedBytes: memUsed, freeBytes: memFree, availableBytes: memAvailable },
    disk: { totalBytes: diskTotal, usedBytes: diskUsed, freeBytes: diskFree },
    gpus: parseGpu(gpu),
    uptime: up || null
  };
}

async function sshCompute() {
  const host = process.env.COMPUTE_SSH_HOST;
  const user = process.env.COMPUTE_SSH_USER || 'root';
  if (!host) throw new Error('缺少 COMPUTE_SSH_HOST');
  const args = [
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=8',
    '-p', String(process.env.COMPUTE_SSH_PORT || 22)
  ];
  if (process.env.COMPUTE_SSH_KEY) args.push('-i', process.env.COMPUTE_SSH_KEY);
  args.push(`${user}@${host}`, REMOTE_CMD);
  const { stdout, stderr } = await execFileAsync('ssh', args, {
    timeout: TIMEOUT,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024
  });
  if (stderr && /Permission denied|Connection refused|Could not resolve|timed out/i.test(stderr) && !stdout) {
    throw new Error(stderr.trim().slice(0, 220));
  }
  const parsed = parseSsh(stdout);
  return {
    mode: 'ssh', provider: 'SSH 服务器', endpoint: `${user}@${host}:${process.env.COMPUTE_SSH_PORT || 22}`,
    ...parsed,
    notes: parsed.gpus.length ? [] : ['SSH 已连通，但 nvidia-smi 没有返回 GPU']
  };
}

async function agentCompute() {
  const url = process.env.COMPUTE_AGENT_URL;
  if (!url) throw new Error('缺少 COMPUTE_AGENT_URL');
  const headers = {};
  if (process.env.COMPUTE_AGENT_TOKEN) headers.Authorization = `Bearer ${process.env.COMPUTE_AGENT_TOKEN}`;
  const body = await getJson(url, { headers, timeout: TIMEOUT });
  const data = body.data || body;
  return {
    mode: 'agent', provider: 'GPU Agent', endpoint: url,
    host: data.host || null,
    platform: data.platform || null,
    cpu: data.cpu || { cores: data.cpuCores || null, model: data.cpuModel || null },
    memory: data.memory || {},
    disk: data.disk || {},
    gpus: data.gpus || [],
    uptime: data.uptime || null,
    notes: (data.gpus || []).length ? [] : ['Agent 已连通，但没有上报 GPU']
  };
}

async function computeStatus() {
  const mode = (process.env.COMPUTE_MODE || (
    process.env.COMPUTE_AGENT_URL ? 'agent' : process.env.COMPUTE_SSH_HOST ? 'ssh' : 'none'
  )).toLowerCase();
  const base = {
    configured: false, status: 'unconfigured', mode: 'none',
    provider: '未接入', endpoint: null,
    cpu: {}, memory: {}, disk: {}, gpus: [], uptime: null, notes: []
  };
  if (mode === 'none') {
    return { ...base, notes: ['设置 COMPUTE_MODE=ssh 或 agent 后重启服务'] };
  }
  try {
    let data;
    if (mode === 'ssh') data = await sshCompute();
    else if (mode === 'agent') data = await agentCompute();
    else throw new Error(`未知 COMPUTE_MODE：${mode}`);
    const gpus = Array.isArray(data.gpus) ? data.gpus : [];
    const gpuCount = gpus.length;
    const gpuMemoryTotalMiB = gpus.reduce((s, g) => s + (num(g.memoryTotalMiB) || 0), 0);
    const gpuMemoryUsedMiB = gpus.reduce((s, g) => s + (num(g.memoryUsedMiB) || 0), 0);
    const gpuUtilAvg = gpuCount
      ? gpus.reduce((s, g) => s + (num(g.utilization) || 0), 0) / gpuCount
      : null;
    return {
      ...base, configured: true, status: 'ok', ...data,
      gpuCount, gpuMemoryTotalMiB, gpuMemoryUsedMiB, gpuUtilAvg,
      notes: data.notes || []
    };
  } catch (err) {
    return { ...base, configured: true, status: 'error', mode, error: err.message };
  }
}

async function build() {
  const started = Date.now();
  const [storage, compute] = await Promise.all([storageStatus(), computeStatus()]);
  return {
    ok: true,
    source: 'infra',
    generatedAt: nowText(),
    latencyMs: Date.now() - started,
    storage,
    compute
  };
}

async function getInfra({ force = false } = {}) {
  if (!force && cache.data && Date.now() - cache.at < CACHE_MS) {
    return { ...cache.data, cached: true };
  }
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const data = await build();
      cache = { at: Date.now(), data };
      return { ...data, cached: false };
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function health() {
  return {
    ok: true,
    storageMode: process.env.STORAGE_MODE || (process.env.STORAGE_WEBDAV_URL ? 'webdav' : process.env.STORAGE_LOCAL_PATH ? 'local' : 'none'),
    computeMode: process.env.COMPUTE_MODE || (process.env.COMPUTE_AGENT_URL ? 'agent' : process.env.COMPUTE_SSH_HOST ? 'ssh' : 'none'),
    cacheAge: cache.data ? Math.round((Date.now() - cache.at) / 1000) : null
  };
}

module.exports = { getInfra, health };
