import { beforeEach, describe, expect, it, vi } from 'vitest'

const { store, listeners } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  listeners: new Map<string, Set<(...args: unknown[]) => void>>(),
}))

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => store.get(key),
    setStorageSync: (key: string, value: unknown) => store.set(key, value),
    removeStorageSync: (key: string) => store.delete(key),
    canIUse: () => false,
    showToast: () => undefined,
    navigateTo: () => Promise.resolve(),
    eventCenter: {
      on: (event: string, fn: (...args: unknown[]) => void) => {
        const set = listeners.get(event) ?? new Set<(...args: unknown[]) => void>()
        set.add(fn)
        listeners.set(event, set)
      },
      off: (event: string, fn: (...args: unknown[]) => void) => {
        listeners.get(event)?.delete(fn)
      },
      trigger: (event: string, ...args: unknown[]) => {
        listeners.get(event)?.forEach((fn) => fn(...args))
      },
    },
  },
}))

import Taro from '@tarojs/taro'
import { clearAuth, readAuth, saveAuth, isLoggedIn, ensureLogin } from '../../src/utils/auth'
import {
  applySnapshot,
  collectLocalSnapshot,
  mergeSnapshots,
  reconcileSnapshots,
  sanitizeCloudSnapshot,
  type CloudSnapshot,
} from '../../src/utils/sync'
import {
  saveFavorites,
  saveFridge,
  readFavorites,
  readFridge,
  readFridgeList,
} from '../../src/utils/storage'
import { saveShopping, readShopping } from '../../src/utils/shopping'
import { saveProfile, readProfile } from '../../src/utils/profile'
import { DATA_CHANGED_EVENT, REMOTE_APPLIED_EVENT } from '../../src/utils/syncState'
import { DEFAULT_PROFILE } from '../../src/data/profile'

describe('登录态存储', () => {
  beforeEach(() => store.clear())

  it('未登录时返回 null', () => {
    expect(readAuth()).toBeNull()
    expect(isLoggedIn()).toBe(false)
  })

  it('保存后可读取，退出后清空', () => {
    saveAuth({ openid: 'openid-1', nickname: '小厨', avatarUrl: '', loginAt: 1 })
    expect(readAuth()).toEqual({ openid: 'openid-1', nickname: '小厨', avatarUrl: '', loginAt: 1 })
    expect(isLoggedIn()).toBe(true)
    clearAuth()
    expect(readAuth()).toBeNull()
  })

  it('结构非法的历史数据视为未登录', () => {
    store.set('zhecai_auth', { nickname: '没有 openid' })
    expect(readAuth()).toBeNull()
  })

  it('未登录守卫在非微信端不会抛错', () => {
    expect(ensureLogin()).toBeNull()
  })
})

