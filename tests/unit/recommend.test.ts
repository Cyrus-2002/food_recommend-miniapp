import { describe, expect, it } from 'vitest'
import {
  analyzeRecipe,
  difficultyLabel,
  formatMissing,
  getIngredientName,
  matchRecipe,
  matchTimeFilter,
  recommend,
  splitIngredients,
  statusMeta,
  timeFilterMeta,
} from '../../src/utils/recommend'
import { ingredients, isPantrySeasoning, normalizeIngredientIds } from '../../src/data/ingredients'
import { DEFAULT_PROFILE } from '../../src/data/profile'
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

  it('只选到辅料时不产生结果', () => {
    expect(recommend(['c_rice_vinegar'])).toEqual([])
  })

  it('规模基线：95 种非调味料全选得到 174 道（154 ready / 20 near / 0 far）', () => {
    const nonSeasoning = ingredients
      .filter((item) => item.category !== 'seasoning')
      .map((item) => item.id)
    expect(nonSeasoning).toHaveLength(95)
    const matches = recommend(nonSeasoning)
    expect(matches).toHaveLength(174)
    expect(matches.filter((item) => item.status === 'ready')).toHaveLength(154)
    expect(matches.filter((item) => item.status === 'near')).toHaveLength(20)
    expect(matches.filter((item) => item.status === 'far')).toHaveLength(0)
  })

  it('3 样常见食材的结果规模保持稳定（当前数据为 38 道）', () => {
    const matches = recommend(['p_egg', 'v_tomato', 'v_potato'])
    expect(matches).toHaveLength(38)
    expect(matches.filter((item) => item.status === 'ready')).toHaveLength(7)
  })

  it('口味偏好只做同层级重排，不会把可直接做的菜压到后面', () => {
    const profile = {
      ...DEFAULT_PROFILE,
      spice: 0 as const,
      avoidIngredientIds: ['v_tomato'],
      goal: 'lowFat' as const,
    }
    const matches = recommend(['p_egg', 'v_tomato', 'v_potato'], profile)
    const firstNonReady = matches.findIndex((item) => item.status !== 'ready')
    const lastReady = matches.map((item) => item.status).lastIndexOf('ready')
    expect(lastReady).toBeGreaterThanOrEqual(0)
    if (firstNonReady >= 0) {
      expect(lastReady).toBeLessThan(firstNonReady)
    }
  })

  it('带口味档案时仍保持同输入同输出的确定性', () => {
    const profile = { ...DEFAULT_PROFILE, spice: 0 as const }
    expect(recommend(['p_egg', 'v_tomato', 'v_potato'], profile)).toEqual(
      recommend(['p_egg', 'v_tomato', 'v_potato'], profile),
    )
  })
})

