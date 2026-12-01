/* 通用格式化与小工具 */

export const fmtTokens = n => (!n ? '0'
  : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M'
  : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K'
  : String(n));

export const fmtMoney = n => '¥' + (n || 0).toLocaleString('en-US', {
  minimumFractionDigits: 1, maximumFractionDigits: 1
});

export const pct = v => Math.round((v || 0) * 100);

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const pad2 = n => String(n).padStart(2, '0');

export const stamp = (d = new Date()) =>
  `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;

export const debounce = (fn, ms = 100) => {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};
