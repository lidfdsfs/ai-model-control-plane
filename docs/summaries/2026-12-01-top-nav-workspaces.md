# 2026-12-01 · 顶部五页签接成真实工作区

## 本轮目标

用户上传截图圈出顶栏「总览 / 模型 / 用量 / 密钥 / 账单」，反馈「点击没反应」，随后要求「接入真实的」。确认口径为：**把五个页签做成真正可切换、可交互、读取现有模型数据的页面**，而不是接入第三方 API。

## 问题定位

`index.html` 中五个 `.nav-item` 只是静态 `<button>`：
- 没有 `data-tab`，没有 click 监听，没有路由或页面状态；
- 只有「总览」写死 `is-active`；
- 点击除了 CSS 悬停变色，不改变任何东西，右侧详情、左侧折叠区、3D 场景都不受控。

结论：这是视觉占位，不是交互 bug。

## 实现结构

### 顶栏
- 五个按钮补 `data-tab="overview / models / usage / keys / billing"`。
- `setActive()` 同步 `.is-active` 与 `aria-current="page"`。
- 「总览」不再打开面板，而是关闭工作区并 `viewer.setPreset('persp')` 回到默认驾驶舱。

### 覆盖层
- 主布局后新增 `#workspace`：遮罩 + 玻璃面板 + 标题区 + 可滚动内容区。
- 节点：`#workspaceTitle`、`#workspaceKicker`、`#workspaceSub`、`#workspaceChip`、`#workspaceBody`、`#workspaceClose`。
- 从顶栏下方展开（`inset: 56px 0 0`），最大宽 1260px，`z-index: 35`。
- 关闭：右上「返回驾驶舱」、点击遮罩、`Esc`；关闭后页签回到「总览」。

### 新模块 `assets/js/ui/workspace.js`
导出 `createWorkspaceNav({ viewer, toastFn })`，返回 `{ open, close, render }`。
- 数据只读 `viewer.modelsLayer.models`，汇总复用 `summarizeModels()`。
- 不新增 3D 对象，不修改模型状态。
- `main.js` 在 `initViewer()` 中挂到 `window.__workspace`，模型接入后的 `refresh` 调用 `render()` 刷新当前页。

## 四个页面

### 模型目录
- 36 行表格：模型 / 供应商、层级、今日 Token、额度水位、余额、状态。
- 筛选：全部 36 / 已接入 28 / 待接入 8 / 需处理 6；关键词搜索模型、供应商、层级。
- 行点击：关闭工作区 → `viewer.select(plate)` → `focusSelected()`，toast 提示定位结果。

### 用量分析
- 四个 KPI：今日 Token、本月已用、额度水位、实时请求（RPM / P95 / 错误率）。
- 24h Token 柱状图：按 `hourly` 数组，末位当前小时高亮。
- Token 消耗 TOP 8 与供应商负载条。

### 密钥库
- 四个 KPI：有效 26 / 轮换中 1 / 失效 1 / 未配置 8。
- 筛选：全部 28 / 有效 / 需处理 2 / 待接入 8。
- 28 张 Key 卡片：供应商、模型、脱敏 Key、额度水位、更新时间、状态。
- 卡片点击定位模型；复制 / 轮换仍走右栏详情，页面明确提示。

### 费用账单
- 四个 KPI：本月成本 ¥14,809.8、今日成本 ¥535.9、账户余额 ¥32,897、预计可用 66 天。
- 供应商费用表：11 家，含模型数、已用 Token、本月成本、占比条。
- 成本 TOP 8 与计费口径说明。
- 估算口径：`usedMonth / 1000 * price`；预计天数 = 余额 / 本月日均成本。

## 样式

`assets/css/app.css` 末尾新增 `.workspace / .ws-*`：
- 深色玻璃面板、青色高光、等宽数字、发丝线分隔。
- 补 `[data-theme="light"]` 覆盖：白玻璃、深墨文字、青色仍作强调。
- 820px 以下收为单列，KPI 与表格可横向滚动。

## 验证

`%TEMP%\dt-verify\nav-test.js`，Edge + SwiftShader，1600×1000：
- 模型：`open:true`，标题「模型目录」，active `models`，36 行。
- 用量：标题「用量分析」，active `usage`。
- 密钥：标题「密钥库」，active `keys`，28 张 Key 卡片。
- 账单：标题「费用账单」，active `billing`，11 行供应商费用。
- 行点击后工作区关闭、active 回到 `overview`，toast「已定位 自建微调 · FT-Library-7B」。
- 浅色主题模型页文字、边框、进度条可读。
- 全程 `pageerror` / `console.error` 为 0。

截图归档：
- `docs/preview-nav-models.png`
- `docs/preview-nav-usage.png`
- `docs/preview-nav-keys.png`
- `docs/preview-nav-billing.png`

## 已知边界

- 页面数据为当前演示模型数据，不是真实第三方账单；接真实网关时替换 `models` 数据源即可。
- 账单为前端估算，不含折扣、税费、阶梯计价。
- Key 为脱敏演示值，复制 / 轮换仍由右栏详情承接。
- 移动端只做了 CSS 收列，未在真机验证；项目定位仍是桌面端。

## 后续可接

- 模型页增加「按供应商分组」和排序表头。
- 用量页接真实时序数据，替换 `hourly` 演示数组。
- 密钥页接 KMS，支持就地复制、轮换、吊销。
- 账单页接供应商账单 API，加入预算告警。
