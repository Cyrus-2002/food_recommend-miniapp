import type { IngredientCategory } from './types';

export type SpicePreference = 0 | 1 | 2 | 3;
export type CookingSkill = 'beginner' | 'skilled' | 'master';
export type DietGoal = 'none' | 'lowFat' | 'muscle' | 'light';

export interface TasteProfile {
  spice: SpicePreference;
  avoidIngredientIds: string[];
  avoidCategories: IngredientCategory[];
  skill: CookingSkill;
  goal: DietGoal;
}

export const DEFAULT_PROFILE: TasteProfile = {
  spice: 2,
  avoidIngredientIds: [],
  avoidCategories: [],
  skill: 'skilled',
  goal: 'none',
};

export const spiceOptions: { value: SpicePreference; label: string }[] = [
  { value: 0, label: '不吃辣' },
  { value: 1, label: '微辣' },
  { value: 2, label: '中辣' },
  { value: 3, label: '变态辣' },
];

export const skillOptions: { value: CookingSkill; label: string }[] = [
  { value: 'beginner', label: '新手' },
  { value: 'skilled', label: '熟练' },
  { value: 'master', label: '老饕' },
];

export const goalOptions: { value: DietGoal; label: string }[] = [
  { value: 'none', label: '不控制' },
  { value: 'lowFat', label: '减脂' },
  { value: 'muscle', label: '增肌' },
  { value: 'light', label: '清淡' },
];
