import { recipes } from '../data/recipes';
import type { Recipe } from '../data/types';
import type { MatchSources, RecipeMatch } from './recommend';
import { matchRecipe } from './recommend';

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * 无食材时的发现流：按菜系 × 难度分组后轮换抽样。
 * Recipe 没有 popularity 字段，因此用确定性种子轮换，不虚构热度。
 */
export function discoverRecipes(seed: number, limit = 12, pool: Recipe[] = recipes): Recipe[] {
  const groups = new Map<string, Recipe[]>();
  pool.forEach((recipe) => {
    const key = `${recipe.cuisine}-${recipe.difficulty}`;
    const group = groups.get(key) ?? [];
    group.push(recipe);
    groups.set(key, group);
  });
  const orderedGroups = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'zh-CN'))
    .map(([, group]) =>
      [...group].sort(
        (a, b) => hashString(`${a.id}-${seed}`) - hashString(`${b.id}-${seed}`),
      ),
    );
  const result: Recipe[] = [];
  let index = 0;
  while (result.length < Math.min(limit, pool.length)) {
    let added = false;
    orderedGroups.forEach((group) => {
      const recipe = group[index];
      if (recipe && result.length < limit) {
        result.push(recipe);
        added = true;
      }
    });
    if (!added) break;
    index += 1;
  }
  return result;
}

/** 第一参为备菜区 id；透传 sources 后冰箱食材也计入覆盖率与来源标注 */
export function discoverMatches(
  selectedIds: string[],
  seed: number,
  limit = 12,
  sources?: MatchSources,
): RecipeMatch[] {
  return discoverRecipes(seed, limit).map((recipe) => matchRecipe(recipe, selectedIds, sources));
}
