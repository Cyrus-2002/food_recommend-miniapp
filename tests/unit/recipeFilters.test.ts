import { describe, expect, it } from 'vitest'
import type { Cuisine } from '../../src/data/types'
import { recommend } from '../../src/utils/recommend'
import type { MatchStatus, TimeFilter } from '../../src/utils/recommend'
import {
  countByStatus,
  filterByConditions,
  filterByStatus,
  type RecipeFilterState,
} from '../../src/utils/recipeFilters'

const matches = recommend(['p_egg', 'v_tomato', 'v_potato'])

const baseFilters: RecipeFilterState = {
  status: 'all',
  time: 'all',
  difficulty: 'all',
  cuisine: 'all',
}

const cases: { name: string; filters: RecipeFilterState }[] = [
  { name: '全部默认', filters: baseFilters },
  { name: '仅状态 ready', filters: { ...baseFilters, status: 'ready' } },
  { name: '状态 near + 15 分钟内', filters: { ...baseFilters, status: 'near', time: 'quick' } },
  { name: '仅难度简单', filters: { ...baseFilters, difficulty: 1 } },
  { name: '仅菜系川菜', filters: { ...baseFilters, cuisine: '川菜' as Cuisine } },
  {
    name: '耗时 30-60 + 难度中等 + 家常',
    filters: { ...baseFilters, time: 'slow' as TimeFilter, difficulty: 2, cuisine: '家常' as Cuisine },
  },
]

describe('结果页筛选组合', () => {
  it('输入基线非空，测试才有意义', () => {
    expect(matches.length).toBeGreaterThan(10)
  })

  for (const { name, filters } of cases) {
    it(`${name}：tab 计数与实际列表长度一致`, () => {
      const scoped = filterByConditions(matches, filters)
      const counts = countByStatus(scoped)
      expect(counts.all).toBe(scoped.length)

      const statuses: MatchStatus[] = ['ready', 'near', 'far']
      let sum = 0
      for (const status of statuses) {
        const list = filterByStatus(scoped, status)
        expect(list).toHaveLength(counts[status])
        sum += list.length
      }
      expect(sum).toBe(counts.all)

      const selected = filterByStatus(scoped, filters.status)
      expect(selected.length).toBe(
        filters.status === 'all' ? counts.all : counts[filters.status],
      )
    })
  }

  it('筛选只做过滤，不改变原有排序', () => {
    const scoped = filterByConditions(matches, { ...baseFilters, difficulty: 1 })
    const originalOrder = matches.map((item) => item.recipe.id)
    const scopedOrder = scoped.map((item) => item.recipe.id)
    expect(scopedOrder).toEqual(originalOrder.filter((id) => scopedOrder.includes(id)))
  })
})
