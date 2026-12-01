/* 模型注册表：生成 36 个模型、绑定机柜排、接入动作与汇总统计 */

import { KEYS, readList, writeJSON } from '../core/store.js';
import { MODELS, PENDING, PROVIDERS, STATUS_STYLE, TIERS } from './catalog.js';
import { clearMetrics, fillMetrics, seedRandom } from './metrics.js';

function loadConnected() {
  return new Set(readList(KEYS.connected));
}

function saveConnected(models) {
  writeJSON(KEYS.connected, models.filter(m => m.connected).map(m => m.id));
}

/** 生成全部模型对象（已接入带运行数据，待接入为空槽） */
export function buildModels() {
  const rnd = seedRandom(20261130);
  const saved = loadConnected();
  const out = [];
  let idx = 0;

  PROVIDERS.forEach(p => {
    ['flagship', 'general', 'lite'].forEach(tier => {
      const [name, , ctx, price] = MODELS[idx++];
      const t = TIERS[tier];

      const m = {
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        type: 'model',
        name,
        provider: p.name,
        vendor: p.vendor,
        tier,
        tierLabel: t.label,
        floor: t.floor,
        wing: p.wing,
        row: p.row,
        ctx,
        price,
        connected: false
      };

      const connected = !PENDING.has(name) || saved.has(m.id);
      if (connected) fillMetrics(m, rnd);
      else clearMetrics(m);

      out.push(m);
    });
  });

  return out;
}

/** 把模型绑定到机柜槽位：一个模型 = 整排机柜 */
export function bindSlots(models, slots) {
  models.forEach(m => {
    const units = slots.filter(s =>
      s.floor === TIERS[m.tier].floor && s.wing === m.wing && s.rowIdx === m.row
    );
    if (!units.length) return;

    m.slot = units[Math.floor(units.length / 2)];

    const xs = units.map(u => u.pos.x);
    const zs = units.map(u => u.pos.z);
    const alongZ = Math.abs(units[0].rot - Math.PI / 2) < .01;
    const len = alongZ
      ? Math.max(...zs) - Math.min(...zs) + 4.2
      : Math.max(...xs) - Math.min(...xs) + 4.2;

    m.rowInfo = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      z: (Math.min(...zs) + Math.max(...zs)) / 2,
      y: units[0].pos.y,
      len,
      rot: units[0].rot,
      count: units.length,
      units: units.map(u => ({ x: u.pos.x, z: u.pos.z, y: u.pos.y, rot: u.rot }))
    };
  });
  return models;
}

/** 接入模型：补齐运行数据并持久化 */
export function activateModel(model, allModels = [model]) {
  if (!model || model.connected) return model;
  fillMetrics(model, seedRandom(Date.now() % 2147483647));
  saveConnected(allModels);
  return model;
}

/** 汇总（仅统计已接入）：Token、额度、余额、风险、24h 曲线 */
export function summarizeModels(models) {
  const live = models.filter(m => m.connected);
  const pending = models.length - live.length;

  const tokensToday = live.reduce((s, m) => s + m.tokensToday, 0);
  const quotaMonth = live.reduce((s, m) => s + m.quotaMonth, 0) || 1;
  const usedMonth = live.reduce((s, m) => s + m.usedMonth, 0);
  const balance = live.reduce((s, m) => s + (Number.isFinite(m.balance) ? m.balance : 0), 0);
  const balanceKnown = live.every(m => Number.isFinite(m.balance));
  const rpm = live.reduce((s, m) => s + m.rpm, 0);
  const activeKeys = live.filter(m => m.keyStatus === 'active').length;

  const hourly = new Array(24).fill(0);
  live.forEach(m => m.hourly.forEach((v, h) => { hourly[h] += v; }));

  const p95 = live.length ? Math.round(live.reduce((s, m) => s + m.p95, 0) / live.length) : 0;
  const err = rpm
    ? Math.round(live.reduce((s, m) => s + m.errRate * m.rpm, 0) / rpm * 100) / 100
    : 0;
  const monthCost = live.reduce((s, m) =>
    s + (Number.isFinite(m.costMonth) ? m.costMonth : (m.usedMonth / 1000) * m.price), 0);
  const todayCost = live.reduce((s, m) =>
    s + (Number.isFinite(m.costToday) ? m.costToday : (m.tokensToday / 1000) * m.price), 0);

  const healthy = live.filter(m => m.status === 'healthy').length;
  const warning = live.filter(m => m.status === 'warning').length;
  const critical = live.filter(m => m.status === 'critical').length;

  return {
    tokensToday, quotaMonth, usedMonth, balance, balanceKnown, rpm, activeKeys,
    providerCount: new Set(live.map(m => m.provider)).size,
    liveCount: live.filter(m => m.live).length,
    hourly, p95, err, monthCost, todayCost, healthy, warning, critical,
    risk: warning + critical,
    quotaRemain: quotaMonth ? 1 - usedMonth / quotaMonth : 0,
    modelCount: models.length,
    connectedCount: live.length,
    pendingCount: pending,
    statusStyle: STATUS_STYLE
  };
}
