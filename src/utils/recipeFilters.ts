import type { Cuisine } from '../data/types';
import type { MatchStatus, RecipeMatch, TimeFilter } from './recommend';
import { matchTimeFilter } from './recommend';

export interface RecipeFilterState {
  status: 'all' | MatchStatus;
  time: TimeFilter;
  difficulty: 'all' | 1 | 2 | 3;
  cuisine: 'all' | Cuisine;
}

export type StatusCounts = Record<'all' | MatchStatus, number>;

/** 耗时 / 难度 / 菜系三项条件过滤，保持 recommend() 的原始顺序 */
export function filterByConditions(
  matches: RecipeMatch[],
  filters: Pick<RecipeFilterState, 'time' | 'difficulty' | 'cuisine'>,
): RecipeMatch[] {
  return matches.filter((item) => {
    if (!matchTimeFilter(item.recipe.totalMinutes, filters.time)) return false;
    if (filters.difficulty !== 'all' && item.recipe.difficulty !== filters.difficulty) {
      return false;
    }
    if (filters.cuisine !== 'all' && item.recipe.cuisine !== filters.cuisine) {
      return false;
    }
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
