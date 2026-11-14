import { describe, expect, it } from 'vitest'
import {
  RECIPE_PAGE_SIZE,
  nextVisibleCount,
  paginate,
} from '../../src/utils/pagination'

const fullList = Array.from({ length: 174 }, (_, index) => `r${String(index + 1).padStart(3, '0')}`)

describe('结果页分页', () => {
  it('页大小为 20', () => {
    expect(RECIPE_PAGE_SIZE).toBe(20)
  })

  it('逐页拼接结果与全量结果完全一致（顺序与内容）', () => {
    let visible = RECIPE_PAGE_SIZE
    const rendered: string[] = []
    while (true) {
      const page = paginate(fullList, visible)
      const newItems = page.slice(rendered.length)
      rendered.push(...newItems)
      if (visible >= fullList.length) break
      visible = nextVisibleCount(visible, fullList.length)
    }
    expect(rendered).toEqual(fullList)
  })

  it('首屏只取 20 条', () => {
    expect(paginate(fullList, RECIPE_PAGE_SIZE)).toHaveLength(20)
    expect(paginate(fullList, RECIPE_PAGE_SIZE)[0]).toBe('r001')
  })

  it('触底追加不会超过总数', () => {
    expect(nextVisibleCount(20, 37)).toBe(37)
    expect(nextVisibleCount(20, 174)).toBe(40)
    expect(nextVisibleCount(170, 174)).toBe(174)
  })

  it('列表不足一页时原样返回', () => {
    expect(paginate(['a', 'b'], RECIPE_PAGE_SIZE)).toEqual(['a', 'b'])
  })
})
