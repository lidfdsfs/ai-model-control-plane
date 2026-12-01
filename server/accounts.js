/* 账户级数据：API Key 元数据 + 余额 + 用量/成本
   - 浏览器永远不直连 provider，也不拿明文 Key
   - 每个 provider 独立失败，返回 stale/error，不拖垮整体
*/

const { loadEnv } = require('./live-data');
const { mask } = require('./providers/util');
const { nowText } = require('./providers/util');

loadEnv();

const USD_TO_CNY = Number(process.env.USD_TO_CNY) || 7.2;
const CACHE_MS = (Number(process.env.ACCOUNT_CACHE_SECONDS) || 300) * 1000;
const TIMEOUT = Number(process.env.PROVIDER_TIMEOUT_MS) || 12000;

const deepseek = require('./providers/deepseek');
const moonshot = require('./providers/moonshot');
const openai = require('./providers/openai');
const anthropic = require('./providers/anthropic');
const zhipu = require('./providers/zhipu');
const minimax = require('./providers/minimax');
const google = require('./providers/google');
const aliyun = require('./providers/aliyun');
const volc = require('./providers/volc');

const PROVIDERS = [
  {
    id: 'deepseek', name: 'DeepSeek', envKeys: ['DEEPSEEK_API_KEY'], run: deepseek.fetchAccount,
    capabilities: { balance: true, usage: false, keyList: false },
    hint: '填 DEEPSEEK_API_KEY'
  },
  {
    id: 'moonshot', name: 'Kimi', envKeys: ['MOONSHOT_API_KEY'], run: moonshot.fetchAccount,
    capabilities: { balance: true, usage: false, keyList: false },
    hint: '填 MOONSHOT_API_KEY'
  },
  {
    id: 'openai', name: 'OpenAI', envKeys: ['OPENAI_ADMIN_KEY'], run: openai.fetchAccount,
    capabilities: { balance: false, usage: true, keyList: true },
    hint: '填组织 Admin Key：OPENAI_ADMIN_KEY'
  },
  {
    id: 'anthropic', name: 'Anthropic', envKeys: ['ANTHROPIC_ADMIN_KEY'], run: anthropic.fetchAccount,
    capabilities: { balance: false, usage: true, keyList: true },
    hint: '填组织 Admin Key：ANTHROPIC_ADMIN_KEY'
  },
  {
    id: 'zhipu', name: '智谱 GLM', envKeys: ['ZHIPU_API_KEY'], run: zhipu.fetchAccount,
    capabilities: { balance: true, usage: true, keyList: false },
    hint: '填 ZHIPU_API_KEY（GLM Coding Plan 才能查套餐额度）'
  },
  {
    id: 'minimax', name: 'MiniMax', envKeys: ['MINIMAX_API_KEY'], run: minimax.fetchAccount,
    capabilities: { balance: true, usage: true, keyList: false },
    hint: '填 Token Plan 的 MINIMAX_API_KEY'
  },
  {
    id: 'google', name: 'Gemini', envKeys: ['GOOGLE_ACCESS_TOKEN', 'GOOGLE_PROJECT_NUMBER'], run: google.fetchAccount,
    capabilities: { balance: false, usage: false, keyList: true },
    hint: '填 GOOGLE_ACCESS_TOKEN + GOOGLE_PROJECT_NUMBER'
  },
  {
    id: 'aliyun', name: '阿里云百炼', envKeys: ['ALIYUN_ACCESS_KEY_ID', 'ALIYUN_ACCESS_KEY_SECRET'], run: aliyun.fetchAccount,
    capabilities: { balance: true, usage: false, keyList: false },
    hint: '填 ALIYUN_ACCESS_KEY_ID + ALIYUN_ACCESS_KEY_SECRET'
  },
  {
    id: 'volc', name: '火山方舟', envKeys: ['VOLC_ACCESS_KEY', 'VOLC_SECRET_KEY'], run: volc.fetchAccount,
    capabilities: { balance: false, usage: false, keyList: false },
    hint: '填 VOLC_ACCESS_KEY + VOLC_SECRET_KEY，或安装 arkcli'
  }
];

const ALIASES = {
  kimi: 'moonshot', moonshot: 'moonshot',
  glm: 'zhipu', bigmodel: 'zhipu',
  gemini: 'google', google: 'google',
  bailian: 'aliyun', dashscope: 'aliyun', aliyun: 'aliyun',
  ark: 'volc', volcengine: 'volc', doubao: 'volc'
};

const cache = new Map();
let inflight = null;

function configured(p, env) {
  return p.envKeys.every(key => Boolean(env[key]));
}

function envKeyList(p, env) {
  return p.envKeys.map(key => ({
    id: `env:${key}`,
    name: key,
    masked: mask(env[key]),
    status: env[key] ? 'configured' : 'missing',
    source: 'env'
  }));
}

function baseRecord(p, env) {
  return {
    id: p.id,
    name: p.name,
    configured: configured(p, env),
    status: 'unconfigured',
    balance: null,
    usage: null,
    keys: envKeyList(p, env),
    capabilities: p.capabilities,
    notes: [],
    error: null,
    fetchedAt: null,
    latencyMs: null,
    stale: false
  };
}

