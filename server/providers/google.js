const { getJson, buildUrl, base } = require('./http');

async function fetchAccount({ env, timeout }) {
  const root = base(env, 'GOOGLE_APIKEYS_BASE_URL', 'https://apikeys.googleapis.com');
  const project = env.GOOGLE_PROJECT_NUMBER;
  const body = await getJson(
    buildUrl(root, `/v2/projects/${project}/locations/global/keys`, { pageSize: 100 }),
    { headers: { Authorization: `Bearer ${env.GOOGLE_ACCESS_TOKEN}` }, timeout }
  );
  const rows = Array.isArray(body.keys) ? body.keys : [];
  return {
    id: 'google',
    name: 'Gemini',
    configured: true,
    status: 'partial',
    balance: null,
    usage: null,
    keys: rows.map(item => ({
      id: String(item.uid || item.name || '—'),
      name: String(item.displayName || item.uid || '—'),
      masked: '—',
      status: 'active',
      createdAt: item.createTime || null,
      lastUsedAt: null,
      source: 'platform'
    })),
    capabilities: { balance: false, usage: false, keyList: true },
    notes: [
      '这里只列 Key 元数据，列表接口不返回 keyString',
      '余额和账单看 AI Studio Billing / Cloud Billing'
    ]
  };
}

module.exports = { fetchAccount };
