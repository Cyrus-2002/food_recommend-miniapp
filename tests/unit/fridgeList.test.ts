import { beforeEach, describe, expect, it, vi } from 'vitest'

const { store, trigger } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  trigger: vi.fn(),
}))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
    eventCenter: { trigger },
  },
}))

import { readFridgeList, readVisibleFridgeList, saveFridgeList } from '../../src/utils/storage'
import { DATA_CHANGED_EVENT, STAMP_KEYS, SYNCED_KEYS } from '../../src/utils/syncState'

describe('我的冰箱存储（fridgeList）', () => {
  beforeEach(() => {
    store.clear()
    trigger.mockClear()
  })

  it('空读返回空数组', () => {
    expect(readFridgeList()).toEqual([])
  })

  it('读写归一去重：别名归一、丢弃无效 id', () => {
    saveFridgeList(['土豆', '马铃薯', '番茄', '不存在'])
    expect(readFridgeList()).toEqual(['v_potato', 'v_tomato'])
  })

  it('兼容旧对象条目形态', () => {
    store.set('zhecai_fridge_list', [{ ingredientId: 'v_potato' }, 'p_egg'])
    expect(readFridgeList()).toEqual(['v_potato', 'p_egg'])
  })

  it('保存触发数据变更事件，事件键在 SYNCED_KEYS 内', () => {
    saveFridgeList(['p_egg'])
    expect(trigger).toHaveBeenCalledWith(DATA_CHANGED_EVENT, 'zhecai_fridge_list')
    expect(SYNCED_KEYS.has('zhecai_fridge_list')).toBe(true)
  })

  it('保存写入 fridgeList 域时间戳', () => {
    saveFridgeList(['p_egg'])
    const stamp = store.get(STAMP_KEYS.fridgeList)
    expect(typeof stamp).toBe('number')
    expect(stamp as number).toBeGreaterThan(0)
  })

  it('与备菜区（fridge）互不串写', () => {
    saveFridgeList(['p_egg'])
    expect(store.get('zhecai_fridge')).toBeUndefined()
    expect(store.get('zhecai_selected_ingredients')).toBeUndefined()
  })

  it('调味料不进冰箱：写入时过滤，历史数据读取时也过滤', () => {
    saveFridgeList(['p_egg', 'c_salt', 'v_tomato'])
    expect(readFridgeList()).toEqual(['p_egg', 'v_tomato'])
    // 旧数据里可能残留调味料，读取时同样剔除
    store.set('zhecai_fridge_list', ['c_salt', 'v_potato'])
    expect(readFridgeList()).toEqual(['v_potato'])
  })

  it('未登录不暴露冰箱库存，登录后可读取', () => {
    saveFridgeList(['p_egg', 'v_tomato'])
    expect(readVisibleFridgeList()).toEqual([])
    store.set('zhecai_auth', { openid: 'openid-test', nickname: '小厨', avatarUrl: '', loginAt: 1 })
    expect(readVisibleFridgeList()).toEqual(['p_egg', 'v_tomato'])
    // 底层数据仍保留，供再次登录恢复
    expect(readFridgeList()).toEqual(['p_egg', 'v_tomato'])
  })
})
