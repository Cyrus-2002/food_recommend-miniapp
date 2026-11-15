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
  DEFAULT_THEME,
  RADIUS_SCALE,
  THEME_PRESETS,
  readTheme,
  sanitizeTheme,
  saveTheme,
  themeToVars,
} from '../../src/utils/theme'

describe('外观主题', () => {
  beforeEach(() => store.clear())

  it('非法输入回退默认，越界值钳制到安全范围', () => {
    expect(sanitizeTheme(null)).toEqual(DEFAULT_THEME)
    expect(sanitizeTheme('x')).toEqual(DEFAULT_THEME)
    const clamped = sanitizeTheme({ h: 400, s: 20, l: 99, radius: 'huge', tint: 'yes' })
    expect(clamped.h).toBe(40)
    expect(clamped.s).toBe(60)
    expect(clamped.l).toBe(66)
    expect(clamped.radius).toBe('standard')
    expect(clamped.tint).toBe(false)
    expect(sanitizeTheme({ h: -30, s: NaN, l: 10, radius: 'round', tint: true })).toEqual({
      h: 0,
      s: DEFAULT_THEME.s,
      l: 38,
      radius: 'round',
      tint: true,
    })
  })

  it('themeToVars 输出令牌原语，圆角档位映射正确', () => {
    const vars = themeToVars({ h: 210, s: 82, l: 52, radius: 'round', tint: true }) as Record<
      string,
      string
    >
    expect(vars['--accent-h']).toBe('210')
    expect(vars['--accent-s']).toBe('82%')
    expect(vars['--accent-l']).toBe('52%')
    expect(vars['--radius-scale']).toBe(String(RADIUS_SCALE.round))
    expect(vars['--tint-s']).toBe('36%')
    expect((themeToVars(DEFAULT_THEME) as Record<string, string>)['--tint-s']).toBe('0%')
  })

  it('保存后可回读，含非法字段的历史数据被清洗', () => {
    saveTheme({ h: 145, s: 64, l: 42, radius: 'compact', tint: true })
    expect(readTheme()).toEqual({ h: 145, s: 64, l: 42, radius: 'compact', tint: true })
    store.set('zhecai_theme', { h: 999, s: 'bad' })
    expect(readTheme().h).toBe(279)
    expect(readTheme().s).toBe(DEFAULT_THEME.s)
  })

  it('预设覆盖色环且默认主题即首个预设', () => {
    expect(THEME_PRESETS[0].theme).toEqual(DEFAULT_THEME)
    expect(new Set(THEME_PRESETS.map((preset) => preset.theme.radius))).toEqual(
      new Set(['standard']),
    )
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(8)
  })
})
