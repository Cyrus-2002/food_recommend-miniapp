import { describe, expect, it } from 'vitest'
import { formatSeconds, getNextStepIndex, getRemainingSeconds, getTimerProgress } from '../../src/utils/cooking'
import { discoverRecipes } from '../../src/utils/discovery'
import { getExpiryText, getFridgeStatus, isValidFridgeDates, startOfDay } from '../../src/utils/fridge'
import { getAvoidedIngredients, getRecipeSpiceLevel, scoreRecipePreference } from '../../src/utils/recommend'
import { recipeMatchesQuery, searchRecipes, tasteTagOptions } from '../../src/utils/recipeSearch'
import { DEFAULT_PROFILE } from '../../src/data/profile'
import { recipes } from '../../src/data/recipes'
import type { Recipe } from '../../src/data/types'

const fixture = (patch: Partial<Recipe> = {}): Recipe => ({
  id: 'r-fixture',
  name: '香辣土豆丝',
  cuisine: '川菜',
  difficulty: 1,
  totalMinutes: 15,
  image: 'stirfry',
  ingredients: [{ ingredientId: 'v_potato', amount: '2 个', isMain: true }],
  steps: [{ text: '炒熟', minutes: 5 }],
  tips: {},
  tags: ['快手', '香辣'],
  ...patch,
})

describe('做饭计时纯函数', () => {
  it('按结束时间戳计算剩余，避免漂移', () => {
    expect(getRemainingSeconds(10_000, 4_200)).toBe(6)
    expect(getRemainingSeconds(10_000, 11_000)).toBe(0)
  })

  it('格式化倒计时并限制进度与步骤边界', () => {
    expect(formatSeconds(65)).toBe('01:05')
    expect(formatSeconds(-1)).toBe('00:00')
    expect(getTimerProgress(30, 60)).toBe(0.5)
    expect(getTimerProgress(90, 60)).toBe(1)
    expect(getNextStepIndex(0, 5, -1)).toBe(0)
    expect(getNextStepIndex(4, 5, 1)).toBe(4)
  })
})

describe('冰箱日期', () => {
  const now = new Date(2026, 10, 14, 12).getTime()
  it('识别今天/明天临期与昨天过期', () => {
    expect(getFridgeStatus({ ingredientId: 'a', addedAt: now, expiresAt: now }, now)).toBe('expiring')
    expect(getFridgeStatus({ ingredientId: 'a', addedAt: now, expiresAt: startOfDay(now) + 86400000 }, now)).toBe('expiring')
    expect(getFridgeStatus({ ingredientId: 'a', addedAt: now, expiresAt: startOfDay(now) - 86400000 }, now)).toBe('expired')
    expect(getExpiryText({ ingredientId: 'a', addedAt: now, expiresAt: startOfDay(now) + 86400000 }, now)).toBe('明天到期')
  })

  it('到期日不能早于购入日', () => {
    expect(isValidFridgeDates(now, now)).toBe(true)
    expect(isValidFridgeDates(now, now - 86400000)).toBe(false)
    expect(isValidFridgeDates(now)).toBe(true)
  })
})

describe('菜名搜索与发现', () => {
  it('按菜名/tags/cuisine 搜索并优先菜名命中', () => {
    const recipe = fixture()
    expect(recipeMatchesQuery(recipe, '土豆丝')).toBe(true)
    expect(recipeMatchesQuery(recipe, '香辣')).toBe(true)
    expect(recipeMatchesQuery(recipe, '川菜')).toBe(true)
    expect(recipeMatchesQuery(recipe, '不存在')).toBe(false)
    expect(searchRecipes([recipe, fixture({ id: 'r-2', name: '其他', tags: ['土豆丝'] })], '土豆丝')[0].id).toBe('r-fixture')
    expect(tasteTagOptions).toContain('高蛋白')
    expect(tasteTagOptions).not.toContain('硬菜')
  })

  it('发现流同种子可复现且覆盖多个分组', () => {
    const first = discoverRecipes(7, 18)
    expect(first.map((item) => item.id)).toEqual(discoverRecipes(7, 18).map((item) => item.id))
    expect(first.map((item) => item.id)).not.toEqual(discoverRecipes(8, 18).map((item) => item.id))
    expect(new Set(first.map((item) => item.cuisine)).size).toBeGreaterThan(3)
    expect(new Set(first.map((item) => item.difficulty)).size).toBeGreaterThan(1)
    expect(first).toHaveLength(18)
  })
})

describe('口味档案推荐权重', () => {
  it('识别辣度与忌口食材/分类', () => {
    const recipe = fixture()
    expect(getRecipeSpiceLevel(recipe)).toBe(2)
    expect(getAvoidedIngredients(recipe, { ...DEFAULT_PROFILE, avoidIngredientIds: ['土豆'] })).toHaveLength(1)
    expect(getAvoidedIngredients(recipe, { ...DEFAULT_PROFILE, avoidCategories: ['vegetable'] })).toHaveLength(1)
    expect(getAvoidedIngredients(recipe, DEFAULT_PROFILE)).toHaveLength(0)
  })

  it('忌口与辣度不符降权，饮食目标命中加分', () => {
    const recipe = fixture({ tags: ['低脂', '香辣'] })
    const base = scoreRecipePreference(recipe, DEFAULT_PROFILE)
    expect(scoreRecipePreference(recipe, { ...DEFAULT_PROFILE, avoidIngredientIds: ['v_potato'] })).toBeLessThan(base)
    expect(scoreRecipePreference(recipe, { ...DEFAULT_PROFILE, spice: 0 })).toBeLessThan(base)
    expect(scoreRecipePreference(recipe, { ...DEFAULT_PROFILE, goal: 'lowFat' })).toBeGreaterThan(base)
  })

  it('真实菜谱搜索保持规模', () => {
    expect(recipes.length).toBe(174)
    expect(searchRecipes(recipes, '鸡').length).toBeGreaterThan(0)
  })
})
