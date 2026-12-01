/* 账户适配器共用：数值、时间、脱敏、金额 */

function num(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function firstNum(obj, keys, fallback = null) {
  for (const key of keys) {
    const parsed = num(obj?.[key]);
    if (parsed !== null) return parsed;
  }
  return fallback;
}

function mask(secret) {
  if (!secret) return '—';
  const value = String(secret).trim();
  if (value.length <= 8) return '••••';
  return `${value.slice(0, Math.min(4, value.length - 4))}…${value.slice(-4)}`;
}

function safeMask(value) {
  if (!value) return '—';
  const text = String(value);
  if (text.includes('…') || text.includes('...') || text.includes('*')) return text;
  return mask(text);
}

function localParts(date = new Date()) {
  const tz = process.env.APP_TZ || 'Asia/Shanghai';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const out = {};
  parts.forEach(p => { if (p.type !== 'literal') out[p.type] = p.value; });
  return out;
}

function localDay(date = new Date()) {
  const p = localParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function dayFromUnix(seconds) {
  return localDay(new Date(Number(seconds) * 1000));
}

function nowText(date = new Date()) {
  const p = localParts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function startOfMonth(date = new Date()) {
  const p = localParts(date);
  return new Date(Number(p.year), Number(p.month) - 1, 1, 0, 0, 0, 0);
}

function monthRange(date = new Date()) {
  const start = startOfMonth(date);
  return {
    startUnix: Math.floor(start.getTime() / 1000),
    endUnix: Math.floor(date.getTime() / 1000),
    startIso: start.toISOString(),
    endIso: date.toISOString()
  };
}

function sum(obj, keys) {
  let total = 0;
  for (const key of keys) {
    const value = num(obj?.[key]);
    if (value !== null) total += value;
  }
  return total;
}

function amount(value, fallbackCurrency = 'USD') {
  if (value == null) return null;
  if (typeof value === 'number' || typeof value === 'string') {
    const parsed = num(value);
    return parsed === null ? null : { amount: parsed, currency: fallbackCurrency };
  }
  if (typeof value === 'object') {
    const parsed = num(value.value ?? value.amount ?? value.total);
    if (parsed === null) return null;
    return {
      amount: parsed,
      currency: String(value.currency || value.unit || fallbackCurrency).toUpperCase()
    };
  }
  return null;
}

function compact(obj, keys) {
  const out = {};
  keys.forEach(key => {
    const value = obj?.[key];
    if (value === null || value === undefined) return;
    if (typeof value === 'object') return;
    out[key] = value;
  });
  return out;
}

function note(text) {
  return String(text || '').trim();
}

module.exports = {
  num, firstNum, mask, safeMask, localDay, dayFromUnix,
  nowText, startOfMonth, monthRange, sum, amount, compact, note
};