describe('云同步快照合并', () => {
  beforeEach(() => store.clear())

  const local: CloudSnapshot = {
    fridge: ['v_tomato'],
    fridgeList: [],
    favorites: ['r001', 'r002'],
    shopping: [
      { ingredientId: 'p_egg', amount: '2 个', fromRecipeIds: ['r001'], checked: true, addedAt: 100 },
    ],
    profile: { ...DEFAULT_PROFILE, spice: 1 },
    stamps: { fridge: 0, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    dataUpdatedAt: 200,
  }

  const cloud: CloudSnapshot = {
    fridge: ['v_tomato', 'v_potato'],
    fridgeList: [],
    favorites: ['r002', 'r003'],
    shopping: [
      { ingredientId: 'p_egg', amount: '2 个', fromRecipeIds: ['r002'], checked: false, addedAt: 50 },
      { ingredientId: 'f_shrimp', amount: '200g', fromRecipeIds: ['r003'], checked: false, addedAt: 60 },
    ],
    profile: { ...DEFAULT_PROFILE, spice: 0 },
    stamps: { fridge: 0, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    dataUpdatedAt: 100,
  }

  it('冰箱取并集且本地顺序优先', () => {
    const merged = mergeSnapshots(local, cloud)
    expect(merged.fridge).toEqual(['v_tomato', 'v_potato'])
  })

  it('收藏取并集且本地顺序优先', () => {
    expect(mergeSnapshots(local, cloud).favorites).toEqual(['r001', 'r002', 'r003'])
  })

  it('购物清单合并来源与用量，不丢失任何一项', () => {
    const merged = mergeSnapshots(local, cloud)
    const egg = merged.shopping.find((item) => item.ingredientId === 'p_egg')
    expect(egg?.fromRecipeIds).toEqual(['r001', 'r002'])
    expect(merged.shopping.map((item) => item.ingredientId)).toEqual(['p_egg', 'f_shrimp'])
  })

  it('口味档案按域时间戳取较新一方，与采集时刻无关', () => {
    expect(mergeSnapshots(local, cloud).profile.spice).toBe(1)
    const cloudNewer: CloudSnapshot = {
      ...cloud,
      stamps: { fridge: 0, fridgeList: 0, favorites: 0, shopping: 0, profile: 200 },
    }
    expect(mergeSnapshots({ ...local, dataUpdatedAt: 1 }, cloudNewer).profile.spice).toBe(0)
    expect(mergeSnapshots(local, null)).toEqual(local)
  })

  it('双方都有打点时按域整域 LWW，删除得以传播', () => {
    const twoItems: CloudSnapshot = {
      ...cloud,
      fridge: ['v_tomato', 'v_potato'],
      stamps: { fridge: 400, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    }
    // 云端较新：整域取云端
    const olderLocal: CloudSnapshot = {
      ...local,
      fridge: ['v_tomato'],
      stamps: { fridge: 300, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    }
    expect(mergeSnapshots(olderLocal, twoItems).fridge).toEqual(['v_tomato', 'v_potato'])
    // 本地较新：云端已删除的项不会复活
    const newerLocal: CloudSnapshot = {
      ...local,
      fridge: ['v_tomato'],
      stamps: { fridge: 500, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    }
    expect(mergeSnapshots(newerLocal, twoItems).fridge).toEqual(['v_tomato'])
  })

  it('任一侧未打点时清单回退并集', () => {
    const localStamped: CloudSnapshot = {
      ...local,
      stamps: { fridge: 100, fridgeList: 0, favorites: 0, shopping: 0, profile: 0 },
    }
    expect(mergeSnapshots(localStamped, cloud).fridge).toEqual(['v_tomato', 'v_potato'])
  })

  it('自动同步决策：云端较新时先落盘、不反向推回旧数据', () => {
    const base: CloudSnapshot = {
      fridge: ['v_tomato'],
      fridgeList: [],
      favorites: ['r001'],
      shopping: [],
      profile: { ...DEFAULT_PROFILE },
      stamps: { fridge: 300, fridgeList: 300, favorites: 300, shopping: 300, profile: 300 },
      dataUpdatedAt: 1,
    }
    const newerCloud: CloudSnapshot = {
      ...base,
      fridge: ['v_tomato', 'v_potato'],
      stamps: { ...base.stamps, fridge: 400 },
      dataUpdatedAt: 2,
    }
    const result = reconcileSnapshots(base, newerCloud)
    expect(result.merged.fridge).toEqual(['v_tomato', 'v_potato'])
    expect(result.shouldApplyLocal).toBe(true)
    expect(result.shouldPushCloud).toBe(false)
  })

  it('自动同步决策：本地较新时只推回，不覆盖本地', () => {
    const olderCloud: CloudSnapshot = {
      fridge: ['v_tomato', 'v_potato'],
      fridgeList: [],
      favorites: ['r001'],
      shopping: [],
      profile: { ...DEFAULT_PROFILE },
      stamps: { fridge: 400, fridgeList: 300, favorites: 300, shopping: 300, profile: 300 },
      dataUpdatedAt: 1,
    }
    const newerLocal: CloudSnapshot = {
      ...olderCloud,
      fridge: ['v_tomato'],
      stamps: { ...olderCloud.stamps, fridge: 500 },
      dataUpdatedAt: 2,
    }
    const result = reconcileSnapshots(newerLocal, olderCloud)
    expect(result.merged.fridge).toEqual(['v_tomato'])
    expect(result.shouldApplyLocal).toBe(false)
    expect(result.shouldPushCloud).toBe(true)
  })

  it('自动同步决策：内容一致时双向都跳过', () => {
    const same = JSON.parse(JSON.stringify(local)) as CloudSnapshot
    const result = reconcileSnapshots(local, same)
    expect(result.shouldApplyLocal).toBe(false)
    expect(result.shouldPushCloud).toBe(false)
  })

  it('自动同步决策：云端为空时推送本地；并集回退时先落盘再推回', () => {
    expect(reconcileSnapshots(local, null)).toMatchObject({
      shouldApplyLocal: false,
      shouldPushCloud: true,
    })
    const union = reconcileSnapshots(local, cloud)
    expect(union.shouldApplyLocal).toBe(true)
    expect(union.shouldPushCloud).toBe(true)
  })

  it('云端快照结构非法时整体拒绝', () => {
    expect(sanitizeCloudSnapshot(null)).toBeNull()
    expect(sanitizeCloudSnapshot({ dataUpdatedAt: 1 })).toBeNull()
    expect(
      sanitizeCloudSnapshot({
        ...cloud,
        shopping: [{ ingredientId: 'p_egg' }],
      }),
    ).toBeNull()
  })

  it('合法快照可被接受，旧对象条目兼容为 id', () => {
    const snapshot = sanitizeCloudSnapshot({
      ...cloud,
      fridge: [{ ingredientId: 'v_tomato', addedAt: 1, expiresAt: 2 }, 'v_potato'],
    })
    expect(snapshot?.favorites).toEqual(['r002', 'r003'])
    expect(snapshot?.fridge).toEqual(['v_tomato', 'v_potato'])
  })

  it('旧快照缺失 fridgeList 时宽松回退空数组，不拒掉整个快照', () => {
    const legacy: Partial<CloudSnapshot> = { ...cloud }
    delete legacy.fridgeList
    const snapshot = sanitizeCloudSnapshot(legacy)
    expect(snapshot).not.toBeNull()
    expect(snapshot?.fridgeList).toEqual([])
    expect(snapshot?.stamps.fridgeList).toBe(0)
  })

  it('fridgeList 域参与内容级比较：仅该域不同也会触发落盘', () => {
    const base: CloudSnapshot = { ...local, stamps: { ...local.stamps, fridgeList: 100 } }
    const cloudNewer: CloudSnapshot = {
      ...base,
      fridgeList: ['v_potato'],
      stamps: { ...base.stamps, fridgeList: 200 },
    }
    const result = reconcileSnapshots(base, cloudNewer)
    expect(result.merged.fridgeList).toEqual(['v_potato'])
    expect(result.shouldApplyLocal).toBe(true)
    expect(result.shouldPushCloud).toBe(false)
  })

  it('fridgeList 内容相同但 stamp 不同仍触发落盘（防新域静默不同步）', () => {
    const base: CloudSnapshot = {
      ...local,
      fridgeList: ['v_potato'],
      stamps: { ...local.stamps, fridgeList: 100 },
    }
    const cloudStampOnly: CloudSnapshot = { ...base, stamps: { ...base.stamps, fridgeList: 200 } }
    const result = reconcileSnapshots(base, cloudStampOnly)
    expect(result.merged.fridgeList).toEqual(['v_potato'])
    expect(result.shouldApplyLocal).toBe(true)
  })
})

describe('快照落地与采集', () => {
  beforeEach(() => store.clear())

  it('applySnapshot 覆盖本地五类数据，collectLocalSnapshot 可回读', () => {
    applySnapshot({
      fridge: ['v_tomato'],
      fridgeList: ['v_potato'],
      favorites: ['r001'],
      shopping: [
        { ingredientId: 'p_egg', amount: '2 个', fromRecipeIds: ['r001'], checked: false, addedAt: 1 },
      ],
      profile: { ...DEFAULT_PROFILE, goal: 'light' },
      stamps: { fridge: 5, fridgeList: 9, favorites: 6, shopping: 7, profile: 8 },
      dataUpdatedAt: 10,
    })
    expect(readFridge()).toEqual(['v_tomato'])
    expect(readFridgeList()).toEqual(['v_potato'])
    expect(readFavorites()).toEqual(['r001'])
    expect(readShopping()).toHaveLength(1)
    expect(readProfile().goal).toBe('light')
    // 落盘写入获胜方 stamp 而非落盘时刻，保证跨设备 LWW 语义
    const snapshot = collectLocalSnapshot(20)
    expect(snapshot.dataUpdatedAt).toBe(20)
    expect(snapshot.fridge).toHaveLength(1)
    expect(snapshot.fridgeList).toEqual(['v_potato'])
    expect(snapshot.stamps).toEqual({ fridge: 5, fridgeList: 9, favorites: 6, shopping: 7, profile: 8 })
  })

  it('保存收藏与冰箱时过滤已下架与未知食材', () => {
    saveFavorites(['r001', 'not-exist'])
    saveFridge(['not-exist'])
    expect(readFavorites()).toEqual(['r001'])
    expect(readFridge()).toEqual([])
    saveShopping([])
    saveProfile(DEFAULT_PROFILE)
  })

  it('applySnapshot 完成后发远端刷新事件，且不发数据变更事件（防同步循环）', () => {
    const remoteCalls: number[] = []
    const changedCalls: unknown[] = []
    const onRemote = () => remoteCalls.push(1)
    const onChanged = (key: unknown) => changedCalls.push(key)
    Taro.eventCenter.on(REMOTE_APPLIED_EVENT, onRemote)
    Taro.eventCenter.on(DATA_CHANGED_EVENT, onChanged)
    try {
      applySnapshot({
        fridge: ['v_tomato'],
        fridgeList: [],
        favorites: ['r001'],
        shopping: [],
        profile: { ...DEFAULT_PROFILE },
        stamps: { fridge: 5, fridgeList: 0, favorites: 6, shopping: 0, profile: 0 },
        dataUpdatedAt: 10,
      })
      expect(remoteCalls).toHaveLength(1)
      expect(changedCalls).toHaveLength(0)
    } finally {
      Taro.eventCenter.off(REMOTE_APPLIED_EVENT, onRemote)
      Taro.eventCenter.off(DATA_CHANGED_EVENT, onChanged)
    }
  })

  it('本地保存仍发数据变更事件（自动同步入口不受影响）', () => {
    const changedCalls: unknown[] = []
    const onChanged = (key: unknown) => changedCalls.push(key)
    Taro.eventCenter.on(DATA_CHANGED_EVENT, onChanged)
    try {
      saveFridge(['v_potato'])
      expect(changedCalls).toContain('zhecai_fridge')
    } finally {
      Taro.eventCenter.off(DATA_CHANGED_EVENT, onChanged)
    }
  })
})
