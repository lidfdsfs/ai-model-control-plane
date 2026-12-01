const crypto = require('crypto');
const { getJson } = require('./http');
const { num, firstNum, mask } = require('./util');

function pe(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function rpcUrl(env, action, version, extra = {}) {
  const params = {
    AccessKeyId: env.ALIYUN_ACCESS_KEY_ID,
    Action: action,
    Format: 'JSON',
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: '1.0',
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: version,
    ...extra
  };
  const canonical = Object.keys(params).sort()
    .map(key => `${pe(key)}=${pe(params[key])}`)
    .join('&');
  const stringToSign = `GET&${pe('/')}&${pe(canonical)}`;
  const signature = crypto
    .createHmac('sha1', `${env.ALIYUN_ACCESS_KEY_SECRET}&`)
    .update(stringToSign)
    .digest('base64');
  return `https://business.aliyuncs.com/?${canonical}&Signature=${pe(signature)}`;
}

async function fetchAccount({ env, timeout }) {
  const url = rpcUrl(env, 'QueryAccountBalance', '2017-12-14');
  const body = await getJson(url, { timeout });
  const data = body.Data || body.data || {};
  const balance = firstNum(data, [
    'AvailableAmount', 'AvailableCashAmount', 'AvailableCreditAmount', 'Balance'
  ]);
  return {
    id: 'aliyun',
    name: '阿里云百炼',
    configured: true,
    status: balance !== null ? 'ok' : 'partial',
    balance: balance !== null ? {
      amount: balance,
      currency: String(data.Currency || 'CNY').toUpperCase()
    } : null,
    usage: null,
    keys: [{
      id: 'env:ALIYUN_ACCESS_KEY_ID',
      name: 'ALIYUN_ACCESS_KEY_ID',
      masked: mask(env.ALIYUN_ACCESS_KEY_ID),
      status: 'active',
      source: 'env'
    }],
    capabilities: { balance: balance !== null, usage: false, keyList: false },
    notes: [
      '这里查阿里云账户可用余额（BSS OpenAPI）',
      '百炼按模型账单需再调 GetBillingOverview / GetBillingTrend'
    ]
  };
}

module.exports = { fetchAccount };
