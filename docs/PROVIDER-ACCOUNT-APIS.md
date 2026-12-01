# 各家模型平台：Key、余额、用量怎么拿

## 先分清三件事

| 数据 | 能不能用 API 拿 | 说明 |
| --- | --- | --- |
| **API Key 明文** | 大多数不能 | 平台通常只在创建时显示一次，之后只能查 ID、名称、状态。不要指望从列表接口把旧 Key 的 `sk-...` 再读出来。 |
| **余额** | 部分能 | DeepSeek、Kimi、智谱套餐、MiniMax Token Plan 有接口；OpenAI、Anthropic、Gemini 主要看账单或成本，不直接给剩余余额。 |
| **用量 / 成本** | 多数能，但口径不同 | 组织级 Admin API、账单 API、或自建网关日志。各家的时间粒度、时区、币种都不一样。 |

结论：**Key 自己保管，余额和用量按平台分别接；统一展示要靠一个适配层。**

## 平台矩阵

| 平台 | Key 列表 | 余额 | 用量 / 成本 | 需要的凭证 |
| --- | --- | --- | --- | --- |
| **DeepSeek** | 无公开接口 | `GET https://api.deepseek.com/user/balance` | 控制台或自建网关日志 | 普通 API Key |
| **Kimi / Moonshot** | 无公开接口 | `GET https://api.moonshot.cn/v1/users/me/balance` | 控制台 fee-detail；Coding Plan 另有套餐用量接口 | 普通 API Key |
| **智谱 GLM** | 无公开接口 | 现金余额无公开接口；GLM Coding 套餐有额度接口 | 响应 `usage` + 控制台账单 | 普通 API Key |
| **MiniMax** | 无公开接口 | Token Plan：`GET https://www.minimaxi.com/v1/token_plan/remains`；按量钱包仅控制台 | 控制台套餐用量 | Token Plan Key / 普通 Key |
| **OpenAI** | Admin API 可列组织/项目 Key 元数据 | 无公开余额接口 | Usage + Costs API | 组织 Admin Key |
| **Anthropic** | Admin API 可列 Key 元数据 | 无公开余额接口 | Usage + Cost Report | `sk-ant-admin...` |
| **Google Gemini** | Cloud API Keys API 可列元数据，`getKeyString` 可读 Key 字符串（需权限）；AI Studio Key 可能只部分可见 | 无简单余额 API；Prepay 在 AI Studio / Cloud Billing | Cloud Billing / BigQuery 账单导出 | Google Cloud OAuth / 服务账号 |
| **阿里云百炼** | `ListApiKeys` 可列 Key 元数据（新版 Model Studio OpenAPI） | 阿里云 `BssOpenApi.QueryAccountBalance` | 百炼 `GetBillingOverview` / `GetBillingTrend` | 阿里云 AccessKey + RAM 权限 |
| **火山方舟** | `arkcli api apikey.list` 可列 Key 元数据 | `arkcli usage balance` | `arkcli usage stats` / OpenAPI `GetInferenceUsage` | 火山 AccessKey / SSO |
| **私有化 / 自建** | 本地生成 | 无外部余额概念 | vLLM / Ollama / Prometheus | 本地凭证 |

## 可直接用的请求

### DeepSeek 余额

```bash
curl https://api.deepseek.com/user/balance \
  -H "Authorization: Bearer $DEEPSEEK_API_KEY"
```

返回 `is_available`、`balance_infos[].total_balance / granted_balance / topped_up_balance`。

### Kimi 余额

```bash
curl https://api.moonshot.cn/v1/users/me/balance \
  -H "Authorization: Bearer $MOONSHOT_API_KEY"
```

返回 `data.available_balance`、`data.voucher_balance`，单位 USD。

### OpenAI 组织用量 / 成本

```bash
curl "https://api.openai.com/v1/organization/usage/completions?start_time=$(date -d '1 day ago' +%s)&bucket_width=1h&group_by=model" \
  -H "Authorization: Bearer $OPENAI_ADMIN_KEY"

curl "https://api.openai.com/v1/organization/costs?start_time=$(date -d '30 days ago' +%s)&bucket_width=1d" \
  -H "Authorization: Bearer $OPENAI_ADMIN_KEY"
```

Key 列表：

```bash
curl "https://api.openai.com/v1/organization/admin_api_keys?limit=20" \
  -H "Authorization: Bearer $OPENAI_ADMIN_KEY"
```

只用于拿 ID、名称、创建时间、状态；不要假设能拿到明文。

### Anthropic Key 列表 / 用量 / 成本

