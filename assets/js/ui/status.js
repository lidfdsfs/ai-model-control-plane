/* 状态 → 面板 class */

export const STATUS_CLASS = {
  healthy: 'is-ok',
  warning: 'is-warn',
  critical: 'is-bad',
  pending: 'is-pending'
};

export const TIP_CLASS = {
  healthy: '',
  warning: 'is-warn',
  critical: 'is-bad',
  pending: 'is-pending'
};

export const statusClass = status => STATUS_CLASS[status] || 'is-ok';
