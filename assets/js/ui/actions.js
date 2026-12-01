/* 模型操作：定位、复制/轮换 Key、截图、接入模型 */

import { $ } from '../core/dom.js';
import { stamp } from '../core/format.js';
import { activateModel } from '../data/registry.js';

export function bindModelActions({ viewer, detail, refresh, toast }) {
  const el = detail.el;

  $('#btnFocus')?.addEventListener('click', () => {
    if (!viewer.selected) return toast('请先在视口中选中一个模型机柜');
    viewer.focusSelected();
    toast('已定位模型机柜');
  });

  $('#btnCopyKey')?.addEventListener('click', async () => {
    const m = detail.getSelected();
    if (!m || !m.connected) return toast('该机柜尚未接入');
    try {
      await navigator.clipboard.writeText(m.keyFull);
      toast('API Key 已复制到剪贴板');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = m.keyFull;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('API Key 已复制');
    }
  });

  $('#btnRotateKey')?.addEventListener('click', () => {
    const m = detail.getSelected();
    if (!m) return toast('请先选择模型');
    if (!m.connected) return toast('待接入模型没有 Key');

    el.key.textContent = 'sk-••••-rotating…';
    toast('已向 KMS 提交轮换请求');

    setTimeout(() => {
      const tail = Math.random().toString(36).slice(2, 6);
      m.keyMasked = `sk-${m.id.slice(0, 6)}…${tail}`;
      m.keyStatus = 'active';
      m.status = 'healthy';
      m.statusLabel = 'HEALTHY';
      m.statusCn = '健康';
      viewer.modelsLayer.refresh(m);
      detail.renderModel(m);
      refresh();
      toast('Key 已轮换并生效');
    }, 1100);
  });

  $('#btnIsolate')?.addEventListener('click', () => {
    try {
      const url = viewer.screenshot();
      const a = document.createElement('a');
      a.href = url;
      a.download = `模型控制台_${stamp()}.png`;
      a.click();
      toast('视口截图已导出');
    } catch (e) {
      toast('截图失败：' + e.message);
    }
  });

  el.connect?.addEventListener('click', () => {
    const m = detail.getSelected();
    if (!m || m.connected) return;
    el.connect.disabled = true;
    el.connect.textContent = '接入中…';
    setTimeout(() => {
      activateModel(m, viewer.modelsLayer.models);
      viewer.modelsLayer.refresh(m);
      detail.renderModel(m);
      refresh();
      toast(`${m.provider} · ${m.name} 已接入网关`);
    }, 900);
  });

  $('#scene')?.addEventListener('mouseleave', () => {
    $('#modelTip')?.classList.remove('is-on');
  });
}
