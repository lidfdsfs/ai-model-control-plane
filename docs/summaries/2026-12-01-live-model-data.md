# 2026-12-01 · 接入真实模型数据

## 本轮目标

用户追问「怎么接入真实的模型数据」。此前完成的是顶部页签可用化，但页面里的 Token、余额、Key 仍是 `metrics.js` 程序化演示数据。

## 结论

真实数据走 **浏览器 → 本项目 Node 服务 → AI 网关**，不把各家 API Key 放前端。

- 前端只请求同源 `/api/snapshot`。
- Node 服务读取 `.env` 中的网关地址与管理员 Key，调用 LiteLLM `/v1/models` 和 `/spend/logs/v2`。
- 服务端把模型清单与日志归一化成统一快照，前端按名字匹配到现有 36 个机柜。
- 没有网关时保留 `DATA_SOURCE=demo`，页面显示「演示数据 / DEMO」，不空白。

## 新增文件

- `server/live-data.js`：`.env` 解析、LiteLLM 拉取、分页、24h/今日/本月聚合、P95、错误率、成本换算、缓存与健康检查。
- `assets/js/data/live.js`：拉快照、名字归一化、覆盖模型指标、清空未匹配机柜、更新顶栏徽标、60 秒轮询。
- `.env.example`：`DATA_SOURCE` / `LLM_GATEWAY_URL` / `LLM_GATEWAY_KEY` / `USD_TO_CNY` 等。
- `.gitignore`：忽略 `.env` 与 `data/live-snapshot.json`。
- `docs/REAL-DATA.md`：三种接入方式、LiteLLM 别名配置、文件快照 schema、能力边界、安全说明。

## 改动

- `server.js`：新增 `GET /api/health`、`GET /api/snapshot`，静态文件路由不变；启动日志打印数据源。
- `assets/js/main.js`：场景就绪后异步 `loadLive()`；成功后覆盖数据并每 60 秒静默刷新；失败保留演示数据。
- `assets/js/data/registry.js`：`summarizeModels()` 优先使用网关返回的 `costMonth / costToday`；新增 `balanceKnown`、`providerCount`、`liveCount`。
- `assets/js/data/live.js`：`available=false` 的模型按待接入处理；`balance=null`，页面显示「—」，因为 LiteLLM 不按模型返回余额。
- `assets/js/ui/dashboard.js`：余额未知时 KPI 显示「—」，副文案「网关未提供余额」；供应商数不再写死 12。
- `assets/js/ui/detail.js` / `tip.js` / `workspace.js`：余额未知时显示「—」。
- `assets/js/ai.js`：新增 `refreshGreeting()`，真实数据覆盖后重写首条欢迎语，不再停留在 28 模型 / 40% 的旧演示口径。
- `index.html`：顶部状态容器增加 `id="liveState"`。

## 数据口径

- 模型在线：`/v1/models`。
- 今日 / 本月 Token：spend logs 按本地日期与月初聚合。
- 请求数 / RPM / 错误率：按 24h 日志窗口聚合；RPM 为 24h 平均每分钟请求数。
- P95：日志 `endTime - startTime` 的 95 分位；没有结束时间则 0。
- 成本：LiteLLM `spend`（美元）× `USD_TO_CNY`。
- 余额：网关不提供按模型余额，显示「—」。
- 月度额度：仍沿用 `catalog.js` 的分层额度，后续可换成真实预算表。

## 名字匹配

归一化后比较：小写、去掉非字母数字。

- `GPT-4.1` 与 `gpt-4.1-2025-04-14` → 前缀匹配 `gpt41`。
- `Claude-3.7-Sonnet` 与 `claude-3-7-sonnet` → `claude37sonnet`。
- `Doubao-Seed-1.6` 与 `doubao-seed-1-6` → `doubaoseed16`。

没匹配上的网关模型不塞进机柜，只在 toast 与顶栏 `title` 里提示「未映射 N 个」。

## 验证

用本地 mock LiteLLM（`%TEMP%\dt-verify\mock-litellm.js`，端口 4100）返回 6 个模型、48 条日志：

- `/api/snapshot`：`source: gateway:litellm`，6 个模型，48 请求，成本 ¥272。
- 前端：匹配 5 个机柜（GPT-4.1、Claude-3.7-Sonnet、DeepSeek-V3、Doubao-Seed-1.6、FT-Library-7B），31 个未匹配回到待接入；`my-private-model` 未映射。
- 顶栏：`实时网关 | 5 模型`。
- DeepSeek-V3 错误率 12.5% → 状态「异常」，灯带转红。
- 账户余额：`—`，副文案「网关未提供余额」。
- AI 欢迎语刷新为「已接入 5 个模型 · 31 个货架待接入」。
- 模型工作区 36 行，未匹配行 Token 为「—」，状态「待接入」。
- `pageerror` / `console.error` 均为 0。
- 演示模式（5174）4.5s 后：`演示数据 | DEMO`、28 已接入、余额 ¥32,897、AI 为 28 模型口径，0 报错。

## 已知边界

- 3D 机柜仍是固定 36 个，不能自动根据网关模型数量生成。
- 余额、按模型月度预算未接；需要 LiteLLM `/key/info` 或团队预算接口。
- 文件模式不会自动更新，需要外部 ETL 覆盖 `data/live-snapshot.json`。
- LiteLLM spend logs 的时间边界按本机 `APP_TZ` 处理；跨时区部署要核对网关口径。
- `/api/snapshot` 目前无鉴权，只适合本机 / 内网；公网部署必须加登录和访问控制。

## 下一步

1. 模型清单驱动机柜生成，替代固定 36 个。
2. 接 `/key/info` 补余额与预算。
3. 60 秒轮询改 SSE。
4. 工作区加「未映射模型」列表，支持手动绑定机柜。
