# 项目结构 · 开发者速览

面向第一次接手这个数字孪生前端的同学：**先看这页，再进代码**。
目标是一分钟内知道「东西在哪、数据怎么流、要改哪里」。

---

## 1. 一句话架构

**零构建**的 three.js 数字孪生前端 + 零依赖 Node 静态/数据服务：`index.html` 加载 `main.js`，`main.js` 创建 `Viewer`（3D）与各 UI 模块；
模型数据走 `data/`，真实数据由 `server/live-data.js` 从网关归一化后经 `/api/snapshot` 下发；3D 机柜走 `library.js` + `scene/modelLayer.js`，面板走 `ui/`。
没有框架、没有打包器，浏览器原生 ESM + importmap。

```
index.html
   │  importmap: three / three/addons → vendor/
   ▼
assets/js/main.js  ──────────────┐
   │                            │
   ├─ viewer.js ── library.js   │  3D：建筑 / 机柜 / 后处理 / 拾取
   │        └───── basemap.js   │
   │        └───── scene/modelLayer.js ── data/*
   │        └───── scene/cityContext.js  │  园区 / 城市环境
   │        └───── scene/dataCampus.js   │  数据中心 / 算力中心 / 卡车 / 无人机
   │
   ├─ data/registry.js ── catalog.js / metrics.js
   ├─ data/live.js ── fetch('/api/snapshot') ── 覆盖真实指标
   │
   ├─ server.js ── server/live-data.js ── LiteLLM / 文件快照
   │        ├──── server/accounts.js ── server/providers/* ── 各家账户 API
   │        └──── server/infra.js ── 本地磁盘 / WebDAV / SSH / GPU Agent
   │
   ├─ ui/dashboard.js ── charts.js
   ├─ ui/detail.js ── charts.js / status.js
   ├─ ui/tip.js
   ├─ ui/folds.js
   ├─ ui/controls.js
   ├─ ui/actions.js
   └─ ui/workspace.js          // 顶部页签：模型目录 / 用量 / 密钥 / 账单 / 基础设施
```

---

## 2. 目录与职责

