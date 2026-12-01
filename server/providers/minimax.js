const { getJson, base } = require('./http');
const { firstNum, mask, compact } = require('./util');

function pickPlan(data) {
  const out = compact(data, [
    'plan_name', 'plan_type', 'status', 'remaining', 'remain', 'left',
    'total', 'used', 'percentage', 'percent', 'reset_time', 'expires_at'
  ]);
  return Object.keys(out).length ? out : null;
}

async function fetchAccount({ env, timeout }) {
  const key = env.MINIMAX_API_KEY;
  const root = base(env, 'MINIMAX_BASE_URL', 'https://api.minimaxi.com');
  const body = await getJson(`${root}/v1/token_plan/remains`, {
    headers: { Authorization: `Bearer ${key}` },
    timeout
  });
  const data = body.data || body;
  const plan = pickPlan(data);
  const remaining = firstNum(data, ['remaining', 'remain', 'left', 'available']);
  return {
    id: 'minimax',
    name: 'MiniMax',
    configured: true,
    status: plan || remaining !== null ? 'ok' : 'partial',
    balance: remaining !== null ? { amount: remaining, currency: 'USD', type: 'token_plan' } : null,
    usage: plan ? { plan } : null,
    keys: [{
      id: 'env:MINIMAX_API_KEY',
      name: 'MINIMAX_API_KEY',
      masked: mask(key),
      status: 'active',
      source: 'env'
    }],
    capabilities: { balance: remaining !== null, usage: Boolean(plan), keyList: false },
    notes: [
      '这里只查 Token Plan 剩余额度',
      '按量付费钱包余额目前只能在控制台查看'
    ]
  };
}

module.exports = { fetchAccount };
