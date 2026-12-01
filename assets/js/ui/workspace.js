/* 顶部导航：模型目录 / 用量 / 密钥 / 账单 / 基础设施五个工作区
   - 模型相关数据来自 viewer.modelsLayer.models
   - 基础设施数据来自 /api/infra
   - 页面只做展示与定位，不修改模型状态
   - 接入真实网关后，替换 models 数据源即可复用
*/

import { $, $$, el, toast } from '../core/dom.js';
import { fmtMoney, fmtTokens, pct } from '../core/format.js';
import { summarizeModels } from '../data/registry.js';

const TABS = {
  models: {
    kicker: 'MODEL REGISTRY',
    title: '模型目录',
    sub: '全部模型、接入状态与运行水位',
    chip: s => `LIVE · ${s.connectedCount} 模型`
  },
  usage: {
    kicker: 'TOKEN ANALYTICS',
    title: '用量分析',
    sub: '今日 Token、月度额度与网关性能',
    chip: s => `TOKEN · ${fmtTokens(s.tokensToday)}`
  },
  keys: {
    kicker: 'KEY VAULT',
    title: '密钥库',
    sub: 'API Key 状态、轮换与风险',
    chip: s => `KEY · ${s.activeKeys}/${s.connectedCount}`
  },
  billing: {
    kicker: 'COST & BILLING',
    title: '费用账单',
    sub: '按 Token 单价估算的本月成本',
    chip: s => `COST · ${fmtMoney(s.monthCost)}`
  },
  infra: {
    kicker: 'DATA VAULT · GPU CLUSTER',
    title: '基础设施',
    sub: '数据中心接网盘，算力中心接服务器与 GPU',
    chip: () => 'LINK · 基础设施'
  }
};

const STATUS_CN = { healthy: '正常', warning: '预警', critical: '异常', pending: '待接入' };
const KEY_CN = { active: '有效', rotating: '轮换中', invalid: '失效', none: '未配置' };
const KEY_CLASS = { active: 'is-ok', rotating: 'is-warn', invalid: 'is-bad', none: 'is-muted' };

const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => '¥' + Math.round(n || 0).toLocaleString('en-US');

