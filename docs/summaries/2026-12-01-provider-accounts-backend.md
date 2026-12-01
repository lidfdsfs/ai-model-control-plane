# 2026-12-01 · 账户级 Provider 后端

## 本轮做了什么

新增 `/api/accounts`，把“Key 元数据、余额、用量/成本”从各家平台拉到一个统一快照里。它和 `/api/snapshot` 是两条线：

- `/api/snapshot`：网关按模型给 Token、成本、RPM。
- `/api/accounts`：按平台给账号余额、Key 元数据、本月/今日成本。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/accounts` | 全部平台聚合，默认 5 分钟缓存 |
| GET | `/api/accounts?refresh=1` | 强制刷新 |
| GET | `/api/accounts/:id` | 单家排查，支持别名 |
| GET | `/api/health` | 原有健康检查 + `accounts` 摘要 |

别名：`kimi/moonshot`、`glm/zhipu`、`gemini/google`、`bailian/dashscope/aliyun`、`ark/volcengine/doubao`。

## 已接平台

| 平台 | 数据 | 凭证 |
| --- | --- | --- |
| DeepSeek | `/user/balance` 余额 | `DEEPSEEK_API_KEY` |
| Kimi | `/v1/users/me/balance` 余额 | `MOONSHOT_API_KEY` |
| OpenAI | usage + costs + admin key 元数据 | `OPENAI_ADMIN_KEY` |
| Anthropic | usage + cost + key 元数据 | `ANTHROPIC_ADMIN_KEY` |
| 智谱 | 套餐额度 | `ZHIPU_API_KEY` |
| MiniMax | Token Plan remains | `MINIMAX_API_KEY` |
| Gemini | Cloud API Keys 元数据 | `GOOGLE_ACCESS_TOKEN` + `GOOGLE_PROJECT_NUMBER` |
| 阿里云百炼 | BSS `QueryAccountBalance` | `ALIYUN_ACCESS_KEY_ID` + `ALIYUN_ACCESS_KEY_SECRET` |
| 火山方舟 | 凭证状态 + `arkcli` 提示 | `VOLC_ACCESS_KEY` + `VOLC_SECRET_KEY` |

## 设计点

- 每家独立 `try/catch`，失败只影响自己；有旧缓存时返回 `stale`。
- 未配置返回 `unconfigured`，整体接口仍 200。
- Key 只回掩码、ID、状态；不把完整 secret 写入响应或日志。
- 币种归一：CNY 原值，USD 乘 `USD_TO_CNY`；保留原币种字段。
- 超时 `PROVIDER_TIMEOUT_MS`，缓存 `ACCOUNT_CACHE_SECONDS`。
- 阿里 BSS 使用 RPC 签名，不依赖 SDK。
- 火山暂时只给凭证状态，余额/用量走 `arkcli` 或签名 OpenAPI。

## 验证

- 语法检查：全部新增 JS 通过 `node --check`。
- 本地 mock（4110 端口）验证 DeepSeek、Kimi、OpenAI、Anthropic：
  - DeepSeek 余额 110.50 CNY。
  - Kimi 余额 25.50 USD。
  - OpenAI 1,500 tokens、$1.25。
  - Anthropic 1,200 tokens、$2.50。
  - Key 元数据各返回 1 条平台 Key + 1 条 env Admin Key。
  - 合计余额 ¥294.10、本月成本 ¥27.00、Token 2,700。
- 真实服务 `http://localhost:5173/api/accounts` 返回 9 个 provider，未配置均为 `unconfigured`，`keyCount=0`。
- `/api/health` 带 `accounts` 摘要。
- 测试脚本：`C:\Users\林\AppData\Local\Temp\dt-verify\accounts-test.js`。

## 边界

- DeepSeek/Kimi 没有公开的 Key 列表接口，只能展示 env 里的 Key 掩码。
- OpenAI/Anthropic 没有余额接口，只有 usage/cost；页面不要把成本当余额。
- 智谱现金余额、MiniMax 按量钱包、Gemini Prepay、火山余额仍需控制台或额外接口。
- 阿里 BSS 只查账户余额，百炼按模型账单还没接。
- 固定 36 机柜仍是静态目录，provider 返回的 Key/模型不会自动长出新机柜。

## 下一步

1. 前端“密钥”页接 `/api/accounts`，展示掩码 Key、余额、错误与最后同步。
2. 阿里百炼账单接 `GetBillingOverview` / `GetBillingTrend`。
3. 火山接 `arkcli usage balance/stats` 或签名 OpenAPI。
4. 给 `/api/accounts` 加本机 token 或仅监听 `127.0.0.1`，避免公网直接暴露。
