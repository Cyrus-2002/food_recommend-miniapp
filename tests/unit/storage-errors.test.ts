import { describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ throwGet: false, throwSet: false }))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: () => {
      if (state.throwGet) throw new Error('storage unavailable')
      return ['v_tomato']
    },
    setStorageSync: () => {
      if (state.throwSet) throw new Error('quota exceeded')
    },
  },
}))

import { readFavorites, readSelected, saveSelected, toggleFavorite } from '../../src/utils/storage'

describe('storage 异常兜底', () => {
  it('读取抛异常时返回空数组，不阻塞页面', () => {
    state.throwGet = true
    expect(readSelected()).toEqual([])
    expect(readFavorites()).toEqual([])
    state.throwGet = false
  })

  it('写入抛异常时不向上抛出', () => {
    state.throwSet = true
    expect(() => saveSelected(['v_tomato'])).not.toThrow()
    expect(() => toggleFavorite('r001')).not.toThrow()
    state.throwSet = false
  })
})
