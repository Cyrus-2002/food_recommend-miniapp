import { describe, expect, it } from 'vitest'
import { analyzeRecipe, matchRecipe, recommend } from '../../src/utils/recommend'
import { isPantrySeasoning, normalizeIngredientIds } from '../../src/data/ingredients'
import type { Recipe } from '../../src/data/types'

const createFixture = (id: string, extraIngredients: Recipe['ingredients'] = []): Recipe => ({
  id,
  name: '测试菜',
  cuisine: '家常',
  difficulty: 1,
  totalMinutes: 10,
  image: 'egg',
  ingredients: [
    { ingredientId: 'p_egg', amount: '1 个', isMain: true },
    { ingredientId: 'c_curry', amount: '1 块', isMain: false },
    { ingredientId: 'c_salt', amount: '1 g', isMain: false },
    { ingredientId: 'v_tomato', amount: '1 个', isMain: false, optional: true },
    ...extraIngredients,
  ],
  steps: [{ text: '测试步骤', minutes: 1 }],
  tips: { heat: '中火', substitute: '无', failure: '无' },
  tags: ['测试'],
})

describe('食材归一与豁免', () => {
  it('把别名归一为规范 id，去重并丢弃未知项', () => {
    expect(normalizeIngredientIds(['土豆', '马铃薯', '番茄', '不存在'])).toEqual([
      'v_potato',
      'v_tomato',
    ])
  })

  it('基础调味料豁免，非豁免调味料仍需购买', () => {
    expect(isPantrySeasoning('c_salt')).toBe(true)
    expect(isPantrySeasoning('c_curry')).toBe(false)
  })
})

describe('matchRecipe / analyzeRecipe', () => {
  const fixture = createFixture('r-test')

  it('未选食材时：主料缺失、辅料缺失、常备与可选分组正确', () => {
    const result = matchRecipe(fixture, [])
    expect(result.coverage).toBe(0)
    expect(result.mainCount).toBe(1)
    expect(result.matchedMain).toBe(0)
    expect(result.missing.map((item) => item.ingredientId)).toEqual(['p_egg', 'c_curry'])
    expect(result.missingMain).toBe(1)
    expect(result.missingAux).toBe(1)
    expect(result.status).toBe('near')
  })

  it('选齐主料后覆盖率为 100%，但非豁免辅料仍算缺失', () => {
    const result = matchRecipe(fixture, ['p_egg'])
    expect(result.coverage).toBe(100)
    expect(result.matchedMain).toBe(1)
    expect(result.missing.map((item) => item.ingredientId)).toEqual(['c_curry'])
    expect(result.status).toBe('near')
  })

  it('主料与必需辅料齐全时为 ready', () => {
    const result = matchRecipe(fixture, ['p_egg', 'c_curry'])
    expect(result.coverage).toBe(100)
    expect(result.missing).toHaveLength(0)
    expect(result.status).toBe('ready')
  })

  it('缺失 3 样以上为 far', () => {
    const farFixture = createFixture('r-far', [
      { ingredientId: 'c_ketchup', amount: '1 勺', isMain: false },
      { ingredientId: 'c_sweet_bean_sauce', amount: '1 勺', isMain: false },
    ])
    expect(matchRecipe(farFixture, []).status).toBe('far')
  })

  it('详情分组：owned / missing / pantry / optional', () => {
    const analysis = analyzeRecipe(fixture, ['p_egg', 'c_curry'])
    expect(analysis.groups.owned.map((item) => item.ingredientId)).toEqual(['p_egg', 'c_curry'])
    expect(analysis.groups.missing).toHaveLength(0)
    expect(analysis.groups.pantry.map((item) => item.ingredientId)).toEqual(['c_salt'])
    expect(analysis.groups.optional.map((item) => item.ingredientId)).toEqual(['v_tomato'])
  })
})

describe('recommend', () => {
  const selected = ['p_egg', 'v_tomato', 'v_potato']

  it('结果稳定可复现，同输入两次完全一致', () => {
    expect(recommend(selected)).toEqual(recommend(selected))
  })

  it('按覆盖率降序 → 缺失总数升序 → 耗时升序 → id 升序排列', () => {
    const matches = recommend(selected)
    expect(matches.length).toBeGreaterThan(0)

    for (let index = 1; index < matches.length; index += 1) {
      const previous = matches[index - 1]
      const current = matches[index]
      const coverageDiff =
        current.matchedMain * previous.mainCount - previous.matchedMain * current.mainCount

      if (coverageDiff !== 0) {
        expect(coverageDiff).toBeLessThan(0)
        continue
      }
      if (previous.missing.length !== current.missing.length) {
        expect(previous.missing.length).toBeLessThan(current.missing.length)
        continue
      }
      if (previous.recipe.totalMinutes !== current.recipe.totalMinutes) {
        expect(previous.recipe.totalMinutes).toBeLessThan(current.recipe.totalMinutes)
        continue
      }
      expect(previous.recipe.id.localeCompare(current.recipe.id)).toBeLessThanOrEqual(0)
    }
  })

  it('同义食材得到相同排序结果', () => {
    expect(recommend(['土豆']).map((item) => item.recipe.id)).toEqual(
      recommend(['马铃薯']).map((item) => item.recipe.id),
    )
  })

  it('未选食材时返回空数组', () => {
    expect(recommend([])).toEqual([])
  })
})
