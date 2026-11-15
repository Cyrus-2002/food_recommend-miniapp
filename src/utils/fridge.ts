import type { FridgeItem } from './storage';

export type FridgeStatus = 'fresh' | 'expiring' | 'expired';

const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function getFridgeStatus(item: FridgeItem, now = Date.now()): FridgeStatus {
  if (!item.expiresAt) return 'fresh';
  const today = startOfDay(now);
  if (item.expiresAt < today) return 'expired';
  if (item.expiresAt < today + DAY_MS * 2) return 'expiring';
  return 'fresh';
}

/** 今天或明天到期，且未过期，按到期日升序 */
export function getExpiringFridgeItems(items: FridgeItem[], now = Date.now()): FridgeItem[] {
  return items
    .filter((item) => getFridgeStatus(item, now) === 'expiring')
    .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
}

export function formatFridgeDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function getExpiryText(item: FridgeItem, now = Date.now()): string {
  if (!item.expiresAt) return '';
  const days = Math.round((startOfDay(item.expiresAt) - startOfDay(now)) / DAY_MS);
  if (days < 0) return '已过期';
  if (days === 0) return '今天到期';
  if (days === 1) return '明天到期';
  return `${formatFridgeDate(item.expiresAt)}到期`;
}

export function isValidFridgeDates(addedAt: number, expiresAt?: number): boolean {
  return !expiresAt || startOfDay(expiresAt) >= startOfDay(addedAt);
}
