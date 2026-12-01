/* DOM 与轻提示 */

export const $ = sel => document.querySelector(sel);
export const $$ = sel => Array.from(document.querySelectorAll(sel));

export function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html != null) node.innerHTML = html;
  return node;
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

let toastTimer = null;

/** 底部轻提示，全局共用一个 #toast */
export function toast(msg) {
  const box = $('#toast');
  if (!box) return;
  box.textContent = msg;
  box.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-on'), 2300);
}
