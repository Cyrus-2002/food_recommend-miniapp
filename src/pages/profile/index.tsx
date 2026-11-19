import { useMemo, useState } from 'react';
import { View, Text, Input } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { ingredientMap, categoryMeta } from '../../data/ingredients';
import {
  DEFAULT_PROFILE,
  goalOptions,
  skillOptions,
  spiceOptions,
  type TasteProfile,
} from '../../data/profile';
import { readProfile, saveProfile } from '../../utils/profile';
import { readAuth } from '../../utils/auth';
import { useRemoteApplied } from '../../utils/syncState';
import { searchIngredients } from '../../utils/search';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

const AVOID_PRESETS: { key: string; label: string; ids: string[] }[] = [
  { key: 'cilantro', label: '香菜', ids: ['v_cilantro'] },
  { key: 'scallion', label: '小葱', ids: ['c_scallion'] },
  { key: 'garlic', label: '大蒜', ids: ['c_garlic'] },
  { key: 'celery', label: '芹菜', ids: ['v_celery'] },
  { key: 'chive', label: '韭菜', ids: ['v_chive'] },
  {
    key: 'pork',
    label: '猪肉',
    ids: ['m_pork_belly', 'm_pork_lean', 'm_minced_pork', 'm_pork_rib', 'm_pork_hock', 'm_meatball'],
  },
];

