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

/** 食材来源：冰箱现成 / 今天想吃 / 两者都有 */
export type MatchSource = 'fridge' | 'prep' | 'both';

/** 显式传入冰箱列表时才启用来源标注与排序权重；缺省行为与旧版逐字节一致 */
export interface MatchSources {
  fridge: string[];
}

/** 排序权重：想吃优先——既想吃又现成最优，纯「今天想吃」其次，仅冰箱现成垫底 */
const SOURCE_RANK: Record<MatchSource, number> = { both: 0, prep: 1, fridge: 2 };

export interface RecipeMatch {
  recipe: Recipe;
  coverage: number;
  /** 已备主料数：显式传 sources 时只统计冰箱里的食材 */
  matchedMain: number;
  /** 命中主料数：想吃 ∪ 冰箱，仅用于判断是否值得推荐，不代表已备 */
  hitMain: number;
  mainCount: number;
  missing: RecipeIngredient[];
  missingMain: number;
  missingAux: number;
  status: MatchStatus;
  /** 命中食材的来源标注；未传 sources 时恒为 'prep' */
  source: MatchSource;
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

function toMatch(
  recipe: Recipe,
  classified: ClassifiedRecipe,
  source: MatchSource = 'prep',
  hitMain = classified.matchedMain,
): RecipeMatch {
  const mainCount = classified.mains.length;
  const { missing } = classified;
  return {
    recipe,
    coverage: mainCount === 0 ? 0 : Math.round((classified.matchedMain / mainCount) * 100),
    matchedMain: classified.matchedMain,
    hitMain,
    mainCount,
    missing,
    missingMain: missing.filter((item) => item.isMain).length,
    missingAux: missing.filter((item) => !item.isMain).length,
    status: missing.length === 0 ? 'ready' : missing.length <= 2 ? 'near' : 'far',
    source,
  };
}

/**
 * 来源判定基于命中食材（想吃 ∪ 冰箱），调味料豁免不算：
 * 两侧都有命中 → 'both'；只有冰箱命中 → 'fridge'；只有想吃命中或无命中兜底 'prep'。
 */
function resolveSource(
  recipe: Recipe,
  prepSet: Set<string>,
  fridgeSet: Set<string>,
): MatchSource {
  let hasPrep = false;
  let hasFridge = false;
  for (const item of recipe.ingredients) {
    const id = resolveIngredientId(item.ingredientId) ?? item.ingredientId;
    if (isPantrySeasoning(id)) continue;
    if (prepSet.has(id)) hasPrep = true;
    if (fridgeSet.has(id)) hasFridge = true;
    if (hasPrep && hasFridge) return 'both';
  }
  return hasFridge ? 'fridge' : 'prep';
}

/** 命中主料数（想吃 ∪ 冰箱）：只用于「要不要推荐这道菜」，不计入已备 */
function countHitMains(recipe: Recipe, hitIds: Set<string>): number {
  let count = 0;
  recipe.ingredients.forEach((item) => {
    if (!item.isMain) return;
    const id = resolveIngredientId(item.ingredientId) ?? item.ingredientId;
    if (isPantrySeasoning(id)) return;
    if (hitIds.has(id)) count += 1;
  });
  return count;
}

/**
 * 第一参为今天想吃的 id。
 * 显式传 sources 时：**只有冰箱里的食材算已有**（决定覆盖率、缺失与能否直接做），
 * 想吃只决定推荐范围（命中主料数）与来源标签，想吃食材仍需购买。
 */
export function matchRecipe(recipe: Recipe, selectedIds: string[], sources?: MatchSources): RecipeMatch {
  if (!sources) {
    const classified = classifyRecipe(recipe, selectedIds);
    return toMatch(recipe, classified);
  }
  const prepSet = new Set(normalizeIngredientIds(selectedIds));
  const fridgeSet = new Set(normalizeIngredientIds(sources.fridge));
  const classified = classifyRecipe(recipe, [...fridgeSet]);
  const hitIds = new Set([...prepSet, ...fridgeSet]);
  return toMatch(
    recipe,
    classified,
    resolveSource(recipe, prepSet, fridgeSet),
    countHitMains(recipe, hitIds),
  );
}

export interface RecipeAnalysis {
  match: RecipeMatch;
  groups: IngredientGroups;
}

/** 传入的 id 视为「已有」：详情页传冰箱列表；结果页推荐由 matchRecipe 内部区分想吃/已有 */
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
export function scoreRecipePreference(
  recipe: Recipe,
  profile: TasteProfile,
  avoided: RecipeIngredient[] = getAvoidedIngredients(recipe, profile),
): number {
  let score = 0;
  if (avoided.length > 0) score -= 100;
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

/**
 * 纯本地同步计算，同输入必定同输出：
 * （显式传 sources 时）来源 → 主料覆盖率 → 缺失数 → 口味适配 → 耗时 → id。
 * 推荐范围 = 想吃 ∪ 冰箱的命中；但**已备只算冰箱**，想吃食材会进入 missing 与购物清单。
 * 来源分组让「今天想吃什么」相关的菜整体排在仅冰箱现成之前，组内仍按覆盖率与缺失数排序；
 * 口味只在前几级相同时生效，避免「不匹配的清淡菜」压过「可以直接做的菜」；
 * 不传 profile / sources 时与旧版结果逐字节一致。
 * 第一参为今天想吃的 id；早退守卫按并集长度（想吃空 + 冰箱有菜仍能出推荐）。
 */
export function recommend(
  selectedIds: string[],
  profile?: TasteProfile,
  sources?: MatchSources,
): RecipeMatch[] {
  const normalized = normalizeIngredientIds(selectedIds);
  const combined = sources
    ? normalizeIngredientIds([...normalized, ...normalizeIngredientIds(sources.fridge)])
    : normalized;
  if (combined.length === 0) {
    return [];
  }
  return recipes
    .map((recipe) => {
      const match = matchRecipe(recipe, normalized, sources);
      const avoided = profile ? getAvoidedIngredients(recipe, profile) : [];
      return {
        match: { ...match, avoided: avoided.length > 0 },
        // 每道菜只算一次偏好分，避免排序比较器内重复扫描食材
        preference: profile ? scoreRecipePreference(recipe, profile, avoided) : 0,
      };
    })
    .filter((entry) => entry.match.hitMain > 0)
    .sort((a, b) => {
      // 来源分组最优先：想吃相关（both/prep）整体排在仅冰箱现成之前
      if (sources) {
        const sourceDiff = SOURCE_RANK[a.match.source] - SOURCE_RANK[b.match.source];
        if (sourceDiff !== 0) return sourceDiff;
      }
      const coverageDiff =
        b.match.matchedMain * a.match.mainCount - a.match.matchedMain * b.match.mainCount;
      if (coverageDiff !== 0) return coverageDiff;
      if (a.match.missing.length !== b.match.missing.length) {
        return a.match.missing.length - b.match.missing.length;
      }
      if (profile) {
        const preferenceDiff = b.preference - a.preference;
        if (preferenceDiff !== 0) return preferenceDiff;
      }
      if (a.match.recipe.totalMinutes !== b.match.recipe.totalMinutes) {
        return a.match.recipe.totalMinutes - b.match.recipe.totalMinutes;
      }
      if (a.match.recipe.id === b.match.recipe.id) return 0;
      return a.match.recipe.id < b.match.recipe.id ? -1 : 1;
    })
    .map((entry) => entry.match);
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
