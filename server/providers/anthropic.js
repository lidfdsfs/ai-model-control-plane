const { getJson, buildUrl, base } = require('./http');
const { num, firstNum, safeMask, mask, monthRange, localDay, amount } = require('./util');

function headers(env) {
  return {
    'x-api-key': env.ANTHROPIC_ADMIN_KEY,
    'anthropic-version': '2023-06-01'
  };
}

function resultsOf(body) {
  const buckets = Array.isArray(body.data) ? body.data : [];
  return buckets.flatMap(bucket => {
    const rows = bucket.results || bucket.data || [];
    return rows.map(row => ({ bucket, row }));
  });
}

function tokenSum(row) {
  const uncached = num(row.uncached_input_tokens);
  const cacheRead = num(row.cache_read_input_tokens);
  const cacheWrite = num(row.cache_creation_input_tokens);
  const input = num(row.input_tokens);
  const output = num(row.output_tokens, 0);
  if (uncached !== null || cacheRead !== null || cacheWrite !== null) {
    return (uncached || 0) + (cacheRead || 0) + (cacheWrite || 0) + output;
  }
  return (input || 0) + output;
}

async function getUsage(root, env, range, timeout) {
  const params = {
    starting_at: range.startIso,
    ending_at: range.endIso,
    bucket_width: '1d',
    limit: 31
  };
  const body = await getJson(buildUrl(root, '/v1/organizations/usage_report/messages', params), {
    headers: headers(env), timeout
  });
  let todayTokens = 0;
  let monthTokens = 0;
  let monthRequests = 0;
  const today = localDay();
  resultsOf(body).forEach(({ bucket, row }) => {
    const key = bucket.starting_at ? localDay(new Date(bucket.starting_at)) : '';
    const tokens = tokenSum(row);
    monthTokens += tokens;
    monthRequests += firstNum(row, ['num_requests', 'request_count', 'requests'], 0);
    if (key === today) todayTokens += tokens;
  });
  return { todayTokens, monthTokens, monthRequests };
}

async function getCosts(root, env, range, timeout) {
  const params = {
    starting_at: range.startIso,
    ending_at: range.endIso,
    bucket_width: '1d',
    limit: 31
  };
  const body = await getJson(buildUrl(root, '/v1/organizations/cost_report', params), {
    headers: headers(env), timeout
  });
  let today = 0;
  let month = 0;
  let currency = 'USD';
  const todayKey = localDay();
  resultsOf(body).forEach(({ bucket, row }) => {
    const money = amount(row.amount ?? row.cost, currency);
    if (!money) return;
    currency = money.currency;
    month += money.amount;
    if (bucket.starting_at && localDay(new Date(bucket.starting_at)) === todayKey) {
      today += money.amount;
    }
  });
  return { today, month, currency };
}

async function getKeys(root, env, timeout) {
  const body = await getJson(buildUrl(root, '/v1/organizations/api_keys', { limit: 100 }), {
    headers: headers(env), timeout
  });
  const rows = Array.isArray(body.data) ? body.data : [];
  return rows.map(item => ({
    id: String(item.id || item.name || '—'),
    name: String(item.name || item.display_name || item.id || '—'),
    masked: safeMask(item.redacted_value || item.value || item.key),
    status: item.status || (item.is_active === false ? 'inactive' : 'active'),
    createdAt: item.created_at || item.createdAt || null,
    lastUsedAt: item.last_used_at || item.lastUsedAt || null,
    source: 'platform'
  }));
}

async function fetchAccount({ env, timeout }) {
  const root = base(env, 'ANTHROPIC_BASE_URL', 'https://api.anthropic.com');
  const range = monthRange();
  const [usage, costs, keys] = await Promise.all([
    getUsage(root, env, range, timeout),
    getCosts(root, env, range, timeout),
    getKeys(root, env, timeout).catch(() => [])
  ]);
  const active = usage.monthTokens > 0 || costs.month > 0;
  const platformKeys = keys;
  const envKey = {
    id: 'env:ANTHROPIC_ADMIN_KEY',
    name: 'ANTHROPIC_ADMIN_KEY',
    masked: mask(env.ANTHROPIC_ADMIN_KEY),
    status: 'active',
    source: 'env'
  };
  return {
    id: 'anthropic',
    name: 'Anthropic',
    configured: true,
    status: active ? 'ok' : 'partial',
    balance: null,
    usage: {
      todayTokens: usage.todayTokens,
      monthTokens: usage.monthTokens,
      monthRequests: usage.monthRequests,
      todayCost: costs.today,
      monthCost: costs.month,
      currency: costs.currency
    },
    keys: [envKey, ...platformKeys],
    capabilities: { balance: false, usage: true, keyList: true },
    notes: [
      'Anthropic 没有公开余额接口；这里显示本月/今日成本',
      'Admin API 仅组织账号可用'
    ]
  };
}

module.exports = { fetchAccount };
