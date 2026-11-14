import { Recipe, RecipeIngredient } from '../data/types';
import { recipes } from '../data/recipes';
import {
  ingredientMap,
  isPantrySeasoning,
  normalizeIngredientIds,
  resolveIngredientId,
} from '../data/ingredients';

export type MatchStatus = 'ready' | 'near' | 'far';

export interface RecipeMatch {
  recipe: Recipe;
  coverage: number;
  matchedMain: number;
  mainCount: number;
  missing: RecipeIngredient[];
  missingMain: number;
  missingAux: number;
  status: MatchStatus;
}

export const statusMeta: Record<
  MatchStatus,
  { label: string; tone: string; filterLabel: string }
> = {
  ready: { label: '可以直接做', tone: 'ready', filterLabel: '可以直接做' },
  near: { label: '差 1-2 样', tone: 'near', filterLabel: '差 1-2 样' },
  far: { label: '差 3 样以上', tone: 'far', filterLabel: '差 3 样以上' },
};

export const difficultyLabel: Record<number, string> = {
  1: '简单',
  2: '中等',
  3: '较难',
};

export const getIngredientName = (ingredientId: string): string => {
  const resolved = resolveIngredientId(ingredientId) ?? ingredientId;
  return ingredientMap[resolved]?.name ?? ingredientId;
};

export interface IngredientGroups {
  owned: RecipeIngredient[];
  missing: RecipeIngredient[];
  pantry: RecipeIngredient[];
  optional: RecipeIngredient[];
}

interface ClassifiedRecipe extends IngredientGroups {
  mains: RecipeIngredient[];
  matchedMain: number;
}

/**
 * 推荐与详情共用的唯一匹配核心：
 * 1. 先用食材库别名把选中项与菜谱食材归一；
 * 2. 豁免清单内的调味料归入「家中常备」；
 * 3. 其余按 已选 / 可选 / 缺失 分组，主料单独统计。
 */
function classifyRecipe(recipe: Recipe, selectedIds: string[]): ClassifiedRecipe {
  const selected = new Set(normalizeIngredientIds(selectedIds));
  const classified: ClassifiedRecipe = {
    mains: [],
    matchedMain: 0,
    owned: [],
    missing: [],
    pantry: [],
    optional: [],
  };

  recipe.ingredients.forEach((item) => {
    const ingredientId = resolveIngredientId(item.ingredientId) ?? item.ingredientId;
    if (isPantrySeasoning(ingredientId)) {
      classified.pantry.push(item);
      return;
    }
    if (item.isMain) {
      classified.mains.push(item);
    }
    if (selected.has(ingredientId)) {
      classified.owned.push(item);
      if (item.isMain) {
        classified.matchedMain += 1;
      }
      return;
    }
    if (item.optional) {
      classified.optional.push(item);
      return;
    }
    classified.missing.push(item);
  });

  return classified;
}

function toMatch(recipe: Recipe, classified: ClassifiedRecipe): RecipeMatch {
  const mainCount = classified.mains.length;
  const { missing } = classified;
  return {
    recipe,
    coverage: mainCount === 0 ? 0 : Math.round((classified.matchedMain / mainCount) * 100),
    matchedMain: classified.matchedMain,
    mainCount,
    missing,
    missingMain: missing.filter((item) => item.isMain).length,
    missingAux: missing.filter((item) => !item.isMain).length,
    status: missing.length === 0 ? 'ready' : missing.length <= 2 ? 'near' : 'far',
  };
}

export function matchRecipe(recipe: Recipe, selectedIds: string[]): RecipeMatch {
  return toMatch(recipe, classifyRecipe(recipe, selectedIds));
}

export interface RecipeAnalysis {
  match: RecipeMatch;
  groups: IngredientGroups;
}

/** 详情页一次拿到匹配结果与「你已有 / 还需购买」分组，避免两处各算一遍 */
export function analyzeRecipe(recipe: Recipe, selectedIds: string[]): RecipeAnalysis {
  const classified = classifyRecipe(recipe, selectedIds);
  return {
    match: toMatch(recipe, classified),
    groups: {
      owned: classified.owned,
      missing: classified.missing,
      pantry: classified.pantry,
      optional: classified.optional,
    },
  };
}

export function splitIngredients(recipe: Recipe, selectedIds: string[]): IngredientGroups {
  return analyzeRecipe(recipe, selectedIds).groups;
}

/**
 * 纯本地同步计算，同输入必定同输出：
 * 主料覆盖率降序 → 缺失食材数升序 → 耗时升序 → id 升序
 */
export function recommend(selectedIds: string[]): RecipeMatch[] {
  const normalized = normalizeIngredientIds(selectedIds);
  if (normalized.length === 0) {
    return [];
  }
  return recipes
    .map((recipe) => matchRecipe(recipe, normalized))
    .filter((item) => item.matchedMain > 0)
    .sort((a, b) => {
      const coverageDiff = b.matchedMain * a.mainCount - a.matchedMain * b.mainCount;
      if (coverageDiff !== 0) return coverageDiff;
      if (a.missing.length !== b.missing.length) {
        return a.missing.length - b.missing.length;
      }
      if (a.recipe.totalMinutes !== b.recipe.totalMinutes) {
        return a.recipe.totalMinutes - b.recipe.totalMinutes;
      }
      if (a.recipe.id === b.recipe.id) return 0;
      return a.recipe.id < b.recipe.id ? -1 : 1;
    });
}

export function formatMissing(missing: RecipeIngredient[]): string {
  return missing.map((item) => getIngredientName(item.ingredientId)).join('、');
}

export type TimeFilter = 'all' | 'quick' | 'normal' | 'slow' | 'long';

export const timeFilterMeta: { key: TimeFilter; label: string }[] = [
  { key: 'all', label: '不限' },
  { key: 'quick', label: '15 分钟内' },
  { key: 'normal', label: '15-30 分钟' },
  { key: 'slow', label: '30-60 分钟' },
  { key: 'long', label: '60 分钟以上' },
];

export function matchTimeFilter(minutes: number, filter: TimeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'quick') return minutes <= 15;
  if (filter === 'normal') return minutes > 15 && minutes <= 30;
  if (filter === 'slow') return minutes > 30 && minutes <= 60;
  return minutes > 60;
}