| 路径 | 职责 | 主要导出 |
| --- | --- | --- |
| `index.html` | 页面骨架、左右栏 DOM、importmap | — |
| `assets/css/app.css` | 设计令牌、玻璃拟态、折叠、栅格断点 | CSS 变量 `--accent` 等 |
| `assets/js/main.js` | 启动顺序、模块接线，不放业务细节 | — |
| `core/dom.js` | `$ / $$ / el / sleep / toast` | `toast`、`$` |
| `core/format.js` | Token/金额/百分比格式化、时间戳 | `fmtTokens`、`fmtMoney`、`pct` |
| `core/store.js` | localStorage 键名与安全读写 | `KEYS`、`readJSON`、`writeJSON` |
| `data/catalog.js` | **静态目录**：12 供应商 × 3 层级、Pending 名单、异常样本、状态配色 | `TIERS`、`PROVIDERS`、`MODELS`、`PENDING`、`STATUS_STYLE` |
| `data/metrics.js` | 演示指标生成/清空（可整体替换为真实数据） | `fillMetrics`、`clearMetrics`、`seedRandom` |
| `data/registry.js` | 组装模型、绑定机柜排、接入、汇总 | `buildModels`、`bindSlots`、`activateModel`、`summarizeModels` |
| `data/live.js` | 拉 `/api/snapshot`、名字归一化、覆盖真实指标、刷新徽标与 3D | `fetchLiveSnapshot`、`applyLiveSnapshot`、`setLiveBadge` |
| `server/live-data.js` | 读 `.env`，拉 LiteLLM `/v1/models` + `/spend/logs/v2` 或文件快照，归一化 | `getSnapshot`、`health` |
| `server/accounts.js` | 账户级聚合：Key 元数据、余额、用量/成本；缓存、逐家容错、汇总 | `getAccounts`、`getAccount`、`health` |
| `server/infra.js` | 基础设施聚合：本地目录 / WebDAV 存储，SSH / GPU Agent 算力；缓存、超时、容错 | `getInfra`、`health` |
| `server/agent/gpu-agent.js` | GPU 服务器采集 Agent：`/metrics` 上报 CPU、内存、磁盘、逐卡 GPU 指标 | — |
| `server/providers/*.js` | 各平台 adapter：DeepSeek、Kimi、OpenAI、Anthropic、智谱、MiniMax、Gemini、阿里、火山 | `fetchAccount` |
| `scene/modelLayer.js` | 每排/每柜的状态灯带、数据光柱、待接入空环、拾取代理、呼吸动画 | `createModels`、`createModelLayer` |
| `scene/circuits.js` | 地面电路底图、每个模型的支路/汇流线/接点、使用中点亮与悬停聚焦 | `createCircuitLayer` |
| `scene/dataFlow.js` | 沿干线往返的数据包粒子，数量/速度按 RPM，悬停加速 | `createDataFlow` |
| `scene/coreLayer.js` | 数字核心增强：线框壳、数据环、36 格刻度、模型芯片、光柱、波纹、粒子 | `createCoreLayer` |
| `scene/cityContext.js` | 520m 园区环境：城市街区、9 条道路、18 台背景数据卡车、绿化、水系、停车、能源站、运维中心、门架、路灯 | `createCityContext` |
| `scene/dataCampus.js` | 三枢纽物流：数据中心、算力中心、数据大道、6 台枢纽卡车、10 台无人机、3 个地面枢纽标记 | `createDataCampus` |
| `viewer.js` | 渲染器、相机与预设、Bloom、剖切、线框、raycast、小地图、截图 | `Viewer` |
| `library.js` | 机房几何：楼板、幕墙、机柜（门框/风栅/把手/走线槽/LED）、核心、槽位 | `buildLibrary()` |
| `basemap.js` | 程序化 WebGIS 底图、场地红线、指北 | `buildBasemap()` |
| `ui/dashboard.js` | KPI、供应商列表、风险条目、底部 24h 图 | `createDashboard()` |
| `ui/detail.js` | 右栏四态：空 / 已接入 / 待接入 / 空间构件 | `createDetail()` |
| `ui/tip.js` | 悬停信息卡（两套内容） | `showTip`、`hideTip` |
| `ui/charts.js` | 两张 Canvas 柱状图 | `drawUsage`、`drawMiniUsage` |
| `ui/folds.js` | 左栏块、右栏面板、左右栏收起，状态记忆 | `bindFolds()` |
| `ui/theme.js` | 深色 / 浅色切换、持久化、切主题通知 | `initTheme()` |
| `ui/workspace.js` | 顶部六个页签：总览返回驾驶舱；模型目录、用量、密钥、账单、基础设施五个工作区；支持筛选、搜索、定位模型、基础设施聚焦 | `createWorkspaceNav()` |
| `ui/controls.js` | 图层开关、视角预设、剖切/线框 | `bindViewControls()` |
| `ui/actions.js` | 定位、复制/轮换 Key、截图、接入 | `bindModelActions()` |
| `ui/status.js` | 状态 → class 映射 | `statusClass` |
| `ai.js` | 运维助手（本地规则问答，可换流式接口） | `AIAssistant` |
| `server.js` | 零依赖静态服务 + `/api/health`、`/api/snapshot`、`/api/accounts`、`/api/infra` 数据接口 | — |

---

## 3. 数据流

