import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

// 云函数校验逻辑是纯 CJS 模块（不依赖 wx-server-sdk），可直接在单测中加载
const require = createRequire(import.meta.url)

interface SnapshotInput {
  fridge?: unknown
  fridgeList?: unknown
  favorites?: unknown
  shopping?: unknown
  profile?: unknown
  stamps?: unknown
  dataUpdatedAt?: unknown
}

const logic = require('../../cloudfunctions/syncData/logic.js') as {
  MAX_TEXT: number
  isValidFridge: (value: unknown) => boolean
  sanitizeSnapshot: (value: unknown) => null | { fridge: unknown[]; fridgeList: unknown[] }
  isValidEvent: (value: unknown) => boolean
}

const base: SnapshotInput = {
  fridge: ['v_tomato'],
  fridgeList: ['v_potato'],
  favorites: ['r001'],
  shopping: [
    { ingredientId: 'p_egg', amount: '2 个', fromRecipeIds: ['r001'], checked: false, addedAt: 1 },
  ],
  profile: { spice: 2, avoidIngredientIds: [], avoidCategories: [], skill: 'skilled', goal: 'none' },
  stamps: { fridge: 1, fridgeList: 1, favorites: 1, shopping: 1, profile: 1 },
  dataUpdatedAt: 10,
}

describe('syncData 快照校验', () => {
  it('合法快照通过，旧对象条目兼容', () => {
    const snapshot = logic.sanitizeSnapshot({
      ...base,
      fridge: [{ ingredientId: 'v_tomato', addedAt: 1 }, 'v_potato'],
    })
    expect(snapshot).not.toBeNull()
    expect(snapshot?.fridge).toEqual([{ ingredientId: 'v_tomato', addedAt: 1 }, 'v_potato'])
  })

  it('备菜区单条超长字符串拒绝（防顶爆文档上限）', () => {
    const long = 'x'.repeat(logic.MAX_TEXT + 1)
    expect(logic.isValidFridge([long])).toBe(false)
    expect(logic.sanitizeSnapshot({ ...base, fridge: [long] })).toBeNull()
  })

  it('备菜区旧对象条目 ingredientId 超长同样拒绝', () => {
    const long = 'x'.repeat(logic.MAX_TEXT + 1)
    expect(logic.isValidFridge([{ ingredientId: long }])).toBe(false)
    expect(logic.sanitizeSnapshot({ ...base, fridge: [{ ingredientId: long }] })).toBeNull()
  })

  it('上限长度内的 id 放行', () => {
    const edge = 'x'.repeat(logic.MAX_TEXT)
    expect(logic.isValidFridge([edge])).toBe(true)
  })

  it('冰箱列表单条超长拒绝', () => {
    const long = 'x'.repeat(logic.MAX_TEXT + 1)
    expect(logic.sanitizeSnapshot({ ...base, fridgeList: [long] })).toBeNull()
  })

  it('收藏单条超长拒绝', () => {
    const long = 'r'.repeat(logic.MAX_TEXT + 1)
    expect(logic.sanitizeSnapshot({ ...base, favorites: [long] })).toBeNull()
  })

  it('缺失 fridgeList 的旧快照宽松回退空数组', () => {
    const legacy = { ...base }
    delete legacy.fridgeList
    const snapshot = logic.sanitizeSnapshot(legacy)
    expect(snapshot).not.toBeNull()
    expect(snapshot?.fridgeList).toEqual([])
  })

  it('结构非法整体拒绝', () => {
    expect(logic.sanitizeSnapshot(null)).toBeNull()
    expect(logic.sanitizeSnapshot({ ...base, shopping: [{ ingredientId: 'p_egg' }] })).toBeNull()
    expect(logic.sanitizeSnapshot({ ...base, dataUpdatedAt: '10' })).toBeNull()
  })
})

describe('syncData 埋点校验', () => {
  it('合法埋点通过', () => {
    expect(logic.isValidEvent({ name: 'cook_completed', createdAt: 1, payload: { recipeId: 'r001' } })).toBe(true)
  })

  it('非法名称/时间/载荷拒绝', () => {
    expect(logic.isValidEvent({ name: '', createdAt: 1 })).toBe(false)
    expect(logic.isValidEvent({ name: 'x', createdAt: 0 })).toBe(false)
    expect(logic.isValidEvent({ name: 'x', createdAt: 1, payload: { bad: {} } })).toBe(false)
    expect(logic.isValidEvent({ name: 'x', createdAt: 1, payload: { long: 'y'.repeat(129) } })).toBe(false)
  })
})
