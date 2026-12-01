import { AIAssistant } from './ai.js';
import { $, sleep, toast } from './core/dom.js';
import { applyLiveSnapshot, fetchLiveSnapshot, setLiveBadge } from './data/live.js';
import { bindModelActions } from './ui/actions.js';
import { bindViewControls } from './ui/controls.js';
import { createDashboard } from './ui/dashboard.js';
import { createDetail } from './ui/detail.js';
import { bindFolds } from './ui/folds.js';
import { createWorkspaceNav } from './ui/workspace.js';
import { initTheme } from './ui/theme.js';
import { showTip } from './ui/tip.js';
import { Viewer } from './viewer.js';

/* ============================================================
   AI 模型管理台 · 装配入口
   - 只负责启动顺序与模块接线
   - 业务分在 data / scene / ui，3D 渲染在 viewer / library
   ============================================================ */

const boot = $('#boot');
const bootBar = $('#bootBar');
const bootDesc = $('#bootDesc');

let viewerRef = null;
let detail = null;
let dashboard = null;

function setBoot(pct, text) {
  bootBar.style.width = pct + '%';
  if (text) bootDesc.textContent = text;
}

function locate(meta, message) {
  if (!meta?.plate) return;
  viewerRef.select(meta.plate);
  viewerRef.focusSelected();
  if (message) toast(message);
}

(async function start() {
  initTheme();
  bindFolds();

  window.addEventListener('themechange', () => dashboard?.refresh());

  setBoot(8, '连接 AI 网关 · gw-node-a');
  await sleep(320);
  setBoot(26, '加载 3D Tiles 瓦片 · L17');
  await sleep(300);
  setBoot(46, '同步计费与 KMS 密钥库');
  await sleep(120);

  let viewer;
  try {
    viewer = initViewer();
  } catch (err) {
    bootDesc.textContent = '场景初始化失败：' + err.message;
    console.error(err);
    return;
  }

  setBoot(74, '构建模型状态灯带…');
  await sleep(300);
  setBoot(92, '拉取 24h Token 用量');
  await sleep(280);
  setBoot(100, '控制台就绪');
  await sleep(380);
  boot.classList.add('is-done');

  bindViewControls(viewer);
  bindModelActions({
    viewer,
    detail,
    refresh: () => {
      dashboard.refresh();
      window.__workspace?.render?.();
    },
    toast
  });

  const ai = new AIAssistant({
    logEl: $('#aiLog'),
    inputEl: $('#aiInput'),
    sendEl: $('#aiSend'),
    suggestEl: $('#aiSuggests'),
    viewer,
    onAction: toast
  });
  window.__ai = ai;

  detail.renderEmpty();
  loadLive(viewer);
})();

async function loadLive(viewer, quiet = false) {
  const res = await fetchLiveSnapshot();
  if (!res.ok) {
    if (!quiet) setLiveBadge(res);
    return;
  }

  const result = applyLiveSnapshot(viewer, res.data);
  setLiveBadge(result, res.data);
  dashboard.refresh();
  window.__workspace?.render?.();
  window.__ai?.refreshGreeting?.();
  window.__live = { snapshot: res.data, result };

  if (!quiet) {
    const extra = result.unmapped.length
      ? `，${result.unmapped.length} 个网关模型未映射到机柜`
      : '';
    toast(`实时数据已接入 · ${result.matched} 个模型${extra}`);
  }

  if (!window.__liveTimer) {
    window.__liveTimer = setInterval(() => loadLive(viewer, true), 60000);
  }
}

function initViewer() {
  const viewer = new Viewer($('#viewport'), {
    onStats(stats) {
      $('#statFps').textContent = stats.fps;
      $('#statTri').textContent = stats.tri > 10000
        ? (stats.tri / 10000).toFixed(1) + ' 万'
        : stats.tri.toLocaleString('en-US');
      $('#statDc').textContent = stats.dc;
    },
    onSelect(meta) {
      if (!meta) detail.renderEmpty();
      else if (meta.type === 'model') detail.renderModel(meta);
      else if (meta.type === 'hub') {
        detail.renderHub(meta);
        window.__workspace?.open?.('infra', { focus: meta.hub });
      } else detail.renderSpace(meta);
      if (meta) {
        $('#vpHint').classList.add('is-hidden');
        $('#modelTip').classList.remove('is-on');
      }
    },
    onHover(meta, x, y) { showTip(meta, x, y); }
  });

  viewerRef = viewer;
  window.__viewer = viewer;

  detail = createDetail();
  dashboard = createDashboard({ viewer, onLocate: locate });
  dashboard.refresh();

  window.__workspace = createWorkspaceNav({ viewer, toastFn: toast });

  return viewer;
}