```
buildModels()                     // 36 条模型对象，含已接入/待接入
   ▼
bindSlots(models, slots)           // library 产出的机柜槽位 → 每个模型一整排
   ▼
createModelLayer(models)           // 3D 灯带/光柱/拾取代理，挂到 viewer.scene
   ▼
createCircuitLayer(models)         // 地面支路 + 接点，挂到 viewer.scene
   ▼
createDataFlow(circuits, models)   // 干线粒子，挂到 viewer.scene
createCoreLayer(models)            // 核心外圈芯片/刻度/波纹，挂到 viewer.scene
createCityContext()                // 园区城市/道路/数据卡车/绿化/水系，挂到 viewer.groups.context
createDataCampus()                 // 数据中心/算力中心/数据大道/枢纽卡车/无人机，挂到 viewer.groups.logistics
   ▼
viewer.modelsLayer.models          // 运行时唯一数据源
   ├─ dashboard.refresh()          // summarize → KPI；circuits/flow/core 三层 sync()
   ├─ workspace.render()           // 顶部工作区打开时，按当前模型重算页面
   ├─ detail.renderModel/Pending   // 选中态
   └─ tip.showTip                  // 悬停态；同时 circuits/flow setFocus
```

- **真实数据**：`main.js` 在场景就绪后调 `fetchLiveSnapshot()` → `applyLiveSnapshot()`，按模型名归一化匹配机柜；匹配上的覆盖 `tokensToday / hourly / usedMonth / costMonth / rpm / p95 / errRate / updated`，未匹配的 `clearMetrics()` 回「待接入」。随后 `modelsLayer.refresh()`、`dashboard.refresh()`、`workspace.render()`。成功每 60 秒静默轮询。
- **数据源**：`server.js` 的 `/api/snapshot` 调 `server/live-data.js`；`DATA_SOURCE=litellm` 时拉 `/v1/models` + `/spend/logs/v2`，`file` 时读 `data/live-snapshot.json`，失败返回 502，前端保留演示数据并把顶栏改成「演示数据」。
- **账户数据**：`/api/accounts` 调 `server/accounts.js`，并发请求 `server/providers/*`。每家独立 catch，返回 `ok / partial / manual / unconfigured / error`；Key 只回掩码，余额与用量做币种归一。`?refresh=1` 跳过 5 分钟缓存。
- **基础设施**：`/api/infra` 调 `server/infra.js`，并行采集 `storage` 与 `compute`，缓存 90 秒。存储 `local` 用 `statfs` + `readdir`，`webdav` 用 `PROPFIND Depth:1`；算力 `ssh` 用系统 ssh 执行 `nvidia-smi / nproc / free / df / uptime`，`agent` 请求 GPU 服务器上的 `/metrics`。单边失败只影响自己的卡片，不拖垮另一边。
- **枢纽点击**：`viewer.select(hub)` → `onSelect(meta)`，`meta.type === 'hub'` 时右栏走 `detail.renderHub()`，同时 `workspace.open('infra', { focus: hub })` 打开基础设施页并高亮对应卡片。
- **选中**：`viewer.select(obj)` → `onSelect(meta)` → `detail` 渲染；`meta.type === 'model'` 才走模型卡。
- **悬停**：`viewer._hoverModel()` 先做 raycast，再按「灯带屏幕投影离鼠标最近」选模型，避免多层串模型。
- **接入**：`activateModel()` 生成指标并写入 `aimc.connected.v1`，随后 `modelsLayer.refresh(m)` 点亮灯带，`dashboard.refresh()` 重算 KPI 并同步地面线路。
- **线路状态**：`circuits.sync(models)` 以 `connected && (tokensToday>0 || rpm>0)` 判定“使用中”，亮线与暗线的透明度约 0.3 / 0.08；悬停时 `setFocus(id)` 把该条支路提到 0.95。
- **粒子 / 芯片**：同一判定下，`dataFlow` 每模型生成 2–8 个数据包，`coreLayer` 生成一个公转芯片；RPM 越高粒子越多、越快。
- **交互**：双击机柜 → `_pick` + `focusSelected()`；小地图点击 → `_jumpFromMinimap()`；`ui/controls.js` 绑定 1–5 / F / C / Esc。
- **园区图层**：`viewer.groups.context` 由 `cityContext.group` 提供，图层开关按 `data-layer="context"` 直接切 `visible`；动画在渲染帧调 `cityContext.update(time, dt)`。
- **数据枢纽**：`viewer.groups.logistics` 由 `dataCampus.group` 提供，图层开关按 `data-layer="logistics"` 切显隐；每帧调 `dataCampus.update(time, dt)` 驱动卡车与无人机。三枢纽路径为：`DATA (-52,40) ↔ CORE (0,40) ↔ COMPUTE (52,40)`，卡车每到一个枢纽就随机换下一站。

