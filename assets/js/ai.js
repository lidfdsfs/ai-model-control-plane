/* ============================================================
   运维助手：基于模型清单的用量 / 额度 / 密钥问答（前端演示实现）
   ============================================================ */

import { summarizeModels } from './data/registry.js';

const AVATAR_SVG = `
  <span class="m-av">
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M12 3.2 20 8v8l-8 4.8L4 16V8l8-4.8Z" stroke="currentColor" stroke-width="1.3"/>
      <path d="m4 8 8 4.6L20 8M12 12.6v8.2" stroke="currentColor" stroke-width="1.3" opacity=".5"/>
    </svg>
  </span>`;

const fmtTokens = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : (n / 1e3).toFixed(1) + 'K';
const fmtMoney = n => '¥' + n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export class AIAssistant {
  constructor({ logEl, inputEl, sendEl, suggestEl, viewer, onAction }) {
    this.log = logEl;
    this.input = inputEl;
    this.sendBtn = sendEl;
    this.suggest = suggestEl;
    this.viewer = viewer;
    this.onAction = onAction || (() => {});
    this.busy = false;

    this.sendBtn.addEventListener('click', () => this.send());
    this.input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        this.send();
      }
    });
    this.suggest.querySelectorAll('.s-chip').forEach(btn => {
      btn.addEventListener('click', () => this.send(btn.textContent.trim()));
    });

    this.greet();
  }

  get models() {
    return this.viewer.modelsLayer.models;
  }

  get sum() {
    return summarizeModels(this.models);
  }

  /* ---------- 渲染 ---------- */
  _time() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  _push(role, text) {
    const wrap = document.createElement('div');
    wrap.className = `msg msg-${role}`;
    if (role === 'ai') wrap.innerHTML = AVATAR_SVG;

    const b = document.createElement('div');
    b.className = 'bubble';
    b.textContent = text;
    if (role === 'ai') b.classList.add('is-typing');

    const meta = document.createElement('div');
    meta.className = 'm-time';
    meta.textContent = this._time();

    const body = document.createElement('div');
    body.style.minWidth = '0';
    body.appendChild(b);
    if (role === 'ai') body.appendChild(meta);

    wrap.appendChild(body);
    this.log.appendChild(wrap);
    this.log.scrollTop = this.log.scrollHeight;
    return b;
  }

  _greetText() {
    const s = this.sum;
    const risk = this.models.filter(m => m.connected && m.status !== 'healthy');
    return `已接入 ${s.connectedCount} 个模型 · ${s.pendingCount} 个货架待接入。` +
      `今日 Token ${fmtTokens(s.tokensToday)}，额度余量 ${Math.round(s.quotaRemain * 100)}%，` +
      `${risk.length} 个模型需要处理。`;
  }

  greet() {
    this.greetEl = this._push('ai', this._greetText());
    this.greetEl.classList.remove('is-typing');
  }

  /* 真实数据覆盖后刷新首条欢迎语，不追加新气泡 */
  refreshGreeting() {
    if (!this.greetEl) return;
    this.greetEl.textContent = this._greetText();
    const time = this.greetEl.parentElement?.querySelector('.m-time');
    if (time) time.textContent = this._time();
  }

  send(text) {
    if (this.busy) return;
    const q = (text ?? this.input.value).trim();
    if (!q) return;

    this.input.value = '';
    this._push('user', q);
    this.busy = true;
    this._stream(this._answer(q));
  }

  _stream(text) {
    const bubble = this._push('ai', '');
    let i = 0;
    const step = () => {
      i += 3;
      bubble.textContent = text.slice(0, i);
      this.log.scrollTop = this.log.scrollHeight;
      if (i < text.length) setTimeout(step, 18);
      else {
        bubble.classList.remove('is-typing');
        this.busy = false;
      }
    };
    setTimeout(step, 160);
  }

  /* ---------- 回答 ---------- */
  _answer(q) {
    const models = this.models;
    const s = this.sum;
    const sel = this.viewer.selected?.userData?.meta;
    const selIsModel = sel && sel.type === 'model';

    if (/待接入|未接入|空货架|接入/.test(q)) {
      const wait = models.filter(m => !m.connected);
      if (!wait.length) return '所有 36 个货架都已接入模型，暂无待接入项。';
      return `当前 ${wait.length} 个货架待接入：\n` +
        wait.map(m => `· ${m.provider} · ${m.name}（${m.tierLabel} · ${m.ctx}）`).join('\n') +
        `\n\n在视口点选任意待接入货架，右侧面板会给出「接入模型」入口；接入后才会产生 Token、额度与 Key 数据。`;
    }

    if (/额度|预警|告急|快用完|余量/.test(q)) {
      const risky = models.filter(m => m.connected).sort((a, b) => b.usedRatio - a.usedRatio).slice(0, 4);
      return '额度压力最大的 4 个模型：\n' +
        risky.map((m, i) =>
          `${i + 1}. ${m.provider} · ${m.name} ${Math.round(m.usedRatio * 100)}%` +
          `（${(m.usedMonth / 1e6).toFixed(1)}M / ${(m.quotaMonth / 1e6).toFixed(0)}M）`
        ).join('\n') +
        `\n\n建议：把非关键流量切到通用层，或对 ${risky[0].name} 提前提额；DeepSeek-V3 已到 96%，明天大概率触顶。`;
    }

    if (/余额|充值|欠费|余额不足/.test(q)) {
      const low = models.filter(m => m.connected).sort((a, b) => a.balance - b.balance).slice(0, 3);
      return `余额最低的三个模型：\n` +
        low.map(m => `· ${m.provider} · ${m.name}：${fmtMoney(m.balance)}`).join('\n') +
        `\n\n合计余额 ${fmtMoney(s.balance)}，按当前消耗估算还可支撑 ${Math.round(s.balance / Math.max(s.todayCost, 1))} 天。` +
        `建议优先给 ${low[0].provider} 补 500 元，避免月中断供。`;
    }

    if (/key|密钥|轮换|失效|apikey|api key/i.test(q)) {
      const bad = models.filter(m => m.connected && m.keyStatus !== 'active');
      const active = models.filter(m => m.connected && m.keyStatus === 'active').length;
      const detail = bad.length
        ? bad.map(m => `· ${m.provider} · ${m.name}：${m.keyStatus === 'invalid' ? '已失效' : '轮换中'}`).join('\n')
        : '当前没有异常 Key。';
      return `${active} / ${s.connectedCount} 个 Key 处于 active 状态。\n${detail}\n\n` +
        (bad.length
          ? `建议在 KMS 里对 ${bad[0].name} 立即轮换，并把旧 Key 加入吊销名单；轮换后网关会自动重载，无需重启。`
          : '建议保留 7 天一次的自动轮换策略。');
    }

    if (/花费|成本|账单|多少钱|费用/.test(q)) {
      return `本月累计 Token ${fmtTokens(s.usedMonth)}，按各模型单价折算约 ${fmtMoney(s.monthCost)}；` +
        `今日消耗 ${fmtTokens(s.tokensToday)}，约 ${fmtMoney(s.todayCost)}。\n` +
        `成本最高的三个模型：` +
        models.filter(m => m.connected).sort((a, b) => (b.usedMonth / 1000) * b.price - (a.usedMonth / 1000) * a.price)
          .slice(0, 3)
          .map(m => `${m.name}（${fmtMoney((m.usedMonth / 1000) * m.price)}）`)
          .join('、') + '。';
    }

    if (/token|用量|消耗|请求/.test(q)) {
      const peak = s.hourly.indexOf(Math.max(...s.hourly));
      return `已接入模型的今日 Token ${fmtTokens(s.tokensToday)}，本月已用 ${fmtTokens(s.usedMonth)} / ${fmtTokens(s.quotaMonth)}（${Math.round(s.usedMonth / s.quotaMonth * 100)}%）。\n` +
        `峰值出现在 ${String(peak).padStart(2, '0')}:00，约 ${fmtTokens(Math.max(...s.hourly))} tokens；` +
        `网关当前 ${s.rpm.toLocaleString('en-US')} 请求/分钟，P95 ${s.p95} ms，错误率 ${s.err.toFixed(2)}%。`;
    }

    if (selIsModel && !sel.connected) {
      return `当前选中的「${sel.provider} · ${sel.name}」尚未接入。\n` +
        `· 层级 ${sel.tierLabel} ｜ 上下文 ${sel.ctx} ｜ 参考单价 ${sel.price ? '¥' + sel.price.toFixed(4) : '免费'} / 1K\n` +
        `接入后才会产生 Token 用量、额度水位、余额与 API Key；在右侧面板点「接入模型」即可。`;
    }

    if (selIsModel) {
      return `当前选中「${sel.provider} · ${sel.name}」：\n` +
        `· 层级 ${sel.tierLabel} ｜ 上下文 ${sel.ctx} ｜ 单价 ¥${sel.price.toFixed(4)} / 1K\n` +
        `· 今日 ${fmtTokens(sel.tokensToday)} tokens，月度额度已用 ${Math.round(sel.usedRatio * 100)}%\n` +
        `· 余额 ${fmtMoney(sel.balance)} ｜ Key ${sel.keyStatus} ｜ P95 ${sel.p95} ms ｜ 错误率 ${sel.errRate}%\n` +
        `状态：${sel.statusCn}。${sel.status === 'healthy' ? '暂时不需要干预。' : '建议先处理额度或余额。'}`;
    }

    return '我可以基于当前清单做：\n' +
      '· 「哪些模型额度快用完」\n' +
      '· 「本月 Token 花费」\n' +
      '· 「哪些货架待接入」\n' +
      '点选视口里的货架，我还能读出单个模型的额度、余额与 Key 状态。';
  }
}

