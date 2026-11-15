import { useState } from 'react';
import type { CSSProperties } from 'react';
import Taro, { useDidShow } from '@tarojs/taro';

/**
 * 用户自定义外观主题：强调色（HSL 三要素）+ 圆角档位 + 背景染色。
 * 仅本地存储，不进入云同步快照（SYNCED_KEYS 不含本 key）；
 * 页面根与 Dock 根通过 themeToVars() 的内联样式覆盖令牌原语，
 * 亮/暗派生公式见 styles/tokens.scss。
 */

const THEME_KEY = 'zhecai_theme';

export type RadiusStyle = 'compact' | 'standard' | 'round';

export interface AppTheme {
  /** 色相 0-360 */
  h: number;
  /** 饱和度 60-100（%），低于下限会显灰、白字对比不足 */
  s: number;
  /** 亮度 38-66（%），高于上限时强调色承载面白字对比不足 */
  l: number;
  radius: RadiusStyle;
  tint: boolean;
}

export const DEFAULT_THEME: AppTheme = { h: 17, s: 100, l: 60, radius: 'standard', tint: false };

export const RADIUS_SCALE: Record<RadiusStyle, number> = {
  compact: 0.45,
  standard: 1,
  round: 1.35,
};

export interface ThemePreset {
  id: string;
  name: string;
  theme: AppTheme;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'orange', name: '蜜柑橙', theme: DEFAULT_THEME },
  { id: 'citron', name: '柚子黄', theme: { h: 42, s: 95, l: 52, radius: 'standard', tint: false } },
  { id: 'lime', name: '青柠', theme: { h: 88, s: 65, l: 42, radius: 'standard', tint: false } },
  { id: 'apple', name: '苹果绿', theme: { h: 145, s: 64, l: 42, radius: 'standard', tint: false } },
  { id: 'lake', name: '湖水青', theme: { h: 185, s: 72, l: 42, radius: 'standard', tint: false } },
  { id: 'ocean', name: '海空蓝', theme: { h: 210, s: 82, l: 52, radius: 'standard', tint: false } },
  { id: 'violet', name: '紫罗兰', theme: { h: 262, s: 68, l: 58, radius: 'standard', tint: false } },
  { id: 'grape', name: '葡萄紫', theme: { h: 290, s: 58, l: 56, radius: 'standard', tint: false } },
  { id: 'sakura', name: '樱花粉', theme: { h: 345, s: 82, l: 62, radius: 'standard', tint: false } },
  { id: 'rose', name: '玫瑰红', theme: { h: 355, s: 74, l: 54, radius: 'standard', tint: false } },
];

/** 自定义色相的固定饱和度/亮度（保证白字承载面对比度可用） */
export const CUSTOM_HUE_S = 80;
export const CUSTOM_HUE_L = 52;

const RADIUS_VALUES: RadiusStyle[] = ['compact', 'standard', 'round'];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function sanitizeTheme(value: unknown): AppTheme {
  if (!value || typeof value !== 'object') return { ...DEFAULT_THEME };
  const candidate = value as Partial<AppTheme>;
  const num = (raw: unknown): number | null =>
    typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  const h = num(candidate.h);
  const s = num(candidate.s);
  const l = num(candidate.l);
  // 色相：负数钳到 0，超过 360 环绕（400→40，999→279）
  const normalizedH = h === null ? DEFAULT_THEME.h : h < 0 ? 0 : Math.round(h) % 360;
  return {
    h: normalizedH,
    s: s === null ? DEFAULT_THEME.s : Math.round(clamp(s, 60, 100)),
    l: l === null ? DEFAULT_THEME.l : Math.round(clamp(l, 38, 66)),
    radius: RADIUS_VALUES.includes(candidate.radius as RadiusStyle)
      ? (candidate.radius as RadiusStyle)
      : DEFAULT_THEME.radius,
    tint: typeof candidate.tint === 'boolean' ? candidate.tint : DEFAULT_THEME.tint,
  };
}

export function readTheme(): AppTheme {
  try {
    return sanitizeTheme(Taro.getStorageSync(THEME_KEY));
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function saveTheme(theme: AppTheme): void {
  try {
    Taro.setStorageSync(THEME_KEY, sanitizeTheme(theme));
  } catch {
    // 存储失败不影响页面操作
  }
}

/** 页面根 / Dock 根的内联样式：只覆盖令牌原语，派生公式在 tokens.scss。
 * CSS 自定义属性不在 React 内置类型里，需断言为 CSSProperties。 */
export function themeToVars(theme: AppTheme): CSSProperties {
  return {
    '--accent-h': String(theme.h),
    '--accent-s': `${theme.s}%`,
    '--accent-l': `${theme.l}%`,
    '--radius-scale': String(RADIUS_SCALE[theme.radius]),
    '--tint-s': theme.tint ? '36%' : '0%',
  } as CSSProperties;
}

/** 页面挂载用 hook：展示时重读存储，外观页改动后返回即生效 */
export function useThemeVars(): CSSProperties {
  const [vars, setVars] = useState<CSSProperties>(() => themeToVars(readTheme()));
  useDidShow(() => {
    setVars(themeToVars(readTheme()));
  });
  return vars;
}
