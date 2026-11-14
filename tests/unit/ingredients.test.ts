import { describe, expect, it } from 'vitest'
import {
  PANTRY_SEASONING_IDS,
  categoryMeta,
  ingredientMap,
  isPantrySeasoning,
  normalizeIngredientIds,
  resolveIngredientId,
} from '../../src/data/ingredients'

describe('食材归一化导出', () => {
  it('resolveIngredientId 支持 id / 正名 / 别名 / 未知输入', () => {
    expect(resolveIngredientId('v_tomato')).toBe('v_tomato')
    expect(resolveIngredientId('西红柿')).toBe('v_tomato')
    expect(resolveIngredientId('番茄')).toBe('v_tomato')
    expect(resolveIngredientId('不存在')).toBeUndefined()
  })

  it('normalizeIngredientIds 混用别名与正名时归一到同一 id', () => {
    expect(normalizeIngredientIds(['番茄', 'v_tomato', '西红柿'])).toEqual(['v_tomato'])
  })

  it('ingredientMap 与食材列表一致', () => {
    expect(Object.keys(ingredientMap)).toHaveLength(127)
    expect(categoryMeta).toHaveLength(8)
  })

  it('豁免清单外的调味料不豁免', () => {
    expect(PANTRY_SEASONING_IDS).toHaveLength(26)
    expect(isPantrySeasoning('c_salt')).toBe(true)
    expect(isPantrySeasoning('c_beer')).toBe(false)
  })
})
