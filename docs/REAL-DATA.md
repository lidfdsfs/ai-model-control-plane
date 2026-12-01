# 接入真实模型数据

## 现在页面里的数据是怎么来的

| 层 | 文件 | 现状 |
| --- | --- | --- |
| 模型目录 | `assets/js/data/catalog.js` | 写死 36 个模型、12 家供应商、单价、上下文长度 |
| 运行指标 | `assets/js/data/metrics.js` | 用随机种子生成 Token、额度、余额、RPM、P95 |
| 汇总 | `assets/js/data/registry.js` | 把模型汇总成左栏 KPI / 风险数 |

所以「模型名、机柜、层级」目前是场景设定，Token / 成本 / 请求数可以换成真实数据，但不会自动长出新机柜。

## 推荐架构：前端 → 本项目 Node 服务 → AI 网关

```
浏览器 / three.js
      │  GET /api/snapshot
      ▼
server.js（本地 Node，持有密钥）
      │  /v1/models + /spend/logs/v2
      ▼
LiteLLM / One-API / New API 网关
      │
      ├─ OpenAI
      ├─ Anthropic
      ├─ DeepSeek
      ├─ 豆包 / 通义 / Kimi / 智谱 / MiniMax
      └─ Ollama / vLLM / 自建微调
```

不要在浏览器里直接填各家 API Key：会暴露在 DevTools、会被 CORS 拦、也拿不到组织级账单。真实 Key 只放在服务端 `.env`。

## 已实现的接入层

新增：

- `server/live-data.js`：读取 `.env`，调用网关，归一化成前端快照。
- `server.js`：新增 `GET /api/health`、`GET /api/snapshot`。
- `assets/js/data/live.js`：前端拉快照，覆盖模型指标、刷新 3D 灯带 / 左栏 / 工作区，60 秒轮询。
- `.env.example`：配置模板。

支持三种 `DATA_SOURCE`：

| 值 | 说明 |
| --- | --- |
| `demo` | 默认，保留演示数据，不请求网关 |
| `litellm` | 从 LiteLLM 拉模型清单和 spend logs |
| `file` | 读取一份已归一化的 JSON 快照 |

### 1. 用 LiteLLM 网关（推荐）

LiteLLM 把 100+ 供应商统一成 OpenAI 协议，并记录每次请求的 `model`、`total_tokens`、`spend`、`startTime`。

安装/启动 LiteLLM 后，把模型别名配成和本项目机柜一致：

```yaml
model_list:
  - model_name: "GPT-4.1"              # 必须能对上 catalog 里的名字
    litellm_params:
      model: openai/gpt-4.1
      api_key: os.environ/OPENAI_API_KEY

  - model_name: "Claude-3.7-Sonnet"
    litellm_params:
      model: anthropic/claude-3-7-sonnet-20250219
      api_key: os.environ/ANTHROPIC_API_KEY

  - model_name: "DeepSeek-V3"
    litellm_params:
      model: deepseek/deepseek-chat
      api_key: os.environ/DEEPSEEK_API_KEY

  - model_name: "Doubao-Seed-1.6"
    litellm_params:
      model: volcengine/doubao-seed-1-6
      api_key: os.environ/ARK_API_KEY

  - model_name: "FT-Library-7B"
    litellm_params:
      model: openai/ft-library-7b
      api_base: http://127.0.0.1:8000/v1
      api_key: dummy
```

然后：

```powershell
Copy-Item .env.example .env
notepad .env
```

填写：

```ini
DATA_SOURCE=litellm
LLM_GATEWAY_URL=http://127.0.0.1:4000
LLM_GATEWAY_KEY=sk-你的LiteLLM管理员Key
USD_TO_CNY=7.2
```

重启：

```powershell
Set-Location "C:\Users\林\Desktop\AI模型管理台"
node server.js
```

验证：

```powershell
Invoke-RestMethod http://localhost:5173/api/health
Invoke-RestMethod http://localhost:5173/api/snapshot
```

`/api/snapshot` 返回 `source: "gateway:litellm"` 即成功。页面顶栏会从「演示数据 / DEMO」变成「实时网关 / N 模型」。

### 2. 用文件快照（任何系统都能接）

如果数据已经在自己的数据库、Prometheus、Excel 导出或内部接口里，写一份 JSON 到 `data/live-snapshot.json`：

```json
{
  "source": "internal-billing",
  "generatedAt": "2026-12-01 18:00:00",
  "models": [
    {
      "name": "GPT-4.1",
      "provider": "OpenAI",
      "available": true,
      "tokensToday": 180000,
      "tokensMonth": 2400000,
      "hourly": [0,0,0,0,0,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19],
      "requests24h": 480,
      "rpm": 12.5,
      "p95": 620,
      "errRate": 0.4,
      "costMonthCny": 264,
      "costTodayCny": 19.8,
      "updated": "2026-12-01 18:00:00"
    }
  ]
}
```

配置：

```ini
DATA_SOURCE=file
SNAPSHOT_FILE=./data/live-snapshot.json
```