### 持久化

| 键 | 内容 | 写入方 |
| --- | --- | --- |
| `aimc.connected.v1` | 已接入模型 id 数组 | `data/registry.js` |
| `aimc.folds.v1` | 各折叠块开合状态 | `ui/folds.js` |
| `aimc.theme.v1` | 主题：`dark` / `light` | `ui/theme.js` |

---

## 4. 三枢纽坐标

| 对象 | 世界坐标 / 尺寸 | 说明 |
| --- | --- | --- |
| 数据中心 | 中心 `(-75, 40)`，主体 36×30，高约 19.5m | 青色肋条立面、阶梯机房、东侧装卸口、屋顶航标 |
| 算力中心 | 中心 `(75, 40)`，主体 38×30，高约 22.7m | 石墨色机身、暖色鳍片、三座冷却塔、西侧装卸口 |
| 逻辑核心 | 主楼中心 `(0, 0)` | 原有 AI 机房，保持不动 |
| 地面枢纽 | `(-52, 40)` / `(0, 40)` / `(52, 40)` | DATA / CORE / COMPUTE，发光环半径 5.2m |
| 数据大道 | 中心 `(0, 40)`，114×10 | 连接两座辅楼立面，带边线与虚线 |
| 枢纽卡车 | 6 台，起点/终点为三个地面枢纽 | 每次到站随机换下一站，速度 5.2–9.7 m/s，车道偏移 1.7–2.4m |
| 无人机航点 | `(-75, 25.2, 40)` / `(0, 16.6, 0)` / `(75, 32.0, 40)` | 10 台，速度 9–15 m/s，弧高 11–23m |

> 两座辅楼挂在 `data.group` / `compute.group` 内，内部几何仍用 `-140 / 140` 的局部坐标；通过 `data.position.x = 65`、`compute.position.x = -65` 平移到主楼两侧，改动内部造型时不需要换算世界坐标。

---

## 5. 运行时调试入口

浏览器控制台可用：

- `window.__viewer`：`Viewer` 实例，`__viewer.modelsLayer.models` 是全部模型，`__viewer.select()` / `focusSelected()`。
- `__viewer.circuits.entries`：`Map<modelId, { mesh, mat, pads, active, phase }>`，可直接改 `mat.opacity` 或调用 `sync()` / `setFocus()` 调试线路。
- `__viewer.flow.mesh.count`：当前数据包数量；`__viewer.coreLayer.group`：核心增强层，芯片是 `OctahedronGeometry` 的 InstancedMesh。
- `__viewer.cityContext.stats`：园区统计 `{ blocks, trees, lamps, roads, trucks }`；`__viewer.groups.context` 可整体显隐。
- `__viewer.dataCampus.stats`：三枢纽统计 `{ trucks: 6, drones: 10, hubs: 3 }`；`__viewer.dataCampus.trucks / drones` 可查每台车的起点、终点、路径进度与每台无人机的飞行参数。
- `__viewer.dataCampus.picks`：数据中心 / 算力中心的透明拾取代理；`__viewer.select(picks[0])` 可直接模拟点击枢纽。
- `__viewer.groups.logistics`：数据中心、算力中心、数据大道、卡车、无人机与枢纽标记的总组。
- `__viewer.cityContext.update(t, dt)`：手动推进风扇、水波与卡车；卡车状态在模块内部，不对外暴露。
- `__viewer.preset`：当前视角名（`persp / campus / top / section / atrium`）。
- `window.__summary`：最近一次汇总结果（Token、余额、风险、24h 曲线）。
- 每个模型对象带 `bands / beam / ring / rowInfo / plate`，可直接查 3D 绑定。

