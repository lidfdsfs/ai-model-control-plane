# 2026-11-30 · 模块化重构与机柜细节精修

> 本项目每次迭代都会在本目录留一份总结。本文记录「代码模块化 + 模型精细化」这一轮。

---

## 1. 本轮目标

1. 把原先集中在 `main.js` / `models.js` 的逻辑拆成可维护模块。
2. 精修机柜 3D 造型，让近景更像真实服务器机柜，而不是“发光盒子”。
3. 为开发者补一份项目结构说明（`docs/PROJECT-STRUCTURE.md`）。

---

## 2. 代码模块化

### 之前

| 文件 | 行数 | 问题 |
| --- | --- | --- |
| `main.js` | 566 | 启动、KPI、供应商、详情、悬停卡、折叠、图表、接入、Key 操作全塞一起 |
| `models.js` | 381 | 静态目录 + 指标生成 + localStorage + 3D 灯带 + 汇总混在一起 |
| `library.js` | 696 | 机房几何（保持单文件） |

### 之后

```
assets/js/
├─ main.js                 97 行：只做启动与接线
├─ core/
│  ├─ dom.js               $ / $$ / el / sleep / toast
│  ├─ format.js            Token、金额、百分比、时间戳
│  └─ store.js             localStorage 键名与安全读写
├─ data/
│  ├─ catalog.js           供应商、36 模型规格、Pending、异常样本、状态配色
│  ├─ metrics.js           演示指标生成 / 清空
│  └─ registry.js          组装、绑定机柜排、接入、汇总
├─ scene/
│  └─ modelLayer.js        灯带 / 光柱 / 空槽环 / 拾取代理 / 呼吸动画
└─ ui/
   ├─ dashboard.js         KPI、供应商、风险条目、24h 图
   ├─ detail.js            右栏四态
   ├─ tip.js               悬停卡
   ├─ charts.js            两张 Canvas 柱状图
   ├─ folds.js             折叠与收栏
   ├─ controls.js          图层 / 视角 / 剖切 / 线框
   ├─ actions.js           定位、Key、截图、接入
   └─ status.js            状态 → class
```

### 关键决策

- **保留 `library.js` 单文件**：机房几何是一个整体工厂函数，硬拆会引入大量共享临时变量；在 `PROJECT-STRUCTURE.md` 中标注其入口即可。
- **删除旧 `models.js`**：不留兼容门面，避免“两个数据源”的误解；`viewer.js` / `ai.js` 的导入已同步改为 `scene/modelLayer.js` 与 `data/registry.js`。
- **UI 不碰几何、scene 不碰 DOM**：`scene/modelLayer.js` 只接收模型数组，操作 three.js；`ui/*` 只操作 DOM 与数据。
- **动作层用静态导入**：接入按钮直接 `import activateModel`，没有动态 import 的时序耦合。

---

## 3. 机柜模型精修

在 `library.js → buildShelfUnit()` 内新增（全部并入原有 instanced 框架，新增 0 个 draw call）：

- 底部踢脚（0.14m 高）
- 前门框：左右立柱 + 上下横梁
- 前脸通风栅：底部 7 条进风、顶部 4 条排风
- 右侧门把手竖条
- 柜顶走线槽
- 柜体材质：`0x16222a`，roughness .50 / metalness .55 / emissiveIntensity .12

实例数量变化：

| InstancedMesh | 之前 | 现在 |
| --- | --- | --- |
| 柜体框架 `frameInst` | 1872 | **6084** |
| 服务器模块 `bookInst` | 15587 | 15587 |
| LED 指示灯 `ledInst` | 5616 | 5616 |

绘制调用（Draw Calls）≈ 462，三角面 ≈ 42 万（近景），FPS 130+（无头 Edge + SwiftShader，真机会更高）。

---

## 4. 验证

使用 puppeteer-core + headless Edge（`%TEMP%\dt-verify`）实测：

- 页面加载：36 模型 / 28 已接入 / 8 待接入，`pageerror` 与 `console.error` 均为空。
- 折叠：五个功能区、右栏两块、左右栏收起全部可切换。
- 待接入：选中 Gemini-1.5-Pro → 待接入卡 → “接入模型” → 29/7，localStorage 记录 29 条。
- 悬停：DeepSeek-V3 灯带 → 信息卡标题为 `DeepSeek · DeepSeek-V3`（修复了此前的跨层串模型）。
- 接入后刷新仍保留；KPI、供应商计数、场景计数同步。

截图：`docs/preview-overview.png`、`preview-hover.png`、`preview-detail.png`、`preview-pending.png`、`preview-folded.png`、`preview-top.png`、`preview-cabinet.png`。

---

## 5. 遗留与下一步

- [ ] 近景机柜内部仍偏“通透”，可考虑加半透明前门或更密的模块面板。
- [ ] `library.js`（714 行）后续可拆为 `scene/building.js` + `scene/cabinets.js`，但当前单文件仍在可读范围。
- [ ] 机房整体照明偏亮，若要走“暗色指挥中心”风格，需要统一调低环境光与幕墙自发光。
- [ ] 真实网关 / 计费 / KMS 尚未接入，`data/metrics.js` 仍是演示数据。
- [ ] 移动端未做触控适配。

---

## 6. 新增文档

- `docs/PROJECT-STRUCTURE.md`：模块职责表、数据流、调试入口、常见改动指引、自检清单。
- 本文件：本轮变更与验证记录。

后续每次迭代按同样格式在 `docs/summaries/` 追加日期命名的新文件。
