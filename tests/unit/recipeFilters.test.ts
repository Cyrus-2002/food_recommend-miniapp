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
  source: [],
  time: [],
  difficulty: [],
  cuisine: [],
  query: '',
  tag: [],
}

const cases: { name: string; filters: RecipeFilterState }[] = [
  { name: '全部默认', filters: baseFilters },
  { name: '仅状态 ready', filters: { ...baseFilters, status: 'ready' } },
  { name: '状态 near + 15 分钟内', filters: { ...baseFilters, status: 'near', time: ['quick'] } },
  { name: '仅难度简单', filters: { ...baseFilters, difficulty: [1] } },
  { name: '仅菜系川菜', filters: { ...baseFilters, cuisine: ['川菜' as Cuisine] } },
  {
    name: '耗时 30-60 + 难度中等 + 家常',
    filters: { ...baseFilters, time: ['slow' as TimeFilter], difficulty: [2], cuisine: ['家常' as Cuisine] },
  },
  {
    name: '维度内多选 OR：15 分钟内 + 30-60 分钟',
    filters: { ...baseFilters, time: ['quick' as TimeFilter, 'slow' as TimeFilter] },
  },
  {
    name: '维度内多选 OR：简单 + 较难',
    filters: { ...baseFilters, difficulty: [1, 3] },
  },
  {
    name: '维度间叠加 AND：快手口味 + 家常菜系',
    filters: { ...baseFilters, tag: ['快手'], cuisine: ['家常' as Cuisine] },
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

  it('空数组等价于不限，与显式全选结果一致', () => {
    const allTime: TimeFilter[] = ['quick', 'normal', 'slow', 'long']
    expect(filterByConditions(matches, { ...baseFilters, time: [] })).toEqual(
      filterByConditions(matches, { ...baseFilters, time: allTime }),
    )
  })

  it('维度内多选为 OR：两区间并集等于各自结果之和（无重叠区间）', () => {
    const quick = filterByConditions(matches, { ...baseFilters, time: ['quick'] })
    const slow = filterByConditions(matches, { ...baseFilters, time: ['slow'] })
    const both = filterByConditions(matches, { ...baseFilters, time: ['quick', 'slow'] })
    expect(both.length).toBe(quick.length + slow.length)
  })

  it('维度间叠加为 AND：交集不大于任一单维度结果', () => {
    const quick = filterByConditions(matches, { ...baseFilters, time: ['quick'] })
    const home = filterByConditions(matches, { ...baseFilters, cuisine: ['家常' as Cuisine] })
    const intersect = filterByConditions(matches, {
      ...baseFilters,
      time: ['quick'],
      cuisine: ['家常' as Cuisine],
    })
    expect(intersect.length).toBeLessThanOrEqual(Math.min(quick.length, home.length))
    intersect.forEach((item) => {
      expect(item.recipe.cuisine).toBe('家常')
      expect(item.recipe.totalMinutes).toBeLessThanOrEqual(15)
    })
  })

  it('筛选只做过滤，不改变原有排序', () => {
    const scoped = filterByConditions(matches, { ...baseFilters, difficulty: [1] })
    const originalOrder = matches.map((item) => item.recipe.id)
    const scopedOrder = scoped.map((item) => item.recipe.id)
    expect(scopedOrder).toEqual(originalOrder.filter((id) => scopedOrder.includes(id)))
  })

  it('带 sources 的推荐结果经筛选后仍保持原有排序', () => {
    const sourced = recommend(['p_egg', 'v_tomato'], undefined, { fridge: ['v_potato'] })
    const scoped = filterByConditions(sourced, { ...baseFilters, difficulty: [1] })
    const originalOrder = sourced.map((item) => item.recipe.id)
    const scopedOrder = scoped.map((item) => item.recipe.id)
    expect(scopedOrder).toEqual(originalOrder.filter((id) => scopedOrder.includes(id)))
  })

  it('可选项筛选：今天想吃命中 prep/both，冰箱现成命中 fridge/both', () => {
    const sourced = recommend(['p_egg'], undefined, { fridge: ['v_potato'] })
    expect(sourced.length).toBeGreaterThan(0)

    const prepOnly = filterByConditions(sourced, { ...baseFilters, source: ['prep'] })
    expect(prepOnly.length).toBeGreaterThan(0)
    prepOnly.forEach((item) => expect(['prep', 'both']).toContain(item.source))

    const fridgeOnly = filterByConditions(sourced, { ...baseFilters, source: ['fridge'] })
    expect(fridgeOnly.length).toBeGreaterThan(0)
    fridgeOnly.forEach((item) => expect(['fridge', 'both']).toContain(item.source))

    // 两项都勾等于不限：每条推荐结果都有来源
    const all = filterByConditions(sourced, { ...baseFilters, source: ['prep', 'fridge'] })
    expect(all).toHaveLength(sourced.length)
  })

  it('可选项与耗时维度叠加为 AND', () => {
    const sourced = recommend(['p_egg'], undefined, { fridge: ['v_potato'] })
    const scoped = filterByConditions(sourced, {
      ...baseFilters,
      source: ['fridge'],
      time: ['quick'],
    })
    scoped.forEach((item) => {
      expect(['fridge', 'both']).toContain(item.source)
      expect(item.recipe.totalMinutes).toBeLessThanOrEqual(15)
    })
  })
})
