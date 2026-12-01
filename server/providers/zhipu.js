const { getJson, base } = require('./http');
const { num, firstNum, mask, compact } = require('./util');

function limitsOf(body) {
  const data = body.data || body;
  if (Array.isArray(data.limits)) return data.limits;
  if (Array.isArray(data.list)) return data.list;
  if (Array.isArray(data)) return data;
  return [];
}

function mapLimit(item) {
  return compact({
    type: item.type || item.name || item.plan_type,
    percentage: firstNum(item, ['percentage', 'percent', 'used_percent', 'usage_percent']),
    remaining: firstNum(item, ['remaining', 'remain', 'left', 'available']),
    total: firstNum(item, ['total', 'quota', 'limit']),
    resetAt: item.next_reset_time || item.reset_time || item.resetAt
  }, ['type', 'percentage', 'remaining', 'total', 'resetAt']);
}

async function fetchAccount({ env, timeout }) {
  const key = env.ZHIPU_API_KEY;
  const root = base(env, 'ZHIPU_BASE_URL', 'https://open.bigmodel.cn');
  const body = await getJson(`${root}/api/monitor/usage/quota/limit`, {
    headers: { Authorization: `Bearer ${key}` },
    timeout
  });
  const data = body.data || body;
  const balance = firstNum(data, ['balance', 'available_balance', 'total_balance']);
  const limits = limitsOf(body).map(mapLimit).filter(x => Object.keys(x).length);
  return {
    id: 'zhipu',
    name: '智谱 GLM',
    configured: true,
    status: limits.length || balance !== null ? 'ok' : 'partial',
    balance: balance !== null ? { amount: balance, currency: 'CNY' } : null,
    usage: limits.length ? { planLimits: limits } : null,
    keys: [{
      id: 'env:ZHIPU_API_KEY',
      name: 'ZHIPU_API_KEY',
      masked: mask(key),
      status: 'active',
      source: 'env'
    }],
    capabilities: { balance: Boolean(balance !== null), usage: limits.length > 0, keyList: false },
    notes: [
      '该接口主要返回 GLM Coding / 套餐额度',
      '普通按量钱包余额以控制台为准'
    ]
  };
}

module.exports = { fetchAccount };
