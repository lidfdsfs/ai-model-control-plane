# 2026-12-01 · 数据中心 / 算力中心接入真实基础设施

## 目标

让 3D 场景里的「数据中心」「算力中心」不只是摆件：

- 数据中心可接用户网盘 / 本地挂载目录，展示容量、已用、文件列表。
- 算力中心可接用户 Linux 服务器或 GPU Agent，展示 CPU、内存、磁盘、逐卡 GPU 利用率 / 显存 / 温度 / 功耗。
- 点击 3D 枢纽能打开「基础设施」页，并聚焦对应卡片。

## 新增文件

| 文件 | 作用 |
| --- | --- |
| `server/infra.js` | 统一输出 `{ storage, compute }`；本地 / WebDAV 存储、SSH / Agent 算力、90 秒缓存、超时与容错 |
| `server/agent/gpu-agent.js` | GPU 服务器采集 Agent，默认 `0.0.0.0:9101`，提供 `/metrics`、`/health`，可选 Bearer Token |
| `docs/summaries/2026-12-01-infrastructure-hubs.md` | 本总结 |

## 修改文件

| 文件 | 改动 |
| --- | --- |
| `server.js` | 新增 `/api/infra`、`/api/infra/storage`、`/api/infra/compute`；`/api/health` 增加 `infra` 摘要 |
| `.env.example` | 补 `STORAGE_*`、`COMPUTE_*`、`INFRA_CACHE_SECONDS`、`INFRA_TIMEOUT_MS` |
| `assets/js/scene/dataCampus.js` | 数据中心 / 算力中心内部各加透明拾取代理 `dataPick` / `computePick`；返回 `picks` |
| `assets/js/viewer.js` | 把 `dataCampus.picks` 加入 `library.pickables` |
| `assets/js/ui/detail.js` | 新增 `renderHub(meta)`，处理枢纽右栏 |
| `assets/js/main.js` | `onSelect` 处理 `type === 'hub'`：渲染右栏并打开基础设施页 |
| `index.html` | 顶部导航新增「基础设施」第六个页签 |
| `assets/js/ui/workspace.js` | `TABS.infra`、`open(tab, { focus })`、`renderInfra()`、存储 / 算力卡片渲染 |
| `assets/css/app.css` | 末尾追加 `.infra-*` 样式、浅色覆盖、1120 / 720px 响应式 |
| `README.md` | 补基础设施接入、目录、技术点、已知边界 |
| `docs/REAL-DATA.md` | 补基础设施数据章节 |
| `docs/PROJECT-STRUCTURE.md` | 补 `server/infra.js`、Agent、数据流、调试入口、自检清单 |
| `docs/PROVIDER-ACCOUNT-APIS.md` | 补 `/api/infra` 接口、配置与边界 |

## 数据形态

存储：

```json
{
  "configured": true,
  "status": "ok",
  "mode": "local",
  "provider": "本地磁盘",
  "endpoint": "D:\\CloudDrive",
  "totalBytes": 512000000000,
  "usedBytes": 210000000000,
  "freeBytes": 302000000000,
  "usedRatio": 0.41,
  "fileCount": 128,
  "topLevelCount": 12,
  "items": [{ "name": "models", "dir": true, "size": null, "modified": "..." }],
  "notes": []
}
```

算力：

```json
{
  "configured": true,
  "status": "ok",
  "mode": "agent",
  "provider": "GPU Agent",
  "endpoint": "http://10.0.0.12:9101/metrics",
  "host": "gpu-node-01",
  "cpu": { "cores": 64, "model": "..." },
  "memory": { "totalBytes": 274877906944, "usedBytes": 103079215104 },
  "disk": { "totalBytes": 8796093022208, "usedBytes": 2199023255552 },
  "gpus": [{ "index": 0, "name": "NVIDIA H100", "utilization": 92, "memoryUsedMiB": 51200, "temperature": 71, "powerW": 620 }],
  "gpuCount": 4,
  "gpuUtilAvg": 52,
  "uptime": 691200,
  "notes": []
}
```

## 验证

1. `server/infra.js` 本地目录 + mock Agent：`INFRA TEST OK`，2 文件、2 张 RTX 4090、GPU 平均 60%。
2. WebDAV mock：`WEBDAV TEST OK`，1 个文件、1 MiB、3 个条目、配额为 `null`。
3. 浏览器实测（5173）：
   - 「基础设施」页正常打开，2 张卡片、4 个 KPI；未配置时两边显示 `未接入`，无控制台报错。
   - `viewer.select(dataCampus.picks[0])` 能打开基础设施页并聚焦 `#infra-storage`，右栏显示「数据中心」。
   - 深色 / 浅色主题截图正常。
4. 浏览器实测（5174，本地目录 + mock Agent）：存储 `223.3 GB / 464.6 GB`、2 个文件；算力 64 核、96 GB 内存、2 TB 磁盘、4 张 H100、平均利用率 52%；GPU 卡片与进度条正常。
5. 未用真实网盘 / 真实服务器 / 真实 GPU 验证。

## 已知边界

- WebDAV 不返回配额，容量位置只能显示可见文件大小。
- 本地目录容量是所在磁盘卷的容量，不是目录自身大小。
- SSH 按 Linux 命令编写；Windows 服务器需用 Agent。
- `/api/infra` 与 `/api/accounts` 都没有鉴权，只适合本机 / 内网。
- 配置仍是 `.env`，前端只读展示，不提供在线写入，避免把密钥落到浏览器或无鉴权接口。

## 下一步建议

1. 用真实 WebDAV（阿里云盘 / AList / Nextcloud）验证一次 `PROPFIND` 兼容性。
2. 用真实 GPU 服务器跑一次 Agent，确认 `nvidia-smi` 字段与驱动版本。
3. 如果需要前端配置，新增受鉴权的 `POST /api/infra/config`，密钥加密存储，且只允许本机回环访问。
4. 如需按目录统计真实占用，可加后台 `du` 扫描，但要限制深度与频率，避免拖慢网盘。
