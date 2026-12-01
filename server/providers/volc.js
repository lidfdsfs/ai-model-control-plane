const { mask } = require('./util');

async function fetchAccount({ env }) {
  return {
    id: 'volc',
    name: '火山方舟',
    configured: true,
    status: 'manual',
    balance: null,
    usage: null,
    keys: [{
      id: 'env:VOLC_ACCESS_KEY',
      name: 'VOLC_ACCESS_KEY',
      masked: mask(env.VOLC_ACCESS_KEY),
      status: 'active',
      source: 'env'
    }],
    capabilities: { balance: false, usage: false, keyList: false },
    notes: [
      '火山余额/用量需要 AccessKey 签名或 arkcli',
      '安装 arkcli 后运行：arkcli usage balance / arkcli usage stats'
    ]
  };
}

module.exports = { fetchAccount };
