import type { Ingredient } from '../data/types';
import { ingredients } from '../data/ingredients';

/** 正名 / 别名子串搜索，按热度降序 */
export function searchIngredients(keyword: string): Ingredient[] {
  const query = keyword.trim();
  if (!query) return [];
  return ingredients
    .filter(
      (item) =>
        item.name.includes(query) || item.aliases.some((alias) => alias.includes(query)),
    )
    .sort((a, b) => b.popularity - a.popularity);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, (_row, row) =>
    Array.from({ length: cols }, (_col, col) => (row === 0 ? col : col === 0 ? row : 0)),
  );
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1;
      dp[row][col] = Math.min(
        dp[row - 1][col] + 1,
        dp[row][col - 1] + 1,
        dp[row - 1][col - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

function scoreIngredient(item: Ingredient, query: string): number {
  let score = 0;
  const keys = [item.name, ...item.aliases];
  keys.forEach((key) => {
    if (key.includes(query)) {
      score += 100;
      return;
    }
    if (levenshtein(key, query) <= 1) {
      score += 60;
      return;
    }
    const hitChars = [...new Set(query)].filter((char) => key.includes(char)).length;
    if (hitChars > 0) {
      score += hitChars * 5;
    }
  });
  return score;
}

function popularFallback(limit: number): Ingredient[] {
  return ingredients
    .filter((item) => item.category !== 'seasoning')
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit);
}

/**
 * 无搜索结果时的动态引导：优先单字命中 / 1 字编辑距离容错，
 * 完全无关时回退到热门食材，避免写死两个例子。
 */
export function suggestIngredients(keyword: string, limit = 6): Ingredient[] {
  const query = keyword.trim();
  if (!query) return [];
  const suggestions = ingredients
    .map((item) => ({ item, score: scoreIngredient(item, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.popularity - a.item.popularity)
    .slice(0, limit)
    .map((entry) => entry.item);
  return suggestions.length > 0 ? suggestions : popularFallback(limit);
}
