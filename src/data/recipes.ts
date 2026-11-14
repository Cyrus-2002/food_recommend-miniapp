import { Recipe, Cuisine } from './types';
import { recipes1 } from './recipes1';
import { recipes2 } from './recipes2';
import { recipes3 } from './recipes3';
import { recipes4 } from './recipes4';
import { recipes5 } from './recipes5';
import { recipes6 } from './recipes6';

export const recipes: Recipe[] = [
  ...recipes1,
  ...recipes2,
  ...recipes3,
  ...recipes4,
  ...recipes5,
  ...recipes6,
];

export const recipeMap: Record<string, Recipe> = recipes.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, Recipe>,
);

export const cuisineOptions: Cuisine[] = ['家常', '川菜', '粤菜', '湘菜', '江浙', '东北', '其他'];
