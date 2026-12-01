# AI 模型管理台 · 数字孪生（前端）

<p align="center">
  <img src="docs/screenshots/overview.png" alt="AI 模型管理台总览：三枢纽数字孪生园区" width="100%" />
</p>

面向多模型接入的 **AI 模型控制台**：three.js + WebGIS 搭出的「智算机房」数字孪生。
**一排机柜 = 一个模型**，机柜顶部灯带就是该模型的健康度与额度水位；右侧面板负责 Token 用量、额度、余额与 API Key。

![Node.js](https://img.shields.io/badge/Node.js-18%2B-3c873a?style=flat-square)
![three.js](https://img.shields.io/badge/three.js-r160-111?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-55f0dc?style=flat-square)

**在线体验**：https://37mx2spyuock3q3ifhn.traesite.cn/ · **GitHub**：https://github.com/lidfdsfs/ai-model-control-plane

> 线上演示是早期版本，基础设施页需要本地运行最新代码；默认是演示数据，`DATA_SOURCE=litellm` 或 `file` 后可接入真实网关的模型清单、Token、请求与成本，见 [docs/REAL-DATA.md](docs/REAL-DATA.md)。未匹配到机柜的模型保持「待接入」。

## 界面预览

| 模型目录 | 用量分析 |
| --- | --- |
| ![模型目录](docs/screenshots/models.png) | ![用量分析](docs/screenshots/usage.png) |
| **密钥库** | **费用账单** |
| ![密钥库](docs/screenshots/keys.png) | ![费用账单](docs/screenshots/billing.png) |
| **数据中心接入** | **GPU 算力接入** |
| ![数据中心](docs/screenshots/infra.png) | ![GPU 算力](docs/screenshots/infra-gpu.png) |

> GPU 图为 Agent 接口的示例数据；真实数值来自你自己的服务器。数据中心图为本地目录接入示例。

---

## 快速运行

需要 Node.js 18+（仅用于起一个零依赖静态服务）。

```bash
start.bat          # 双击启动并自动打开浏览器
node server.js     # 或者手动启动，默认 http://localhost:5173
```

不要直接双击 index.html：ES Module + importmap 必须通过 http 访问。

### 接入真实数据

```bash
copy .env.example .env    # 填 LLM_GATEWAY_URL / LLM_GATEWAY_KEY
# DATA_SOURCE=litellm 后重启 node server.js
```

- `litellm`：拉网关 `/v1/models` + `/spend/logs/v2`，Token、RPM、P95、错误率、成本变真实。
- `file`：读 `data/live-snapshot.json`，适合内部计费 / Prometheus / ETL。
- 前端只请求同源 `/api/snapshot`，Key 不离开 Node 服务。
- 顶栏显示「实时网关 / N 模型」；匹配不上的模型只提示未映射，不伪造数据。

完整字段、LiteLLM 别名配置和已知边界见 [docs/REAL-DATA.md](docs/REAL-DATA.md)。

### 账户级 Key / 余额 / 用量

`/api/accounts` 按平台返回账号级数据，和网关的“按模型用量”是两条线：

```bash
# 填 .env 里的 DEEPSEEK_API_KEY / MOONSHOT_API_KEY / OPENAI_ADMIN_KEY 等
curl http://localhost:5173/api/accounts
curl http://localhost:5173/api/accounts/deepseek?refresh=1
```

- 没配置的平台返回 `unconfigured`，不会拖垮整体。
- Key 只返回掩码、ID、状态，不返回明文。
- 单家失败保留上次成功值并标记 `stale`。
- 接口矩阵与 curl 示例见 [docs/PROVIDER-ACCOUNT-APIS.md](docs/PROVIDER-ACCOUNT-APIS.md)。

### 基础设施接入

数据中心和算力中心不再只是场景摆件，顶栏「基础设施」页会展示真实容量、文件、CPU / 内存 / 磁盘与 GPU 指标：

```bash
# 数据中心：本地挂载目录（网盘同步盘、挂载盘、NAS 都适用）
STORAGE_MODE=local
STORAGE_LOCAL_PATH=D:\CloudDrive

# 或 WebDAV（AList、Nextcloud 等；阿里云盘可经 AList 或挂载盘）
STORAGE_MODE=webdav
STORAGE_WEBDAV_URL=https://your-webdav.example.com/dav/
STORAGE_WEBDAV_USER=...
STORAGE_WEBDAV_PASS=...
STORAGE_WEBDAV_PATH=/

# 算力中心：SSH 直连 Linux 服务器
COMPUTE_MODE=ssh
COMPUTE_SSH_HOST=10.0.0.12
COMPUTE_SSH_USER=root
COMPUTE_SSH_KEY=C:\Users\你\.ssh\id_ed25519

# 或 GPU Agent（在 GPU 服务器运行 server/agent/gpu-agent.js）
COMPUTE_MODE=agent
COMPUTE_AGENT_URL=http://10.0.0.12:9101/metrics
COMPUTE_AGENT_TOKEN=可选
```

- 没配置时返回 `unconfigured`，页面显示配置示例，不伪造数据。
- 本地目录的容量按所在磁盘卷统计；文件列表只列当前目录前 12 项。
- WebDAV 不返回配额，容量位置显示目录内可见文件总大小，并明确标注。
- SSH 方案按 Linux 命令采集：`nvidia-smi`、`nproc / lscpu`、`free`、`df`、`uptime`；Windows 服务器请改用 Agent。
- Agent 默认监听 `0.0.0.0:9101`，提供 `/metrics` 与 `/health`；建议只开内网并设置 `AGENT_TOKEN`。
- 接口：`/api/infra`、`/api/infra/storage`、`/api/infra/compute`，均支持 `?refresh=1`。

---

## 界面交互

### 顶部工作区
- 顶栏六个页签已接成真实可用页面，不再只是视觉占位：
  - **总览**：关闭工作区，回到 3D 驾驶舱并恢复默认透视。
  - **模型**：36 个模型的目录，支持全部 / 已接入 / 待接入 / 需处理筛选、关键词搜索；点任意一行会定位到对应 3D 货架并打开右栏详情。
  - **用量**：今日 Token、本月额度、RPM / P95、24h 柱状分布、Token TOP 8 与供应商负载。
  - **密钥**：28 个已接入模型的 Key 状态卡片，支持有效 / 需处理 / 待接入筛选；点卡片定位到模型，复制和轮换仍在右栏详情完成。
  - **账单**：本月 / 今日成本、账户余额、预计可用天数、供应商费用排行、模型成本 TOP 8 与计费口径。
  - **基础设施**：数据中心接网盘 / 本地挂载，算力中心接 SSH 服务器或 GPU Agent；展示容量、文件、CPU / 内存 / 磁盘与逐卡 GPU 利用率。
- 工作区从顶栏下方展开，深色 / 浅色主题自适应；`Esc`、点击遮罩或「返回驾驶舱」都能关闭。
- 页面数据直接读取当前 `viewer.modelsLayer.models`，接入真实网关后替换模型数据源即可复用。

### 折叠
- 左栏五个功能区（今日运行 / 供应商 / 场景图层 / 数据源 / 视图工具）点击标题即可折叠，状态写入 localStorage。
- 右栏「模型详情」「运维助手」同样可折叠；助手收起后只留标题条。
- 视口左右边缘的窄条按钮可整体收起左/右栏，把画面让给 3D。

### 货架 = 模型
- 每排机柜共享一个模型：顶部灯带、数据光柱、拾取代理都按“整排”建。
- 悬停任意机柜弹出信息卡：供应商·模型、层级、上下文、今日 Token、额度占用、余额、单价、P95 / RPM、脱敏 Key。
- 点选任意机柜：右栏回填详情，可定位、复制 / 轮换 Key、截图。
- 待接入的机柜灯带为冷灰、无光柱，悬停显示「待接入」与参考规格；点选后面板给出接入三步与「接入模型」按钮。
- 接入为演示流程：点击后生成一组运行数据、灯带点亮，并写入 localStorage，刷新后仍保持已接入。

### 地面电路
- 场地基准面铺了一层电路底图：横向/纵向主干、中庭环线、机柜脚下的接点。
- 每个模型对应一条独立支路：机柜 → 汇流线 → 主干环线。已接入且有流量时整条线路保持点亮，待接入或零流量保持暗线。
- 悬停某个模型时，它的线路会额外提亮，和机柜灯带形成对应关系。
- 左栏「场景图层 → 地面电路」可整体开关；线路不写入 localStorage，每次按当前模型状态重算。

### 数据流与数字核心
- 使用中的模型，干线上有往返流动的八面体粒子；粒子数量与速度由 RPM 决定，悬停时对应模型流速 ×2.2。
- 中庭核心外新增：双层线框壳、两道倾斜数据环、36 格模型刻度环、28 个使用中模型的公转芯片、垂直光柱、地面扩散波纹与悬浮粒子。
- 芯片颜色跟随模型状态；新接入模型后，粒子与芯片数量立即增加。
- 「数据流粒子」在场景图层里单独开关。

### 园区场景
- 场地从单体机房扩到 520m 数字园区：外围程序化城市街区、园区环道、绿化带、水系岸线、停车区、能源站、运维中心、入口门架与路灯。
- 三座数据枢纽：主楼 `AI 调度核心`、西侧 `DATA CENTER`（数据中心）、东侧 `COMPUTE CENTER`（算力中心）。两座辅楼带独立标牌、装卸口、屋顶机房 / 冷却塔、屋顶航标与地面枢纽光环。
- 数据大道：横贯主楼北侧、连接两座辅楼，带青色边线与车道虚线；地面有三个发光枢纽标记（DATA / CORE / COMPUTE）。
- 枢纽卡车：6 台专用卡车在三个枢纽之间随机往返，货柜印有 `DATA / LINK // 枢纽搬运`，每次到站后随机切换下一站、速度与车道偏移；另有 18 台城市背景卡车沿外围道路循环。
- 枢纽无人机：10 台四旋翼在三座楼顶之间直飞，带旋转桨叶、发光数据载荷和随机换站；默认视角就能看到它们在空中作业。
- 数据枢纽：点击数据中心或算力中心的楼体，右栏会显示枢纽信息，并自动打开「基础设施」页、聚焦对应卡片；楼顶和地面标记仍只作视觉导引。
- `场景图层 → 数据枢纽` 可整体开关数据中心、算力中心、道路、卡车、无人机与枢纽标记。
- 城市道路：南向进场大道、东西干道、两条南北干道与滨水道路，共 9 条（含园区环道），带青色边线和车道虚线。
- 环道、城市窗光、水波、能源站风扇、城市卡车与枢纽物流均为低成本实例化 / 贴图动画；默认视角以「三枢纽 + 数据大道」为主体，点「园区」或按 `2` 可拉远看完整园区。
- 「场景图层 → 园区环境」可单独开关外围城市、道路与背景卡车，不写入 localStorage。

### 高级交互
- 双击机柜：选中并飞近该排机柜；单击仍然只打开详情。
- 小地图点击：把相机平移到对应场地位置，保留当前观察高度与角度；小地图已按园区尺度重绘并加园区外框。
- 键盘：`1/2/3/4/5` 切换透视 / 园区 / 顶视 / 剖面 / 中庭，`F` 聚焦选中机柜，`C` 切换地面电路，`Esc` 取消选择。

### 主题
- 右上角按钮切换深色 / 浅色，状态写入 localStorage，刷新保持。
- 浅色模式覆盖顶栏、左右栏、卡片、浮层、输入框、图表配色；3D 视口保持统一的深蓝夜景，但整体亮度提高，城市、道路、绿化与数据卡车都能看清。
- 主题令牌集中在 `app.css` 顶部，浅色覆盖块在文件末尾。

### 其他
- 顶部 KPI：今日 Token、额度余量、账户余额、风险模型（只统计已接入）。
- 供应商列表：每家显示 `已接入/总数` 与额度均值，点击定位到该供应商最需要关注的模型。
- 底部：24h Token 柱状图、网关指标、正射小地图；视角支持透视 / 顶视 / 剖面 / 漫游。
- 运维助手：额度、余额、Key、本月花费、待接入清单；下方三条风险提示可直接点选对应机柜。

---

## 目录结构

```
.
├─ index.html               # 页面骨架 / importmap / 面板结构
├─ assets/
│  ├─ css/app.css           # 设计令牌、玻璃拟态、折叠与栅格
│  └─ js/
│     ├─ main.js            # 启动顺序与模块接线（~100 行）
│     ├─ core/              # dom / format / store 通用能力
│     ├─ data/              # catalog / metrics / registry / live 数据层
│     ├─ scene/             # modelLayer / circuits / dataFlow / coreLayer / cityContext / dataCampus（三枢纽物流）
│     ├─ ui/                # dashboard / detail / tip / folds / controls / actions / theme / workspace
│     ├─ viewer.js          # 渲染器 / 相机 / 后处理 / 拾取 / 小地图
│     ├─ library.js         # 机房几何：楼板、幕墙、机柜（含门框/风栅/LED）、核心
│     ├─ basemap.js         # 程序化 WebGIS 底图与场地红线
│     └─ ai.js              # 运维助手（本地规则）
├─ vendor/three/            # 本地 three.js r160 + addons
├─ server.js / start.bat     # 静态服务 + /api/snapshot + /api/accounts + /api/infra
├─ server/live-data.js       # LiteLLM / 文件快照归一化
├─ server/accounts.js        # 账户级 Key / 余额 / 用量聚合与缓存
├─ server/infra.js           # 存储（本地/WebDAV）+ 算力（SSH/Agent）采集
├─ server/agent/gpu-agent.js # GPU 服务器采集 Agent（/metrics、/health）
├─ server/providers/         # 各平台 adapter：DeepSeek、Kimi、OpenAI、Anthropic 等
├─ .env.example              # 真实数据配置模板
├─ docs/
│  ├─ preview-*.png         # 预览截图
│  ├─ summaries/            # 每次迭代的总结说明
│  └─ PROJECT-STRUCTURE.md  # 开发者速览：模块职责与数据流
└─ README.md
```

完整的模块职责、数据流与扩展指引见 [docs/PROJECT-STRUCTURE.md](docs/PROJECT-STRUCTURE.md)。

## 模型数据

每个模型包含：`provider / tier / floor / ctx / price`，已接入的还有
`tokensToday / hourly[24] / quotaMonth / usedMonth / usedRatio / balance / keyMasked / keyFull / keyStatus / rpm / p95 / errRate / concurrency / status`。

- `status`：`healthy / warning / critical / pending`，决定灯带颜色与呼吸。
- `bindSlots()` 把模型绑定到 `floor + wing + rowIdx` 的整排机柜，并返回行中心、长度与每个机柜坐标。
- 未接入模型由 `PENDING` 列表决定，接入后通过 `activateModel()` 补齐数据。
- 数据全部集中在 `data/catalog.js`（静态目录）与 `data/metrics.js`（演示指标），替换真实数据只需改这两处。

## 技术要点

- **零构建**：three.js r160、OrbitControls、EffectComposer / UnrealBloomPass 全部在 `vendor/`。
- **实例化**：柜体框架（含踢脚、门框、通风栅、把手、走线槽）、服务器模块、LED 指示灯共 3 个 InstancedMesh；状态灯带按机柜生成。
- **拾取**：模型优先 raycast；每个机柜一个拾取代理，悬停时按“灯带投影最近”判定，避免楼层间串模型。
- **地面电路**：每条模型支路把折线合并成一张带状 BufferGeometry（一次 draw call），接点用 InstancedMesh；线路状态由 `sync()` 在面板刷新时重算，未使用模型不会写 localStorage。
- **数据流**：所有粒子共用一个 InstancedMesh，逐帧按弧长取点，粒子数 73 左右，不新增几何；芯片与刻度环同样走实例化。
- **园区环境**：城市体块、树干/树冠、路灯、停车车辆全部实例化；水面用滚动法线贴图、能源站风扇做轻量旋转，城市窗光用一张程序化 Canvas 同时做 map 与 emissiveMap。
- **数据卡车**：18 台车由 8 组 InstancedMesh 承载，每帧只更新矩阵；货柜用 Canvas 生成 `DATA` 涂装并同时驱动自发光，路线采样在模块内完成，不产生额外 draw call。
- **数据枢纽**：`scene/dataCampus.js` 独立承载数据中心、算力中心、数据大道、6 台枢纽卡车与 10 台无人机。建筑使用共享材质 + 少量 InstancedMesh 装饰灯带；卡车 6 组、无人机 4 组 InstancedMesh；三枢纽路径在每次到站后随机切换，不新增贴图资源。
- **折叠**：`max-height` 过渡 + localStorage 记忆，不依赖第三方组件。
- **真实数据**：`server/live-data.js` 在 Node 侧拉 LiteLLM 的 `/v1/models` 与 `/spend/logs/v2`，归一化成 `/api/snapshot`；`assets/js/data/live.js` 负责名字匹配、覆盖指标、刷新 3D 与工作区，60 秒轮询。
- **基础设施**：`server/infra.js` 统一输出 `{ storage, compute }`；存储支持本地目录与 WebDAV，算力支持 SSH 采集与 GPU Agent。缓存 90 秒，`?refresh=1` 强制刷新；前端只读展示，配置写在 `.env`。
- **3D 枢纽点击**：`scene/dataCampus.js` 为数据中心、算力中心各加一个透明拾取代理，`viewer.js` 把代理加入 pickables；点击后右栏显示枢纽信息，并打开「基础设施」页、聚焦对应卡片。
- **顶部工作区**：`ui/workspace.js` 读取 `viewer.modelsLayer.models` 并复用 `summarizeModels()`，模型 / 用量 / 密钥 / 账单页全部用原生 DOM 渲染，无额外依赖；模型行点击复用 `viewer.select()` + `focusSelected()`，不新增 3D 资源。
- **后处理**：ACESFilmic + Bloom，LED 点与灯带产生辉光。


## 接入真实数据

1. `GET /api/models` 替换 `buildModels()`，返回 `connected`、`quota`、`balance`、`keyStatus`。
2. Token 用量接计费或网关埋点，15s 轮询或 WebSocket；`summarizeModels()` 负责聚合。
3. Key：脱敏串由后端下发，复制走 `GET /api/keys/:id`，轮换走 `POST /api/keys/:id/rotate`。
4. 接入动作：把演示的 `activateModel()` 换成 `POST /api/models/:id/connect`，返回成功后再点亮灯带。
5. AI 助手：`ai.js` 的 `_answer()` 改为流式接口，保留 `viewer.selected` 作为上下文。

## 已知边界

- 默认演示数据下 Key 为假值，不可真实调用；接真实网关或账户后以服务端返回为准。
- 待接入的“接入”只在前端模拟，不产生真实网关配置。
- 地面电路是按机柜排位置生成的示意支路，不是真实综合布线图；换真实拓扑时只需替换 `scene/circuits.js` 的取点逻辑。
- 基础设施默认 `none`，没有真实凭证时只显示配置示例；不会伪造容量、余额或 GPU 数据。
- WebDAV 不返回配额；显示的是目录内可见文件总大小，不是网盘总容量。
- SSH 采集按 Linux 命令编写；Windows 服务器请用 GPU Agent。
- `/api/infra` 与 `/api/accounts` 没有鉴权，只适合本机或可信内网；不要直接暴露到公网。
- 移动端仅收窄面板，未做触控优化。