```bash
curl "https://api.anthropic.com/v1/organizations/api_keys?limit=20&status=active" \
  -H "x-api-key: $ANTHROPIC_ADMIN_KEY" \
  -H "anthropic-version: 2023-06-01"

curl "https://api.anthropic.com/v1/organizations/usage_report/messages" \
  -H "x-api-key: $ANTHROPIC_ADMIN_KEY" \
  -H "anthropic-version: 2023-06-01"

curl "https://api.anthropic.com/v1/organizations/cost_report" \
  -H "x-api-key: $ANTHROPIC_ADMIN_KEY" \
  -H "anthropic-version: 2023-06-01"
```

Admin API 只对组织可用，个人 Console 账号不行。

### 阿里云百炼

- `ListApiKeys`：`GET /maas/apikeys`，需要 RAM 的 `maas:ListApiKeys`。
- `GetBillingOverview` / `GetBillingTrend`：百炼账单，按 ApiKeyID、业务空间、模型聚合。
- 账户余额：阿里云 `BssOpenApi.QueryAccountBalance`，需要 AccessKey。

### 火山方舟

```bash
npm i -g @volcengine/ark-cli
arkcli auth login volc-sso
arkcli api apikey.list
arkcli usage balance
arkcli usage stats --start ... --end ...
arkcli billing ...
```

OpenAPI 也可以直接调 `GetInferenceUsage`、`GetProductBillingAccountant`，但签名要用 AccessKey/SecretKey。

### Gemini

- Key 列表：`GET https://apikeys.googleapis.com/v2/projects/{PROJECT_NUMBER}/locations/global/keys`，需 OAuth。
- 列表不返回 keyString；`getKeyString` 单独取，且受 IAM 权限限制。
- 余额没有单一 REST 接口；Prepay 余额在 AI Studio Billing，GCP 账单在 Cloud Billing / BigQuery 导出。

## 推荐实现：Provider Adapter + 统一账户快照

不要把这些请求塞进浏览器。放服务端：

```
server/
  providers/
    openai.js        // usage + costs + admin key metadata
    anthropic.js     // usage + cost + key metadata
    deepseek.js      // balance
    moonshot.js      // balance
    zhipu.js         // coding plan quota
    minimax.js       // token plan remains
    aliyun.js        // BssOpenApi + Bailian billing
    volc.js          // Ark CLI / signed OpenAPI
    google.js        // Cloud Billing / API Keys
  accounts.js        // Promise.allSettled，逐家容错
```

统一输出：

```json
{
  "provider": "DeepSeek",
  "keyId": "sk-...abcd",
  "keyStatus": "active",
  "balance": { "amount": 110.0, "currency": "CNY" },
  "usageToday": 120000,
  "usageMonth": 2400000,
  "spendMonth": 18.6,
  "spendCurrency": "CNY",
  "fetchedAt": "2026-12-01 18:30:00",
  "error": null
}
```

关键规则：

1. `Promise.allSettled` 逐家请求，一家挂不影响其他家。
2. 每家缓存 5–15 分钟，余额接口不要每秒轮询。
3. 货币统一：USD 按 `USD_TO_CNY` 换算，保留原币种字段。
4. Key 只展示 `keyId` 后四位或平台返回的掩码，不把明文写日志。
5. 失败时保留上次成功值，并标记 `stale: true`，不要显示 0 冒充余额。
6. 所有凭证放 `.env` 或系统密钥库，前端只拿聚合结果。

## 哪些平台只能人工/半自动

- OpenAI、Anthropic 的“剩余余额”没有公开接口，只能用 Costs API 算已花金额，再减充值额；充值额要自己维护。
- Gemini Prepay 余额、MiniMax 按量钱包、智谱现金余额、阿里云百炼部分账单口径，官方主要给控制台；可以用控制台导出 CSV，再做定时导入。
- 私有化/自建没有“平台余额”，应改成 GPU 利用率、显存、队列长度、tokens/s 这类推理指标。

## 安全建议

- 不要做“扫描本地所有 Key 并上传”的功能；只读取用户明确配置的凭证。
- 不把 Key 明文写入 `/api/accounts` 响应、日志、前端 localStorage。
- Admin Key 和普通推理 Key 分开存放；Admin Key 只用于服务端只读任务。
- 公网部署必须加登录、速率限制和审计。

## 对本项目的落地顺序

1. 先接 **DeepSeek + Kimi** 余额：两个接口最简单，一个普通 Key 就够。
2. 再接 **OpenAI + Anthropic** 的 usage/cost：需要组织 Admin Key。
3. 然后接 **阿里百炼 + 火山方舟**：要 AccessKey 和 RAM/签名。
4. 智谱、MiniMax 先只接套餐额度；现金余额走控制台导出。
5. Gemini 先接 Cloud Billing 导出，不追实时余额。