function moneyCny(balance) {
  if (!balance) return 0;
  const amount = Number(balance.amount);
  if (!Number.isFinite(amount)) return 0;
  const currency = String(balance.currency || '').toUpperCase();
  if (currency === 'CNY') return amount;
  if (currency === 'USD') return amount * USD_TO_CNY;
  return 0;
}

function costCny(usage) {
  if (!usage) return 0;
  const amount = Number(usage.monthCost);
  if (!Number.isFinite(amount)) return 0;
  const currency = String(usage.currency || '').toUpperCase();
  if (currency === 'CNY') return amount;
  if (currency === 'USD') return amount * USD_TO_CNY;
  return 0;
}

function todayCostCny(usage) {
  if (!usage) return 0;
  const amount = Number(usage.todayCost);
  if (!Number.isFinite(amount)) return 0;
  const currency = String(usage.currency || '').toUpperCase();
  if (currency === 'CNY') return amount;
  if (currency === 'USD') return amount * USD_TO_CNY;
  return 0;
}

async function runProvider(p, env, force) {
  if (!configured(p, env)) {
    return {
      ...baseRecord(p, env),
      notes: [`未配置 ${p.envKeys.join('、')}`, p.hint]
    };
  }

  const previous = cache.get(p.id);
  if (!force && previous && Date.now() - previous.at < CACHE_MS) {
    return { ...previous.data, cached: true };
  }

  const started = Date.now();
  try {
    const result = await p.run({ env, timeout: TIMEOUT });
    const record = {
      ...baseRecord(p, env),
      ...result,
      id: p.id,
      name: p.name,
      configured: true,
      fetchedAt: nowText(),
      latencyMs: Date.now() - started,
      stale: false,
      error: null
    };
    record.keys = (record.keys || []).map(k => ({ ...k, masked: k.masked || '—' }));
    if (!record.notes) record.notes = [];
    cache.set(p.id, { at: Date.now(), data: record });
    return record;
  } catch (err) {
    const previous = cache.get(p.id);
    if (previous) {
      return {
        ...previous.data,
        status: 'partial',
        stale: true,
        error: err.message,
        fetchedAt: previous.data.fetchedAt,
        latencyMs: Date.now() - started,
        notes: [...(previous.data.notes || []), `最近一次同步失败：${err.message}`]
      };
    }
    return {
      ...baseRecord(p, env),
      status: 'error',
      error: err.message,
      latencyMs: Date.now() - started,
      notes: [`同步失败：${err.message}`]
    };
  }
}

async function build(force) {
  inflight = (async () => {
    const env = process.env;
    const records = await Promise.all(PROVIDERS.map(p => runProvider(p, env, force)));
    const configuredCount = records.filter(x => x.configured).length;
    const okCount = records.filter(x => x.status === 'ok' || x.status === 'partial' && !x.error).length;
    const errorCount = records.filter(x => x.status === 'error').length;
    const staleCount = records.filter(x => x.stale).length;
    const totalBalanceCny = records.reduce((sum, x) => sum + moneyCny(x.balance), 0);
    const monthCostCny = records.reduce((sum, x) => sum + costCny(x.usage), 0);
    const totalTodayCostCny = records.reduce((sum, x) => sum + todayCostCny(x.usage), 0);
    const monthTokens = records.reduce((sum, x) => sum + Number(x.usage?.monthTokens || 0), 0);
    const todayTokens = records.reduce((sum, x) => sum + Number(x.usage?.todayTokens || 0), 0);
    const keyCount = records.reduce(
      (sum, x) => sum + (x.keys || []).filter(k => k.status !== 'missing').length, 0
    );

    return {
      ok: true,
      source: 'providers',
      live: okCount > 0,
      generatedAt: nowText(),
      timezone: process.env.APP_TZ || 'Asia/Shanghai',
      usdToCny: USD_TO_CNY,
      cached: false,
      totals: {
        configured: configuredCount,
        ok: okCount,
        error: errorCount,
        stale: staleCount,
        keyCount,
        balanceCny: Math.round(totalBalanceCny * 100) / 100,
        monthCostCny: Math.round(monthCostCny * 100) / 100,
        todayCostCny: Math.round(totalTodayCostCny * 100) / 100,
        monthTokens,
        todayTokens
      },
      providers: records
    };
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

async function getAccounts({ force = false } = {}) {
  if (!force && inflight) return { ...(await inflight), cached: false };
  const data = await build(force);
  return data;
}

async function getAccount(idOrAlias, { force = false } = {}) {
  const raw = String(idOrAlias || '').toLowerCase();
  const id = ALIASES[raw] || raw;
  const all = await getAccounts({ force });
  return all.providers.find(x => x.id === id) || null;
}

function health() {
  const statuses = {};
  PROVIDERS.forEach(p => {
    const hit = cache.get(p.id);
    statuses[p.id] = {
      configured: configured(p, process.env),
      cacheAge: hit ? Math.round((Date.now() - hit.at) / 1000) : null
    };
  });
  return {
    ok: true,
    cacheSeconds: Math.round(CACHE_MS / 1000),
    providers: statuses
  };
}

module.exports = { getAccounts, getAccount, health, PROVIDERS, ALIASES };
