const { getJson, buildUrl, base } = require('./http');
const {
  num, firstNum, safeMask, mask, monthRange, dayFromUnix, localDay, amount
} = require('./util');

function headers(env) {
  const h = { Authorization: `Bearer ${env.OPENAI_ADMIN_KEY}` };
  if (env.OPENAI_ORG_ID) h['OpenAI-Organization'] = env.OPENAI_ORG_ID;
  return h;
}

async function getUsage(root, env, range, timeout) {
  const params = {
    start_time: range.startUnix,
    end_time: range.endUnix,
    bucket_width: '1d',
    limit: 31,
    group_by: 'model'
  };
  const buckets = [];
  let page = null;
  for (let i = 0; i < 3; i++) {
    if (page) params.page = page;
    const body = await getJson(buildUrl(root, '/v1/organization/usage/completions', params), {
      headers: headers(env), timeout
    });
    buckets.push(...(body.data || []));
    page = body.next_page || null;
    if (!body.has_more || !page) break;
  }

  let todayTokens = 0;
  let monthTokens = 0;
  let monthRequests = 0;
  const today = localDay();
  buckets.forEach(bucket => {
    const key = bucket.start_time ? dayFromUnix(bucket.start_time) : '';
    (bucket.results || []).forEach(item => {
      const tokens = num(item.total_tokens) ??
        (num(item.input_tokens, 0) + num(item.output_tokens, 0));
      monthTokens += tokens;
      monthRequests += num(item.num_model_requests, 0);
      if (key === today) todayTokens += tokens;
    });
  });
  return { todayTokens, monthTokens, monthRequests };
}

async function getCosts(root, env, range, timeout) {
  const params = {
    start_time: range.startUnix,
    end_time: range.endUnix,
    bucket_width: '1d',
    limit: 31
  };
  const buckets = [];
  let page = null;
  for (let i = 0; i < 3; i++) {
    if (page) params.page = page;
    const body = await getJson(buildUrl(root, '/v1/organization/costs', params), {
      headers: headers(env), timeout
    });
    buckets.push(...(body.data || []));
    page = body.next_page || null;
    if (!body.has_more || !page) break;
  }

  let today = 0;
  let month = 0;
  let currency = 'USD';
  const todayKey = localDay();
  buckets.forEach(bucket => {
    const key = bucket.start_time ? dayFromUnix(bucket.start_time) : '';
    (bucket.results || []).forEach(item => {
      const money = amount(item.amount, currency);
      if (!money) return;
      currency = money.currency;
      month += money.amount;
      if (key === todayKey) today += money.amount;
    });
  });
  return { today, month, currency };
}

async function getKeys(root, env, timeout) {
  const body = await getJson(buildUrl(root, '/v1/organization/admin_api_keys', { limit: 100 }), {
    headers: headers(env), timeout
  });
  const rows = Array.isArray(body.data) ? body.data : [];
  return rows.map(item => ({
    id: String(item.id || item.name || '—'),
    name: String(item.name || item.id || '—'),
    masked: safeMask(item.redacted_value || item.value || item.key),
    status: item.status || (item.is_active === false ? 'inactive' : 'active'),
    createdAt: item.created_at || item.createdAt || null,
    lastUsedAt: item.last_used_at || item.lastUsedAt || null,
    source: 'platform'
  }));
}

async function fetchAccount({ env, timeout }) {
  const root = base(env, 'OPENAI_BASE_URL', 'https://api.openai.com');
  const range = monthRange();
  const [usage, costs, keys] = await Promise.all([
    getUsage(root, env, range, timeout),
    getCosts(root, env, range, timeout),
    getKeys(root, env, timeout).catch(() => [])
  ]);
  const costAvailable = usage.monthTokens > 0 || costs.month > 0;
  const platformKeys = keys;
  const envKey = {
    id: 'env:OPENAI_ADMIN_KEY',
    name: 'OPENAI_ADMIN_KEY',
    masked: mask(env.OPENAI_ADMIN_KEY),
    status: 'active',
    source: 'env'
  };
  return {
    id: 'openai',
    name: 'OpenAI',
    configured: true,
    status: costAvailable ? 'ok' : 'partial',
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
      'OpenAI 没有公开余额接口；这里显示本月/今日已花金额',
      platformKeys.length ? `组织 Key 元数据 ${platformKeys.length} 个` : '当前 Admin Key 未返回 Key 列表'
    ]
  };
}

module.exports = { fetchAccount };
