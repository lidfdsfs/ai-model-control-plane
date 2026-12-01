# 2026-11-30 · 深色 / 浅色双主题

> 本轮为界面加入可切换的双主题，并保持既有模块化结构。

---

## 1. 目标

- 顶栏提供一键切换，默认深色。
- 浅色模式覆盖所有面板、卡片、浮层、输入框与图表，而不是简单反色。
- 切换结果持久化，刷新不闪白、不回退。
- 不改动 3D 场景与数据层，只动 CSS 令牌 + 一个 UI 模块。

---

## 2. 实现方式

### 2.1 先把“白色叠加”变成可变量

原 CSS 大量使用 `rgba(255,255,255,.xx)` 做描边、悬停、气泡底色。直接加浅色覆盖会漏。
处理成：

```css
--wRGB: 255,255,255;      /* 深色 */
rgba(var(--wRGB), .04)    /* 所有白色叠加改为引用通道 */
```

浅色主题把 `--wRGB` 改成 `15,32,44`，所有白色叠加自动变成深色淡描边，无需逐条改。

同样的“暗表面”抽成令牌：`--topbar-bg`、`--scene-bg`、`--ai-bg`、`--glass`、`--glass-panel`、`--glass-strong`、`--glass-hint`、`--sunken`、`--boot-bg`、`--toast-bg`、`--vp-shade`、`--surface`。

### 2.2 浅色主题覆盖块

位于 `app.css` 末尾 `[data-theme="light"]`：

- 背景 `#eef2f6` / `#e6ecf1`，面板 `rgba(255,255,255,.86)`
- 文字 `#12242d`、次级 `#4d6573`、弱化 `#7d919d`
- 强调色降饱和为 `#0f9f8b`，避免亮青在白底刺眼
- 卡片、输入、待接入卡、气泡、浮层、Toast、启动页全部配套
- 阴影统一改为低对比的 `rgba(15,35,48,.10)`

### 2.3 切换与持久化

- `index.html` `<head>` 内联脚本先读 `aimc.theme.v1`，在样式表加载前设置 `data-theme`，避免刷新闪白。
- `ui/theme.js → initTheme()` 绑定 `#btnTheme`，切换 `data-theme`、`aria-pressed`、按钮 title，并写入 localStorage。
- 切换时短时挂 `theme-anim`，只过渡背景/文字/描边，避免整页重排动画。
- 切换后派发 `themechange`，`main.js` 监听并调用 `dashboard.refresh()` 重绘 Canvas 图表。

### 2.4 图表适配

`ui/charts.js` 不再写死青色，改为读 `--accent` / `--blue` / `--wRGB`，深浅色下柱状图与基线自动一致。

---

## 3. 改动文件

| 文件 | 变化 |
| --- | --- |
| `assets/css/app.css` | 新增主题令牌；白色叠加改为 `rgba(var(--wRGB),…)`；暗表面令牌化；末尾新增浅色覆盖块与图标切换样式 |
| `index.html` | `<head>` 提前应用主题的脚本；顶栏新增 `#btnTheme`（月亮/太阳双 SVG） |
| `assets/js/ui/theme.js` | 新增：切换、持久化、`themechange` 事件 |
| `assets/js/core/store.js` | 新增 `KEYS.theme` |
| `assets/js/ui/charts.js` | 图表颜色改为读 CSS 变量 |
| `assets/js/main.js` | 启动时 `initTheme()`，监听主题变化重绘 |

---

## 4. 验证

headless Edge（1600×1000）：

- 默认主题 `dark`，按钮 `aria-pressed=false`；点击后 `data-theme=light`、`aria-pressed=true`、`localStorage=light`。
- 浅色下实测：`body` 背景 `rgb(238,242,246)`、正文 `rgb(18,36,45)`、面板 `rgba(255,255,255,.86)`、悬停卡 `rgba(255,255,255,.97)`、输入底 `rgba(15,35,48,.05)`。
- 刷新后仍是浅色（`theme: light`），无闪白。
- 浅色下选中 DeepSeek-V3、展开数据源/视图工具、折叠面板均正常；图表颜色随主题重绘。
- `pageerror` / `console.error` 为空。

预览：`docs/preview-light.png`、`docs/preview-light-detail.png`、`docs/preview-overview.png`。

---

## 5. 设计取舍与遗留

- **3D 视口保持深色**：机房场景的光照、Bloom、材质都是按暗场调过；浅色下强行反相会破坏模型可读性。当前把深色视口当作“数字孪生画布”，UI 用浅色包边，对比清晰。若后续要做“浅色 3D”，需要单独调整 renderer 背景、环境光与幕墙材质，属于下一轮工作。
- 浅色下滚动条仍偏细，可再加深一点轨道底色。
- 图表未做浅色专用的网格线强化，目前基线 12% 透明度可读。
