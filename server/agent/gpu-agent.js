/* GPU 节点采集 Agent —— 放在有 GPU 的 Linux 服务器上运行
   node server/agent/gpu-agent.js
   默认监听 0.0.0.0:9101，建议只在内网开放，并设置 AGENT_TOKEN。
*/

const http = require('http');
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.AGENT_PORT) || 9101;
const HOST = process.env.AGENT_HOST || '0.0.0.0';
const TOKEN = process.env.AGENT_TOKEN || '';

function number(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

async function readGpus() {
  try {
    const { stdout } = await execFileAsync('nvidia-smi', [
      '--query-gpu=index,name,memory.total,memory.used,utilization.gpu,temperature.gpu,power.draw',
      '--format=csv,noheader,nounits'
    ], { timeout: 8000, maxBuffer: 2 * 1024 * 1024 });
    return stdout.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(line => {
      const [index, name, total, used, util, temp, power] = line.split(',').map(x => x.trim());
      return {
        index: number(index, 0),
        name: name || 'GPU',
        memoryTotalMiB: number(total),
        memoryUsedMiB: number(used),
        utilization: number(util),
        temperature: number(temp),
        powerW: number(power)
      };
    });
  } catch {
    return [];
  }
}

async function readDisk() {
  try {
    const stat = await fs.promises.statfs('/');
    const totalBytes = Number(stat.bsize) * Number(stat.blocks);
    const freeBytes = Number(stat.bsize) * Number(stat.bavail);
    return { totalBytes, freeBytes, usedBytes: Math.max(0, totalBytes - freeBytes) };
  } catch {
    return {};
  }
}

function authorized(req) {
  if (!TOKEN) return true;
  return req.headers.authorization === `Bearer ${TOKEN}`;
}

const server = http.createServer(async (req, res) => {
  if (!authorized(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
  }
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, host: os.hostname() }));
  }
  if (req.url !== '/metrics') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, error: 'not found' }));
  }

  const total = os.totalmem();
  const free = os.freemem();
  const disk = await readDisk();
  const gpus = await readGpus();
  const data = {
    ok: true,
    host: os.hostname(),
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpu: { cores: os.cpus().length, model: os.cpus()[0]?.model || null },
    memory: { totalBytes: total, freeBytes: free, usedBytes: total - free },
    disk,
    gpus,
    uptime: os.uptime()
  };
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
});

server.listen(PORT, HOST, () => {
  console.log(`GPU Agent listening on http://${HOST}:${PORT}/metrics`);
  if (!TOKEN) console.log('WARN: AGENT_TOKEN 未设置，建议只在内网使用');
});