export function createWorkspaceNav({ viewer, toastFn = toast }) {
  const root = $('#workspace');
  const body = $('#workspaceBody');
  const titleEl = $('#workspaceTitle');
  const kickerEl = $('#workspaceKicker');
  const subEl = $('#workspaceSub');
  const chipEl = $('#workspaceChip');
  const navBtns = $$('.nav-item');
  if (!root || !body) return { open() {}, close() {} };

  let active = 'overview';
  let modelFilter = 'all';
  let modelQuery = '';
  let keyFilter = 'all';
  let infraFocus = null;
  const models = () => viewer.modelsLayer?.models || [];

  function setActive(tab) {
    active = tab;
    navBtns.forEach(btn => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function close(silent = false) {
    root.classList.remove('is-open');
    root.setAttribute('aria-hidden', 'true');
    setActive('overview');
    if (!silent) toastFn('已返回 3D 驾驶舱');
  }

  function open(tab, opts = {}) {
    if (!TABS[tab]) return;
    const list = models();
    if (!list.length) {
      toastFn('场景尚未就绪，请稍后再试');
      return;
    }
    infraFocus = opts.focus || null;
    setActive(tab);
    root.classList.add('is-open');
    root.setAttribute('aria-hidden', 'false');
    render(tab);
  }

  function render(tab) {
    const list = models();
    const sum = summarizeModels(list);
    const meta = TABS[tab];
    titleEl.textContent = meta.title;
    kickerEl.textContent = meta.kicker;
    subEl.textContent = meta.sub;
    chipEl.textContent = meta.chip(sum);

    if (tab === 'models') renderModels(list, sum);
    else if (tab === 'usage') renderUsage(list, sum);
    else if (tab === 'keys') renderKeys(list, sum);
    else if (tab === 'infra') renderInfra();
    else renderBilling(list, sum);
    body.scrollTop = 0;
  }

  /* ---------------- 模型目录 ---------------- */
  function renderModels(list, sum) {
    const filters = [
      ['all', '全部', list.length],
      ['live', '已接入', sum.connectedCount],
      ['pending', '待接入', sum.pendingCount],
      ['risk', '需处理', sum.risk]
    ];

    body.innerHTML = `
      <div class="ws-kpis four">
        ${kpi('模型货架', list.length, '12 家供应商')}
        ${kpi('已接入', sum.connectedCount, '运行中', 'accent')}
        ${kpi('待接入', sum.pendingCount, '空槽位')}
        ${kpi('需处理', sum.risk, '额度 / 余额 / Key', sum.risk ? 'bad' : '')}
      </div>
      <div class="ws-toolbar">
        <div class="ws-filters">
          ${filters.map(([id, label, n]) => `<button class="ws-filter${modelFilter === id ? ' is-on' : ''}" type="button" data-model-filter="${id}">${label}<em>${n}</em></button>`).join('')}
        </div>
        <label class="ws-search">
          <svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.2" stroke="currentColor" stroke-width="1.4"/><path d="m15.6 15.6 4 4" stroke="currentColor" stroke-width="1.4"/></svg>
          <input id="wsModelSearch" type="search" placeholder="搜索模型 / 供应商 / 层级" value="${esc(modelQuery)}" autocomplete="off">
        </label>
      </div>
      <div class="ws-table ws-model-table">
        <div class="ws-thead">
          <span>模型 / 供应商</span><span>层级</span><span>今日 Token</span><span>额度水位</span><span>余额</span><span>状态</span>
        </div>
        <div id="wsModelRows"></div>
      </div>`;

    const rows = $('#wsModelRows');
    const draw = () => {
      const q = modelQuery.trim().toLowerCase();
      let arr = list.filter(m => {
        if (modelFilter === 'live' && !m.connected) return false;
        if (modelFilter === 'pending' && m.connected) return false;
        if (modelFilter === 'risk' && !(m.connected && m.status !== 'healthy')) return false;
        if (!q) return true;
        return [m.name, m.provider, m.tierLabel, m.id].some(v => String(v).toLowerCase().includes(q));
      });
      arr = arr.slice().sort((a, b) => {
        if (a.connected !== b.connected) return a.connected ? -1 : 1;
        return (b.tokensToday || 0) - (a.tokensToday || 0);
      });

      if (!arr.length) {
        rows.innerHTML = `<div class="ws-empty">没有匹配的模型。换一个筛选条件或关键词。</div>`;
        return;
      }

      rows.innerHTML = arr.map(m => {
        const status = m.connected ? m.status : 'pending';
        const ratio = m.connected ? Math.min(1, m.usedRatio || 0) : 0;
        return `
          <button class="ws-row ws-model-row" type="button" data-model-id="${esc(m.id)}" title="定位到 3D 货架">
            <span class="ws-model-name">
              <i class="ws-dot ${status}"></i>
              <b>${esc(m.name)}</b>
              <em>${esc(m.provider)} · ${esc(m.tierLabel)}</em>
            </span>
            <span class="ws-mono">${esc(m.tierLabel)}</span>
            <span class="ws-mono">${m.connected ? fmtTokens(m.tokensToday) : '—'}</span>
            <span class="ws-quota">
              <i><span style="width:${Math.round(ratio * 100)}%"></span></i>
              <em>${m.connected ? pct(ratio) + '%' : '待接入'}</em>
            </span>
            <span class="ws-mono">${m.connected ? (Number.isFinite(m.balance) ? money(m.balance) : '—') : '—'}</span>
            <span class="ws-state ${status}">${STATUS_CN[status]}</span>
          </button>`;
      }).join('');
    };

    $$('[data-model-filter]').forEach(btn => btn.addEventListener('click', () => {
      modelFilter = btn.dataset.modelFilter;
      $$('[data-model-filter]').forEach(b => b.classList.toggle('is-on', b === btn));
      draw();
    }));

    const search = $('#wsModelSearch');
    search?.addEventListener('input', () => { modelQuery = search.value; draw(); });

    rows.addEventListener('click', e => {
      const row = e.target.closest('[data-model-id]');
      if (!row) return;
      const m = list.find(x => x.id === row.dataset.modelId);
      if (!m?.plate) return;
      close(true);
      viewer.select(m.plate);
      viewer.focusSelected();
      toastFn(m.connected
        ? `已定位 ${m.provider} · ${m.name}`
        : `${m.provider} · ${m.name} 尚未接入`);
    });

    draw();
  }

  /* ---------------- 用量分析 ---------------- */
  function renderUsage(list, sum) {
    const live = list.filter(m => m.connected);
    const top = live.slice().sort((a, b) => b.tokensToday - a.tokensToday).slice(0, 8);
    const maxHour = Math.max(1, ...sum.hourly);
    const maxTop = Math.max(1, ...top.map(m => m.tokensToday));

    body.innerHTML = `
      <div class="ws-kpis four">
        ${kpi('今日 Token', fmtTokens(sum.tokensToday), sum.connectedCount + ' 个模型在线', 'accent')}
        ${kpi('本月已用', fmtTokens(sum.usedMonth), '额度 ' + fmtTokens(sum.quotaMonth))}
        ${kpi('额度水位', pct(1 - sum.quotaRemain) + '%', '剩余 ' + pct(sum.quotaRemain) + '%', pct(1 - sum.quotaRemain) > 75 ? 'warn' : '')}
        ${kpi('实时请求', sum.rpm.toLocaleString('en-US') + ' rpm', `P95 ${sum.p95} ms`)}
      </div>

      <section class="ws-section">
        <div class="ws-section-head"><b>24 小时 Token 分布</b><em>全部已接入模型 · 23:00 截止</em></div>
        <div class="ws-chart">
          <div class="ws-bars">
            ${sum.hourly.map((v, h) => `
              <div class="ws-bar" title="${String(h).padStart(2, '0')}:00 · ${fmtTokens(v)} tokens">
                <span style="height:${Math.max(2, v / maxHour * 100)}%"></span>
              </div>`).join('')}
          </div>
          <div class="ws-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
        </div>
      </section>

      <div class="ws-two-col">
        <section class="ws-section">
          <div class="ws-section-head"><b>Token 消耗 TOP 8</b><em>按今日用量</em></div>
          <div class="ws-rank">
            ${top.map((m, i) => `
              <div class="ws-rank-row">
                <span class="ws-rank-no">${String(i + 1).padStart(2, '0')}</span>
                <span class="ws-rank-name"><b>${esc(m.name)}</b><em>${esc(m.provider)}</em></span>
                <span class="ws-rank-bar"><i style="width:${Math.max(4, m.tokensToday / maxTop * 100)}%"></i></span>
                <span class="ws-mono">${fmtTokens(m.tokensToday)}</span>
              </div>`).join('')}
          </div>
        </section>

        <section class="ws-section">
          <div class="ws-section-head"><b>供应商负载</b><em>额度使用率</em></div>
          <div class="ws-provider-list">
            ${providerRows(live)}
          </div>
        </section>
      </div>

      <div class="ws-note">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 3v18M3 12h18" stroke="currentColor" stroke-width="1.2" opacity=".35"/><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.2"/></svg>
        数据来自当前模型清单的演示指标；接入真实计费 / 网关后，此页自动读取真实 Token、RPM 与延迟。
      </div>`;
  }

  function providerRows(live) {
    const groups = {};
    live.forEach(m => (groups[m.provider] = groups[m.provider] || []).push(m));
    const rows = Object.entries(groups).map(([provider, arr]) => {
      const ratio = arr.reduce((s, m) => s + (m.usedRatio || 0), 0) / arr.length;
      return { provider, count: arr.length, ratio, tokens: arr.reduce((s, m) => s + m.tokensToday, 0) };
    }).sort((a, b) => b.ratio - a.ratio);

    return rows.map(r => `
      <div class="ws-provider-row">
        <span class="ws-provider-name"><b>${esc(r.provider)}</b><em>${r.count} 模型 · ${fmtTokens(r.tokens)}</em></span>
        <span class="ws-provider-meter"><i><span class="${r.ratio >= .9 ? 'is-bad' : r.ratio >= .75 ? 'is-warn' : ''}" style="width:${Math.min(100, Math.round(r.ratio * 100))}%"></span></i></span>
        <b class="ws-mono">${pct(r.ratio)}%</b>
      </div>`).join('');
  }

  /* ---------------- 密钥库 ---------------- */
  function renderKeys(list, sum) {
    const live = list.filter(m => m.connected);
    const invalid = live.filter(m => m.keyStatus === 'invalid').length;
    const rotating = live.filter(m => m.keyStatus === 'rotating').length;
    const filters = [
      ['all', '全部', live.length],
      ['active', '有效', sum.activeKeys],
      ['attention', '需处理', invalid + rotating],
      ['pending', '待接入', sum.pendingCount]
    ];
    const arrKeys = keyFilter === 'pending'
      ? list.filter(m => !m.connected)
      : live.filter(m => keyFilter === 'all'
        || (keyFilter === 'active' && m.keyStatus === 'active')
        || (keyFilter === 'attention' && m.keyStatus !== 'active'));

    body.innerHTML = `
      <div class="ws-kpis four">
        ${kpi('有效 Key', sum.activeKeys, '可正常调用', 'accent')}
        ${kpi('轮换中', rotating, '等待新 Key 生效', rotating ? 'warn' : '')}
        ${kpi('失效', invalid, '需要立即处理', invalid ? 'bad' : '')}
        ${kpi('未配置', sum.pendingCount, '模型尚未接入')}
      </div>

      <div class="ws-toolbar">
        <div class="ws-filters">
          ${filters.map(([id, label, n]) => `<button class="ws-filter${keyFilter === id ? ' is-on' : ''}" type="button" data-key-filter="${id}">${label}<em>${n}</em></button>`).join('')}
        </div>
        <span class="ws-toolbar-note">Key 已脱敏展示 · 复制 / 轮换请进入右侧模型详情</span>
      </div>

      <div class="ws-key-grid" id="wsKeyGrid">
        ${arrKeys.map(m => keyCard(m)).join('') || `<div class="ws-empty">当前筛选下没有 Key。</div>`}
      </div>

      <div class="ws-note">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 3v18M3 12h18" stroke="currentColor" stroke-width="1.2" opacity=".35"/><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.2"/></svg>
        这是密钥状态总览，不在此页执行轮换；点任意卡片可定位到对应模型，在右栏完成复制或轮换。
      </div>`;

    $$('[data-key-filter]').forEach(btn => btn.addEventListener('click', () => {
      keyFilter = btn.dataset.keyFilter;
      renderKeys(list, sum);
    }));

    $('#wsKeyGrid').addEventListener('click', e => {
      const card = e.target.closest('[data-key-model]');
      if (!card) return;
      const m = list.find(x => x.id === card.dataset.keyModel);
      if (!m?.plate) return;
      close(true);
      viewer.select(m.plate);
      viewer.focusSelected();
      toastFn(`已定位 ${m.provider} · ${m.name}`);
    });
  }

  function keyCard(m) {
    const status = m.connected ? (m.keyStatus || 'none') : 'none';
    return `
      <button class="ws-key-card" type="button" data-key-model="${esc(m.id)}">
        <div class="ws-key-top">
          <span class="ws-key-provider">${esc(m.provider)}</span>
          <i class="ws-key-state ${KEY_CLASS[status] || 'is-muted'}">${KEY_CN[status] || '未配置'}</i>
        </div>
        <b class="ws-key-name">${esc(m.name)}</b>
        <code class="ws-key-code">${esc(m.connected ? m.keyMasked : '尚未生成 Key')}</code>
        <div class="ws-key-foot">
          <span>额度 ${m.connected ? pct(m.usedRatio) : 0}%</span>
          <span>更新 ${esc(m.updated || '—')}</span>
        </div>
      </button>`;
  }

  /* ---------------- 费用账单 ---------------- */
  function renderBilling(list, sum) {
    const live = list.filter(m => m.connected);
    const costOf = m => (m.usedMonth / 1000) * m.price;
    const topModels = live.slice().sort((a, b) => costOf(b) - costOf(a)).slice(0, 8);
    const maxCost = Math.max(1, ...topModels.map(costOf));
    const avgDaily = sum.monthCost / 30;
    const runway = avgDaily > 0 ? Math.floor(sum.balance / avgDaily) : 999;
    const groups = {};
    live.forEach(m => {
      const g = groups[m.provider] = groups[m.provider] || { provider: m.provider, cost: 0, tokens: 0, count: 0 };
      g.cost += costOf(m);
      g.tokens += m.usedMonth;
      g.count++;
    });
    const providers = Object.values(groups).sort((a, b) => b.cost - a.cost);

    body.innerHTML = `
      <div class="ws-kpis four">
        ${kpi('本月成本', fmtMoney(sum.monthCost), '按已用 Token 估算', 'accent')}
        ${kpi('今日成本', fmtMoney(sum.todayCost), '当前单价')}
        ${kpi('账户余额', money(sum.balance), '12 家供应商合计')}
        ${kpi('预计可用', runway > 365 ? '365+' : runway + ' 天', '按本月日均消耗', runway < 30 ? 'warn' : '')}
      </div>

      <section class="ws-section">
        <div class="ws-section-head"><b>供应商费用</b><em>本月累计 · 从高到低</em></div>
        <div class="ws-bill-table">
          <div class="ws-bill-head"><span>供应商</span><span>模型</span><span>已用 Token</span><span>本月成本</span><span>占比</span></div>
          ${providers.map(p => `
            <div class="ws-bill-row">
              <span class="ws-bill-provider"><i></i>${esc(p.provider)}</span>
              <span class="ws-mono">${p.count}</span>
              <span class="ws-mono">${fmtTokens(p.tokens)}</span>
              <span class="ws-mono">${fmtMoney(p.cost)}</span>
              <span class="ws-bill-share"><i><span style="width:${Math.round(p.cost / Math.max(1, sum.monthCost) * 100)}%"></span></i><em>${Math.round(p.cost / Math.max(1, sum.monthCost) * 100)}%</em></span>
            </div>`).join('')}
        </div>
      </section>

      <div class="ws-two-col">
        <section class="ws-section">
          <div class="ws-section-head"><b>成本 TOP 8</b><em>按本月估算</em></div>
          <div class="ws-rank">
            ${topModels.map((m, i) => `
              <div class="ws-rank-row">
                <span class="ws-rank-no">${String(i + 1).padStart(2, '0')}</span>
                <span class="ws-rank-name"><b>${esc(m.name)}</b><em>${esc(m.provider)}</em></span>
                <span class="ws-rank-bar"><i style="width:${Math.max(4, costOf(m) / maxCost * 100)}%"></i></span>
                <span class="ws-mono">${fmtMoney(costOf(m))}</span>
              </div>`).join('')}
          </div>
        </section>

        <section class="ws-section">
          <div class="ws-section-head"><b>计费口径</b><em>BILLING RULES</em></div>
          <div class="ws-billing-note">
            <div><b>Token × 单价</b><span>按模型目录中的每千 Token 单价估算</span></div>
            <div><b>额度与余额</b><span>额度来自供应商月度配额，余额为账户可用余额</span></div>
            <div><b>账单边界</b><span>当前为前端估算，不包含折扣、税费与阶梯计价</span></div>
          </div>
        </section>
      </div>`;
  }

  /* ---------------- 基础设施 ---------------- */
  const INFRA_STATUS = {
    ok: ['已联通', 'is-ok'],
    unconfigured: ['未接入', 'is-muted'],
    error: ['异常', 'is-bad'],
    partial: ['部分可用', 'is-warn']
  };

  function bytes(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(2) + ' TB';
    if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + ' GB';
    if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(0) + ' MB';
    return n.toLocaleString('en-US') + ' B';
  }

  function gpuStorage(mib) {
    const n = Number(mib);
    if (!Number.isFinite(n)) return '—';
    return (n / 1024).toFixed(1) + ' GB';
  }

  function uptimeText(seconds) {
    const s = Number(seconds);
    if (!Number.isFinite(s)) return '—';
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    return d ? `${d} 天 ${h} 小时` : `${h} 小时`;
  }

  function infraBadge(status) {
    const [label, cls] = INFRA_STATUS[status] || INFRA_STATUS.unconfigured;
    return `<i class="ws-key-state ${cls}">${label}</i>`;
  }

  function metric(label, value, foot = '') {
    return `<div class="infra-metric"><span>${label}</span><b>${value}</b>${foot ? `<em>${foot}</em>` : ''}</div>`;
  }

  function infraHTML(data) {
    const st = data.storage || {};
    const cp = data.compute || {};
    const stRatio = Number.isFinite(st.usedRatio) ? st.usedRatio : null;
    const gpus = Array.isArray(cp.gpus) ? cp.gpus : [];
    const util = Number.isFinite(cp.gpuUtilAvg) ? Math.round(cp.gpuUtilAvg) : null;
    const storageValue = st.totalBytes ? bytes(st.usedBytes) : (st.usedBytes ? bytes(st.usedBytes) : '—');
    const storageFoot = st.totalBytes
      ? `容量 ${bytes(st.totalBytes)} · 剩余 ${bytes(st.freeBytes)}`
      : st.fileCount != null ? `${st.fileCount} 个文件` : '等待配置';

    return `
      <div class="ws-kpis four">
        ${kpi('存储节点', storageValue, storageFoot, st.status === 'ok' ? 'accent' : '')}
        ${kpi('可见文件', st.fileCount != null ? st.fileCount.toLocaleString('en-US') : '—', st.provider || '未接入')}
        ${kpi('GPU 节点', cp.gpuCount != null ? cp.gpuCount : '—', cp.host || cp.endpoint || '未接入', cp.gpuCount ? 'accent' : '')}
        ${kpi('GPU 平均利用率', util != null ? util + '%' : '—', cp.gpuMemoryUsedMiB ? `${gpuStorage(cp.gpuMemoryUsedMiB)} / ${gpuStorage(cp.gpuMemoryTotalMiB)}` : '等待服务器上报')}
      </div>

      <div class="infra-grid">
        <section class="infra-card" id="infra-storage">
          <div class="infra-card-head">
            <div>
              <span class="infra-kicker">DATA CENTER · STORAGE</span>
              <h3>数据中心</h3>
              <p>网盘 / 对象存储 / 本地挂载</p>
            </div>
            ${infraBadge(st.status)}
          </div>
          <div class="infra-body">
            ${storageBody(st, stRatio)}
          </div>
        </section>

        <section class="infra-card" id="infra-compute">
          <div class="infra-card-head">
            <div>
              <span class="infra-kicker">COMPUTE CENTER · GPU</span>
              <h3>算力中心</h3>
              <p>SSH 服务器 / GPU Agent</p>
            </div>
            ${infraBadge(cp.status)}
          </div>
          <div class="infra-body">
            ${computeBody(cp, gpus)}
          </div>
        </section>
      </div>

      <div class="ws-toolbar infra-toolbar">
        <span class="ws-toolbar-note">数据来自 <code>/api/infra</code> · 每 90 秒缓存 · 只读</span>
        <button class="ws-filter" type="button" id="infraRefresh">刷新</button>
      </div>`;
  }

  function storageBody(st, ratio) {
    if (st.status === 'unconfigured') {
      return `<div class="infra-empty">
        <b>尚未接入数据源</b>
        <p>本地目录用 STORAGE_MODE=local；网盘用 WebDAV 接入，AList / Nextcloud 等支持 WebDAV 的服务都可以；阿里云盘可经 AList 或挂载成本地盘。</p>
        <code>STORAGE_MODE=local<br>STORAGE_LOCAL_PATH=D:\\CloudDrive<br><br># 或 WebDAV<br>STORAGE_MODE=webdav<br>STORAGE_WEBDAV_URL=https://your-webdav/<br>STORAGE_WEBDAV_USER=...<br>STORAGE_WEBDAV_PASS=...</code>
      </div>`;
    }
    if (st.status === 'error') {
      return `<div class="infra-empty is-bad">
        <b>连接失败</b><p>${esc(st.error || '未知错误')}</p>
        <p>检查地址、账号密码、WebDAV 权限，或本地目录是否存在。</p>
      </div>`;
    }
    return `
      <div class="infra-endpoint"><span>ENDPOINT</span><code>${esc(st.endpoint || '—')}</code></div>
      <div class="infra-metric-row">
        ${metric('已用', bytes(st.usedBytes), st.totalBytes ? '总容量 ' + bytes(st.totalBytes) : 'WebDAV 可见文件')}
        ${metric('剩余', st.freeBytes != null ? bytes(st.freeBytes) : '—', st.totalBytes ? '可用空间' : '配额由网盘控制')}
        ${metric('文件', st.fileCount != null ? st.fileCount.toLocaleString('en-US') : '—', '当前目录')}
      </div>
      ${ratio != null ? `<div class="infra-bar"><i><span style="width:${Math.round(ratio * 100)}%"></span></i><em>${Math.round(ratio * 100)}%</em></div>` : ''}
      ${(st.items || []).length ? `<div class="infra-files">
        ${st.items.slice(0, 8).map(item => `
          <div class="infra-file">
            <span class="infra-file-icon">${item.dir ? 'DIR' : 'FILE'}</span>
            <b>${esc(item.name)}</b>
            <em>${item.dir ? '目录' : bytes(item.size)}</em>
          </div>`).join('')}
      </div>` : ''}
      <p class="infra-hint">${esc((st.notes || []).join(' · '))}</p>`;
  }

  function computeBody(cp, gpus) {
    if (cp.status === 'unconfigured') {
      return `<div class="infra-empty">
        <b>尚未接入算力节点</b>
        <p>有 Linux 服务器可直接用 SSH；Windows 服务器或无 SSH 权限时，在 GPU 服务器运行采集 Agent。</p>
        <code>COMPUTE_MODE=ssh<br>COMPUTE_SSH_HOST=10.0.0.12<br>COMPUTE_SSH_USER=root<br>COMPUTE_SSH_KEY=...<br><br># 或<br>COMPUTE_MODE=agent<br>COMPUTE_AGENT_URL=http://10.0.0.12:9101/metrics</code>
      </div>`;
    }
    if (cp.status === 'error') {
      return `<div class="infra-empty is-bad">
        <b>连接失败</b><p>${esc(cp.error || '未知错误')}</p>
        <p>检查 SSH Key、端口、防火墙，或 Agent 是否启动。</p>
      </div>`;
    }
    return `
      <div class="infra-endpoint"><span>ENDPOINT</span><code>${esc(cp.endpoint || cp.host || '—')}</code></div>
      <div class="infra-metric-row">
        ${metric('CPU', cp.cpu?.cores != null ? cp.cpu.cores + ' 核' : '—', esc(cp.cpu?.model || '—'))}
        ${metric('内存', cp.memory?.totalBytes ? bytes(cp.memory.usedBytes) : '—', cp.memory?.totalBytes ? '总 ' + bytes(cp.memory.totalBytes) : '—')}
        ${metric('磁盘', cp.disk?.totalBytes ? bytes(cp.disk.usedBytes) : '—', cp.disk?.totalBytes ? '总 ' + bytes(cp.disk.totalBytes) : '—')}
      </div>
      ${cp.uptime ? `<p class="infra-hint">运行 ${esc(uptimeText(cp.uptime))}</p>` : ''}
      ${gpus.length ? `<div class="infra-gpu-grid">
        ${gpus.map(g => {
          const u = Number.isFinite(Number(g.utilization)) ? Math.round(Number(g.utilization)) : 0;
          return `<div class="infra-gpu">
            <div class="infra-gpu-head"><span>GPU ${esc(g.index)}</span><b>${esc(g.name)}</b></div>
            <div class="infra-bar"><i><span class="${u >= 85 ? 'is-bad' : u >= 60 ? 'is-warn' : ''}" style="width:${Math.max(2, u)}%"></span></i><em>${u}%</em></div>
            <div class="infra-gpu-metrics">
              <span>显存 ${gpuStorage(g.memoryUsedMiB)} / ${gpuStorage(g.memoryTotalMiB)}</span>
              <span>${g.temperature != null ? g.temperature + '°C' : '—'}</span>
              <span>${g.powerW != null ? g.powerW + ' W' : '—'}</span>
            </div>
          </div>`;
        }).join('')}
      </div>` : `<div class="infra-empty"><b>没有 GPU 上报</b><p>SSH/Agent 已连通，但 nvidia-smi 没有返回设备。</p></div>`}
      <p class="infra-hint">${esc((cp.notes || []).join(' · '))}</p>`;
  }

  async function renderInfra(force = false) {
    body.innerHTML = `<div class="infra-loading"><i></i><span>读取数据中心与算力中心…</span></div>`;
    try {
      const res = await fetch('/api/infra' + (force ? '?refresh=1' : ''), { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '基础设施接口失败');
      body.innerHTML = infraHTML(data);
      $('#infraRefresh')?.addEventListener('click', () => renderInfra(true));
      if (infraFocus) {
        const target = $('#infra-' + infraFocus);
        if (target) {
          target.classList.add('is-focus');
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        infraFocus = null;
      }
    } catch (err) {
      body.innerHTML = `<div class="infra-empty is-bad">
        <b>基础设施接口不可用</b><p>${esc(err.message)}</p>
        <p>确认 <code>node server.js</code> 已重启，并检查 <code>.env</code> 中的 STORAGE_* / COMPUTE_*。</p>
      </div>`;
    }
  }

  function kpi(label, value, foot, tone = '') {
    return `
      <div class="ws-kpi${tone ? ' is-' + tone : ''}">
        <span>${label}</span>
        <b>${value}</b>
        <em>${foot}</em>
      </div>`;
  }

  navBtns.forEach(btn => btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    if (tab === 'overview') {
      close();
      viewer.setPreset('persp');
      return;
    }
    open(tab);
  }));

  $('#workspaceClose')?.addEventListener('click', () => close());
  root.querySelector('[data-workspace-close]')?.addEventListener('click', () => close());
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && root.classList.contains('is-open')) close();
  });

  return { open, close, render: () => root.classList.contains('is-open') && render(active) };
}
