import Taro from '@tarojs/taro';
import { ingredientMap } from '../data/ingredients';
import { recipeMap } from '../data/recipes';
import type { IngredientCategory, RecipeIngredient } from '../data/types';
import { analyzeRecipe } from './recommend';
import { emitDataChanged, writeDomainStamp } from './syncState';

const SHOPPING_KEY = 'zhecai_shopping_list';

export interface ShoppingItem {
  ingredientId: string;
  amount: string;
  fromRecipeIds: string[];
  checked: boolean;
  addedAt: number;
}

export type ShoppingZone = 'vegetable' | 'meatEgg' | 'seafood' | 'staple' | 'seasoning';

export const shoppingZoneMeta: { key: ShoppingZone; label: string }[] = [
  { key: 'vegetable', label: '蔬菜区' },
  { key: 'meatEgg', label: '肉禽蛋区' },
  { key: 'seafood', label: '水产区' },
  { key: 'staple', label: '主食干货区' },
  { key: 'seasoning', label: '调味区' },
];

export function shoppingZoneForCategory(category?: IngredientCategory): ShoppingZone {
  if (category === 'meat' || category === 'poultryEgg') return 'meatEgg';
  if (category === 'seafood') return 'seafood';
  if (category === 'staple' || category === 'soy' || category === 'mushroom') return 'staple';
  if (category === 'seasoning') return 'seasoning';
  return 'vegetable';
}

function sanitizeItems(value: unknown): ShoppingItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is ShoppingItem => {
    if (!entry || typeof entry !== 'object') return false;
    const item = entry as Partial<ShoppingItem>;
    return (
      typeof item.ingredientId === 'string' &&
      Boolean(ingredientMap[item.ingredientId]) &&
      typeof item.amount === 'string' &&
      Array.isArray(item.fromRecipeIds)
    );
  }).map((item) => ({
    ingredientId: item.ingredientId,
    amount: item.amount,
    fromRecipeIds: item.fromRecipeIds.filter((id) => Boolean(recipeMap[id])),
    checked: Boolean(item.checked),
    addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
  }));
}

export function mergeShoppingItems(
  current: ShoppingItem[],
  incoming: Pick<ShoppingItem, 'ingredientId' | 'amount' | 'fromRecipeIds'>[],
  now = Date.now(),
): ShoppingItem[] {
  const result = current.map((item) => ({ ...item, fromRecipeIds: [...item.fromRecipeIds] }));
  incoming.forEach((entry) => {
    const existing = result.find((item) => item.ingredientId === entry.ingredientId);
    if (!existing) {
      result.push({
        ingredientId: entry.ingredientId,
        amount: entry.amount,
        fromRecipeIds: [...new Set(entry.fromRecipeIds)],
        checked: false,
        addedAt: now,
      });
      return;
    }
    const previousSources = new Set(existing.fromRecipeIds);
    const hasNewSource = entry.fromRecipeIds.some((id) => !previousSources.has(id));
    existing.fromRecipeIds = [...new Set([...existing.fromRecipeIds, ...entry.fromRecipeIds])];
    if (
      entry.amount &&
      existing.amount !== entry.amount &&
      !existing.amount.split(' + ').includes(entry.amount)
    ) {
      existing.amount = existing.amount ? `${existing.amount} + ${entry.amount}` : entry.amount;
      existing.checked = false;
    } else if (hasNewSource) {
      existing.checked = false;
    }
  });
  return result;
}

export function readShopping(): ShoppingItem[] {
  try {
    return sanitizeItems(Taro.getStorageSync(SHOPPING_KEY));
  } catch {
    return [];
  }
}

export function saveShopping(items: ShoppingItem[]): void {
  try {
    Taro.setStorageSync(SHOPPING_KEY, sanitizeItems(items));
    writeDomainStamp('shopping', Date.now());
    emitDataChanged(SHOPPING_KEY);
  } catch {
    // 存储失败不阻塞页面操作
  }
}

export function addMissingToShopping(recipeId: string, selectedIds: string[]): number {
  const recipe = recipeMap[recipeId];
  if (!recipe) return 0;
  const missing = analyzeRecipe(recipe, selectedIds).groups.missing;
  const before = readShopping();
  const next = mergeShoppingItems(
    before,
    missing.map((item) => ({
      ingredientId: item.ingredientId,
      amount: item.amount,
      fromRecipeIds: [recipeId],
    })),
  );
  saveShopping(next);
  return missing.filter((item) => !before.some((old) => old.ingredientId === item.ingredientId)).length;
}

export function addIngredientToShopping(item: RecipeIngredient, recipeId: string): void {
  saveShopping(
    mergeShoppingItems(readShopping(), [
      { ingredientId: item.ingredientId, amount: item.amount, fromRecipeIds: [recipeId] },
    ]),
  );
}

export function toggleShoppingItem(ingredientId: string): void {
  saveShopping(
    readShopping().map((item) =>
      item.ingredientId === ingredientId ? { ...item, checked: !item.checked } : item,
    ),
  );
}

export function removeShoppingItem(ingredientId: string): void {
  saveShopping(readShopping().filter((item) => item.ingredientId !== ingredientId));
}

export function clearCheckedShopping(): void {
  saveShopping(readShopping().filter((item) => !item.checked));
}

export function clearShopping(): void {
  saveShopping([]);
}

export function groupShoppingByZone(items: ShoppingItem[]) {
  return shoppingZoneMeta
    .map((zone) => ({
      ...zone,
      items: items.filter(
        (item) => shoppingZoneForCategory(ingredientMap[item.ingredientId]?.category) === zone.key,
      ),
    }))
    .filter((zone) => zone.items.length > 0);
}

export function buildShoppingText(items: ShoppingItem[]): string {
  const lines: string[] = ['这菜能做吗 · 购物清单'];
  groupShoppingByZone(items).forEach((zone) => {
    lines.push('', `【${zone.label}】`);
    zone.items.forEach((item) => {
      const name = ingredientMap[item.ingredientId]?.name ?? item.ingredientId;
      const sourceCount = item.fromRecipeIds.length;
      lines.push(
        `${item.checked ? '☑' : '□'} ${name} ${item.amount}（${sourceCount} 道菜谱需要）`,
      );
    });
  });
  return lines.join('\n');
}
