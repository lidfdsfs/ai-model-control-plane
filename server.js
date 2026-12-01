/**
 * 零依赖静态服务器 —— 直接双击 start.bat 即可运行
 * node server.js  →  http://localhost:5173
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const liveData = require('./server/live-data');
const accounts = require('./server/accounts');
const infra = require('./server/infra');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(json);
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
    return res.end();
  }
  if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });

  if (url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ...liveData.health(),
      accounts: accounts.health(),
      infra: infra.health()
    });
  }

  if (url.pathname === '/api/infra') {
    try {
      const data = await infra.getInfra({ force: url.searchParams.get('refresh') === '1' });
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        error: err.message,
        hint: '检查 .env 的 STORAGE_* 或 COMPUTE_* 配置'
      });
    }
  }

  if (url.pathname === '/api/infra/storage' || url.pathname === '/api/infra/compute') {
    try {
      const data = await infra.getInfra({ force: url.searchParams.get('refresh') === '1' });
      return sendJson(res, 200, {
        ok: true,
        generatedAt: data.generatedAt,
        [url.pathname.endsWith('/storage') ? 'storage' : 'compute']:
          url.pathname.endsWith('/storage') ? data.storage : data.compute
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: err.message });
    }
  }

  if (url.pathname === '/api/accounts') {
    try {
      const data = await accounts.getAccounts({ force: url.searchParams.get('refresh') === '1' });
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        error: err.message,
        hint: '检查 .env 中的 provider 凭证，或单独请求 /api/accounts/deepseek 排查'
      });
    }
  }

  if (url.pathname.startsWith('/api/accounts/')) {
    const id = decodeURIComponent(url.pathname.slice('/api/accounts/'.length));
    try {
      const item = await accounts.getAccount(id, { force: url.searchParams.get('refresh') === '1' });
      if (!item) return sendJson(res, 404, { ok: false, error: '未知 provider' });
      return sendJson(res, 200, { ok: true, provider: item });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: err.message });
    }
  }

  if (url.pathname === '/api/snapshot') {
    try {
      const data = await liveData.getSnapshot({ force: url.searchParams.get('refresh') === '1' });
      return sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        error: err.message,
        source: liveData.SOURCE,
        hint: '检查 .env 的 LLM_GATEWAY_URL / LLM_GATEWAY_KEY，或确认 DATA_SOURCE=demo 回退演示数据'
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Unknown API' });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
    return;
  }
  const urlPath = decodeURIComponent(url.pathname);
  let filePath = path.join(ROOT, urlPath === '/' ? '/index.html' : urlPath);
  const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');

  // 防目录穿越 + 禁止直出密钥/服务端代码/运行时快照
  if (rel.startsWith('../') || path.isAbsolute(rel) ||
      path.basename(filePath).startsWith('.') ||
      rel.startsWith('server/') || rel.startsWith('data/')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n  数字孪生 · AI 模型工作台`);
  console.log(`  数据源： ${liveData.SOURCE}   服务已启动： ${url}\n`);
  if (process.platform === 'win32' && process.env.NO_OPEN !== '1') {
    exec(`start "" ${url}`);
  }
});
