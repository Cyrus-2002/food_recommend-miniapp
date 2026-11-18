import { describe, expect, it } from 'vitest'
import { discoverMatches, discoverRecipes } from '../../src/utils/discovery'
import { recipes } from '../../src/data/recipes'

describe('发现流', () => {
  it('discoverRecipes 确定性：同种子同输出', () => {
    expect(discoverRecipes(7, 12).map((recipe) => recipe.id)).toEqual(
      discoverRecipes(7, 12).map((recipe) => recipe.id),
    )
  })

  it('discoverMatches 透传 sources：冰箱食材计入覆盖率与来源标注', () => {
    const seed = 3
    const limit = recipes.length
    const plain = discoverMatches([], seed, limit)
    const withFridge = discoverMatches([], seed, limit, { fridge: ['p_egg'] })

    // 抽样与 sources 无关，两批菜谱完全一致
    expect(withFridge.map((match) => match.recipe.id)).toEqual(plain.map((match) => match.recipe.id))
    // 无 sources 时覆盖率全 0、来源恒 prep
    expect(plain.every((match) => match.coverage === 0 && match.source === 'prep')).toBe(true)

    // 含鸡蛋主料的菜谱：传入冰箱后覆盖率提升且标注为 fridge
    const eggRecipes = withFridge.filter((match) =>
      match.recipe.ingredients.some((item) => item.ingredientId === 'p_egg' && item.isMain),
    )
    expect(eggRecipes.length).toBeGreaterThan(0)
    eggRecipes.forEach((match) => {
      expect(match.coverage).toBeGreaterThan(0)
      expect(match.source).toBe('fridge')
    })
  })
})
