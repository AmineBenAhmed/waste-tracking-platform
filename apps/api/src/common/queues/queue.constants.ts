export const QUEUE_NAMES = {
  outbox: 'outbox-relay',
  notifications: 'notifications',
  reports: 'reports',
} as const;

export const QUEUE_TOKENS = {
  outbox: 'WTP_OUTBOX_QUEUE',
  notifications: 'WTP_NOTIFICATIONS_QUEUE',
  reports: 'WTP_REPORTS_QUEUE',
} as const;
