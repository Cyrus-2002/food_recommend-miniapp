import { describe, expect, it } from 'vitest'
import { recipes, recipeMap } from '../../src/data/recipes'
import { ingredients, ingredientMap, PANTRY_SEASONING_IDS, isPantrySeasoning } from '../../src/data/ingredients'

const countBy = <T>(list: T[], getKey: (item: T) => string) =>
  list.reduce<Record<string, number>>((acc, item) => {
    const key = getKey(item)
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

const duplicated = (list: string[]) =>
  Object.entries(countBy(list, (item) => item)).filter(([, count]) => count > 1)

describe('数据规模与健康度', () => {
  it('菜谱 174 道、食材 127 种，recipeMap 键数一致', () => {
    expect(recipes).toHaveLength(174)
    expect(ingredients).toHaveLength(127)
    expect(Object.keys(recipeMap)).toHaveLength(174)
  })

  it('无重复菜谱 id / 菜名', () => {
    expect(duplicated(recipes.map((item) => item.id))).toEqual([])
    expect(duplicated(recipes.map((item) => item.name))).toEqual([])
  })

  it('所有 ingredientId 均存在，食材全部被引用', () => {
    const unknown: string[] = []
    const used = new Set<string>()
    recipes.forEach((recipe) => {
      recipe.ingredients.forEach((item) => {
        if (!ingredientMap[item.ingredientId]) {
          unknown.push(`${recipe.id}:${item.ingredientId}`)
        }
        used.add(item.ingredientId)
      })
    })
    expect(unknown).toEqual([])
    expect(ingredients.filter((item) => !used.has(item.id))).toEqual([])
  })

  it('无零主料、无全豁免、枚举合法、tips/tags 完整', () => {
    const validCuisine = new Set(['家常', '川菜', '粤菜', '湘菜', '江浙', '东北', '其他'])
    const validImage = new Set([
      'stirfry', 'braised', 'stew', 'steamed-fish', 'soup', 'cold-dish',
      'noodles', 'rice-bowl', 'egg', 'tofu', 'mushroom', 'breakfast',
    ])
    recipes.forEach((recipe) => {
      expect(recipe.ingredients.some((item) => item.isMain), `${recipe.id} 零主料`).toBe(true)
      expect(
        recipe.ingredients.every((item) => isPantrySeasoning(item.ingredientId)),
        `${recipe.id} 全豁免`,
      ).toBe(false)
      expect(validCuisine.has(recipe.cuisine), `${recipe.id} cuisine`).toBe(true)
      expect([1, 2, 3]).toContain(recipe.difficulty)
      expect(validImage.has(recipe.image), `${recipe.id} image`).toBe(true)
      expect(recipe.tips.heat && recipe.tips.substitute && recipe.tips.failure).toBeTruthy()
      expect(recipe.tags.length).toBeGreaterThan(0)
      expect(recipe.steps.length).toBeGreaterThan(0)
    })
  })

  it('别名索引无冲突，豁免清单 26 项', () => {
    const owners = new Map<string, string[]>()
    ingredients.forEach((item) => {
      ;[item.name, ...item.aliases].forEach((key) => {
        owners.set(key, [...(owners.get(key) || []), item.id])
      })
    })
    const conflicts = [...owners.entries()].filter(([, ids]) => ids.length > 1)
    expect(conflicts).toEqual([])
    expect(PANTRY_SEASONING_IDS).toHaveLength(26)
  })
})

describe('时间口径（totalMinutes 含备菜）', () => {
  it('totalMinutes 不得小于步骤之和，且备菜差值不超过 15 分钟', () => {
    const errors = recipes
      .map((recipe) => ({
        id: recipe.id,
        gap: recipe.totalMinutes - recipe.steps.reduce((sum, step) => sum + step.minutes, 0),
      }))
      .filter((item) => item.gap < 0 || item.gap > 15)
    expect(errors).toEqual([])
  })

  it('所有菜谱都有正的总时长', () => {
    expect(recipes.every((recipe) => recipe.totalMinutes > 0)).toBe(true)
  })
})