---

## 6. 常见改动指引

| 想做的事 | 改哪里 |
| --- | --- |
| 增删模型、改上下文/单价 | `data/catalog.js` 的 `MODELS`，注意与 `PROVIDERS` 顺序对齐 |
| 调整哪些模型默认待接入 | `data/catalog.js` 的 `PENDING` |
| 改演示用量/异常样本 | `data/metrics.js`、`catalog.js` 的 `OVERRIDES` |
| 改 KPI/供应商/风险算法 | `data/registry.js` 的 `summarizeModels()` |
| 改机柜造型（门框、风栅、层板、LED） | `library.js` 的 `buildShelfUnit()` |
| 改灯带/光柱/空槽环 | `scene/modelLayer.js` |
| 改地面电路走向/线宽/点亮阈值 | `scene/circuits.js` 的 `modelPaths()`、`WIRE_W`、`isActive()` |
| 改粒子密度/速度/颜色 | `scene/dataFlow.js` 的 `build()` 中 `count`、`speed`、`STATUS_STYLE` |
| 改核心芯片/刻度/波纹 | `scene/coreLayer.js` 的 `sync()`、`update()` |
| 改城市街区/绿化/水系/停车/配套 | `scene/cityContext.js` 的 `blocks` 网格、`trees`、`water`、`lot`、能源站/运维中心坐标 |
| 加城市道路/改车道线 | `scene/cityContext.js` 的 `cityRoads` 数组与 `dashSpots` |
| 改数据卡车数量/路线/速度 | `scene/cityContext.js` 的 `truckCount`、`campusRoute` / `cityRoute`、`trucks` 速度与 `lane` 偏移 |
| 改货柜 DATA 涂装 | `scene/cityContext.js` 的 `cargoTex` Canvas |
| 改数据中心 / 算力中心造型、灯带、标牌 | `scene/dataCampus.js` 的 `data / compute` 组、`addSign()`、`dataTrim / computeTrim` |
| 改三枢纽卡车数量 / 路线 / 速度 | `scene/dataCampus.js` 的 `truckCount`、`rawPaths`、`hubPositions`、`trucks` 速度与 `lane` |
| 改无人机数量 / 屋顶航点 / 弧高 | `scene/dataCampus.js` 的 `droneCount`、`droneHub`、`dr.arc / speed` |
| 改三枢纽图层名称 / 计数 | `index.html` 的 `data-layer="logistics"` 行；场景图层 badge 数量 |
| 改园区环道/斑马线 | `scene/cityContext.js` 的 `strip()` 与 `dashes` |
| 改相机初始/园区视角 | `viewer.js` 顶部 `PRESETS`；`maxDistance` 在同文件相机初始化处 |
| 改小地图范围 | `viewer.js` 的 `_drawMinimap()` / `_jumpFromMinimap()` 中 `scale = W / 340` 与 clamp |
| 改悬停卡内容 | `ui/tip.js` |
| 改详情卡字段 | `ui/detail.js` + `index.html` 对应节点 |
| 改折叠行为 | `ui/folds.js` |
| 改深/浅色配色 | `assets/css/app.css` 顶部令牌 + 文件末尾 `[data-theme="light"]` 覆盖块；切换逻辑在 `ui/theme.js` |
| 调 3D 亮度 / 昼夜背景 | `viewer.js` 的 `setHour()`：灯光强度、背景/雾色、曝光都在这里 |
| 改城市材质明暗 | `scene/cityContext.js` 的楼体、道路、绿化、水系材质色与 `emissiveIntensity` |
| 改真实数据源 / 字段映射 | `server/live-data.js` 的 `buildSnapshot` 与 `assets/js/data/live.js` 的 `applyLiveSnapshot`；配置见 `.env.example` |
| 改顶部页签内容 / 新增页签 | `ui/workspace.js` 的 `TABS`、`renderModels/renderUsage/renderKeys/renderBilling/renderInfra`；`index.html` 的 `.nav-item[data-tab]` |
| 改存储接入（本地 / WebDAV） | `server/infra.js` 的 `localStorage()` / `webdavStorage()`；配置见 `.env.example` 的 `STORAGE_*` |
| 改算力接入（SSH / Agent） | `server/infra.js` 的 `sshCompute()` / `agentCompute()` / `parseSsh()`；Agent 在 `server/agent/gpu-agent.js` |
| 改 3D 枢纽点击 | `scene/dataCampus.js` 的 `dataPick / computePick`；`viewer.js` 把 `dataCampus.picks` 加入 `library.pickables` |
| 改基础设施卡片样式 | `app.css` 末尾 `.infra-*` 区块 |
| 改模型行点击行为 | `ui/workspace.js` 的 `rows.addEventListener`；当前复用 `viewer.select()` + `focusSelected()` |
| 改工作区玻璃面板样式 | `app.css` 末尾 `.workspace / .ws-*` 区块 |

