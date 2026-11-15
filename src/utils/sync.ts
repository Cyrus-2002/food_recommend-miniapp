import Taro from '@tarojs/taro';
import type { TasteProfile } from '../data/profile';
import {
  readFavorites,
  readFridge,
  saveFavorites,
  saveFridge,
} from './storage';
import { readProfile, sanitizeProfile, saveProfile } from './profile';
import {
  mergeShoppingItems,
  readShopping,
  saveShopping,
  type ShoppingItem,
} from './shopping';
import { hasCloudApi, initCloud, describeCloudError } from './cloud';
import { readAuth } from './auth';

const LAST_SYNC_KEY = 'zhecai_last_sync';

export interface CloudSnapshot {
  fridge: string[];
  favorites: string[];
  shopping: ShoppingItem[];
  profile: TasteProfile;
  dataUpdatedAt: number;
}

interface CloudResult {
  ok?: boolean;
  code?: string;
  message?: string;
  snapshot?: unknown;
  snapshotUpdatedAt?: number;
}

export function collectLocalSnapshot(now = Date.now()): CloudSnapshot {
  return {
    fridge: readFridge(),
    favorites: readFavorites(),
    shopping: readShopping(),
    profile: readProfile(),
    dataUpdatedAt: now,
  };
}

export function readLastSyncAt(): number {
  try {
    const value = Taro.getStorageSync(LAST_SYNC_KEY);
    return typeof value === 'number' ? value : 0;
  } catch {
    return 0;
  }
}

function saveLastSyncAt(timestamp: number): void {
  try {
    Taro.setStorageSync(LAST_SYNC_KEY, timestamp);
  } catch {
    // 忽略记录失败
  }
}

/**
 * 冰箱是纯 id 列表；逐项兼容新旧形态：
 * string 直接收，旧版对象条目取 ingredientId，其余非法条目维持整体丢弃的严格语义
 * （云端新旧客户端交替期间可能出现混合数组，不能因旧条目拒掉整个快照）。
 */
function sanitizeFridge(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      result.push(entry);
      continue;
    }
    if (entry && typeof entry === 'object') {
      const id = (entry as { ingredientId?: unknown }).ingredientId;
      if (typeof id !== 'string') return null;
      result.push(id);
      continue;
    }
    return null;
  }
  return result;
}

function sanitizeShopping(value: unknown): ShoppingItem[] | null {
  if (!Array.isArray(value)) return null;
  const result: ShoppingItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return null;
    const item = entry as Partial<ShoppingItem>;
    if (
      typeof item.ingredientId !== 'string' ||
      typeof item.amount !== 'string' ||
      !Array.isArray(item.fromRecipeIds) ||
      typeof item.checked !== 'boolean' ||
      typeof item.addedAt !== 'number'
    ) {
      return null;
    }
    result.push({
      ingredientId: item.ingredientId,
      amount: item.amount,
      fromRecipeIds: item.fromRecipeIds.filter((id): id is string => typeof id === 'string'),
      checked: item.checked,
      addedAt: item.addedAt,
    });
  }
  return result;
}

/** 云端数据可能被篡改或来自旧版本，非法时整体丢弃并回退本地 */
export function sanitizeCloudSnapshot(value: unknown): CloudSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const snapshot = value as Partial<CloudSnapshot>;
  if (typeof snapshot.dataUpdatedAt !== 'number') return null;
  const fridge = sanitizeFridge(snapshot.fridge);
  const favorites = Array.isArray(snapshot.favorites)
    ? snapshot.favorites.filter((id): id is string => typeof id === 'string')
    : null;
  const shopping = sanitizeShopping(snapshot.shopping);
  if (!fridge || !favorites || !shopping) return null;
  return {
    fridge,
    favorites,
    shopping,
    profile: sanitizeProfile(snapshot.profile),
    dataUpdatedAt: snapshot.dataUpdatedAt,
  };
}

/** 冰箱取并集（本地序在前），保存时由 saveFridge 统一归一去重 */
function mergeFridge(local: string[], cloud: string[]): string[] {
  return [...new Set([...local, ...cloud])];
}

function mergeFavorites(local: string[], cloud: string[]): string[] {
  return [...local, ...cloud.filter((id) => !local.includes(id))];
}

function mergeShoppingItemsSnapshot(local: ShoppingItem[], cloud: ShoppingItem[]): ShoppingItem[] {
  return mergeShoppingItems(
    local,
    cloud.map((item) => ({
      ingredientId: item.ingredientId,
      amount: item.amount,
      fromRecipeIds: item.fromRecipeIds,
    })),
  );
}

/** 合并策略：清单类取并集（不丢数据），档案类取 dataUpdatedAt 较新的一方 */
export function mergeSnapshots(local: CloudSnapshot, cloud: CloudSnapshot | null): CloudSnapshot {
  if (!cloud) return local;
  return {
    fridge: mergeFridge(local.fridge, cloud.fridge),
    favorites: mergeFavorites(local.favorites, cloud.favorites),
    shopping: mergeShoppingItemsSnapshot(local.shopping, cloud.shopping),
    profile: cloud.dataUpdatedAt > local.dataUpdatedAt ? cloud.profile : local.profile,
    dataUpdatedAt: Math.max(local.dataUpdatedAt, cloud.dataUpdatedAt),
  };
}

export function applySnapshot(snapshot: CloudSnapshot): void {
  saveFridge(snapshot.fridge);
  saveFavorites(snapshot.favorites);
  saveShopping(snapshot.shopping);
  saveProfile(snapshot.profile);
}

class SyncBusinessError extends Error {}

async function callSync(data: Record<string, unknown>): Promise<CloudResult> {
  if (!readAuth()) throw new SyncBusinessError('请先完成微信登录');
  if (!hasCloudApi()) throw new SyncBusinessError('当前基础库不支持云开发，请升级微信后重试');
  initCloud();
  try {
    const response = await Taro.cloud.callFunction({ name: 'syncData', data });
    const result = (response.result ?? {}) as CloudResult;
    if (!result.ok) throw new SyncBusinessError(result.message || '同步失败，请稍后重试');
    return result;
  } catch (error) {
    if (error instanceof SyncBusinessError) throw error;
    throw new SyncBusinessError(describeCloudError(error, '同步失败，请检查网络后重试'));
  }
}

/** 推送本地快照到云端，返回云端保存时间 */
export async function pushSnapshot(): Promise<number> {
  const snapshot = collectLocalSnapshot();
  const result = await callSync({ action: 'push', snapshot });
  const timestamp = result.snapshotUpdatedAt ?? Date.now();
  saveLastSyncAt(timestamp);
  return timestamp;
}

/** 拉取云端快照（不落地），调用方决定合并或覆盖 */
export async function pullSnapshot(): Promise<CloudSnapshot | null> {
  const result = await callSync({ action: 'pull' });
  saveLastSyncAt(Date.now());
  return sanitizeCloudSnapshot(result.snapshot);
}

/** 登录后首次同步：云端与本地取并集，避免任一端数据丢失 */
export async function syncAfterLogin(): Promise<void> {
  const cloud = await pullSnapshot();
  const merged = mergeSnapshots(collectLocalSnapshot(), cloud);
  applySnapshot(merged);
  await pushSnapshot();
}
