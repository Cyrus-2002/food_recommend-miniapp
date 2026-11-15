import { Recipe, RecipeIngredient } from '../data/types';
import type { TasteProfile } from '../data/profile';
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
  /** 个性化推荐时标记忌口命中，只降权不隐藏 */
  avoided?: boolean;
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

const SPICE_TAG_LEVELS: Record<string, 1 | 2 | 3> = {
  微辣: 1,
  酸甜微辣: 1,
  香辣: 2,
  酸辣: 2,
  鲜辣: 2,
  麻辣: 3,
};

export function getRecipeSpiceLevel(recipe: Recipe): 0 | 1 | 2 | 3 {
  return recipe.tags.reduce<0 | 1 | 2 | 3>((level, tag) => {
    const tagLevel = SPICE_TAG_LEVELS[tag] ?? 0;
    return Math.max(level, tagLevel) as 0 | 1 | 2 | 3;
  }, 0);
}

export function getAvoidedIngredients(recipe: Recipe, profile: TasteProfile): RecipeIngredient[] {
  const avoidIds = new Set(normalizeIngredientIds(profile.avoidIngredientIds));
  const avoidCategories = new Set(profile.avoidCategories);
  if (avoidIds.size === 0 && avoidCategories.size === 0) return [];
  return recipe.ingredients.filter((item) => {
    const ingredientId = resolveIngredientId(item.ingredientId) ?? item.ingredientId;
    if (avoidIds.has(ingredientId)) return true;
    const category = ingredientMap[ingredientId]?.category;
    return category ? avoidCategories.has(category) : false;
  });
}

/** 分数越高越符合档案；只影响同匹配层级内的排序，不隐藏菜谱 */
export function scoreRecipePreference(recipe: Recipe, profile: TasteProfile): number {
  let score = 0;
  if (getAvoidedIngredients(recipe, profile).length > 0) score -= 100;
  const spiceLevel = getRecipeSpiceLevel(recipe);
  if (profile.spice === 0 && spiceLevel > 0) score -= spiceLevel * 20;
  else if (spiceLevel > 0) score -= Math.abs(spiceLevel - profile.spice) * 8;
  else if (profile.spice === 3) score -= 4;

  const skillTarget = profile.skill === 'beginner' ? 1 : profile.skill === 'master' ? 3 : 2;
  score -= Math.abs(recipe.difficulty - skillTarget) * 3;

  const goalTags: Record<TasteProfile['goal'], string[]> = {
    none: [],
    lowFat: ['低脂', '少油', '清淡', '清爽'],
    muscle: ['高蛋白'],
    light: ['清淡', '少油', '清爽'],
  };
  if (goalTags[profile.goal].some((tag) => recipe.tags.includes(tag))) score += 6;
  return score;
}

function getPriorityScore(recipe: Recipe, prioritizeIds: string[], avoided: boolean): number {
  if (avoided || prioritizeIds.length === 0) return 0;
  const priorities = new Set(normalizeIngredientIds(prioritizeIds));
  const hits = recipe.ingredients.filter(
    (item) =>
      item.isMain && priorities.has(resolveIngredientId(item.ingredientId) ?? item.ingredientId),
  ).length;
  return hits > 0 ? 1000 + hits : 0;
}

/**
 * 纯本地同步计算，同输入必定同输出：
 * 临期主料优先（忌口除外）→ 口味适配 → 主料覆盖率 → 缺失数 → 耗时 → id。
 * 不传 profile / prioritizeIds 时与旧版结果完全一致。
 */
export function recommend(
  selectedIds: string[],
  profile?: TasteProfile,
  prioritizeIds: string[] = [],
): RecipeMatch[] {
  const normalized = normalizeIngredientIds(selectedIds);
  if (normalized.length === 0) {
    return [];
  }
  return recipes
    .map((recipe) => matchRecipe(recipe, normalized))
    .filter((item) => item.matchedMain > 0)
    .map((item) => ({
      ...item,
      avoided: profile ? getAvoidedIngredients(item.recipe, profile).length > 0 : false,
    }))
    .sort((a, b) => {
      if (profile) {
        const priorityDiff =
          getPriorityScore(b.recipe, prioritizeIds, Boolean(b.avoided)) -
          getPriorityScore(a.recipe, prioritizeIds, Boolean(a.avoided));
        if (priorityDiff !== 0) return priorityDiff;
        const preferenceDiff =
          scoreRecipePreference(b.recipe, profile) - scoreRecipePreference(a.recipe, profile);
        if (preferenceDiff !== 0) return preferenceDiff;
      }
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
