/* 视口控制：图层开关、视角预设、剖切与线框 */

import { $, $$ } from '../core/dom.js';
import { hideTip } from './tip.js';

export function bindViewControls(viewer) {
  $$('.switch input[data-layer]').forEach(input => {
    input.addEventListener('change', () => {
      viewer.setLayer(input.dataset.layer, input.checked);
      if (input.dataset.layer === 'models' && !input.checked) hideTip();
    });
  });

  $$('.seg-item').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.seg-item').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const preset = btn.dataset.preset;
      viewer.setPreset(preset);
      if (preset === 'section') {
        $('#clipToggle').checked = true;
        $('#clipRange').disabled = false;
        viewer.setClip(true, Number($('#clipRange').value) / 100);
      }
    });
  });

  const clipToggle = $('#clipToggle');
  const clipRange = $('#clipRange');
  const wire = $('#wireToggle');

  clipToggle.addEventListener('change', () => {
    clipRange.disabled = !clipToggle.checked;
    viewer.setClip(clipToggle.checked, Number(clipRange.value) / 100);
  });
  clipRange.addEventListener('input', () => {
    if (!clipToggle.checked) return;
    viewer.setClip(true, Number(clipRange.value) / 100);
  });
  wire.addEventListener('change', () => viewer.setWireframe(wire.checked));

  /* 键盘快捷键：1-5 视角、F 聚焦、C 电路、Esc 取消 */
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key.toLowerCase();
    const preset = { '1': 'persp', '2': 'campus', '3': 'top', '4': 'section', '5': 'atrium' }[key];
    if (preset) {
      const btn = document.querySelector(`.seg-item[data-preset="${preset}"]`);
      btn && btn.click();
      return;
    }

    if (key === 'f') {
      viewer.focusSelected();
    } else if (key === 'c') {
      const cb = document.querySelector('.switch input[data-layer="circuits"]');
      if (cb) {
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (key === 'escape') {
      viewer.select(null);
      hideTip();
    }
  });
}
