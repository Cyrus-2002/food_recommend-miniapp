import Taro from '@tarojs/taro';
import type { TasteProfile } from '../data/profile';
import {
  readFavorites,
  readFridge,
  readFridgeList,
  sameIdList,
  saveFavorites,
  saveFridge,
  saveFridgeList,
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
import { trackEvent, readLocalEvents, clearLocalEventsBefore } from './events';
import {
  DATA_CHANGED_EVENT,
  SYNCED_KEYS,
  beginRemoteApply,
  endRemoteApply,
  emitRemoteApplied,
  isApplyingRemote,
  readDomainStamp,
  writeDomainStamp,
  type SyncDomain,
} from './syncState';

const LAST_SYNC_KEY = 'zhecai_last_sync';
const AUTO_SYNC_DEBOUNCE_MS = 3000;
const AUTO_SYNC_MAX_WAIT_MS = 15000;
const FOREGROUND_SYNC_THROTTLE_MS = 60000;

export interface CloudStamps {
  fridge: number;
  fridgeList: number;
  favorites: number;
  shopping: number;
  profile: number;
}

export interface CloudSnapshot {
  fridge: string[];
  fridgeList: string[];
  favorites: string[];
  shopping: ShoppingItem[];
  profile: TasteProfile;
  /** 各域写入时间戳（写入时打点），供按域「最近修改者获胜」合并；0 表示从未被新版写入 */
  stamps: CloudStamps;
  dataUpdatedAt: number;
}

interface CloudResult {
  ok?: boolean;
  code?: string;
  message?: string;
  snapshot?: unknown;
  snapshotUpdatedAt?: number;
  reportedCount?: number;
}

export function collectLocalSnapshot(now = Date.now()): CloudSnapshot {
  return {
    fridge: readFridge(),
    fridgeList: readFridgeList(),
    favorites: readFavorites(),
    shopping: readShopping(),
    profile: readProfile(),
    stamps: {
      fridge: readDomainStamp('fridge'),
      fridgeList: readDomainStamp('fridgeList'),
      favorites: readDomainStamp('favorites'),
      shopping: readDomainStamp('shopping'),
      profile: readDomainStamp('profile'),
    },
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

/** 云端 stamps 可能来自旧版本客户端或缺字段，逐域取有限数字，缺省 0 */
function sanitizeStamps(value: unknown): CloudStamps {
  const candidate = (value && typeof value === 'object' ? value : {}) as Partial<CloudStamps>;
  const num = (raw: unknown): number =>
    typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
  return {
    fridge: num(candidate.fridge),
    fridgeList: num(candidate.fridgeList),
    favorites: num(candidate.favorites),
    shopping: num(candidate.shopping),
    profile: num(candidate.profile),
  };
}

/** 单条食材 id 长度上限，与云函数 MAX_TEXT 对齐，防超长字符串顶爆文档上限 */
const MAX_FRIDGE_ID_LENGTH = 200;

/**
 * 「我的冰箱」为纯 id 列表。旧版快照缺失该字段时宽松回退空数组（对齐 stamps 缺省 0 语义），
 * 必填会让存量用户 pull 得 null → 本地覆盖云端 → 跨设备数据丢失；
 * 存在时逐条字符串校验 + 单条长度上限，非法条目丢弃而非拒掉整个快照。
 */
function sanitizeFridgeList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is string => typeof entry === 'string' && entry.length <= MAX_FRIDGE_ID_LENGTH,
  );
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
    fridgeList: sanitizeFridgeList(snapshot.fridgeList),
    favorites,
    shopping,
    profile: sanitizeProfile(snapshot.profile),
    stamps: sanitizeStamps(snapshot.stamps),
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

/**
 * 合并策略（按域独立裁决）：
 * - 双方该域都被新版写入过（stamp > 0）：时间戳较新的一方整域获胜，删除得以传播；
 * - 任一方 stamp 为 0（旧版本升级期/首装）：回退旧语义——清单取并集不丢数据，
 *   档案取时间戳较新一方（双方均无打点时保留本地）。
 */
export function mergeSnapshots(local: CloudSnapshot, cloud: CloudSnapshot | null): CloudSnapshot {
  if (!cloud) return local;

  /** 双方都有有效打点 → 整域 LWW；否则 null 走 fallback */
  const lww = (domain: SyncDomain): 'local' | 'cloud' | null => {
    const ls = local.stamps[domain];
    const cs = cloud.stamps[domain];
    if (ls > 0 && cs > 0) return cs > ls ? 'cloud' : 'local';
    return null;
  };

  const mergedStamps: CloudStamps = {
    fridge: Math.max(local.stamps.fridge, cloud.stamps.fridge),
    fridgeList: Math.max(local.stamps.fridgeList, cloud.stamps.fridgeList),
    favorites: Math.max(local.stamps.favorites, cloud.stamps.favorites),
    shopping: Math.max(local.stamps.shopping, cloud.stamps.shopping),
    profile: Math.max(local.stamps.profile, cloud.stamps.profile),
  };

  const fridgeWin = lww('fridge');
  const fridge =
    fridgeWin === 'cloud' ? cloud.fridge : fridgeWin === 'local' ? local.fridge : mergeFridge(local.fridge, cloud.fridge);
  const fridgeListWin = lww('fridgeList');
  const fridgeList =
    fridgeListWin === 'cloud'
      ? cloud.fridgeList
      : fridgeListWin === 'local'
        ? local.fridgeList
        : mergeFridge(local.fridgeList, cloud.fridgeList);
  const favoritesWin = lww('favorites');
  const favorites =
    favoritesWin === 'cloud'
      ? cloud.favorites
      : favoritesWin === 'local'
        ? local.favorites
        : mergeFavorites(local.favorites, cloud.favorites);
  const shoppingWin = lww('shopping');
  const shopping =
    shoppingWin === 'cloud'
      ? cloud.shopping
      : shoppingWin === 'local'
        ? local.shopping
        : mergeShoppingItemsSnapshot(local.shopping, cloud.shopping);
  // 档案无并集语义：fallback 时取时间戳较新一方，双方均无打点则保留本地
  const profile = cloud.stamps.profile > local.stamps.profile ? cloud.profile : local.profile;

  return {
    fridge,
    fridgeList,
    favorites,
    shopping,
    profile,
    stamps: mergedStamps,
    dataUpdatedAt: Math.max(local.dataUpdatedAt, cloud.dataUpdatedAt),
  };
}

/**
 * 把合并结果落盘：写入期间置远端应用标志，抑制保存函数触发的
 * data-changed 事件（防止 pull→apply→发事件→再同步 的常驻循环）；
 * 时间戳覆盖为获胜方的 stamp 而非落盘时刻，保证跨设备 LWW 语义。
 */
export function applySnapshot(snapshot: CloudSnapshot): void {
  beginRemoteApply();
  try {
    saveFridge(snapshot.fridge);
    saveFridgeList(snapshot.fridgeList);
    saveFavorites(snapshot.favorites);
    saveShopping(snapshot.shopping);
    saveProfile(snapshot.profile);
    writeDomainStamp('fridge', snapshot.stamps.fridge);
    writeDomainStamp('fridgeList', snapshot.stamps.fridgeList);
    writeDomainStamp('favorites', snapshot.stamps.favorites);
    writeDomainStamp('shopping', snapshot.stamps.shopping);
    writeDomainStamp('profile', snapshot.stamps.profile);
  } finally {
    endRemoteApply();
    // 落盘完成后通知 UI 刷新（独立事件，不触发自动同步调度）
    emitRemoteApplied();
  }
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

/** 登录后首次同步：按域合并（未打过点的域回退并集），避免任一端数据丢失 */
export async function syncAfterLogin(): Promise<void> {
  const cloud = await pullSnapshot();
  const merged = mergeSnapshots(collectLocalSnapshot(), cloud);
  applySnapshot(merged);
  await pushSnapshot();
}

/** 内容级比较（忽略 dataUpdatedAt），一致则自动同步可跳过 push */
function snapshotContentEquals(a: CloudSnapshot, b: CloudSnapshot): boolean {
  return (
    sameIdList(a.fridge, b.fridge) &&
    sameIdList(a.fridgeList, b.fridgeList) &&
    sameIdList(a.favorites, b.favorites) &&
    JSON.stringify(a.shopping) === JSON.stringify(b.shopping) &&
    JSON.stringify(a.profile) === JSON.stringify(b.profile) &&
    a.stamps.fridge === b.stamps.fridge &&
    a.stamps.fridgeList === b.stamps.fridgeList &&
    a.stamps.favorites === b.stamps.favorites &&
    a.stamps.shopping === b.stamps.shopping &&
    a.stamps.profile === b.stamps.profile
  );
}

export interface ReconcileResult {
  merged: CloudSnapshot;
  /** 合并结果与本地不同：需要先落盘，否则后续 push 会把云端较新数据覆盖回旧值 */
  shouldApplyLocal: boolean;
  /** 合并结果与云端不同（或云端为空）：需要推回云端 */
  shouldPushCloud: boolean;
}

/**
 * 自动同步的决策核心：先算合并结果，再分别判断「是否落盘」「是否推回」。
 * 抽成纯函数便于测试，避免 syncSilently 拿到 merged 却未落地。
 */
export function reconcileSnapshots(
  local: CloudSnapshot,
  cloud: CloudSnapshot | null,
): ReconcileResult {
  const merged = mergeSnapshots(local, cloud);
  return {
    merged,
    shouldApplyLocal: !snapshotContentEquals(merged, local),
    shouldPushCloud: !cloud || !snapshotContentEquals(merged, cloud),
  };
}

let syncInFlight = false;

export const isSyncBusy = (): boolean => syncInFlight;

/** 上报本地埋点；服务端逐条校验并返回确认，按水位清理避免抹掉并发新埋点 */
async function flushLocalEvents(): Promise<void> {
  const events = readLocalEvents();
  if (events.length === 0) return;
  await callSync({ action: 'reportEvents', events });
  const watermark = events[events.length - 1]?.createdAt ?? 0;
  if (watermark > 0) clearLocalEventsBefore(watermark);
}

/**
 * 后台静默同步：拉云端 → 按域合并落盘 → 有差异再推回 → 上报埋点。
 * 全程吞错（warn + 埋点留痕），供启动/回前台/数据变更等自动入口调用。
 */
export async function syncSilently(): Promise<boolean> {
  if (syncInFlight) return false;
  const auth = readAuth();
  if (!auth || !hasCloudApi()) return false;
  syncInFlight = true;
  try {
    const cloud = await pullSnapshot();
    const { merged, shouldApplyLocal, shouldPushCloud } = reconcileSnapshots(
      collectLocalSnapshot(),
      cloud,
    );
    // 关键顺序：先落盘合并结果，再 push；否则 pushSnapshot 会重新采集旧本地数据覆盖云端
    if (shouldApplyLocal) applySnapshot(merged);
    if (shouldPushCloud) await pushSnapshot();
    await flushLocalEvents();
    lastAutoSyncAt = Date.now();
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown';
    console.warn('[sync] 自动同步失败', message);
    trackEvent('sync_failed', { message });
    return false;
  } finally {
    syncInFlight = false;
  }
}

let lastAutoSyncAt = 0;

/** 供启动/回前台等高频入口调用：60 秒窗口内只真正跑一轮（成功才刷新窗口） */
export async function syncSilentlyThrottled(): Promise<boolean> {
  if (Date.now() - lastAutoSyncAt < FOREGROUND_SYNC_THROTTLE_MS) return false;
  return syncSilently();
}

let autoSyncEnabled = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let firstScheduledAt = 0;
let pendingOpenid = '';

async function runAutoSync(openid: string): Promise<void> {
  // 调度后登出或切换了微信号：放弃本轮，防止旧账号期间的改动串写新账号
  const current = readAuth();
  if (!current || current.openid !== openid) return;
  await syncSilently();
}

function scheduleAutoSync(key?: unknown): void {
  if (typeof key === 'string' && !SYNCED_KEYS.has(key)) return;
  if (isApplyingRemote()) return;
  const auth = readAuth();
  if (!auth) return;
  pendingOpenid = auth.openid;
  const now = Date.now();
  if (firstScheduledAt === 0) firstScheduledAt = now;
  if (debounceTimer) clearTimeout(debounceTimer);
  const run = () => {
    debounceTimer = null;
    firstScheduledAt = 0;
    void runAutoSync(pendingOpenid);
  };
  // 连续操作期间纯尾去抖会一直被重置，超过 maxWait 强制触发一次
  if (now - firstScheduledAt >= AUTO_SYNC_MAX_WAIT_MS) {
    run();
    return;
  }
  debounceTimer = setTimeout(run, AUTO_SYNC_DEBOUNCE_MS);
}

/** 订阅本地数据变更，去抖触发后台同步；幂等，非微信端直接跳过 */
export function enableAutoSync(): void {
  if (autoSyncEnabled || !hasCloudApi()) return;
  autoSyncEnabled = true;
  Taro.eventCenter?.on?.(DATA_CHANGED_EVENT, scheduleAutoSync);
}

export function disableAutoSync(): void {
  if (!autoSyncEnabled) return;
  autoSyncEnabled = false;
  Taro.eventCenter?.off?.(DATA_CHANGED_EVENT, scheduleAutoSync);
  resetAutoSyncState();
}

/** 登出/切换账号时清理：取消挂起的去抖定时器、复位节流窗口 */
export function resetAutoSyncState(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  firstScheduledAt = 0;
  lastAutoSyncAt = 0;
  pendingOpenid = '';
}
