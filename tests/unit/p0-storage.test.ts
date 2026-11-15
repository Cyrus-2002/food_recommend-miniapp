import { beforeEach, describe, expect, it, vi } from 'vitest'

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
  },
}))

import { readFridge, readSelected, saveSelected, updateFridgeItem } from '../../src/utils/storage'
import {
  addIngredientToShopping,
  buildShoppingText,
  clearCheckedShopping,
  groupShoppingByZone,
  mergeShoppingItems,
  readShopping,
  toggleShoppingItem,
} from '../../src/utils/shopping'
import { readProfile, saveProfile } from '../../src/utils/profile'
import { DEFAULT_PROFILE } from '../../src/data/profile'

describe('P0 本地存储迁移', () => {
  beforeEach(() => store.clear())

  it('旧已选食材自动升级为冰箱，后续更新保留日期', () => {
    store.set('zhecai_selected_ingredients', ['土豆', '马铃薯', '番茄'])
    const migrated = readFridge()
    expect(migrated.map((item) => item.ingredientId)).toEqual(['v_potato', 'v_tomato'])
    expect(store.has('zhecai_fridge')).toBe(true)
    const expiresAt = Date.now() + 86400000
    updateFridgeItem('v_potato', { expiresAt })
    saveSelected(['v_tomato', 'p_egg', 'v_potato'])
    expect(readSelected()).toEqual(['v_tomato', 'p_egg', 'v_potato'])
    expect(readFridge().find((item) => item.ingredientId === 'v_potato')?.expiresAt).toBe(expiresAt)
    expect(store.get('zhecai_selected_ingredients')).toEqual(['v_tomato', 'p_egg', 'v_potato'])
  })

  it('口味档案读写并过滤非法分类', () => {
    saveProfile({ ...DEFAULT_PROFILE, avoidCategories: ['seafood'] })
    expect(readProfile().avoidCategories).toEqual(['seafood'])
    expect(readProfile().skill).toBe(DEFAULT_PROFILE.skill)
  })
})

describe('购物清单', () => {
  beforeEach(() => store.clear())

  it('合并同食材来源，保留不同用量且不错误相加', () => {
    const merged = mergeShoppingItems(
      [{ ingredientId: 'v_potato', amount: '2 个', fromRecipeIds: ['r001'], checked: true, addedAt: 1 }],
      [
        { ingredientId: 'v_potato', amount: '150g', fromRecipeIds: ['r001'] },
        { ingredientId: 'v_potato', amount: '150g', fromRecipeIds: ['r001'] },
      ],
      2,
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].amount).toBe('2 个 + 150g')
    expect(merged[0].checked).toBe(false)
  })

  it('分区、勾选、清空已购与复制文本', () => {
    addIngredientToShopping({ ingredientId: 'v_potato', amount: '2 个', isMain: true }, 'r001')
    addIngredientToShopping({ ingredientId: 'p_egg', amount: '2 个', isMain: true }, 'r001')
    expect(groupShoppingByZone(readShopping()).map((zone) => zone.key)).toEqual(['vegetable', 'meatEgg'])
    toggleShoppingItem('v_potato')
    expect(readShopping().find((item) => item.ingredientId === 'v_potato')?.checked).toBe(true)
    expect(buildShoppingText(readShopping())).toContain('【蔬菜区】')
    expect(buildShoppingText(readShopping())).toContain('☑ 土豆 2 个')
    clearCheckedShopping()
    expect(readShopping().map((item) => item.ingredientId)).toEqual(['p_egg'])
  })
})
