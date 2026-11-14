import Taro from '@tarojs/taro';
import { normalizeIngredientIds } from '../data/ingredients';
import { recipeMap } from '../data/recipes';

const SELECTED_KEY = 'zhecai_selected_ingredients';
const FAVORITE_KEY = 'zhecai_favorite_recipes';

function readStringArray(key: string): string[] {
  try {
    const value = Taro.getStorageSync(key);
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, value: string[]): void {
  try {
    Taro.setStorageSync(key, value);
  } catch {
    // 本地存储失败时不阻塞页面交互
  }
}

/** 顺序敏感比较，用于避免无变化时重复 setState 引发整页重算 */
export const sameIdList = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** 读取时归一别名、去重并丢弃食材库中不存在的旧 id */
export const readSelected = (): string[] =>
  normalizeIngredientIds(readStringArray(SELECTED_KEY));

export const saveSelected = (ids: string[]): void =>
  writeStringArray(SELECTED_KEY, normalizeIngredientIds(ids));

/** 读取时过滤已下架或结构异常的历史收藏 */
export const readFavorites = (): string[] =>
  readStringArray(FAVORITE_KEY).filter((id) => Boolean(recipeMap[id]));

export const isFavorite = (recipeId: string): boolean => readFavorites().includes(recipeId);

export function toggleFavorite(recipeId: string): boolean {
  const favorites = readFavorites();
  const next = favorites.includes(recipeId)
    ? favorites.filter((id) => id !== recipeId)
    : [recipeId, ...favorites];
  writeStringArray(FAVORITE_KEY, next);
  return next.includes(recipeId);
}

