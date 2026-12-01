const { getJson, base } = require('./http');
const { num, mask } = require('./util');

async function fetchAccount({ env, timeout }) {
  const key = env.DEEPSEEK_API_KEY;
  const root = base(env, 'DEEPSEEK_BASE_URL', 'https://api.deepseek.com');
  const body = await getJson(`${root}/user/balance`, {
    headers: { Authorization: `Bearer ${key}` },
    timeout
  });
  const infos = Array.isArray(body.balance_infos) ? body.balance_infos : [];
  const primary = infos.find(x => String(x.currency || '').toUpperCase() === 'CNY') || infos[0] || null;
  return {
    id: 'deepseek',
    name: 'DeepSeek',
    configured: true,
    status: body.is_available === false ? 'partial' : 'ok',
    balance: primary ? {
      amount: num(primary.total_balance, 0),
      currency: String(primary.currency || 'CNY').toUpperCase(),
      granted: num(primary.granted_balance, 0),
      toppedUp: num(primary.topped_up_balance, 0),
      available: body.is_available !== false
    } : null,
    usage: null,
    keys: [{
      id: 'env:DEEPSEEK_API_KEY',
      name: 'DEEPSEEK_API_KEY',
      masked: mask(key),
      status: body.is_available === false ? 'inactive' : 'active',
      source: 'env'
    }],
    capabilities: { balance: true, usage: false, keyList: false },
    notes: infos.length > 1 ? ['存在多币种余额，合计只取主币种'] : []
  };
}

module.exports = { fetchAccount };
