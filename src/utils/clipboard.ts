import type { RecipeIngredient } from '../data/types';
import { ingredientMap } from '../data/ingredients';

/** 生成可直接粘贴到购物清单的文本：食材名 + 用量，保持页面顺序 */
export function buildMissingListText(items: RecipeIngredient[]): string {
  return items
    .map((item) => `${ingredientMap[item.ingredientId]?.name ?? item.ingredientId} ${item.amount}`)
    .join('、');
}
