import { useMemo, useState } from 'react';
import { View, Text, Slider, Switch } from '@tarojs/components';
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
import { withErrorBoundary } from '../../components/ErrorBoundary';
import './index.scss';

const radiusOptions: { key: RadiusStyle; label: string }[] = [
  { key: 'compact', label: '直角' },
  { key: 'standard', label: '标准' },
  { key: 'round', label: '圆润' },
];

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
    update({ h: Math.round(hue), s: CUSTOM_HUE_S, l: CUSTOM_HUE_L });
  };

  const isCustomColor = useMemo(
    () => !THEME_PRESETS.some((preset) => sameColor(preset.theme, theme)),
    [theme],
  );

  const previewSwatch = `hsl(${theme.h}, ${theme.s}%, ${theme.l}%)`;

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
            <Slider
              className='hue-picker__slider'
              min={0}
              max={359}
              step={1}
              value={theme.h}
              activeColor={previewSwatch}
              backgroundColor='var(--c-surface-2)'
              blockSize={24}
              onChange={(event) => applyCustomHue(Number(event.detail.value))}
            />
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
