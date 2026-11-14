export type IngredientCategory =
  | 'vegetable'
  | 'meat'
  | 'poultryEgg'
  | 'seafood'
  | 'soy'
  | 'staple'
  | 'mushroom'
  | 'seasoning';

export type Cuisine = '家常' | '川菜' | '粤菜' | '湘菜' | '江浙' | '东北' | '其他';

export type DishImage =
  | 'stirfry'
  | 'braised'
  | 'stew'
  | 'steamed-fish'
  | 'soup'
  | 'cold-dish'
  | 'noodles'
  | 'rice-bowl'
  | 'egg'
  | 'tofu'
  | 'mushroom'
  | 'breakfast';

export interface Ingredient {
  id: string;
  name: string;
  aliases: string[];
  category: IngredientCategory;
  popularity: number;
}

export interface RecipeIngredient {
  ingredientId: string;
  amount: string;
  isMain: boolean;
  optional?: boolean;
}

export interface RecipeStep {
  text: string;
  minutes: number;
}

export interface RecipeTips {
  heat?: string;
  substitute?: string;
  failure?: string;
}

export interface Recipe {
  id: string;
  name: string;
  cuisine: Cuisine;
  difficulty: 1 | 2 | 3;
  totalMinutes: number;
  image: DishImage;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  tips: RecipeTips;
  tags: string[];
}

export const pick = (ingredientId: string, amount: string): RecipeIngredient => ({
  ingredientId,
  amount,
  isMain: true,
});

export const extra = (ingredientId: string, amount: string, optional = false): RecipeIngredient => ({
  ingredientId,
  amount,
  isMain: false,
  optional,
});
