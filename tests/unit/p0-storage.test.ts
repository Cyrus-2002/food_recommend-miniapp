import { beforeEach, describe, expect, it, vi } from 'vitest'

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
  },
}))

import { readFridge, readSelected, saveSelected } from '../../src/utils/storage'
import { clearLocalEventsBefore, readLocalEvents } from '../../src/utils/events'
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

  it('旧字符串数组自动迁移为冰箱并继续镜像旧 key', () => {
    store.set('zhecai_selected_ingredients', ['土豆', '马铃薯', '番茄'])
    const migrated = readFridge()
    expect(migrated).toEqual(['v_potato', 'v_tomato'])
    expect(store.has('zhecai_fridge')).toBe(true)
    saveSelected(['v_tomato', 'p_egg', 'v_potato'])
    expect(readSelected()).toEqual(['v_tomato', 'p_egg', 'v_potato'])
    expect(store.get('zhecai_selected_ingredients')).toEqual(['v_tomato', 'p_egg', 'v_potato'])
  })

  it('旧冰箱对象数组与混合形态按条目归一为 id 列表', () => {
    store.set('zhecai_fridge', [
      { ingredientId: '番茄', addedAt: 1, expiresAt: 2 },
      { ingredientId: 'v_potato' },
      'p_egg',
      { ingredientId: 'not-exist' },
      42,
    ])
    expect(readFridge()).toEqual(['v_tomato', 'v_potato', 'p_egg'])
  })

  it('口味档案读写并过滤非法分类', () => {
    saveProfile({ ...DEFAULT_PROFILE, avoidCategories: ['seafood'] })
    expect(readProfile().avoidCategories).toEqual(['seafood'])
    expect(readProfile().skill).toBe(DEFAULT_PROFILE.skill)
  })
})

describe('本地埋点', () => {
  beforeEach(() => store.clear())

  it('按水位清理已上报事件，保留上传往返期间新写入的埋点', () => {
    store.set('zhecai_events', [
      { name: 'a', createdAt: 1 },
      { name: 'b', createdAt: 2 },
      { name: 'c', createdAt: 3 },
    ])
    clearLocalEventsBefore(2)
    expect(readLocalEvents().map((event) => event.name)).toEqual(['c'])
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