---

## 7. 约定

- 所有路径使用相对 ESM（`./`、`../`），**不要**引入构建工具；新增依赖需同时放进 `vendor/` 并改 `importmap`。
- 业务常量只放 `data/catalog.js`，不要在 UI 里硬编码模型名。
- 3D 与 DOM 解耦：`scene/` 不碰 DOM，`ui/` 不直接改几何。
- 新增面板字段时，同步更新 `index.html`、`detail.js`、`app.css` 三处。
- 每次迭代在 `docs/summaries/` 留一份总结（改了什么、怎么验证、遗留问题）。

---

## 8. 自检清单

1. `node server.js` → `http://localhost:5173` 能打开，控制台无报错。
2. 36 个模型、28 已接入 / 8 待接入，KPI 与场景计数一致。
3. 悬停任意机柜出现信息卡，且模型名与所在排一致。
4. 点选待接入机柜 → “接入模型” → 计数 +1，刷新后仍保持。
5. 折叠五个功能区、右栏两块、左右栏收起均正常。
6. 顶视 / 园区 / 剖面 / 线框 / 截图可用；园区视角能看清环道、城市街区、道路和行驶中的数据卡车。
7. 右上角主题按钮可切换深浅色，刷新后保持；浅色下正文、边框、图表仍然可读；3D 视口保持深色。
8. 勾掉「园区环境」后城市与配套全部隐藏，勾回恢复；控制台无报错。
9. 默认视角能看到主楼、数据中心、算力中心三座建筑；勾掉「数据枢纽」后两座辅楼、道路、卡车与无人机一起隐藏，勾回恢复。
10. 顶栏六个页签可切换：总览返回驾驶舱；模型 / 用量 / 密钥 / 账单 / 基础设施分别打开工作区，筛选、搜索、模型定位、Esc 关闭均正常；深浅主题下文字与表格可读。
11. 真实数据：`DATA_SOURCE=litellm` 或 `file` 时，`/api/snapshot` 有模型，顶栏显示「实时网关 / N 模型」，模型表 Token / 成本变化；`DATA_SOURCE=demo` 或接口失败时显示「演示数据 / DEMO」，3D 场景不空白。
12. 账户数据：`/api/accounts` 返回 `providers` 数组；未配置的平台是 `unconfigured`，已配置的至少能拿到余额或用量；响应中不能出现完整 Key。
13. 基础设施：未配置时 `/api/infra` 两边都是 `unconfigured`；配置本地目录后数据中心显示容量与文件；配置 Agent 后算力中心显示 CPU / 内存 / 磁盘与逐卡 GPU；点击 3D 数据中心或算力中心会打开「基础设施」页并聚焦对应卡片。
