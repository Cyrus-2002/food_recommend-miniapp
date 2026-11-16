import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  readFavorites,
  readSelected,
  sameIdList,
  saveSelected,
  toggleFavorite,
} from '../../src/utils/storage'

const { store } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
}))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => {
      store.set(key, value)
    },
  },
}))

describe('storage', () => {
  beforeEach(() => {
    store.clear()
  })

  it('读取已选食材时归一别名、去重并丢弃未知 id', () => {
    store.set('zhecai_selected_ingredients', ['土豆', '马铃薯', '番茄', '不存在'])
    expect(readSelected()).toEqual(['v_potato', 'v_tomato'])
  })

  it('保存已选食材时写入规范 id', () => {
    saveSelected(['土豆', '番茄'])
    expect(store.get('zhecai_selected_ingredients')).toEqual(['v_potato', 'v_tomato'])
  })

  it('读取收藏时过滤已下架/未知菜谱 id，并去除重复项', () => {
    store.set('zhecai_favorite_recipes', ['r001', 'r001', 'not-exist'])
    expect(readFavorites()).toEqual(['r001'])
  })

  it('收藏可添加和取消', () => {
    expect(toggleFavorite('r001')).toBe(true)
    expect(store.get('zhecai_favorite_recipes')).toEqual(['r001'])
    expect(toggleFavorite('r001')).toBe(false)
    expect(store.get('zhecai_favorite_recipes')).toEqual([])
  })

  it('sameIdList 对顺序敏感', () => {
    expect(sameIdList(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(sameIdList(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(sameIdList(['a'], ['a', 'b'])).toBe(false)
  })
})
