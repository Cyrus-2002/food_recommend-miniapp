import { useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useDidShow, usePageScroll, useShareAppMessage, useShareTimeline } from '@tarojs/taro';
import { ingredients, ingredientMap, categoryMeta, normalizeIngredientIds } from '../../data/ingredients';
import type { IngredientCategory } from '../../data/types';
import { readSelected, readVisibleFridgeList, sameIdList, saveSelected } from '../../utils/storage';
import { remindLoginForRecommendation } from '../../utils/auth';
import { useRemoteApplied } from '../../utils/syncState';
import { allowTap, releaseTap } from '../../utils/tap';
import { hapticLight } from '../../utils/haptics';
import { searchIngredients, suggestIngredients } from '../../utils/search';
import { recommend } from '../../utils/recommend';
import { buildIndexShareTitle } from '../../utils/share';
import { dishImageFor } from '../../utils/images';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

// 大标题收缩阈值（px）
const COLLAPSE_THRESHOLD = 80;
// 常用食材每批展示数量
const QUICK_PAGE_SIZE = 12;

function Index() {
  const themeVars = useThemeVars();
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [fridgeList, setFridgeList] = useState<string[]>(readVisibleFridgeList);
  const [keyword, setKeyword] = useState('');
  const [activeCategory, setActiveCategory] = useState<IngredientCategory>('vegetable');
  const [quickBatch, setQuickBatch] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const { toast } = useLightToast();
  // 以 ref 作为连点时的最新值，避免同一渲染批次内重复使用旧 selected
  const selectedRef = useRef(selected);
  const collapsedRef = useRef(false);

  const syncFromStorage = () => {
    const next = readSelected();
    if (!sameIdList(selectedRef.current, next)) {
      selectedRef.current = next;
      setSelected(next);
    }
    const nextFridge = readVisibleFridgeList();
    setFridgeList((prev) => (sameIdList(prev, nextFridge) ? prev : nextFridge));
  };

  useDidShow(() => {
    // 同步悬浮玻璃 Dock 选中态
    Taro.eventCenter.trigger('tabbar:select', 0);
    syncFromStorage();
  });

  // 云同步落盘后停留期间也刷新（不触发 Dock 选中态切换）
  useRemoteApplied(syncFromStorage);

  // iOS Large Title 收缩：仅状态切换，样式只动 transform/opacity；
  // 收缩瞬间触发一次 light 触觉，ref 记录上次状态避免连续触发
  usePageScroll(({ scrollTop }) => {
    const next = scrollTop > COLLAPSE_THRESHOLD;
    if (next === collapsedRef.current) return;
    collapsedRef.current = next;
    if (next) hapticLight();
    setCollapsed(next);
  });

  // 分享图只在真正触发分享时计算，避免每次勾选食材都跑一遍全量推荐。
  // 标题与分享图必须同池（备菜区 ∪ 冰箱），否则指向不同菜
  const buildSharePayload = () => {
    const sources = { fridge: fridgeList };
    const first = recommend(selected, undefined, sources)[0];
    return {
      title: buildIndexShareTitle(selected, sources),
      imageUrl: first ? dishImageFor(first.recipe) : undefined,
    };
  };

  useShareAppMessage(() => ({
    ...buildSharePayload(),
    path: '/pages/index/index',
  }));

  useShareTimeline(() => ({
    ...buildSharePayload(),
    query: '',
  }));

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  // 「开始摇滚」实际用的池 = 备菜区 ∪ 冰箱；H5 内联按钮与 Dock 同判据
  const combined = useMemo(
    () => normalizeIngredientIds([...selected, ...fridgeList]),
    [selected, fridgeList],
  );

  const quickPool = useMemo(
    () =>
      ingredients
        .filter((item) => item.category !== 'seasoning')
        .sort((a, b) => b.popularity - a.popularity),
    [],
  );

  // 「换一批」按人气顺序循环取下一批，保证每批 12 个且批内不重复
  const quickIngredients = useMemo(() => {
    if (quickPool.length === 0) return [];
    const size = Math.min(QUICK_PAGE_SIZE, quickPool.length);
    const start = (quickBatch * QUICK_PAGE_SIZE) % quickPool.length;
    return Array.from({ length: size }, (_, index) => quickPool[(start + index) % quickPool.length]);
  }, [quickPool, quickBatch]);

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
    hapticLight();
  };

  const clearAll = () => {
    updateSelected([]);
  };

  const goResult = async () => {
    if (combined.length === 0) return;
    if (!allowTap('index-go-result')) return;
    // 未登录不阻断推荐，只提示登录后可用冰箱提升准确度
    const proceed = await remindLoginForRecommendation();
    if (!proceed) {
      releaseTap('index-go-result');
      return;
    }
    Taro.navigateTo({ url: '/pages/result/index' }).catch(() => {
      releaseTap('index-go-result');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const refreshQuick = () => {
    setQuickBatch((prev) => prev + 1);
  };

  const goDishSearch = () => {
    if (!allowTap('index-go-dish-search')) return;
    Taro.navigateTo({ url: '/pages/result/index?mode=discover&focus=dish' }).catch(() => {
      releaseTap('index-go-dish-search');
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

  return (
    <View style={themeVars} className='page-shell index-page'>
      {/* 毛玻璃吸顶栏：大标题收缩后出现 */}
      <View className={`nav-glass ${collapsed ? 'nav-glass--show' : ''}`}>
        <Text className='nav-glass__title'>做菜啦</Text>
        <Text className='nav-glass__count'>想吃 {selected.length} 种</Text>
      </View>

      <View className='hero'>
        <Text className={`hero__title ${collapsed ? 'hero__title--collapsed' : ''}`}>
          做菜啦
        </Text>
        <Text className='hero__subtitle'>勾选食材，然后开始摇滚吧！</Text>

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
        <View className='search-dish-entry' hoverClass='press-text' onClick={goDishSearch}>
          <Text>按菜名搜菜谱</Text>
          <Text className='search-dish-entry__arrow'>›</Text>
        </View>
      </View>

      {selected.length > 0 ? (
        <View className='selected-bar'>
          <View className='selected-bar__head'>
            <Text className='selected-bar__title'>今天想吃什么 · {selected.length} 种</Text>
            <View className='selected-bar__clear' hoverClass='press-text' onClick={clearAll}>
              <Text>一键清空</Text>
            </View>
          </View>
          <ScrollView scrollX className='selected-bar__scroll' showScrollbar={false}>
            <View className='selected-bar__list'>
              {selected.map((id) => (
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
          <Text>还没想好今天吃什么？从下面选择看看吧~</Text>
        </View>
      )}

      {!trimmedKeyword ? (
        <View className='block'>
          <View className='section-head'>
            <Text className='section-head__title'>常用食材</Text>
            <View className='section-head__action' hoverClass='press-text' onClick={refreshQuick}>
              <Text>换一批</Text>
            </View>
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
          {/* iOS Segmented Control：灰胶囊容器内滑动白色滑块（等宽 140rpx/项） */}
          <ScrollView scrollX className='cat-scroll' showScrollbar={false}>
            <View className='cat-list'>
              <View
                className='cat-thumb'
                style={{
                  width: `${100 / categoryMeta.length}%`,
                  transform: `translateX(${categoryMeta.findIndex((m) => m.key === activeCategory) * 100}%)`,
                }}
              />
              {categoryMeta.map((meta) => (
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
                icon='search'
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

      {process.env.TARO_ENV === 'h5' ? (
        /* H5 无自定义 Dock，用文档流内主按钮兜底（weapp 端主操作在悬浮 Dock 中） */
        <View
          className={`cta-inline ${combined.length === 0 ? 'cta-inline--disabled' : ''}`}
          hoverClass={combined.length === 0 ? '' : 'press-button'}
          onClick={goResult}
        >
          <Text className='cta-inline__count'>{combined.length}</Text>
          <Text className='cta-inline__label'>开始摇滚吧！</Text>
        </View>
      ) : null}

      <View className='disclaimer'>
        菜谱仅供参考，请确保食材新鲜并彻底加热
      </View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Index);
