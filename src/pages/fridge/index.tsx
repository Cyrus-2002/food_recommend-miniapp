import { useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { ingredients, ingredientMap, categoryMeta } from '../../data/ingredients';
import type { Ingredient, IngredientCategory } from '../../data/types';
import { readAuth } from '../../utils/auth';
import { readVisibleFridgeList, sameIdList, saveFridgeList } from '../../utils/storage';
import { useRemoteApplied } from '../../utils/syncState';
import { hapticLight } from '../../utils/haptics';
import { searchIngredients, suggestIngredients } from '../../utils/search';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

function Fridge() {
  const themeVars = useThemeVars();
  const [fridgeList, setFridgeList] = useState<string[]>(readVisibleFridgeList);
  const [keyword, setKeyword] = useState('');
  const [activeCategory, setActiveCategory] = useState<IngredientCategory>('vegetable');
  const [searchFocused, setSearchFocused] = useState(false);
  // 以 ref 作为连点时的最新值，避免同一渲染批次内重复使用旧 fridgeList
  const fridgeRef = useRef(fridgeList);

  const refreshFromStorage = () => {
    const next = readVisibleFridgeList();
    if (sameIdList(fridgeRef.current, next)) return;
    fridgeRef.current = next;
    setFridgeList(next);
  };

  useDidShow(refreshFromStorage);
  useRemoteApplied(refreshFromStorage);

  const fridgeSet = useMemo(() => new Set(fridgeList), [fridgeList]);
  const trimmedKeyword = keyword.trim();

  // 冰箱只记「已有食材」：盐油等调味料默认常备，不作为库存维护
  const fridgeCategories = useMemo(
    () => categoryMeta.filter((meta) => meta.key !== 'seasoning'),
    [],
  );
  const activeCategoryIndex = Math.max(
    0,
    fridgeCategories.findIndex((meta) => meta.key === activeCategory),
  );

  const searchResults = useMemo(
    () => searchIngredients(trimmedKeyword).filter((item) => item.category !== 'seasoning'),
    [trimmedKeyword],
  );

  const searchSuggestions = useMemo(
    () =>
      trimmedKeyword && searchResults.length === 0
        ? suggestIngredients(trimmedKeyword, 6).filter((item) => item.category !== 'seasoning')
        : [],
    [trimmedKeyword, searchResults],
  );

  const categoryIngredients = useMemo(
    () =>
      ingredients
        .filter((item) => item.category === activeCategory)
        .sort((a, b) => b.popularity - a.popularity),
    [activeCategory],
  );

  const updateFridge = (next: string[]) => {
    fridgeRef.current = next;
    setFridgeList(next);
    saveFridgeList(next);
  };

  const toggleIngredient = (ingredientId: string) => {
    const base = fridgeRef.current;
    const next = base.includes(ingredientId)
      ? base.filter((id) => id !== ingredientId)
      : [...base, ingredientId];
    updateFridge(next);
    hapticLight();
  };

  const renderIngredientItem = (item: Ingredient, showCategory = false) => {
    const active = fridgeSet.has(item.id);
    const aliasHit =
      showCategory && trimmedKeyword && !item.name.includes(trimmedKeyword)
        ? item.aliases.find((alias) => alias.includes(trimmedKeyword))
        : undefined;
    return (
      <View
        key={item.id}
        className={`ing-item ${active ? 'ing-item--active' : ''}`}
        hoverClass={active ? 'press-chip-active' : 'press-chip'}
        onClick={() => toggleIngredient(item.id)}
      >
        <View className='ing-item__main'>
          <Text className='ing-item__name'>{item.name}</Text>
          {showCategory ? (
            <Text className='ing-item__cat'>
              {aliasHit
                ? `别名：${aliasHit}`
                : categoryMeta.find((meta) => meta.key === item.category)?.label}
            </Text>
          ) : null}
        </View>
        {active ? <View className='ing-item__check' /> : null}
      </View>
    );
  };

  // 冰箱属账号功能：未登录只给登录出口，不允许添加/管理食材
  if (!readAuth()) {
    return (
      <View style={themeVars} className='page-shell fridge-page'>
        <EmptyState
          icon='list'
          title='登录后管理我的冰箱'
          description='冰箱与微信身份绑定，登录后才能添加常备食材'
          actionText='去登录'
          onAction={() => {
            Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
          }}
        />
      </View>
    );
  }

  return (
    <View style={themeVars} className='page-shell fridge-page'>
      <View className={`search ${searchFocused ? 'search--focus' : ''}`}>
        <View className='search__icon' />
        <Input
          className='search__input'
          value={keyword}
          placeholder='搜索食材，如土豆、番茄'
          placeholderClass='search__placeholder'
          confirmType='search'
          onInput={(event) => setKeyword(event.detail.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
        />
        {keyword ? (
          <View className='search__clear' hoverClass='press-text' onClick={() => setKeyword('')}>
            <Text>清除</Text>
          </View>
        ) : null}
      </View>

      {!trimmedKeyword ? (
        <View className='block'>
          <View className='section-head'>
            <Text className='section-head__title'>按分类挑选</Text>
            <Text className='section-head__extra'>共 {categoryIngredients.length} 种</Text>
          </View>
          <ScrollView scrollX className='cat-scroll' showScrollbar={false}>
            <View className='cat-list'>
              <View
                className='cat-thumb'
                style={{
                  width: `${100 / Math.max(1, fridgeCategories.length)}%`,
                  transform: `translateX(${activeCategoryIndex * 100}%)`,
                }}
              />
              {fridgeCategories.map((meta) => (
                <View
                  key={meta.key}
                  className={`cat-tab ${activeCategory === meta.key ? 'cat-tab--active' : ''}`}
                  hoverClass='press-text'
                  onClick={() => {
                    if (meta.key !== activeCategory) hapticLight();
                    setActiveCategory(meta.key);
                  }}
                >
                  <Text>{meta.label}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          <View className='ing-grid'>{categoryIngredients.map((item) => renderIngredientItem(item))}</View>
        </View>
      ) : (
        <View className='block'>
          <View className='section-head'>
            <Text className='section-head__title'>搜索结果</Text>
            <Text className='section-head__extra'>找到 {searchResults.length} 种</Text>
          </View>
          {searchResults.length > 0 ? (
            <View className='ing-grid'>
              {searchResults.map((item) => renderIngredientItem(item, true))}
            </View>
          ) : (
            <>
              <EmptyState
                icon='search'
                title={`没有找到「${trimmedKeyword}」`}
                description={
                  searchSuggestions.length > 0
                    ? '试试这些相近的食材，点一下就能放进冰箱'
                    : '换个叫法试试，比如「马铃薯」或「番茄」'
                }
                actionText='清空搜索'
                onAction={() => setKeyword('')}
              />
              {searchSuggestions.length > 0 ? (
                <View className='suggest-grid'>
                  {searchSuggestions.map((item) => {
                    const active = fridgeSet.has(item.id);
                    return (
                      <View
                        key={item.id}
                        className={`suggest-chip ${active ? 'suggest-chip--active' : ''}`}
                        hoverClass={active ? 'press-chip-active' : 'press-chip'}
                        onClick={() => toggleIngredient(item.id)}
                      >
                        <Text className='suggest-chip__name'>{item.name}</Text>
                        {item.aliases.length > 0 ? (
                          <Text className='suggest-chip__alias'>也叫{item.aliases[0]}</Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}
        </View>
      )}

      {fridgeList.length > 0 ? (
        <View className='selected-bar'>
          <View className='selected-bar__head'>
            <Text className='selected-bar__title'>冰箱里已有 {fridgeList.length} 种</Text>
            <View className='selected-bar__clear' hoverClass='press-text' onClick={() => updateFridge([])}>
              <Text>一键清空</Text>
            </View>
          </View>
          <ScrollView scrollX className='selected-bar__scroll' showScrollbar={false}>
            <View className='selected-bar__list'>
              {fridgeList.map((id) => (
                <View key={id} className='selected-chip'>
                  <Text className='selected-chip__name'>{ingredientMap[id]?.name ?? id}</Text>
                  <View
                    className='selected-chip__x'
                    hoverClass='press-text'
                    onClick={() => toggleIngredient(id)}
                  >
                    <Text>×</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : (
        <View className='selected-empty'>
          <Text>冰箱里放你已有的食材；想吃的菜去首页「今天想吃什么」勾选</Text>
        </View>
      )}
    </View>
  );
}

export default withErrorBoundary(Fridge);
