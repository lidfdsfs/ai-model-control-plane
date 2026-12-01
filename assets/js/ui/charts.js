/* Canvas 柱状图：底部 24h 总用量、详情内迷你用量 */

import { $ } from '../core/dom.js';
import { fmtTokens, pad2 } from '../core/format.js';

/* 从 CSS 变量取主题色，保证深/浅色下的图表颜色一致 */
function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function rgbaOf(color, alpha) {
  const c = color.replace('#', '');
  if (c.length !== 6) return `rgba(53,226,200,${alpha})`;
  const n = parseInt(c, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function bars(cvs, hourly, opts) {
  if (!cvs) return;
  const g = cvs.getContext('2d');
  const W = cvs.width, H = cvs.height;
  const { gap, base, topAlpha, bottomAlpha, small } = opts;

  const accent = cssVar('--accent', '#35e2c8');
  const blue = cssVar('--blue', '#5cb8ff');
  const lineRGB = cssVar('--wRGB', '255,255,255');

  g.clearRect(0, 0, W, H);
  const max = Math.max(...hourly, 1);
  const barW = W / hourly.length;

  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, rgbaOf(accent, bottomAlpha));
  grad.addColorStop(1, rgbaOf(accent, topAlpha));

  hourly.forEach((v, i) => {
    const h = Math.max(small ? 1.5 : 2, (v / max) * (H - base - 2));
    g.fillStyle = v === max ? rgbaOf(blue, .92) : grad;
    g.fillRect(i * barW + gap / 2, H - base - h, Math.max(1.5, barW - gap), h);
  });

  g.strokeStyle = `rgba(${lineRGB},.12)`;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, H - base);
  g.lineTo(W, H - base);
  g.stroke();

  const peak = hourly.indexOf(max);
  return `峰值 ${fmtTokens(max)} · ${pad2(peak)}:00`;
}

export function drawUsage(hourly) {
  const peak = bars($('#usageChart'), hourly, {
    gap: 4, base: 8, topAlpha: .8, bottomAlpha: .20
  });
  const label = $('#usagePeak');
  if (label && peak) label.textContent = peak;
}

export function drawMiniUsage(hourly) {
  const peak = bars($('#pUsage'), hourly, {
    gap: 3, base: 4, topAlpha: .72, bottomAlpha: .12, small: true
  });
  const label = $('#pUsagePeak');
  if (label && peak) label.textContent = peak;
}
