/* 折叠交互：左栏功能区、右栏详情/助手、左右栏整体收起 */

import { $, $$ } from '../core/dom.js';
import { KEYS, readJSON, writeJSON } from '../core/store.js';

function persistBlock(key, open) {
  const map = readJSON(KEYS.folds, {});
  map[key] = open;
  writeJSON(KEYS.folds, map);
}

export function bindFolds() {
  const saved = readJSON(KEYS.folds, {});

  $$('.block[data-block]').forEach(block => {
    const key = block.dataset.block;
    const head = block.querySelector('.block-head');
    head.setAttribute('aria-expanded', String(block.classList.contains('is-open')));

    if (key in saved) {
      const open = !!saved[key];
      block.classList.toggle('is-open', open);
      head.setAttribute('aria-expanded', String(open));
    }

    head.addEventListener('click', () => {
      const open = block.classList.toggle('is-open');
      head.setAttribute('aria-expanded', String(open));
      persistBlock(key, open);
      window.dispatchEvent(new Event('layoutchange'));
    });
  });

  bindRightRail();
  bindAppRails();
}

function bindRightRail() {
  const propHead = $('[data-collapse="prop"]');
  const propPanel = $('#propPanel');
  propHead?.addEventListener('click', () => {
    const open = propHead.getAttribute('aria-expanded') === 'true';
    propHead.setAttribute('aria-expanded', String(!open));
    propPanel.classList.toggle('is-folded', open);
    window.dispatchEvent(new Event('layoutchange'));
  });

  const aiHead = $('[data-collapse="ai"]');
  const aiPanel = $('#aiPanel');
  aiHead?.addEventListener('click', () => {
    const open = aiHead.getAttribute('aria-expanded') === 'true';
    aiHead.setAttribute('aria-expanded', String(!open));
    aiPanel.classList.toggle('is-collapsed', open);
    window.dispatchEvent(new Event('layoutchange'));
  });
}

/* 视口两侧窄条：整体收起左/右栏，动画结束后让 3D 重新计算尺寸 */
function bindAppRails() {
  const app = $('#app');
  const resize = () => setTimeout(() => window.dispatchEvent(new Event('resize')), 360);

  $('#btnRailLeft')?.addEventListener('click', () => {
    app.classList.toggle('left-off');
    resize();
  });
  $('#btnRailRight')?.addEventListener('click', () => {
    app.classList.toggle('right-off');
    resize();
  });
}
