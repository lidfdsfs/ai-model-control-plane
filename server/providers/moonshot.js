const { getJson, base } = require('./http');
const { num, mask } = require('./util');

async function fetchAccount({ env, timeout }) {
  const key = env.MOONSHOT_API_KEY;
  const root = base(env, 'MOONSHOT_BASE_URL', 'https://api.moonshot.cn');
  const body = await getJson(`${root}/v1/users/me/balance`, {
    headers: { Authorization: `Bearer ${key}` },
    timeout
  });
  const data = body.data || body;
  return {
    id: 'moonshot',
    name: 'Kimi',
    configured: true,
    status: 'ok',
    balance: {
      amount: num(data.available_balance, 0),
      currency: 'USD',
      voucher: num(data.voucher_balance, 0),
      cash: num(data.cash_balance, 0)
    },
    usage: null,
    keys: [{
      id: 'env:MOONSHOT_API_KEY',
      name: 'MOONSHOT_API_KEY',
      masked: mask(key),
      status: 'active',
      source: 'env'
    }],
    capabilities: { balance: true, usage: false, keyList: false },
    notes: ['Kimi 余额接口以 USD 计价']
  };
}

module.exports = { fetchAccount };