function Profile() {
  const themeVars = useThemeVars();
  const [profile, setProfile] = useState<TasteProfile>(readProfile);
  const [keyword, setKeyword] = useState('');
  const { toast, show } = useLightToast();
  const searchResults = useMemo(() => searchIngredients(keyword).slice(0, 6), [keyword]);

  // 档案支持云同步合并落盘，页面每次展示与远端落盘都重读，避免陈旧内存态覆盖
  const refreshFromStorage = () => setProfile(readProfile());
  useDidShow(refreshFromStorage);
  useRemoteApplied(refreshFromStorage);

  const update = (patch: Partial<TasteProfile>) => {
    const next = { ...profile, ...patch };
    setProfile(next);
    saveProfile(next);
  };

  const restoreDefault = () => {
    const next: TasteProfile = {
      ...DEFAULT_PROFILE,
      avoidIngredientIds: [...DEFAULT_PROFILE.avoidIngredientIds],
      avoidCategories: [...DEFAULT_PROFILE.avoidCategories],
    };
    setProfile(next);
    saveProfile(next);
    show('已恢复默认');
  };

  const toggleAvoidIds = (ids: string[]) => {
    const allSelected = ids.every((id) => profile.avoidIngredientIds.includes(id));
    const next = allSelected
      ? profile.avoidIngredientIds.filter((id) => !ids.includes(id))
      : [...new Set([...profile.avoidIngredientIds, ...ids])];
    update({ avoidIngredientIds: next });
  };

  const toggleAvoidCategory = (category: TasteProfile['avoidCategories'][number]) => {
    update({
      avoidCategories: profile.avoidCategories.includes(category)
        ? profile.avoidCategories.filter((item) => item !== category)
        : [...profile.avoidCategories, category],
    });
  };

  const toggleOne = (id: string) => {
    update({
      avoidIngredientIds: profile.avoidIngredientIds.includes(id)
        ? profile.avoidIngredientIds.filter((item) => item !== id)
        : [...profile.avoidIngredientIds, id],
    });
  };

  // 口味档案属账号功能：未登录不可编辑
  if (!readAuth()) {
    return (
      <View style={themeVars} className='page-shell profile-page'>
        <EmptyState
          icon='list'
          title='登录后编辑口味档案'
          description='档案与微信身份绑定，登录后才能自定义辣度与忌口'
          actionText='去登录'
          onAction={() => {
            Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
          }}
        />
      </View>
    );
  }

  return (
    <View style={themeVars} className='page-shell profile-page'>
      <View className='profile-hero'>
        <Text className='profile-hero__title'>口味档案</Text>
        <Text className='profile-hero__desc'>改动即时生效，只影响推荐顺序，不会把菜谱直接隐藏</Text>
      </View>

      <View className='profile-section'>
        <Text className='profile-section__title'>辣度偏好</Text>
        <View className='profile-section__card profile-options'>
          {spiceOptions.map((option) => (
            <View
              key={`spice-${option.value}`}
              className={`profile-option ${profile.spice === option.value ? 'profile-option--active' : ''}`}
              hoverClass='press-chip'
              onClick={() => update({ spice: option.value })}
            >
              <Text>{option.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='profile-section'>
        <Text className='profile-section__title'>忌口清单</Text>
        <View className='profile-section__card'>
          <View className='profile-options'>
            {AVOID_PRESETS.map((preset) => {
              const active = preset.ids.every((id) => profile.avoidIngredientIds.includes(id));
              return (
                <View
                  key={preset.key}
                  className={`profile-option ${active ? 'profile-option--active' : ''}`}
                  hoverClass='press-chip'
                  onClick={() => toggleAvoidIds(preset.ids)}
                >
                  <Text>{preset.label}</Text>
                </View>
              );
            })}
          </View>

          <View className='avoid-cats'>
            <Text className='avoid-cats__label'>忌口分类 · 命中的菜谱会降低排序</Text>
            <View className='profile-options'>
              {categoryMeta
                .filter((meta) => meta.key !== 'seasoning')
                .map((meta) => (
                  <View
                    key={meta.key}
                    className={`profile-option ${profile.avoidCategories.includes(meta.key) ? 'profile-option--active' : ''}`}
                    hoverClass='press-chip'
                    onClick={() => toggleAvoidCategory(meta.key)}
                  >
                    <Text>{meta.label}</Text>
                  </View>
                ))}
            </View>
          </View>

          <View className='avoid-search'>
            <Input
              className='avoid-search__input'
              value={keyword}
              placeholder='搜索更多忌口食材'
              placeholderClass='avoid-search__placeholder'
              onInput={(event) => setKeyword(event.detail.value)}
            />
          </View>
          {keyword.trim() ? (
            <View className='avoid-results'>
              {searchResults.map((item) => (
                <View
                  className={`profile-option ${profile.avoidIngredientIds.includes(item.id) ? 'profile-option--active' : ''}`}
                  key={item.id}
                  hoverClass='press-chip'
                  onClick={() => toggleOne(item.id)}
                >
                  <Text>{item.name}</Text>
                </View>
              ))}
              {searchResults.length === 0 ? <Text className='avoid-results__empty'>没有找到这种食材</Text> : null}
            </View>
          ) : null}

          {profile.avoidIngredientIds.length > 0 ? (
            <View className='avoid-selected'>
              <Text className='avoid-selected__label'>已选 {profile.avoidIngredientIds.length} 项</Text>
              <View className='profile-options'>
                {profile.avoidIngredientIds.map((id) => (
                  <View className='avoid-selected__chip' key={id} hoverClass='press-text' onClick={() => toggleOne(id)}>
                    <Text>{ingredientMap[id]?.name ?? id} ×</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <View className='profile-section'>
        <Text className='profile-section__title'>烹饪水平</Text>
        <View className='profile-section__card profile-options'>
          {skillOptions.map((option) => (
            <View
              key={option.value}
              className={`profile-option ${profile.skill === option.value ? 'profile-option--active' : ''}`}
              hoverClass='press-chip'
              onClick={() => update({ skill: option.value })}
            >
              <Text>{option.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='profile-section'>
        <Text className='profile-section__title'>饮食目标</Text>
        <View className='profile-section__card profile-options'>
          {goalOptions.map((option) => (
            <View
              key={option.value}
              className={`profile-option ${profile.goal === option.value ? 'profile-option--active' : ''}`}
              hoverClass='press-chip'
              onClick={() => update({ goal: option.value })}
            >
              <Text>{option.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='profile-reset' hoverClass='press-text' onClick={restoreDefault}>
        <Text>恢复默认</Text>
      </View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Profile);
