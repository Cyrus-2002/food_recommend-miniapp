import Taro from '@tarojs/taro';
import { useEffect, useRef } from 'react';

/**
 * 本地数据变更 → 自动云同步的事件与打点通道。
 * 独立小模块、不反向依赖 storage/sync，避免 storage ↔ sync 循环引用；
 * 测试环境的 Taro mock 没有 eventCenter，全部走可选链静默降级。
 */

export const DATA_CHANGED_EVENT = 'zhecai:data-changed';

/** 远端快照落盘完成 → 仅通知 UI 刷新；不进入自动同步调度，防止 apply→同步→apply 循环 */
export const REMOTE_APPLIED_EVENT = 'zhecai:remote-applied';

/** 触发自动同步的存储 key 集合（fridge 与 selected 镜像同域） */
export const SYNCED_KEYS = new Set([
  'zhecai_fridge',
  'zhecai_selected_ingredients',
  'zhecai_fridge_list',
  'zhecai_favorite_recipes',
  'zhecai_shopping_list',
  'zhecai_profile',
]);

/** 各数据域的写入时间戳 key：写入时打点，供云同步按域「最近修改者获胜」合并 */
export const STAMP_KEYS = {
  fridge: 'zhecai_fridge_stamp',
  fridgeList: 'zhecai_fridge_list_stamp',
  favorites: 'zhecai_favorite_recipes_stamp',
  shopping: 'zhecai_shopping_list_stamp',
  profile: 'zhecai_profile_stamp',
} as const;

export type SyncDomain = keyof typeof STAMP_KEYS;

let applyingRemote = false;

/** 云端快照落盘期间置位：抑制「apply → 发事件 → 再同步」的常驻循环 */
export function beginRemoteApply(): void {
  applyingRemote = true;
}

export function endRemoteApply(): void {
  applyingRemote = false;
}

export function isApplyingRemote(): boolean {
  return applyingRemote;
}

/** 显式本地保存成功后调用；远端应用期间与测试环境下静默跳过 */
export function emitDataChanged(key: string): void {
  if (applyingRemote || !SYNCED_KEYS.has(key)) return;
  try {
    Taro.eventCenter?.trigger?.(DATA_CHANGED_EVENT, key);
  } catch {
    // 事件失败不影响业务写入
  }
}

/** 远端落盘完成后调用：页面与 Dock 据此重读存储，停留期间也能看到同步结果 */
export function emitRemoteApplied(): void {
  try {
    Taro.eventCenter?.trigger?.(REMOTE_APPLIED_EVENT);
  } catch {
    // 事件失败不影响已落盘数据
  }
}

/** 订阅远端落盘刷新；回调只重读存储更新 UI，不得触发写入或同步 */
export function useRemoteApplied(refresh: () => void): void {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    const handler = () => refreshRef.current();
    Taro.eventCenter?.on?.(REMOTE_APPLIED_EVENT, handler);
    return () => {
      Taro.eventCenter?.off?.(REMOTE_APPLIED_EVENT, handler);
    };
  }, []);
}

/** 读域时间戳；0 表示该域从未被新版写入（旧版本升级期走并集回退语义） */
export function readDomainStamp(domain: SyncDomain): number {
  try {
    const value = Taro.getStorageSync(STAMP_KEYS[domain]);
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function writeDomainStamp(domain: SyncDomain, timestamp: number): void {
  try {
    Taro.setStorageSync(STAMP_KEYS[domain], timestamp);
  } catch {
    // 打点失败不影响数据本身
  }
}
