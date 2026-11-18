import type { MatchSources, MatchStatus } from './recommend';
import { recommend, statusMeta } from './recommend';
import { normalizeIngredientIds } from '../data/ingredients';

/** 详情页分享标题：菜名 + 与页面一致的状态；补充缺失数时使用钩子文案 */
export function buildRecipeShareTitle(
  recipeName: string,
  status: MatchStatus,
  missingCount?: number,
): string {
  if (typeof missingCount === 'number') {
    return missingCount === 0
      ? `${recipeName}，食材齐全，一起开做`
      : `${recipeName}，就差 ${missingCount} 样食材`;
  }
  return `${recipeName} · ${statusMeta[status].label}`;
}

/** N 与推荐均用「备菜区 ∪ 冰箱」合并池，保证分享标题与分享图指向同一道菜 */
export function buildIndexShareTitle(selectedIds: string[] = [], sources?: MatchSources): string {
  const combined = sources
    ? normalizeIngredientIds([
        ...normalizeIngredientIds(selectedIds),
        ...normalizeIngredientIds(sources.fridge),
      ])
    : normalizeIngredientIds(selectedIds);
  if (combined.length === 0) return '看看手头这些食材能做什么菜';
  const first = recommend(selectedIds, undefined, sources)[0];
  const count = combined.length;
  if (!first) return `我家冰箱有 ${count} 样菜，看看还能做什么`;
  if (first.missing.length === 0) {
    return `我家冰箱有 ${count} 样菜，能做${first.recipe.name}，食材齐全`;
  }
  return `我家冰箱有 ${count} 样菜，能做${first.recipe.name}，就差 ${first.missing.length} 样`;
}
