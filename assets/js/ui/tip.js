/* 悬停信息卡：已接入显示用量/额度/余额/Key，待接入显示规格与接入提示 */

import { $ } from '../core/dom.js';
import { clamp, fmtMoney, fmtTokens } from '../core/format.js';
import { TIP_CLASS } from './status.js';

export function showTip(meta, x, y) {
  const tip = $('#modelTip');
  if (!tip) return;

  if (!meta || meta.type !== 'model') {
    tip.classList.remove('is-on');
    return;
  }

  if (!meta.connected) {
    tip.innerHTML = `
      <div class="tip-head">
        <div>
          <div class="tip-title">${meta.provider} · ${meta.name}</div>
          <div class="tip-sub">${meta.id.toUpperCase()} · ${meta.tierLabel}</div>
        </div>
        <span class="tip-pill is-pending">待接入</span>
      </div>
      <div class="tip-grid">
        <div class="tip-cell"><span>上下文</span><b>${meta.ctx}</b></div>
        <div class="tip-cell"><span>参考单价</span><b>${meta.price ? '¥' + meta.price.toFixed(4) : '免费'}</b></div>
      </div>
      <div class="tip-foot"><span>尚未绑定网关与密钥</span><i>点击接入</i></div>`;
  } else {
    const pct = Math.round(meta.usedRatio * 100);
    const cls = TIP_CLASS[meta.status] || '';
    tip.innerHTML = `
      <div class="tip-head">
        <div>
          <div class="tip-title">${meta.provider} · ${meta.name}</div>
          <div class="tip-sub">${meta.id.toUpperCase()} · ${meta.tierLabel} · ${meta.ctx}</div>
        </div>
        <span class="tip-pill ${cls}">${meta.statusLabel}</span>
      </div>
      <div class="tip-grid">
        <div class="tip-cell"><span>今日 Token</span><b>${fmtTokens(meta.tokensToday)}</b></div>
        <div class="tip-cell"><span>额度占用</span><b class="${pct >= 90 ? 'is-bad' : pct >= 75 ? 'is-warn' : ''}">${pct}%</b></div>
        <div class="tip-cell"><span>账户余额</span><b>${Number.isFinite(meta.balance) ? fmtMoney(meta.balance) : '—'}</b></div>
        <div class="tip-cell"><span>单价 / 1K</span><b>${meta.price ? '¥' + meta.price.toFixed(4) : '免费'}</b></div>
      </div>
      <div class="tip-foot"><span>P95 ${meta.p95} ms · ${meta.rpm} RPM</span><i>${meta.keyMasked}</i></div>`;
  }

  const rect = $('#viewport').getBoundingClientRect();
  const w = tip.offsetWidth || 260;
  const h = tip.offsetHeight || 120;
  const left = clamp(x - rect.left + 16, 12, Math.max(12, rect.width - w - 12));
  const top = clamp(y - rect.top + 16, 12, Math.max(12, rect.height - h - 12));
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
  tip.classList.add('is-on');
}

export function hideTip() {
  $('#modelTip')?.classList.remove('is-on');
}
