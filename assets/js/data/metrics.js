/* 演示运行指标的生成与清空（可替换为真实计费/网关数据） */

import { DAY_SHAPE, OVERRIDES, PROV_META, STATUS_STYLE, TIERS } from './catalog.js';

export function seedRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** 给模型填充一组运行数据（Token / 额度 / 余额 / Key / 网关指标） */
export function fillMetrics(m, rnd) {
  const meta = PROV_META[m.provider];
  const quota = TIERS[m.tier].quota;
  const ov = OVERRIDES[m.name] || {};

  const tokensToday = Math.round((quota / 30) * (0.35 + rnd() * 0.75));
  let balance = Math.round(meta.balance * (0.8 + rnd() * 0.5) * 10) / 10;
  let keyStatus = 'active';

  const ratio = ov.usedRatio != null ? ov.usedRatio : 0.28 + rnd() * 0.45;
  if (ov.balance != null) balance = ov.balance;
  if (ov.keyStatus) keyStatus = ov.keyStatus;

  let status = 'healthy';
  if (ratio >= .9 || balance < 20 || keyStatus === 'invalid') status = 'critical';
  else if (ratio >= .75 || balance < 80 || keyStatus === 'rotating') status = 'warning';

  let wsum = 0;
  const w = DAY_SHAPE.map(v => {
    const nv = Math.max(0.02, v * (0.75 + rnd() * 0.5));
    wsum += nv;
    return nv;
  });

  m.quotaMonth = quota;
  m.usedMonth = Math.round(quota * ratio);
  m.usedRatio = ratio;
  m.tokensToday = tokensToday;
  m.hourly = w.map(v => Math.round((v / wsum) * tokensToday));
  m.balance = balance;
  m.keyFull = `sk-${m.id.replace(/-/g, '').slice(0, 12)}${Math.floor(rnd() * 1e8).toString(36)}`;
  m.keyMasked = `sk-${m.id.slice(0, 6)}…${Math.floor(rnd() * 9999).toString().padStart(4, '0')}`;
  m.keyStatus = keyStatus;
  m.rpm = Math.round(meta.rpm * (0.6 + rnd() * 0.8));
  m.p95 = Math.round(meta.p95 * (0.85 + rnd() * 0.4));
  m.errRate = Math.round(meta.err * (0.7 + rnd() * 0.9) * 100) / 100;
  m.concurrency = Math.round(4 + rnd() * 26);
  m.status = status;
  m.statusLabel = STATUS_STYLE[status].label;
  m.statusCn = STATUS_STYLE[status].cn;
  m.updated = `2026-11-30 21:${String(Math.floor(rnd() * 40) + 8).padStart(2, '0')}`;
  m.connected = true;
}

/** 清空为「待接入」状态 */
export function clearMetrics(m) {
  m.quotaMonth = TIERS[m.tier].quota;
  m.usedMonth = 0;
  m.usedRatio = 0;
  m.tokensToday = 0;
  m.hourly = new Array(24).fill(0);
  m.balance = 0;
  m.keyFull = '';
  m.keyMasked = '未配置';
  m.keyStatus = 'none';
  m.rpm = 0;
  m.p95 = 0;
  m.errRate = 0;
  m.concurrency = 0;
  m.status = 'pending';
  m.statusLabel = STATUS_STYLE.pending.label;
  m.statusCn = STATUS_STYLE.pending.cn;
  m.updated = '—';
  m.connected = false;
}
