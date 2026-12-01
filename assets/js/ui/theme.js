/* 深色 / 浅色主题切换：写入 data-theme，持久化到 localStorage */

import { $ } from '../core/dom.js';
import { KEYS, readJSON, writeJSON } from '../core/store.js';

const LIGHT = 'light';

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === LIGHT ? LIGHT : 'dark';
}

function applyTheme(theme) {
  const root = document.documentElement;
  const btn = $('#btnTheme');
  const light = theme === LIGHT;

  if (light) root.setAttribute('data-theme', LIGHT);
  else root.removeAttribute('data-theme');

  if (btn) {
    btn.setAttribute('aria-pressed', String(light));
    btn.setAttribute('aria-label', light ? '切换到深色主题' : '切换到浅色主题');
    btn.title = light ? '切换到深色主题' : '切换到浅色主题';
  }
}

function animateOnce() {
  const root = document.documentElement;
  root.classList.add('theme-anim');
  setTimeout(() => root.classList.remove('theme-anim'), 400);
}

export function initTheme() {
  // 以持久化值为准（兼容旧的原始字符串写法）
  const stored = readJSON(KEYS.theme, 'dark');
  applyTheme(stored === LIGHT ? LIGHT : 'dark');

  $('#btnTheme')?.addEventListener('click', () => {
    const next = currentTheme() === LIGHT ? 'dark' : LIGHT;
    animateOnce();
    applyTheme(next);
    writeJSON(KEYS.theme, next);
    // 通知图表按新主题重绘
    window.dispatchEvent(new CustomEvent('themechange', { detail: next }));
  });
}
