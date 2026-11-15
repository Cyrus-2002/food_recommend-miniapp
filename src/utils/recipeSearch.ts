import type { Recipe } from '../data/types';

// 依据当前 174 道菜谱的真实 tags 盘点确定，不引入数据中不存在的口味值
export const tasteTagOptions = ['快手', '下饭', '清淡', '素食', '高蛋白', '低脂', '香辣', '下酒'];

export function recipeMatchesQuery(recipe: Recipe, keyword: string): boolean {
  const query = keyword.trim().toLowerCase();
  if (!query) return true;
  return [recipe.name, recipe.cuisine, ...recipe.tags].some((value) =>
    value.toLowerCase().includes(query),
  );
}

export function searchRecipes(recipes: Recipe[], keyword: string): Recipe[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return recipes;
  return recipes
    .map((recipe) => {
      let score = 0;
      if (recipe.name.toLowerCase() === query) score = 4;
      else if (recipe.name.toLowerCase().startsWith(query)) score = 3;
      else if (recipe.name.toLowerCase().includes(query)) score = 2;
      else if (recipeMatchesQuery(recipe, query)) score = 1;
      return { recipe, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id))
    .map((entry) => entry.recipe);
}
