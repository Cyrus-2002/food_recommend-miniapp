import { beforeEach, describe, expect, it, vi } from 'vitest'

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
  },
}))

import {
  clearCookingSession,
  readCookingSession,
  saveCookingSession,
} from '../../src/utils/cookingSession'

describe('做饭会话读取', () => {
  beforeEach(() => store.clear())

  it('非法数值被钳制为安全值，不产生 NaN', () => {
    store.set('zhecai_cooking_session', {
      recipeId: 'r001',
      stepIndex: Number.NaN,
      remainingSeconds: Number.POSITIVE_INFINITY,
      status: 'paused',
      updatedAt: Number.NaN,
    })
    const session = readCookingSession(1000)
    expect(session?.stepIndex).toBe(0)
    expect(session?.remainingSeconds).toBe(0)
    expect(Number.isFinite(session?.updatedAt ?? Number.NaN)).toBe(true)
  })

  it('步骤索引越界时钳制到有效范围', () => {
    store.set('zhecai_cooking_session', {
      recipeId: 'r001',
      stepIndex: 999,
      remainingSeconds: 60,
      status: 'paused',
      updatedAt: 1000,
    })
    const session = readCookingSession(1000)
    expect(session?.stepIndex).toBe(3)
  })

  it('运行中会话按时间戳扣减剩余秒数', () => {
    store.set('zhecai_cooking_session', {
      recipeId: 'r001',
      stepIndex: 1,
      remainingSeconds: 60,
      status: 'running',
      updatedAt: 1000,
    })
    expect(readCookingSession(31_000)?.remainingSeconds).toBe(30)
    expect(readCookingSession(99_000)?.remainingSeconds).toBe(0)
  })

  it('保存后可读取，清除后为空', () => {
    saveCookingSession({
      recipeId: 'r001',
      stepIndex: 1,
      remainingSeconds: 30,
      status: 'paused',
      updatedAt: 1,
    })
    expect(readCookingSession(1)?.stepIndex).toBe(1)
    clearCookingSession()
    expect(readCookingSession(1)).toBeNull()
  })
})
