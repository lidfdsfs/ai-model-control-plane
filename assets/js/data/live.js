/* 真实数据接入：从本地服务读取网关快照，覆盖到现有模型机柜
   - 只映射当前 36 个机柜里能对上的模型；对不上的保持「待接入」
   - 失败时保留演示数据，不阻塞 3D 场景
*/

import { clearMetrics } from './metrics.js';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

function findEntry(model, entries) {
  const key = norm(model.name);
  if (!key) return null;
  if (entries.has(key)) return entries.get(key);
  for (const [k, v] of entries) {
    if (k.length >= 6 && key.length >= 6 && (k.startsWith(key) || key.startsWith(k))) return v;
  }
  return null;
}

function statusOf(m) {
  const ratio = m.quotaMonth ? m.usedMonth / m.quotaMonth : 0;
  if (ratio >= .9 || m.errRate >= 5) return 'critical';
  if (ratio >= .75 || m.errRate >= 2 || (m.balance != null && m.balance < 20)) return 'warning';
  return 'healthy';
}

export async function fetchLiveSnapshot(timeout = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch('/api/snapshot', { cache: 'no-store', signal: ctrl.signal });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || `HTTP ${res.status}` };
    }
    if (json.source === 'demo' || !Array.isArray(json.models) || !json.models.length) {
      return { ok: false, error: 'DATA_SOURCE=demo' };
    }
    return { ok: true, data: json };
  } catch (err) {
    return { ok: false, error: err.name === 'AbortError' ? '网关超时' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

export function applyLiveSnapshot(viewer, snapshot) {
  const models = viewer.modelsLayer?.models || [];
  const entries = new Map();
  snapshot.models.forEach(x => {
    const key = norm(x.name);
    if (key) entries.set(key, x);
  });

  let matched = 0;
  let offline = 0;
  const used = new Set();

  models.forEach(m => {
    const entry = findEntry(m, entries);
    if (!entry) {
      clearMetrics(m);
      viewer.modelsLayer?.refresh?.(m);
      offline += 1;
      return;
    }

    matched += 1;
    used.add(norm(entry.name));

    m.live = true;
    m.source = snapshot.source;
    m.connected = entry.available !== false;
    m.tokensToday = Number(entry.tokensToday) || 0;
    m.hourly = Array.isArray(entry.hourly) && entry.hourly.length === 24
      ? entry.hourly.map(v => Number(v) || 0)
      : new Array(24).fill(0);
    m.usedMonth = Number(entry.tokensMonth) || 0;
    m.usedRatio = m.quotaMonth ? Math.min(1, m.usedMonth / m.quotaMonth) : 0;
    m.costMonth = Number(entry.costMonthCny) || 0;
    m.costToday = Number(entry.costTodayCny) || 0;
    m.rpm = Number(entry.rpm) || 0;
    m.p95 = Number(entry.p95) || 0;
    m.errRate = Number(entry.errRate) || 0;
    m.balance = null;
    m.updated = entry.updated || '—';
    m.keyStatus = m.connected ? 'active' : 'none';
    m.keyMasked = m.connected ? '由网关托管' : '未配置';
    m.status = m.connected ? statusOf(m) : 'pending';
    m.statusLabel = ({ healthy: 'HEALTHY', warning: 'WARNING', critical: 'CRITICAL', pending: 'PENDING' })[m.status];
    m.statusCn = ({ healthy: '健康', warning: '预警', critical: '风险', pending: '待接入' })[m.status];

    viewer.modelsLayer?.refresh?.(m);
  });

  const unmapped = snapshot.models
    .filter(x => x.available !== false && !used.has(norm(x.name)))
    .map(x => x.name);

  return { matched, offline, unmapped, stats: snapshot.stats };
}

export function setLiveBadge(result, snapshot) {
  const pill = document.querySelector('#liveState');
  if (!pill) return;
  const label = pill.querySelector('span:not(.dot)');
  const em = pill.querySelector('em');
  const dot = pill.querySelector('.dot');

  if (!snapshot) {
    if (label) label.textContent = '演示数据';
    if (em) em.textContent = 'DEMO';
    dot?.classList.remove('dot-live');
    return;
  }

  const { matched, unmapped } = result || { matched: 0, unmapped: [] };
  if (label) label.textContent = '实时网关';
  if (em) em.textContent = `${matched} 模型`;
  dot?.classList.add('dot-live');
  pill.title = `来源 ${snapshot.source} · 更新 ${snapshot.generatedAt}` +
    (unmapped.length ? ` · 未映射 ${unmapped.length}` : '');
  pill.dataset.unmapped = String(unmapped.length);
}
