/* 服务端 HTTP 小工具：零依赖、带超时、错误信息脱敏 */

class HttpError extends Error {
  constructor(status, url, body) {
    const host = (() => { try { return new URL(url).origin; } catch { return 'provider'; } })();
    const preview = String(body || '').replace(/\s+/g, ' ').slice(0, 180);
    super(`HTTP ${status} · ${preview || host}`);
    this.name = 'HttpError';
    this.status = status;
    this.url = host;
    this.body = preview;
  }
}

function timeoutMs(env) {
  return Number(env.PROVIDER_TIMEOUT_MS) || 12000;
}

async function getJson(url, { headers = {}, timeout = 12000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...headers },
      signal: ctrl.signal
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* 保留原文用于错误提示 */ }
    if (!res.ok) throw new HttpError(res.status, url, text);
    if (json == null) throw new Error('接口返回的不是 JSON');
    return json;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`请求超时（${timeout}ms）`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function buildUrl(base, pathname, params = {}) {
  const url = new URL(String(base).replace(/\/+$/, '') + pathname);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

function base(env, name, fallback) {
  return String(env[name] || fallback).replace(/\/+$/, '');
}

module.exports = { HttpError, getJson, buildUrl, base, timeoutMs };
