import { useMemo, useRef, useState } from 'react';
import { View, Text, Switch } from '@tarojs/components';
import Taro from '@tarojs/taro';
import {
  CUSTOM_HUE_L,
  CUSTOM_HUE_S,
  DEFAULT_THEME,
  RADIUS_SCALE,
  THEME_PRESETS,
  readTheme,
  saveTheme,
  themeToVars,
  type AppTheme,
  type RadiusStyle,
} from '../../utils/theme';
import LightToast, { useLightToast } from '../../components/LightToast';
import EmptyState from '../../components/EmptyState';
import { readAuth } from '../../utils/auth';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import './index.scss';

const radiusOptions: { key: RadiusStyle; label: string }[] = [
  { key: 'compact', label: '直角' },
  { key: 'standard', label: '标准' },
  { key: 'round', label: '圆润' },
];

// Taro 触摸事件结构（事件对象类型声明中未带 touches，运行时存在）
type TouchEventLike = { touches?: { clientX: number }[] };

const HUE_MAX = 359;

/** 预设/自定义是否命中当前主题（颜色三要素一致即视为同款） */
const sameColor = (a: AppTheme, b: AppTheme): boolean =>
  a.h === b.h && a.s === b.s && a.l === b.l;

function Appearance() {
  const [theme, setTheme] = useState<AppTheme>(readTheme);
  const { toast, show } = useLightToast();

  const update = (patch: Partial<AppTheme>) => {
    const next = { ...theme, ...patch };
    setTheme(next);
    saveTheme(next);
  };

  const applyPreset = (preset: AppTheme) => {
    // 预设只带颜色，圆角与染色保持用户自己的选择
    const next = { ...preset, radius: theme.radius, tint: theme.tint };
    setTheme(next);
    saveTheme(next);
    show('主题已应用');
  };

  const applyCustomHue = (hue: number) => {
    const next = Math.min(HUE_MAX, Math.max(0, Math.round(hue)));
    // 色相未变时不重复写存储，避免拖拽过程高频落盘
    if (next === theme.h && theme.s === CUSTOM_HUE_S && theme.l === CUSTOM_HUE_L) return;
    update({ h: next, s: CUSTOM_HUE_S, l: CUSTOM_HUE_L });
  };

  // 自绘彩虹滑轨：原生 Slider 带内置左右外边距，width:100% 会顶出卡片与屏幕；
  // 触摸坐标换算色相前先量一次滑轨矩形，gesture 内复用。
  const hueRectRef = useRef<{ left: number; width: number } | null>(null);

  const measureHueTrack = (onDone?: () => void) => {
    Taro.createSelectorQuery()
      .select('.hue-picker__track')
      .boundingClientRect((rect) => {
        const single = Array.isArray(rect) ? rect[0] : rect;
        if (single && typeof single.left === 'number' && single.width > 0) {
          hueRectRef.current = { left: single.left, width: single.width };
        }
        onDone?.();
      })
      .exec();
  };

  const applyHueFromClientX = (clientX: number) => {
    const rect = hueRectRef.current;
    if (!rect) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    applyCustomHue(ratio * HUE_MAX);
  };

  const onHueTouchStart = (event: TouchEventLike) => {
    const touch = event.touches?.[0];
    if (!touch) return;
    measureHueTrack(() => applyHueFromClientX(touch.clientX));
  };

  const onHueTouchMove = (event: TouchEventLike) => {
    const touch = event.touches?.[0];
    if (!touch) return;
    applyHueFromClientX(touch.clientX);
  };

  const isCustomColor = useMemo(
    () => !THEME_PRESETS.some((preset) => sameColor(preset.theme, theme)),
    [theme],
  );

  const previewSwatch = `hsl(${theme.h}, ${theme.s}%, ${theme.l}%)`;

  // 外观主题属账号功能：未登录不可自定义
  if (!readAuth()) {
    return (
      <View className='page-shell appearance-page' style={themeToVars(theme)}>
        <EmptyState
          icon='list'
          title='登录后自定义外观'
          description='主题与微信身份绑定，登录后才能换色与调整圆角'
          actionText='去登录'
          onAction={() => {
            Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
          }}
        />
      </View>
    );
  }

  return (
    <View className='page-shell appearance-page' style={themeToVars(theme)}>
      <View className='appearance-hero'>
        <Text className='appearance-hero__title'>外观主题</Text>
        <Text className='appearance-hero__desc'>改动即时生效，全 app 同步换装</Text>
      </View>

      {/* 实时预览：主按钮 / 选中 chip / 进度条 */}
      <View className='preview-card'>
        <View className='preview-card__row'>
          <View className='preview-btn'>
            <Text>开始摇滚吧！</Text>
          </View>
          <View className='preview-chip'>
            <Text>已选食材 ×</Text>
          </View>
        </View>
        <View className='preview-card__track'>
          <View className='preview-card__fill' style={{ width: '72%' }} />
        </View>
        <Text className='preview-card__meta'>
          主色 {previewSwatch} · 圆角 ×{RADIUS_SCALE[theme.radius]}
        </Text>
      </View>

      <View className='appearance-section'>
        <Text className='appearance-section__title'>主题色</Text>
        <View className='appearance-section__card'>
          <View className='preset-grid'>
            {THEME_PRESETS.map((preset) => {
              const active = sameColor(preset.theme, theme);
              return (
                <View
                  key={preset.id}
                  className={`preset-item ${active ? 'preset-item--active' : ''}`}
                  hoverClass='press-card'
                  onClick={() => applyPreset(preset.theme)}
                >
                  <View
                    className='preset-item__swatch'
                    style={{ background: `hsl(${preset.theme.h}, ${preset.theme.s}%, ${preset.theme.l}%)` }}
                  />
                  <Text className='preset-item__name'>{preset.name}</Text>
                </View>
              );
            })}
          </View>

          <View className='hue-picker'>
            <Text className='hue-picker__label'>
              自定义色相{isCustomColor ? '（使用中）' : ''}
            </Text>
            <View
              className='hue-picker__slider'
              onTouchStart={(event) => onHueTouchStart(event as unknown as TouchEventLike)}
              onTouchMove={(event) => onHueTouchMove(event as unknown as TouchEventLike)}
            >
              <View className='hue-picker__track' />
              <View
                className='hue-picker__thumb'
                style={{ left: `${(theme.h / HUE_MAX) * 100}%` }}
              />
            </View>
          </View>
        </View>
      </View>

      <View className='appearance-section'>
        <Text className='appearance-section__title'>圆角风格</Text>
        <View className='appearance-section__card appearance-options'>
          {radiusOptions.map((option) => (
            <View
              key={`radius-${option.key}`}
              className={`appearance-option ${theme.radius === option.key ? 'appearance-option--active' : ''}`}
              hoverClass='press-chip'
              onClick={() => update({ radius: option.key })}
            >
              <Text>{option.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='appearance-section'>
        <Text className='appearance-section__title'>背景染色</Text>
        <View className='appearance-section__card tint-row'>
          <View className='tint-row__main'>
            <Text className='tint-row__label'>页面底色带主题色淡染</Text>
            <Text className='tint-row__desc'>关闭时保持中性灰底</Text>
          </View>
          <Switch
            checked={theme.tint}
            color={previewSwatch}
            onChange={(event) => update({ tint: Boolean(event.detail.value) })}
          />
        </View>
      </View>

      <View
        className='appearance-reset'
        hoverClass='press-text'
        onClick={() => {
          setTheme({ ...DEFAULT_THEME });
          saveTheme({ ...DEFAULT_THEME });
          show('已恢复默认');
        }}
      >
        <Text>恢复默认</Text>
      </View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Appearance);
