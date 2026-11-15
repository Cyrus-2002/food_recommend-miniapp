import Taro from '@tarojs/taro';
import { normalizeIngredientIds } from '../data/ingredients';
import { recipeMap } from '../data/recipes';

const SELECTED_KEY = 'zhecai_selected_ingredients';
const FAVORITE_KEY = 'zhecai_favorite_recipes';
const FRIDGE_KEY = 'zhecai_fridge';

export interface FridgeItem {
  ingredientId: string;
  addedAt: number;
  expiresAt?: number;
}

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

function sanitizeFridge(value: unknown): FridgeItem[] {
  if (!Array.isArray(value)) return [];
  const result: FridgeItem[] = [];
  value.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const candidate = entry as Partial<FridgeItem>;
    if (typeof candidate.ingredientId !== 'string') return;
    const addedAt = typeof candidate.addedAt === 'number' ? candidate.addedAt : Date.now();
    const expiresAt = typeof candidate.expiresAt === 'number' ? candidate.expiresAt : undefined;
    result.push({ ingredientId: candidate.ingredientId, addedAt, expiresAt });
  });
  const validIds = new Set(normalizeIngredientIds(result.map((item) => item.ingredientId)));
  const seen = new Set<string>();
  return result
    .map((item) => ({
      ...item,
      ingredientId: normalizeIngredientIds([item.ingredientId])[0],
    }))
    .filter((item) => {
      if (!validIds.has(item.ingredientId) || seen.has(item.ingredientId)) return false;
      seen.add(item.ingredientId);
      return true;
    });
}

/** 首次读取自动把旧字符串数组升级为冰箱记录，保留顺序与已有日期 */
export function readFridge(): FridgeItem[] {
  const stored = readValue(FRIDGE_KEY);
  if (Array.isArray(stored)) return sanitizeFridge(stored);
  const migrated = normalizeIngredientIds(readStringArray(SELECTED_KEY)).map((ingredientId) => ({
    ingredientId,
    addedAt: Date.now(),
  }));
  if (migrated.length > 0) writeValue(FRIDGE_KEY, migrated);
  return migrated;
}

export function saveFridge(items: FridgeItem[]): void {
  const sanitized = sanitizeFridge(items);
  writeValue(FRIDGE_KEY, sanitized);
  // 旧 key 继续镜像，保证历史版本数据可回退
  writeValue(SELECTED_KEY, sanitized.map((item) => item.ingredientId));
}

/** 读取时归一别名、去重并丢弃食材库中不存在的旧 id */
export const readSelected = (): string[] => readFridge().map((item) => item.ingredientId);

export const saveSelected = (ids: string[]): void => {
  const normalized = normalizeIngredientIds(ids);
  const previous = new Map(readFridge().map((item) => [item.ingredientId, item]));
  saveFridge(
    normalized.map((ingredientId) => {
      const existing = previous.get(ingredientId);
      return existing ?? { ingredientId, addedAt: Date.now() };
    }),
  );
};

export function updateFridgeItem(
  ingredientId: string,
  patch: Partial<Pick<FridgeItem, 'addedAt' | 'expiresAt'>>,
): void {
  saveFridge(
    readFridge().map((item) => (item.ingredientId === ingredientId ? { ...item, ...patch } : item)),
  );
}

/** 读取时过滤已下架或结构异常的历史收藏 */
export const readFavorites = (): string[] =>
  readStringArray(FAVORITE_KEY).filter((id) => Boolean(recipeMap[id]));

export const isFavorite = (recipeId: string): boolean => readFavorites().includes(recipeId);

/** 云同步恢复时整体覆盖收藏（仍需过滤已下架菜谱） */
export const saveFavorites = (ids: string[]): void => {
  writeValue(
    FAVORITE_KEY,
    [...new Set(ids)].filter((id) => Boolean(recipeMap[id])),
  );
};

export function toggleFavorite(recipeId: string): boolean {
  const favorites = readFavorites();
  const next = favorites.includes(recipeId)
    ? favorites.filter((id) => id !== recipeId)
    : [recipeId, ...favorites];
  writeValue(FAVORITE_KEY, next);
  return next.includes(recipeId);
}
