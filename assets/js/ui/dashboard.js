/* 总览面板：KPI、供应商列表、风险条目、24h 用量图 */

import { $, el } from '../core/dom.js';
import { fmtTokens } from '../core/format.js';
import { summarizeModels } from '../data/registry.js';
import { drawUsage } from './charts.js';

export function createDashboard({ viewer, onLocate }) {
  const models = () => viewer.modelsLayer.models;

  function refresh() {
    const list = models();
    const sum = summarizeModels(list);
    window.__summary = sum;
    viewer.circuits?.sync(list);
    viewer.flow?.sync(list);
    viewer.coreLayer?.sync(list);
    renderKpis(sum);
    renderProviders(models());
    renderAlerts(models());
    drawUsage(sum.hourly);
    return sum;
  }

  function renderKpis(sum) {
    $('#kpiToken').textContent = fmtTokens(sum.tokensToday);
    $('#kpiQuota').textContent = Math.round(sum.quotaRemain * 100) + '%';
    $('#kpiBalance').textContent = sum.balanceKnown
      ? '¥' + Math.round(sum.balance).toLocaleString('en-US')
      : '—';
    $('#kpiRisk').textContent = sum.risk;
    $('#kpiRiskBox').classList.toggle('is-warn', sum.risk > 0);

    $('#kpiTokenDelta').textContent = sum.connectedCount + ' 个模型';
    $('#kpiQuotaDelta').textContent = '已用 ' + Math.round((1 - sum.quotaRemain) * 100) + '%';
    $('#kpiBalanceDelta').textContent = sum.balanceKnown
      ? `${sum.providerCount} 家`
      : '网关未提供余额';

    $('#sceneConnected').textContent = sum.connectedCount;
    $('#scenePending').textContent = sum.pendingCount;
    $('#bToday').textContent = sum.connectedCount + ' 在线';
    $('#chipConnected').textContent = '已接入 ' + sum.connectedCount;
    $('#chipPending').textContent = '待接入 ' + sum.pendingCount;
    const flowCount = $('#layerFlowCount');
    if (flowCount) flowCount.textContent = sum.connectedCount;
    $('#srcModels').textContent = `gRPC · ${sum.connectedCount} 模型`;
    $('#srcKeys').textContent = `${sum.activeKeys} Key`;

    $('#mRpm').textContent = sum.rpm.toLocaleString('en-US');
    $('#mP95').textContent = sum.p95 + ' ms';
    $('#mErr').textContent = sum.err.toFixed(2) + ' %';
    $('#mKeys').textContent = `${sum.activeKeys} / ${sum.connectedCount}`;
    $('#usageTotal').textContent = fmtTokens(sum.tokensToday) + ' tokens';

    $('#lgHealthy').textContent = sum.healthy;
    $('#lgWarn').textContent = sum.warning;
    $('#lgBad').textContent = sum.critical;
    $('#lgPending').textContent = sum.pendingCount;
  }

  /* 供应商：已接入/总数 + 额度均值，点击定位最需要关注的模型 */
  function renderProviders(list) {
    const groups = {};
    list.forEach(m => (groups[m.provider] = groups[m.provider] || []).push(m));

    const box = $('#providerList');
    box.innerHTML = '';
    $('#bProviders').textContent = Object.keys(groups).length;

    Object.entries(groups).forEach(([provider, arr]) => {
      const live = arr.filter(m => m.connected);
      const worst = live.some(m => m.status === 'critical') ? 'bad'
        : live.some(m => m.status === 'warning') ? 'warn' : '';
      const avg = live.length ? live.reduce((s, m) => s + m.usedRatio, 0) / live.length : 0;

      const li = el('li', 'provider-row', `
        <i class="p-dot${live.length === 0 ? ' is-pending' : worst === 'bad' ? ' is-bad' : worst === 'warn' ? ' is-warn' : ''}"></i>
        <span class="p-name">${provider}</span>
        <em class="p-count">${live.length}/${arr.length}</em>
        <span class="p-quota${live.length === 0 ? ' is-pending' : avg >= .9 ? ' is-bad' : avg >= .75 ? ' is-warn' : ''}">${live.length === 0 ? '待接入' : Math.round(avg * 100) + '%'}</span>`);
      li.title = live.length ? `查看 ${provider} 的模型` : `${provider} 的机柜均待接入`;

      li.addEventListener('click', () => {
        const target = live.find(m => m.status === 'critical') || live[0] || arr[0];
        if (!target?.plate) return;
        onLocate(target, target.connected
          ? `已定位 ${target.provider} · ${target.name}`
          : `${target.provider} 尚未接入模型`);
      });

      box.appendChild(li);
    });
  }

  /* AI 区：可点击的风险条目 */
  function renderAlerts(list) {
    const box = $('#aiAlerts');
    if (!box) return;
    box.innerHTML = '';

    const risky = list
      .filter(m => m.connected && m.status !== 'healthy')
      .sort((a, b) => (b.status === 'critical') - (a.status === 'critical') || b.usedRatio - a.usedRatio)
      .slice(0, 3);

    risky.forEach(m => {
      const bad = m.status === 'critical';
      const issue = m.keyStatus === 'invalid' ? 'Key 失效'
        : m.balance < 20 ? '余额不足'
        : `额度 ${Math.round(m.usedRatio * 100)}%`;
      const row = el('div', 'ai-alert' + (bad ? ' is-bad' : ''),
        `<i></i><span>${m.provider} · ${m.name}</span><b>${issue}</b>`);
      row.addEventListener('click', () => onLocate(m, `已定位 ${m.provider} · ${m.name}`));
      box.appendChild(row);
    });

    box.style.display = risky.length ? '' : 'none';
  }

  return { refresh };
}
