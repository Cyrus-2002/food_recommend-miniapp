import { describe, expect, it } from 'vitest'
import { buildMissingListText } from '../../src/utils/clipboard'
import type { RecipeIngredient } from '../../src/data/types'

const items: RecipeIngredient[] = [
  { ingredientId: 'm_beef_brisket', amount: '500 g', isMain: true },
  { ingredientId: 'v_tomato', amount: '2 个', isMain: true },
  { ingredientId: 'c_doubanjiang', amount: '1 勺', isMain: false },
]

describe('还需购买清单复制文本', () => {
  it('包含食材名与用量，并按页面展示顺序拼接', () => {
    expect(buildMissingListText(items)).toBe('牛腩 500 g、西红柿 2 个、豆瓣酱 1 勺')
  })

  it('空清单返回空字符串，避免复制空内容', () => {
    expect(buildMissingListText([])).toBe('')
  })

  it('未知 id 不会被丢弃，退化为 id 本身', () => {
    expect(
      buildMissingListText([{ ingredientId: 'unknown_id', amount: '1 份', isMain: true }]),
    ).toBe('unknown_id 1 份')
  })
})