## 已实现的后端接口

新增：

- `GET /api/accounts`：聚合全部 provider，返回余额、用量、Key 元数据、错误。
- `GET /api/accounts/:id`：单家排查，支持 `deepseek`、`kimi`/`moonshot`、`openai`、`anthropic`、`zhipu`、`minimax`、`gemini`/`google`、`aliyun`、`volc`。
- `GET /api/accounts?refresh=1`：跳过 5 分钟缓存，强制刷新。

实现位置：

```
server/accounts.js              # 聚合、缓存、Promise.allSettled 式容错、totals
server/providers/http.js        # 带超时的 JSON 请求
server/providers/util.js        # 金额、时间、脱敏
server/providers/deepseek.js    # /user/balance
server/providers/moonshot.js    # /v1/users/me/balance
server/providers/openai.js      # usage + costs + admin key 元数据
server/providers/anthropic.js   # usage + cost + key 元数据
server/providers/zhipu.js       # 套餐额度
server/providers/minimax.js     # Token Plan remains
server/providers/google.js      # Cloud API Keys 列表
server/providers/aliyun.js      # BSS QueryAccountBalance
server/providers/volc.js        # 火山凭证状态 + arkcli 提示
```

统一返回核心字段：

```json
{
  "ok": true,
  "source": "providers",
  "totals": { "balanceCny": 0, "monthCostCny": 0, "keyCount": 0 },
  "providers": [
    {
      "id": "deepseek",
      "configured": true,
      "status": "ok",
      "balance": { "amount": 110, "currency": "CNY" },
      "usage": null,
      "keys": [{ "id": "env:DEEPSEEK_API_KEY", "masked": "sk-D…abcd", "source": "env" }],
      "stale": false,
      "error": null
    }
  ]
}
```

状态约定：

| status | 含义 |
| --- | --- |
| `ok` | 正常拿到数据 |
| `partial` | 只能拿到部分能力，或最近一次刷新失败但有旧缓存 |
| `manual` | 需要控制台/CLI，后端只返回凭证状态 |
| `unconfigured` | `.env` 没填这家 |
| `error` | 已配置但请求失败，且没有旧缓存 |

### 本地验证

1. 至少填 `DEEPSEEK_API_KEY` 或 `MOONSHOT_API_KEY`。
2. `node server.js`
3. 打开 `http://localhost:5173/api/accounts`。
4. 单家排查：`http://localhost:5173/api/accounts/deepseek?refresh=1`。

没有 Key 时返回 `unconfigured`，不会让整个接口 502。真实 Key 只留在服务端进程内，响应里只有掩码。

## 基础设施接口

账户数据之外，数据中心与算力中心走独立接口：

- `GET /api/infra`：并行返回 `storage` 与 `compute`。
- `GET /api/infra/storage`：只查存储。
- `GET /api/infra/compute`：只查算力。
- 三者都支持 `?refresh=1` 跳过 90 秒缓存。

存储配置：

```ini
STORAGE_MODE=local            # local | webdav | none
STORAGE_LOCAL_PATH=D:\CloudDrive
# 或
STORAGE_MODE=webdav
STORAGE_WEBDAV_URL=https://your-webdav.example.com/dav/
STORAGE_WEBDAV_USER=...
STORAGE_WEBDAV_PASS=...
STORAGE_WEBDAV_PATH=/
```

算力配置：

```ini
COMPUTE_MODE=ssh              # ssh | agent | none
COMPUTE_SSH_HOST=10.0.0.12
COMPUTE_SSH_USER=root
COMPUTE_SSH_PORT=22
COMPUTE_SSH_KEY=C:\Users\你\.ssh\id_ed25519

# 或
COMPUTE_MODE=agent
COMPUTE_AGENT_URL=http://10.0.0.12:9101/metrics
COMPUTE_AGENT_TOKEN=可选
```

实现位置：

```
server/infra.js                # storage local/webdav、compute ssh/agent、缓存与容错
server/agent/gpu-agent.js      # GPU 服务器采集 Agent：/metrics、/health
```

边界：

- WebDAV 没有配额字段，`totalBytes` 为 `null`，`usedBytes` 只是目录内可见文件大小。
- 本地存储的 `totalBytes / usedBytes` 是目录所在磁盘卷的容量；`fileCount` 才是当前目录的文件数。
- SSH 依赖系统 `ssh` 与 Linux 命令；Windows 服务器用 Agent。
- 未配置时 `storage.status / compute.status` 均为 `unconfigured`，不返回假数据。
- 接口没有鉴权，不要直接暴露到公网。

