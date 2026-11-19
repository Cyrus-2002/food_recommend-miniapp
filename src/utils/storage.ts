import Taro from '@tarojs/taro';
import { ingredientMap, normalizeIngredientIds } from '../data/ingredients';
import { recipeMap } from '../data/recipes';
import { readAuth } from './auth';
import { emitDataChanged, writeDomainStamp } from './syncState';

const SELECTED_KEY = 'zhecai_selected_ingredients';
const FAVORITE_KEY = 'zhecai_favorite_recipes';
const FRIDGE_KEY = 'zhecai_fridge';
const FRIDGE_LIST_KEY = 'zhecai_fridge_list';

function readValue(key: string): unknown {
  try {
    return Taro.getStorageSync(key);
  } catch {
    return undefined;
  }
}

function writeValue(key: string, value: unknown): void {
  try {
    Taro.setStorageSync(key, value);
  } catch {
    // 本地存储失败时不阻塞页面交互
  }
}

function readStringArray(key: string): string[] {
  const value = readValue(key);
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}

/** 顺序敏感比较，用于避免无变化时重复 setState 引发整页重算 */
export const sameIdList = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * 冰箱与「已选食材」是同一份数据，只存规范 id 列表。
 * 兼容两种历史形态：更早期的纯字符串数组、带日期的冰箱对象数组。
 * 条目逐个取出 id 后统一走「别名归一 + 去重 + 丢弃食材库中不存在 id」的管道。
 */
function sanitizeFridgeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const rawIds = value
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      if (entry && typeof entry === 'object') {
        const id = (entry as { ingredientId?: unknown }).ingredientId;
        return typeof id === 'string' ? id : undefined;
      }
      return undefined;
    })
    .filter((id): id is string => typeof id === 'string');
  return normalizeIngredientIds(rawIds);
}

/** 首次读取自动把旧 key 迁移进冰箱 key，保留顺序 */
export function readFridge(): string[] {
  const stored = readValue(FRIDGE_KEY);
  if (Array.isArray(stored)) return sanitizeFridgeIds(stored);
  const migrated = sanitizeFridgeIds(readStringArray(SELECTED_KEY));
  if (migrated.length > 0) writeValue(FRIDGE_KEY, migrated);
  return migrated;
}

export function saveFridge(ids: string[]): void {
  const sanitized = normalizeIngredientIds(ids);
  writeValue(FRIDGE_KEY, sanitized);
  // 旧 key 继续镜像；回滚旧版本时旧代码读不懂纯字符串数组（冰箱显示为空），重新勾选即可恢复
  writeValue(SELECTED_KEY, sanitized);
  writeDomainStamp('fridge', Date.now());
  emitDataChanged(FRIDGE_KEY);
}

export const readSelected = (): string[] => readFridge();

export const saveSelected = (ids: string[]): void => {
  saveFridge(ids);
};

/**
 * 冷启动或重新登录时清空「今天想吃什么」。
 * 回前台（warm start）不调用，短暂切走再回来仍保留；冰箱库存与收藏等账号数据不受影响。
 */
export function clearSelectedIngredients(): void {
  const hasSelection = readFridge().length > 0 || readStringArray(SELECTED_KEY).length > 0;
  if (!hasSelection) return;
  saveFridge([]);
}

/**
 * 「我的冰箱」：用户在冰箱页自主维护的食材 id 列表，独立于首页「今天想吃什么」（fridge 域）。
 * 条目复用 sanitizeFridgeIds 归一管道（别名归一 + 去重 + 丢弃无效 id）；
 * 盐油等基础调味料默认常备、不作为库存维护，读写两侧都过滤掉调味料。
 */
function keepFridgeIngredients(ids: string[]): string[] {
  return ids.filter((id) => ingredientMap[id]?.category !== 'seasoning');
}

export function readFridgeList(): string[] {
  return keepFridgeIngredients(sanitizeFridgeIds(readValue(FRIDGE_LIST_KEY)));
}

export function saveFridgeList(ids: string[]): void {
  const sanitized = keepFridgeIngredients(normalizeIngredientIds(ids));
  writeValue(FRIDGE_LIST_KEY, sanitized);
  writeDomainStamp('fridgeList', Date.now());
  emitDataChanged(FRIDGE_LIST_KEY);
}

/**
 * 游客态可读取的冰箱库存：退出登录后本地数据仍保留（再次登录可恢复），
 * 但未登录的推荐、计数与页面一律视为空，避免泄露上一个账号的库存。
 * 云同步采集仍用 readFridgeList，不受此限制。
 */
export function readVisibleFridgeList(): string[] {
  return readAuth() ? readFridgeList() : [];
}

/** 读取时过滤已下架或结构异常的历史收藏，并去除重复 id */
export const readFavorites = (): string[] => [
  ...new Set(readStringArray(FAVORITE_KEY).filter((id) => Boolean(recipeMap[id]))),
];

export const isFavorite = (recipeId: string): boolean => readFavorites().includes(recipeId);

/** 云同步恢复时整体覆盖收藏（仍需过滤已下架菜谱） */
export const saveFavorites = (ids: string[]): void => {
  const next = [...new Set(ids)].filter((id) => Boolean(recipeMap[id]));
  writeValue(FAVORITE_KEY, next);
  writeDomainStamp('favorites', Date.now());
  emitDataChanged(FAVORITE_KEY);
};

export function toggleFavorite(recipeId: string): boolean {
  const favorites = readFavorites();
  const next = favorites.includes(recipeId)
    ? favorites.filter((id) => id !== recipeId)
    : [recipeId, ...favorites];
  writeValue(FAVORITE_KEY, next);
  writeDomainStamp('favorites', Date.now());
  emitDataChanged(FAVORITE_KEY);
  return next.includes(recipeId);
}
