import type { Cuisine } from '../data/types';
import type { MatchSource, MatchStatus, RecipeMatch, TimeFilter } from './recommend';
import { matchTimeFilter } from './recommend';
import { recipeMatchesQuery } from './recipeSearch';

/** 「可选项」筛选：今天想吃 / 冰箱现成；来源为 both 的菜同时属于两类 */
export type SourceFilter = 'prep' | 'fridge';

/**
 * 各维度均为多选数组：空数组 = 不限。
 * 维度内多选 = OR（任一命中即通过），维度间叠加 = AND。
 */
export interface RecipeFilterState {
  status: 'all' | MatchStatus;
  source: SourceFilter[];
  time: TimeFilter[];
  difficulty: (1 | 2 | 3)[];
  cuisine: Cuisine[];
  query: string;
  tag: string[];
}

export type StatusCounts = Record<'all' | MatchStatus, number>;

/** 来源命中：勾「今天想吃」时 both/prep 都算，勾「冰箱现成」时 both/fridge 都算 */
function matchSourceFilter(source: MatchSource, filters: SourceFilter[]): boolean {
  return filters.some((key) =>
    key === 'prep'
      ? source === 'prep' || source === 'both'
      : source === 'fridge' || source === 'both',
  );
}

/** 可选项 / 耗时 / 难度 / 菜系 / 口味 / 搜索条件过滤，保持 recommend() 的原始顺序 */
export function filterByConditions(
  matches: RecipeMatch[],
  filters: Pick<RecipeFilterState, 'time' | 'difficulty' | 'cuisine'> &
    Partial<Pick<RecipeFilterState, 'source' | 'query' | 'tag'>>,
): RecipeMatch[] {
  const tags = filters.tag ?? [];
  const sourceFilters = filters.source ?? [];
  return matches.filter((item) => {
    if (sourceFilters.length > 0 && !matchSourceFilter(item.source, sourceFilters)) {
      return false;
    }
    if (
      filters.time.length > 0 &&
      !filters.time.some((key) => matchTimeFilter(item.recipe.totalMinutes, key))
    ) {
      return false;
    }
    if (filters.difficulty.length > 0 && !filters.difficulty.includes(item.recipe.difficulty)) {
      return false;
    }
    if (filters.cuisine.length > 0 && !filters.cuisine.includes(item.recipe.cuisine)) {
      return false;
    }
    if (tags.length > 0 && !tags.some((tag) => item.recipe.tags.includes(tag))) {
      return false;
    }
    if (!recipeMatchesQuery(item.recipe, filters.query ?? '')) return false;
    return true;
  });
}

export function filterByStatus(
  matches: RecipeMatch[],
  status: 'all' | MatchStatus,
): RecipeMatch[] {
  return status === 'all' ? matches : matches.filter((item) => item.status === status);
}

export function countByStatus(matches: RecipeMatch[]): StatusCounts {
  const counts: StatusCounts = { all: matches.length, ready: 0, near: 0, far: 0 };
  matches.forEach((item) => {
    counts[item.status] += 1;
  });
  return counts;
}