describe('来源标注（sources）', () => {
  const fixture = createFixture('r-test')
  const rank = { both: 0, prep: 1, fridge: 2 } as const

  it('未传 sources 时 source 恒为 prep，沿用「选中即已有」旧口径', () => {
    expect(matchRecipe(fixture, ['p_egg']).source).toBe('prep')
    expect(matchRecipe(fixture, ['p_egg']).coverage).toBe(100)
  })

  it('只有冰箱里的食材算已有：想吃命中主料仍计入缺失', () => {
    const result = matchRecipe(fixture, ['p_egg'], { fridge: [] })
    // 想吃让这道菜进入推荐范围，但不算已备
    expect(result.hitMain).toBe(1)
    expect(result.matchedMain).toBe(0)
    expect(result.coverage).toBe(0)
    expect(result.missing.map((item) => item.ingredientId)).toContain('p_egg')
    expect(result.status).not.toBe('ready')
    // 空冰箱时想吃仍能出推荐
    expect(recommend(['p_egg'], undefined, { fridge: [] }).length).toBeGreaterThan(0)
  })

  it('仅冰箱命中主料 → fridge，覆盖率按冰箱已有计算', () => {
    const result = matchRecipe(fixture, [], { fridge: ['p_egg'] })
    expect(result.source).toBe('fridge')
    expect(result.coverage).toBe(100)
    expect(result.matchedMain).toBe(1)
  })

  it('备菜区与冰箱重叠命中 → both（重叠优先）', () => {
    expect(matchRecipe(fixture, ['p_egg'], { fridge: ['p_egg'] }).source).toBe('both')
  })

  it('仅备菜区命中 → prep', () => {
    expect(matchRecipe(fixture, ['p_egg'], { fridge: ['v_potato'] }).source).toBe('prep')
  })

  it('调味料豁免不算来源', () => {
    expect(matchRecipe(fixture, ['p_egg'], { fridge: ['c_salt'] }).source).toBe('prep')
  })

  it('想吃与冰箱各有命中 → both；仅想吃 → prep', () => {
    // 想吃鸡蛋 + 冰箱西红柿（可选辅料）→ 两侧都有命中
    expect(matchRecipe(fixture, ['p_egg'], { fridge: ['v_tomato'] }).source).toBe('both')
    // 未勾选时 v_tomato 留在 optional 分组，不影响来源
    expect(matchRecipe(fixture, ['p_egg'], { fridge: [] }).source).toBe('prep')
  })

  it('无任何命中兜底 prep；仅冰箱辅料命中记为 fridge', () => {
    expect(matchRecipe(fixture, [], { fridge: [] }).source).toBe('prep')
    const auxOnly = matchRecipe(fixture, [], { fridge: ['c_curry'] })
    expect(auxOnly.matchedMain).toBe(0)
    expect(auxOnly.hitMain).toBe(0)
    expect(auxOnly.source).toBe('fridge')
  })

  it('sources 跨表别名归一去重后才判 both', () => {
    const potatoFixture: Recipe = {
      ...createFixture('r-potato'),
      ingredients: [{ ingredientId: 'v_potato', amount: '1 个', isMain: true }],
    }
    const result = matchRecipe(potatoFixture, ['土豆'], { fridge: ['马铃薯', 'v_potato'] })
    expect(result.source).toBe('both')
    expect(result.coverage).toBe(100)
  })

  it('备菜空 + 冰箱有菜仍能出推荐，早退守卫按并集长度', () => {
    expect(recommend([], undefined, { fridge: ['p_egg'] }).length).toBeGreaterThan(0)
    expect(recommend([], undefined, { fridge: [] })).toEqual([])
  })

  it('显式传 sources 时排序保持来源→覆盖率→缺失→耗时→id', () => {
    const matches = recommend(['p_egg', 'v_tomato'], undefined, { fridge: ['v_potato'] })
    expect(matches.length).toBeGreaterThan(0)
    for (let index = 1; index < matches.length; index += 1) {
      const previous = matches[index - 1]
      const current = matches[index]
      // 想吃相关（both/prep）整体排在仅冰箱现成之前
      if (rank[previous.source] !== rank[current.source]) {
        expect(rank[previous.source]).toBeLessThan(rank[current.source])
        continue
      }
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

  it('来源分组：想吃相关整体排在仅冰箱现成之前', () => {
    const matches = recommend(['p_egg', 'v_tomato'], undefined, { fridge: ['v_potato'] })
    const fridgeIndexes = matches
      .map((item, index) => (item.source === 'fridge' ? index : -1))
      .filter((index) => index >= 0)
    const wantedIndexes = matches
      .map((item, index) => (item.source === 'fridge' ? -1 : index))
      .filter((index) => index >= 0)
    if (fridgeIndexes.length > 0 && wantedIndexes.length > 0) {
      expect(Math.max(...wantedIndexes)).toBeLessThan(Math.min(...fridgeIndexes))
    }
  })

  it('sources + profile 同传仍保持同输入同输出的确定性', () => {
    const profile = { ...DEFAULT_PROFILE, spice: 0 as const }
    const sources = { fridge: ['v_potato'] }
    expect(recommend(['p_egg', 'v_tomato'], profile, sources)).toEqual(
      recommend(['p_egg', 'v_tomato'], profile, sources),
    )
  })
})

describe('状态与展示辅助', () => {
  const fixture = createFixture('r-test')

  it('statusMeta 三态文案固定', () => {
    expect(statusMeta.ready.label).toBe('可以直接做')
    expect(statusMeta.near.label).toBe('差 1-2 样')
    expect(statusMeta.far.label).toBe('差 3 样以上')
    expect(difficultyLabel[1]).toBe('简单')
  })

  it('缺失 0 / 1 / 2 / 3 样的状态边界', () => {
    const make = (id: string, ingredientIds: string[]) =>
      createFixture(id, ingredientIds.map((ingredientId) => ({ ingredientId, amount: '1', isMain: false })))
    expect(matchRecipe(fixture, ['p_egg', 'c_curry', 'c_ketchup']).missing).toHaveLength(0)
    expect(matchRecipe(make('r-1', ['c_ketchup']), ['p_egg', 'c_curry']).status).toBe('near')
    expect(matchRecipe(make('r-2', ['c_ketchup', 'c_doubanjiang']), ['p_egg', 'c_curry']).status).toBe('near')
    expect(
      matchRecipe(make('r-3', ['c_ketchup', 'c_doubanjiang', 'c_sweet_bean_sauce']), ['p_egg', 'c_curry']).status,
    ).toBe('far')
  })

  it('getIngredientName 支持别名，formatMissing 保持顺序', () => {
    expect(getIngredientName('番茄')).toBe('西红柿')
    expect(getIngredientName('unknown')).toBe('unknown')
    expect(
      formatMissing([
        { ingredientId: 'v_tomato', amount: '1', isMain: true },
        { ingredientId: 'p_egg', amount: '1', isMain: true },
      ]),
    ).toBe('西红柿、鸡蛋')
  })

  it('splitIngredients 与 analyzeRecipe 分组同源', () => {
    const groups = splitIngredients(fixture, ['p_egg'])
    const analysis = analyzeRecipe(fixture, ['p_egg'])
    expect(groups).toEqual(analysis.groups)
  })
})

describe('耗时筛选分桶边界', () => {
  it('筛选选项覆盖 4 个耗时区间', () => {
    expect(timeFilterMeta.map((item) => item.key)).toEqual([
      'all',
      'quick',
      'normal',
      'slow',
      'long',
    ])
  })

  it('15/16、30/31、60/61 分钟分别落在正确桶', () => {
    expect(matchTimeFilter(15, 'quick')).toBe(true)
    expect(matchTimeFilter(16, 'quick')).toBe(false)
    expect(matchTimeFilter(16, 'normal')).toBe(true)
    expect(matchTimeFilter(30, 'normal')).toBe(true)
    expect(matchTimeFilter(31, 'normal')).toBe(false)
    expect(matchTimeFilter(31, 'slow')).toBe(true)
    expect(matchTimeFilter(60, 'slow')).toBe(true)
    expect(matchTimeFilter(61, 'slow')).toBe(false)
    expect(matchTimeFilter(61, 'long')).toBe(true)
    expect(matchTimeFilter(120, 'long')).toBe(true)
    expect(matchTimeFilter(120, 'all')).toBe(true)
  })
})
