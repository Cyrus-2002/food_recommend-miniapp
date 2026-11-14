import { describe, expect, it } from 'vitest'
import { searchIngredients, suggestIngredients } from '../../src/utils/search'

describe('食材搜索', () => {
  it('正名与别名都能命中', () => {
    expect(searchIngredients('番茄').map((item) => item.id)).toContain('v_tomato')
    expect(searchIngredients('马铃薯').map((item) => item.id)).toContain('v_potato')
    expect(searchIngredients('卷心菜').map((item) => item.id)).toContain('v_cabbage_head')
  })

  it('无结果时返回空数组', () => {
    expect(searchIngredients('zzzz')).toEqual([])
  })
})

describe('无结果动态引导', () => {
  it('输入「红柿」时单字命中西红柿', () => {
    expect(suggestIngredients('红柿').map((item) => item.id)).toContain('v_tomato')
  })

  it('输入「土逗」时通过 1 字编辑距离容错命中土豆', () => {
    expect(suggestIngredients('土逗').map((item) => item.id)).toContain('v_potato')
  })

  it('输入「马铃薯」时命中土豆', () => {
    expect(suggestIngredients('马铃薯').map((item) => item.id)).toContain('v_potato')
  })

  it('输入「花菜」时命中菜花（别名）', () => {
    expect(suggestIngredients('花菜').map((item) => item.id)).toContain('v_cauliflower')
  })

  it('完全无关的输入回退到热门食材，且数量受 limit 限制', () => {
    const suggestions = suggestIngredients('zzzz', 6)
    expect(suggestions.length).toBe(6)
    expect(suggestions.every((item) => item.popularity > 0)).toBe(true)
  })

  it('建议列表不超过 limit，且不重复', () => {
    const suggestions = suggestIngredients('菜', 4)
    expect(suggestions.length).toBeLessThanOrEqual(4)
    expect(new Set(suggestions.map((item) => item.id)).size).toBe(suggestions.length)
  })
})
