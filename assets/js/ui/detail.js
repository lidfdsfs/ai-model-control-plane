/* 右栏模型详情：空态 / 已接入 / 待接入 / 空间构件 四态渲染 */

import { $ } from '../core/dom.js';
import { fmtMoney, fmtTokens, pct } from '../core/format.js';
import { drawMiniUsage } from './charts.js';
import { statusClass } from './status.js';

export function createDetail() {
  const el = {
    empty: $('#detailEmpty'),
    model: $('#detailModel'),
    pending: $('#detailPending'),
    state: $('#propState'),
    name: $('#propName'),
    code: $('#propCode'),
    pill: $('#propPill'),
    quota: $('.quota'),
    quotaPct: $('#pQuotaPct'),
    quotaBar: $('#pQuotaBar'),
    provider: $('#pProvider'),
    tier: $('#pTier'),
    ctx: $('#pCtx'),
    price: $('#pPrice'),
    today: $('#pToday'),
    balance: $('#pBalance'),
    key: $('#pKey'),
    keyRow: $('.key-row'),
    connect: $('#btnConnect'),
    pdName: $('#pdName'),
    pdCode: $('#pdCode'),
    pdProvider: $('#pdProvider'),
    pdTier: $('#pdTier'),
    pdCtx: $('#pdCtx'),
    pdPrice: $('#pdPrice')
  };

  let selected = null;

  function showCard(which) {
    el.empty.hidden = which !== 'empty';
    el.model.hidden = which !== 'model';
    el.pending.hidden = which !== 'pending';
  }

  function resetSections() {
    el.quota.style.display = '';
    el.keyRow.style.display = '';
  }

  function renderEmpty() {
    selected = null;
    showCard('empty');
    el.state.textContent = '未选中';
  }

  function renderModel(m) {
    selected = m;
    if (!m.connected) return renderPending(m);

    resetSections();
    showCard('model');
    el.state.textContent = '已接入';
    el.name.textContent = `${m.provider} · ${m.name}`;
    el.code.textContent = m.id;
    el.pill.textContent = m.statusLabel;
    el.pill.className = 'pill ' + statusClass(m.status);
    el.provider.textContent = m.provider;
    el.tier.textContent = m.tierLabel;
    el.ctx.textContent = m.ctx;
    el.price.textContent = m.price ? '¥' + m.price.toFixed(4) : '免费';
    el.today.textContent = fmtTokens(m.tokensToday);
    el.balance.textContent = Number.isFinite(m.balance) ? fmtMoney(m.balance) : '—';
    el.key.textContent = m.keyMasked;

    const p = pct(m.usedRatio);
    el.quotaPct.textContent = `${p}%（${(m.usedMonth / 1e6).toFixed(1)}M / ${(m.quotaMonth / 1e6).toFixed(0)}M）`;
    el.quotaBar.style.width = Math.min(100, p) + '%';
    el.quotaBar.parentElement.className = 'pbar' + (p >= 90 ? ' is-bad' : p >= 75 ? ' is-warn' : '');

    $('#pRpm').textContent = m.rpm.toLocaleString('en-US');
    $('#pP95').textContent = m.p95 + ' ms';
    $('#pErr').textContent = m.errRate.toFixed(2) + ' %';
    $('#pConc').textContent = m.concurrency;
    drawMiniUsage(m.hourly);
  }

  function renderPending(m) {
    selected = m;
    resetSections();
    showCard('pending');
    el.state.textContent = '待接入';
    el.pdName.textContent = `${m.provider} · ${m.name}`;
    el.pdCode.textContent = m.id;
    el.pdProvider.textContent = m.provider;
    el.pdTier.textContent = m.tierLabel;
    el.pdCtx.textContent = m.ctx;
    el.pdPrice.textContent = m.price ? '¥' + m.price.toFixed(4) : '免费';
    el.connect.disabled = false;
    el.connect.textContent = '接入模型';
  }

  function renderSpace(meta) {
    selected = null;
    showCard('model');
    el.state.textContent = '空间构件';
    el.name.textContent = meta.name;
    el.code.textContent = meta.code;
    const ok = /健康|在线|运行/.test(meta.status);
    el.pill.textContent = ok ? 'NORMAL' : 'CHECK';
    el.pill.className = 'pill' + (ok ? ' is-ok' : ' is-warn');
    el.provider.textContent = meta.disc;
    el.tier.textContent = meta.floor;
    el.ctx.textContent = meta.area;
    el.price.textContent = '—';
    el.today.textContent = '—';
    el.balance.textContent = '—';
    el.quota.style.display = 'none';
    el.keyRow.style.display = 'none';
  }

  function renderHub(meta) {
    selected = null;
    showCard('model');
    el.state.textContent = '基础设施';
    el.name.textContent = meta.name;
    el.code.textContent = meta.hub === 'storage' ? 'DATA VAULT · STORAGE' : 'GPU CLUSTER · COMPUTE';
    el.pill.textContent = 'LINK';
    el.pill.className = 'pill is-ok';
    el.provider.textContent = meta.subtitle;
    el.tier.textContent = meta.hub === 'storage' ? '网盘 / 对象存储' : '服务器 / GPU';
    el.ctx.textContent = '点击画布中的枢纽打开接入面板';
    el.price.textContent = '—';
    el.today.textContent = '—';
    el.balance.textContent = '—';
    el.quota.style.display = 'none';
    el.keyRow.style.display = 'none';
  }

  return {
    el,
    renderEmpty,
    renderModel,
    renderPending,
    renderSpace,
    renderHub,
    getSelected: () => selected
  };
}
