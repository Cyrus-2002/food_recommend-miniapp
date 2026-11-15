import Taro from '@tarojs/taro';
import { DEFAULT_PROFILE, type CookingSkill, type DietGoal, type SpicePreference, type TasteProfile } from '../data/profile';
import { normalizeIngredientIds } from '../data/ingredients';
import type { IngredientCategory } from '../data/types';

const PROFILE_KEY = 'zhecai_profile';
const CATEGORY_KEYS: IngredientCategory[] = [
  'vegetable',
  'meat',
  'poultryEgg',
  'seafood',
  'soy',
  'staple',
  'mushroom',
  'seasoning',
];

const SPICE_VALUES: SpicePreference[] = [0, 1, 2, 3];
const SKILL_VALUES: CookingSkill[] = ['beginner', 'skilled', 'master'];
const GOAL_VALUES: DietGoal[] = ['none', 'lowFat', 'muscle', 'light'];

function includesValue<T extends string | number>(values: T[], value: unknown): value is T {
  return values.includes(value as T);
}

export function sanitizeProfile(value: unknown): TasteProfile {
  if (!value || typeof value !== 'object') return { ...DEFAULT_PROFILE };
  const candidate = value as Partial<TasteProfile>;
  return {
    spice: includesValue(SPICE_VALUES, candidate.spice) ? candidate.spice : DEFAULT_PROFILE.spice,
    avoidIngredientIds: Array.isArray(candidate.avoidIngredientIds)
      ? normalizeIngredientIds(candidate.avoidIngredientIds)
      : [],
    avoidCategories: Array.isArray(candidate.avoidCategories)
      ? candidate.avoidCategories.filter((item): item is IngredientCategory =>
          CATEGORY_KEYS.includes(item as IngredientCategory),
        )
      : [],
    skill: includesValue(SKILL_VALUES, candidate.skill) ? candidate.skill : DEFAULT_PROFILE.skill,
    goal: includesValue(GOAL_VALUES, candidate.goal) ? candidate.goal : DEFAULT_PROFILE.goal,
  };
}

export function readProfile(): TasteProfile {
  try {
    return sanitizeProfile(Taro.getStorageSync(PROFILE_KEY));
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: TasteProfile): void {
  try {
    Taro.setStorageSync(PROFILE_KEY, sanitizeProfile(profile));
  } catch {
    // 存储失败不阻塞页面操作
  }
}