之后用任意脚本（定时任务、Python、内部 ETL）覆盖这个文件即可，前端 60 秒刷新一次。

## 名字怎么对上机柜

`live.js` 会把名字归一化后匹配：

- `GPT-4.1` → `gpt41`
- `gpt-4.1-2025-04-14` → `gpt4120250414`，再按前缀匹配回 `gpt41`
- `Claude-3.7-Sonnet` / `claude-3-7-sonnet` → `claude37sonnet`
- `Doubao-Seed-1.6` / `doubao-seed-1-6` → `doubaoseed16`

匹配上的模型：覆盖 Token、24h 曲线、成本、RPM、P95、错误率、更新时间，点亮机柜灯带，刷新左栏和工作区。

匹配不上的网关模型：不会硬塞进 36 个机柜，只在 toast 和顶栏 `title` 里提示「未映射 N 个」。要展示它们，需要下一步把机柜改成由模型清单动态生成。

## 哪些能真，哪些还不能

| 指标 | 状态 |
| --- | --- |
| 模型是否在线 | 真，来自 `/v1/models` |
| 今日 / 本月 Token | 真，来自 spend logs |
| 请求数、RPM、错误率 | 真，按日志聚合 |
| P95 延迟 | 真，用 `endTime - startTime` 计算 |
| 本月 / 今日成本 | 真，LiteLLM 的 `spend` × 汇率 |
| 账户余额 | 网关不按模型返回，页面显示「—」 |
| 月度额度 | 仍用 catalog 的分层额度，可改成自己的预算表 |
| API Key | 网关托管，页面不再展示假 Key |

## 直连各家官方 API 的情况

如果不用网关，只能逐家接：

- OpenAI：`GET /v1/organization/usage/completions` 按模型聚合 Token 和请求数；`GET /v1/organization/costs` 取成本。需要组织管理员 Key。
- Anthropic：组织级 usage / cost report，需要 Admin Key。
- DeepSeek、豆包、通义、Kimi、智谱、MiniMax 等不一定提供公开的按模型用量 API，通常要看控制台账单或自己埋点。
- Ollama / vLLM：没有统一计费，建议在网关或推理服务前记录 token usage。

所以 12 家供应商混在一起时，网关是唯一低成本的统一口径。直连方案需要 12 套适配器，且余额无法统一。

逐家的 Key 列表、余额、用量接口和调用方式见 [`PROVIDER-ACCOUNT-APIS.md`](./PROVIDER-ACCOUNT-APIS.md)。

## 基础设施数据：网盘与 GPU 服务器

基础设施和模型用量是两条独立数据线，走 `/api/infra`：

| 目标 | 接入方式 | 关键配置 |
| --- | --- | --- |
| 数据中心 · 网盘 | WebDAV `PROPFIND Depth:1` | `STORAGE_MODE=webdav`、`STORAGE_WEBDAV_URL/USER/PASS/PATH` |
| 数据中心 · 本地 / 挂载盘 | `statfs` + `readdir` | `STORAGE_MODE=local`、`STORAGE_LOCAL_PATH` |
| 算力中心 · Linux 服务器 | 系统 `ssh` + `nvidia-smi` 等命令 | `COMPUTE_MODE=ssh`、`COMPUTE_SSH_HOST/USER/PORT/KEY` |
| 算力中心 · GPU Agent | HTTP `/metrics` | `COMPUTE_MODE=agent`、`COMPUTE_AGENT_URL/TOKEN` |

> 阿里云盘官方不直接暴露 WebDAV，通常需要 AList / CloudDrive 转接，或把同步盘挂载成本地盘符。

几条边界：

- WebDAV 不返回网盘配额，只能统计目录内可见文件总大小，页面会明确标注。
- 本地目录的容量是“所在磁盘卷”的容量，不是目录自身大小；文件列表只列前 12 项。
- SSH 方案按 Linux 编写；Windows 服务器请改用 Agent。
- GPU Agent 无第三方依赖，复制 `server/agent/gpu-agent.js` 到 GPU 服务器，`node gpu-agent.js` 即可；建议加 `AGENT_TOKEN` 并只开内网。
- 没有配置时返回 `unconfigured`，不会生成假容量或假 GPU。

```powershell
Invoke-RestMethod http://localhost:5173/api/infra
Invoke-RestMethod "http://localhost:5173/api/infra?refresh=1"
```

## 安全

- `.env` 已在 `.gitignore` 中，不要提交。
- 前端只拿聚合快照，不拿 Key。
- `/api/snapshot` 只读；如果要公网部署，必须在前面加登录和访问控制。
- LiteLLM 使用 master key 才能读 spend logs，生产环境建议单独建只读管理 Key。

## 下一步

1. 把 `catalog.js` 的 36 个模型改成从网关 `/v1/models` 动态生成，机柜按数量自动排布。
2. 接 LiteLLM `/key/info` 或团队预算，补上真实余额 / 月度预算。
3. 把 60 秒轮询改成 SSE，网关推送实时事件。
4. 工作区增加「未映射模型」列表，允许手动绑定到机柜。
