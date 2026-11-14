import { useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro';
import { ingredients, ingredientMap, categoryMeta } from '../../data/ingredients';
import type { IngredientCategory } from '../../data/types';
import { readSelected, sameIdList, saveSelected } from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import { searchIngredients, suggestIngredients } from '../../utils/search';
import { buildIndexShareTitle } from '../../utils/share';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import './index.scss';

function Index() {
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [keyword, setKeyword] = useState('');
  const [activeCategory, setActiveCategory] = useState<IngredientCategory>('vegetable');
  // 以 ref 作为连点时的最新值，避免同一渲染批次内重复使用旧 selected
  const selectedRef = useRef(selected);

  useDidShow(() => {
    const next = readSelected();
    if (sameIdList(selectedRef.current, next)) return;
    selectedRef.current = next;
    setSelected(next);
  });

  useShareAppMessage(() => ({
    title: buildIndexShareTitle(),
    path: '/pages/index/index',
  }));

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const quickIngredients = useMemo(
    () =>
      ingredients
        .filter((item) => item.category !== 'seasoning')
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 12),
    [],
  );

  const trimmedKeyword = keyword.trim();

  const searchResults = useMemo(() => searchIngredients(trimmedKeyword), [trimmedKeyword]);

  const searchSuggestions = useMemo(
    () =>
      trimmedKeyword && searchResults.length === 0
        ? suggestIngredients(trimmedKeyword, 6)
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

  const updateSelected = (next: string[]) => {
    selectedRef.current = next;
    setSelected(next);
    saveSelected(next);
  };

  const toggleIngredient = (ingredientId: string) => {
    const base = selectedRef.current;
    const next = base.includes(ingredientId)
      ? base.filter((id) => id !== ingredientId)
      : [...base, ingredientId];
    updateSelected(next);
  };

  const clearAll = () => {
    updateSelected([]);
  };

  const goResult = () => {
    if (!allowTap('index-go-result')) return;
    Taro.navigateTo({ url: '/pages/result/index' }).catch(() => {
      releaseTap('index-go-result');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const renderIngredientItem = (item: (typeof ingredients)[number], showCategory = false) => {
    const active = selectedSet.has(item.id);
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
        <Text className='ing-item__name'>{item.name}</Text>
        {showCategory ? (
          <Text className='ing-item__cat'>
            {aliasHit
              ? `别名：${aliasHit}`
              : categoryMeta.find((meta) => meta.key === item.category)?.label}
          </Text>
        ) : null}
        {active ? (
          <View className='ing-item__check'>
            <View className='ing-item__check-mark' />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View className='page-shell index-page'>
      <View className='hero'>
        <View className='hero__badge'>
          <Text>先看手头有什么</Text>
        </View>
        <Text className='hero__title'>这菜能做吗</Text>
        <Text className='hero__subtitle'>勾选日常食材，立刻告诉你今天能做什么菜</Text>

        <View className='search'>
          <View className='search__icon' />
          <Input
            className='search__input'
            value={keyword}
            placeholder='搜索食材，如土豆、番茄'
            placeholderClass='search__placeholder'
            confirmType='search'
            onInput={(event) => setKeyword(event.detail.value)}
          />
          {keyword ? (
            <View className='search__clear' hoverClass='press-text' onClick={() => setKeyword('')}>
              <Text>清除</Text>
            </View>
          ) : null}
        </View>
      </View>

      {selected.length > 0 ? (
        <View className='selected-bar'>
          <View className='selected-bar__head'>
            <Text className='selected-bar__title'>已选 {selected.length} 种</Text>
            <View className='selected-bar__clear' hoverClass='press-text' onClick={clearAll}>
              <Text>一键清空</Text>
            </View>
          </View>
          <ScrollView scrollX className='selected-bar__scroll' showScrollbar={false}>
            <View className='selected-bar__list'>
              {selected.map((id) => (
                <View
                  key={id}
                  className='selected-chip'
                  hoverClass='press-chip-active'
                  onClick={() => toggleIngredient(id)}
                >
                  <Text className='selected-chip__name'>{ingredientMap[id]?.name ?? id}</Text>
                  <Text className='selected-chip__x'>×</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : (
        <View className='selected-empty'>
          <Text>还没选食材，从下面勾几样吧</Text>
        </View>
      )}

      {!trimmedKeyword ? (
        <View className='block'>
          <View className='section-head'>
            <Text className='section-head__title'>常用食材</Text>
            <Text className='section-head__extra'>点一下就能选</Text>
          </View>
          <View className='quick-grid'>
            {quickIngredients.map((item) => {
              const active = selectedSet.has(item.id);
              return (
                <View
                  key={item.id}
                  className={`quick-item ${active ? 'quick-item--active' : ''}`}
                  hoverClass={active ? 'press-chip-active' : 'press-chip'}
                  onClick={() => toggleIngredient(item.id)}
                >
                  <Text>{item.name}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {!trimmedKeyword ? (
        <View className='block'>
          <View className='section-head'>
            <Text className='section-head__title'>按分类挑选</Text>
            <Text className='section-head__extra'>共 {categoryIngredients.length} 种</Text>
          </View>
          <ScrollView scrollX className='cat-scroll' showScrollbar={false}>
            <View className='cat-list'>
              {categoryMeta.map((meta) => (
                <View
                  key={meta.key}
                  className={`cat-tab ${activeCategory === meta.key ? 'cat-tab--active' : ''}`}
                  hoverClass={activeCategory === meta.key ? 'press-chip-active' : 'press-chip'}
                  onClick={() => setActiveCategory(meta.key)}
                >
                  <Text>{meta.label}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          {activeCategory === 'seasoning' ? (
            <View className='notice'>
              <Text>
                盐、油、生抽、糖等基础调味料默认家里常备，不计入缺失；豆瓣酱、咖喱块、甜面酱等仍需购买。
              </Text>
            </View>
          ) : null}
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
                title={`没有找到「${trimmedKeyword}」`}
                description={
                  searchSuggestions.length > 0
                    ? '试试这些相近的食材，点一下就能选中'
                    : '换个叫法试试，比如「马铃薯」或「番茄」'
                }
                actionText='清空搜索'
                onAction={() => setKeyword('')}
              />
              {searchSuggestions.length > 0 ? (
                <View className='suggest-grid'>
                  {searchSuggestions.map((item) => {
                    const active = selectedSet.has(item.id);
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

      <View className='disclaimer'>
        菜谱仅供参考，请确保食材新鲜并彻底加热
      </View>

      <View className='cta-bar'>
        <View className='cta-bar__inner'>
          {selected.length > 0 ? (
            <>
              <View className='cta-bar__summary'>
                <Text className='cta-bar__count'>{selected.length}</Text>
                <Text className='cta-bar__unit'>种食材已选</Text>
              </View>
              <View className='cta-button' hoverClass='press-button' onClick={goResult}>
                <Text>看看能做什么</Text>
              </View>
            </>
          ) : (
            <Text className='cta-bar__hint'>先勾选几样手头食材，就能看到能做的菜</Text>
          )}
        </View>
      </View>
    </View>
  );
}

export default withErrorBoundary(Index);
