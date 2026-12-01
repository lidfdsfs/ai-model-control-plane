/* ============================================================
   模型目录：供应商、层级、36 个模型规格、异常样本、状态配色
   纯静态数据，不依赖 three.js，也不读写 localStorage
   ============================================================ */

export const TIERS = {
  flagship: { floor: 0, label: '旗舰', quota: 50_000_000 },
  general:  { floor: 1, label: '通用', quota: 25_000_000 },
  lite:     { floor: 2, label: '轻量', quota: 10_000_000 }
};

/* 每个供应商占一条机柜排（wing + rowIdx） */
export const PROVIDERS = [
  { name: '豆包',      wing: 'W', row: 0, vendor: 'ByteDance' },
  { name: 'OpenAI',    wing: 'W', row: 1, vendor: 'OpenAI' },
  { name: 'DeepSeek',  wing: 'W', row: 2, vendor: 'DeepSeek' },
  { name: 'Anthropic', wing: 'E', row: 0, vendor: 'Anthropic' },
  { name: 'Gemini',    wing: 'E', row: 1, vendor: 'Google' },
  { name: '通义千问',   wing: 'E', row: 2, vendor: 'Alibaba' },
  { name: 'Kimi',      wing: 'N', row: 0, vendor: 'Moonshot' },
  { name: '智谱',       wing: 'N', row: 1, vendor: 'Zhipu' },
  { name: 'MiniMax',   wing: 'N', row: 2, vendor: 'MiniMax' },
  { name: '自建微调',   wing: 'S', row: 0, vendor: 'In-house' },
  { name: '私有化',     wing: 'S', row: 1, vendor: 'On-prem' },
  { name: '企业 RAG',   wing: 'S', row: 2, vendor: 'In-house' }
];

/* 每个供应商三种模型：旗舰 / 通用 / 轻量 —— [名称, 层级, 上下文, 单价/1K] */
export const MODELS = [
  ['Doubao-Seed-1.6', 'flagship', '256K', 0.012], ['Doubao-1.5-Pro', 'general', '128K', 0.008], ['Doubao-1.5-Lite', 'lite', '64K', 0.002],
  ['GPT-4.1', 'flagship', '256K', 0.11], ['GPT-4o', 'general', '128K', 0.06], ['o3-mini', 'lite', '32K', 0.02],
  ['DeepSeek-V3', 'flagship', '128K', 0.009], ['DeepSeek-R1', 'general', '64K', 0.012], ['DeepSeek-Coder', 'lite', '32K', 0.004],
  ['Claude-3.7-Sonnet', 'flagship', '200K', 0.095], ['Claude-3.5-Haiku', 'general', '100K', 0.028], ['Claude-3-Opus', 'lite', '64K', 0.04],
  ['Gemini-2.5-Pro', 'flagship', '256K', 0.085], ['Gemini-2.0-Flash', 'general', '128K', 0.018], ['Gemini-1.5-Pro', 'lite', '64K', 0.026],
  ['Qwen3-72B', 'flagship', '128K', 0.014], ['Qwen2.5-32B', 'general', '64K', 0.008], ['Qwen2.5-7B', 'lite', '32K', 0.002],
  ['Kimi-K2', 'flagship', '128K', 0.02], ['Kimi-1.5', 'general', '64K', 0.011], ['Moonshot-V1-8K', 'lite', '8K', 0.003],
  ['GLM-4.5', 'flagship', '128K', 0.013], ['GLM-4-Plus', 'general', '64K', 0.007], ['GLM-4-Flash', 'lite', '32K', 0.0],
  ['MiniMax-M2', 'flagship', '96K', 0.016], ['MiniMax-Text-01', 'general', '64K', 0.009], ['abab-6.5', 'lite', '32K', 0.003],
  ['FT-Library-7B', 'flagship', '32K', 0.004], ['FT-Support-13B', 'general', '32K', 0.005], ['FT-Embed-Small', 'lite', '8K', 0.001],
  ['Llama-3.3-70B', 'flagship', '128K', 0.006], ['Qwen2.5-VL-32B', 'general', '64K', 0.005], ['BGE-M3', 'lite', '8K', 0.0008],
  ['Knowledge-Rerank', 'flagship', '16K', 0.003], ['Doc-Parser-V2', 'general', '16K', 0.002], ['Embedding-Large', 'lite', '8K', 0.0006]
];

/* 默认未接入：机柜留空，只显示「待接入」 */
export const PENDING = new Set([
  'Llama-3.3-70B', 'Qwen2.5-VL-32B', 'BGE-M3',
  'Knowledge-Rerank', 'Doc-Parser-V2',
  'FT-Embed-Small', 'abab-6.5', 'Gemini-1.5-Pro'
]);

/* 每日用量曲线（24h 相对权重） */
export const DAY_SHAPE = [.3, .24, .2, .18, .22, .38, .7, 1.05, 1.45, 1.9, 2.3, 2.2, 1.75, 1.85, 2.05, 2.2, 1.95, 1.6, 1.35, 1.15, .95, .75, .55, .42];

/* 厂家差异化的网关指标 */
export const PROV_META = {
  '豆包':     { balance: 1880, rpm: 268, p95: 540, err: .21 },
  'OpenAI':   { balance: 2410, rpm: 342, p95: 720, err: .58 },
  'DeepSeek': { balance: 660,  rpm: 412, p95: 480, err: .36 },
  'Anthropic':{ balance: 1520, rpm: 186, p95: 860, err: .44 },
  'Gemini':   { balance: 980,  rpm: 214, p95: 610, err: .31 },
  '通义千问':  { balance: 1250, rpm: 302, p95: 520, err: .18 },
  'Kimi':     { balance: 420,  rpm: 168, p95: 690, err: .52 },
  '智谱':     { balance: 890,  rpm: 236, p95: 560, err: .28 },
  'MiniMax':  { balance: 740,  rpm: 158, p95: 640, err: .34 },
  '自建微调':  { balance: 330,  rpm: 128, p95: 410, err: .22 },
  '私有化':    { balance: 520,  rpm: 96,  p95: 380, err: .16 },
  '企业 RAG':  { balance: 610,  rpm: 142, p95: 320, err: .12 }
};

/* 固定异常样本，让预警面板有真实感 */
export const OVERRIDES = {
  'DeepSeek-V3':        { usedRatio: .96 },
  'GLM-4-Flash':        { keyStatus: 'invalid', usedRatio: .58 },
  'FT-Support-13B':     { balance: 9.8, usedRatio: .71 },
  'Gemini-2.0-Flash':   { usedRatio: .83 },
  'Kimi-K2':            { balance: 46.5, usedRatio: .64 },
  'Embedding-Large':    { keyStatus: 'rotating', usedRatio: .47 },
  'GPT-4.1':            { usedRatio: .74 },
  'Claude-3.7-Sonnet':  { usedRatio: .69 }
};

/* 状态 → 颜色（3D 灯带 / 面板徽标共用） */
export const STATUS_STYLE = {
  healthy:  { color: 0x2fe3cf, label: 'HEALTHY', cn: '健康' },
  warning:  { color: 0xf2b45d, label: 'WARNING', cn: '预警' },
  critical: { color: 0xff5f6d, label: 'CRITICAL', cn: '风险' },
  pending:  { color: 0x6d8493, label: 'PENDING', cn: '待接入' }
};
