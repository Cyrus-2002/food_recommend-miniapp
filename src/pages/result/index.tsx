import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useDidShow, useReachBottom, useRouter } from '@tarojs/taro';
import type { Cuisine } from '../../data/types';
import { cuisineOptions, recipes } from '../../data/recipes';
import DishCard from '../../components/DishCard';
import CollapsingHeader from '../../components/CollapsingHeader';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import {
  getAvoidedIngredients,
  matchRecipe,
  recommend,
  MatchStatus,
  TimeFilter,
  timeFilterMeta,
} from '../../utils/recommend';
import {
  countByStatus,
  filterByConditions,
  filterByStatus,
  type SourceFilter,
} from '../../utils/recipeFilters';
import { discoverMatches } from '../../utils/discovery';
import { searchRecipes, tasteTagOptions } from '../../utils/recipeSearch';
import { readProfile } from '../../utils/profile';
import { ensureLogin, readAuth } from '../../utils/auth';
import { readSelected, readVisibleFridgeList, sameIdList } from '../../utils/storage';
import { useRemoteApplied } from '../../utils/syncState';
import { normalizeIngredientIds } from '../../data/ingredients';
import { allowTap, releaseTap } from '../../utils/tap';
import { hapticLight } from '../../utils/haptics';
import { goBackSafely } from '../../utils/navigation';
import { RECIPE_PAGE_SIZE, nextVisibleCount, paginate } from '../../utils/pagination';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

const difficultyOptions = [
  { key: 1, label: '简单' },
  { key: 2, label: '中等' },
  { key: 3, label: '较难' },
] as const;

const statusTabs: { key: 'all' | MatchStatus; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'ready', label: '可以直接做' },
  { key: 'near', label: '差 1-2 样' },
  { key: 'far', label: '差 3 样以上' },
];

type PanelKey = 'source' | 'time' | 'difficulty' | 'cuisine' | 'tag';

// 面板选项区最多展示 6 行（含「不限」），超出内部滚动
const PANEL_MAX_ROWS = 6;
const PANEL_ROW_HEIGHT = 88;

function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** 多选数组规范化为稳定 key：排序后拼接，空数组用哨兵，避免勾选顺序不同误触发回顶 */
function normalizeFilterKey(list: string[]): string {
  return list.length > 0 ? [...list].sort().join('+') : '-';
}

function Result() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [fridgeList, setFridgeList] = useState<string[]>(readVisibleFridgeList);
  const [loggedIn, setLoggedIn] = useState(() => Boolean(readAuth()));
  const [profile, setProfile] = useState(readProfile);
  const [status, setStatus] = useState<'all' | MatchStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter[]>([]);
  const [timeFilter, setTimeFilter] = useState<TimeFilter[]>([]);
  const [difficulty, setDifficulty] = useState<(1 | 2 | 3)[]>([]);
  const [cuisine, setCuisine] = useState<Cuisine[]>([]);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string[]>([]);
  const [discoverySeed, setDiscoverySeed] = useState(1);
  const [visibleCount, setVisibleCount] = useState(RECIPE_PAGE_SIZE);
  const [searchOpen, setSearchOpen] = useState(router.params.focus === 'dish');
  const [panel, setPanel] = useState<PanelKey | null>(null);
  const [panelTop, setPanelTop] = useState(0);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const filterKeyRef = useRef('');
  const filterMountedRef = useRef(false);

  const sources = useMemo(() => ({ fridge: fridgeList }), [fridgeList]);
  const combined = useMemo(
    () => normalizeIngredientIds([...selected, ...fridgeList]),
    [selected, fridgeList],
  );
  // mode 显式参数必须保留：否则「按菜名搜菜谱」的搜索语义会从全库退化为匹配池过滤
  const isDiscover = router.params.mode === 'discover' || combined.length === 0;
  const trimmedQuery = query.trim();

  const refreshFromStorage = () => {
    const next = readSelected();
    setSelected((prev) => (sameIdList(prev, next) ? prev : next));
    const nextFridge = readVisibleFridgeList();
    setFridgeList((prev) => (sameIdList(prev, nextFridge) ? prev : nextFridge));
    setLoggedIn(Boolean(readAuth()));
    setProfile(readProfile());
  };

  useDidShow(refreshFromStorage);
  useRemoteApplied(refreshFromStorage);

  const baseMatches = useMemo(() => {
    if (!isDiscover) return recommend(selected, profile, sources);
    const discovered = trimmedQuery
      ? searchRecipes(recipes, trimmedQuery).map((recipe) => matchRecipe(recipe, selected, sources))
      : discoverMatches(selected, discoverySeed, 12, sources);
    return discovered.map((item) => ({
      ...item,
      avoided: getAvoidedIngredients(item.recipe, profile).length > 0,
    }));
  }, [isDiscover, selected, profile, discoverySeed, trimmedQuery, sources]);

  const readyTotal = useMemo(
    () => baseMatches.filter((item) => item.status === 'ready').length,
    [baseMatches],
  );

  // 计数与列表使用同一组筛选条件，保证数字与点开后的结果一致
  const scoped = useMemo(
    () =>
      filterByConditions(baseMatches, {
        // 发现流没有「想吃」语义，游客也没有冰箱，来源筛选不参与
        source: isDiscover || !loggedIn ? [] : sourceFilter,
        time: timeFilter,
        difficulty,
        cuisine,
        query: trimmedQuery,
        tag,
      }),
    [baseMatches, isDiscover, loggedIn, sourceFilter, timeFilter, difficulty, cuisine, trimmedQuery, tag],
  );

  const counts = useMemo(() => countByStatus(scoped), [scoped]);

  const filtered = useMemo(
    () => (isDiscover ? scoped : filterByStatus(scoped, status)),
    [scoped, status, isDiscover],
  );

  const visibleMatches = useMemo(
    () => paginate(filtered, visibleCount),
    [filtered, visibleCount],
  );

  // 任一筛选条件或数据源变化后，列表必须回到第一页。
  // deps 使用 useState 原始数组引用：仅 setState 才换引用，天然稳定，禁止内联数组字面量。
  useEffect(() => {
    setVisibleCount(RECIPE_PAGE_SIZE);
  }, [status, sourceFilter, timeFilter, difficulty, cuisine, tag, trimmedQuery, selected, fridgeList, discoverySeed, isDiscover]);

  // 仅筛选条件变化时回到顶部；从详情返回（selected 变化）保持原滚动位置。
  // 回顶 key 在 effect 内部规范化构造，多选勾选顺序不同不会误触发。
  useEffect(() => {
    const key = [
      status,
      normalizeFilterKey(sourceFilter),
      normalizeFilterKey(timeFilter),
      normalizeFilterKey(difficulty.map(String)),
      normalizeFilterKey(cuisine),
      normalizeFilterKey(tag),
      normalizeFilterKey(fridgeList),
      trimmedQuery,
      discoverySeed,
      isDiscover,
    ].join('|');
    if (!filterMountedRef.current) {
      filterMountedRef.current = true;
      filterKeyRef.current = key;
      return;
    }
    if (filterKeyRef.current === key) return;
    filterKeyRef.current = key;
    Taro.pageScrollTo({ scrollTop: 0, duration: 200 }).catch(() => undefined);
  }, [status, sourceFilter, timeFilter, difficulty, cuisine, tag, fridgeList, trimmedQuery, discoverySeed, isDiscover]);

  useReachBottom(() => {
    if (visibleCount < filtered.length) {
      setVisibleCount(nextVisibleCount(visibleCount, filtered.length));
    }
  });

  const hasFilter =
    (!isDiscover && status !== 'all') ||
    (!isDiscover && loggedIn && sourceFilter.length > 0) ||
    timeFilter.length > 0 ||
    difficulty.length > 0 ||
    cuisine.length > 0 ||
    tag.length > 0 ||
    Boolean(trimmedQuery);

  const resetFilters = () => {
    setStatus('all');
    setSourceFilter([]);
    setTimeFilter([]);
    setDifficulty([]);
    setCuisine([]);
    setTag([]);
    setQuery('');
    setSearchOpen(false);
    setPanel(null);
  };

  const clearSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

  // 打开面板前测量吸顶栏底边，面板与遮罩紧随其下；
  // 遮罩 catchMove 锁定页面滚动，保证测量值在面板开启期间始终有效。
  const togglePanel = (key: PanelKey) => {
    if (panel === key) {
      setPanel(null);
      return;
    }
    Taro.createSelectorQuery()
      .select('.filter-sticky')
      .boundingClientRect((rect) => {
        const single = Array.isArray(rect) ? rect[0] : rect;
        setPanelTop(single && typeof single.bottom === 'number' ? Math.max(0, single.bottom) : 0);
        setPanel(key);
      })
      .exec();
  };

  // H5 的滚轮/触摸不受 catchMove 约束，且滚动容器随框架版本变化：
  // 开面板期间在 document 层拦截 wheel/touchmove（面板内部滚动放行），关闭即恢复
  useEffect(() => {
    if (process.env.TARO_ENV !== 'h5' || !panel) return undefined;
    const prevent = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.('.filter-panel')) return;
      event.preventDefault();
    };
    document.addEventListener('wheel', prevent, { passive: false });
    document.addEventListener('touchmove', prevent, { passive: false });
    return () => {
      document.removeEventListener('wheel', prevent);
      document.removeEventListener('touchmove', prevent);
    };
  }, [panel]);

  const panelConfig = useMemo(() => {
    // 游客与发现流都没有来源语义，即使面板残留在 source 也直接关闭
    if (panel === 'source' && (isDiscover || !loggedIn)) return null;
    switch (panel) {
      case 'source':
        return {
          options: [
            { key: 'prep', label: '今天想吃' },
            { key: 'fridge', label: '冰箱现成' },
          ],
          selected: sourceFilter as string[],
          toggle: (key: string) => setSourceFilter((prev) => toggleValue(prev, key as SourceFilter)),
          clear: () => setSourceFilter([]),
        };
      case 'time':
        return {
          options: timeFilterMeta
            .filter((item) => item.key !== 'all')
            .map((item) => ({ key: item.key as string, label: item.label })),
          selected: timeFilter as string[],
          toggle: (key: string) => setTimeFilter((prev) => toggleValue(prev, key as TimeFilter)),
          clear: () => setTimeFilter([]),
        };
      case 'difficulty':
        return {
          options: difficultyOptions.map((item) => ({ key: String(item.key), label: item.label })),
          selected: difficulty.map(String),
          toggle: (key: string) => setDifficulty((prev) => toggleValue(prev, Number(key) as 1 | 2 | 3)),
          clear: () => setDifficulty([]),
        };
      case 'cuisine':
        return {
          options: cuisineOptions.map((item) => ({ key: item, label: item })),
          selected: cuisine as string[],
          toggle: (key: string) => setCuisine((prev) => toggleValue(prev, key as Cuisine)),
          clear: () => setCuisine([]),
        };
      case 'tag':
        return {
          options: tasteTagOptions.map((item) => ({ key: item, label: item })),
          selected: tag,
          toggle: (key: string) => setTag((prev) => toggleValue(prev, key)),
          clear: () => setTag([]),
        };
      default:
        return null;
    }
  }, [panel, isDiscover, loggedIn, sourceFilter, timeFilter, difficulty, cuisine, tag]);

  const filterEntries: { key: PanelKey; label: string; count: number }[] = [
    // 发现流没有「想吃」语义、游客没有冰箱，均隐藏来源筛选入口
    ...(isDiscover || !loggedIn
      ? []
      : [{ key: 'source' as PanelKey, label: '可选项', count: sourceFilter.length }]),
    { key: 'time', label: '耗时', count: timeFilter.length },
    { key: 'difficulty', label: '难度', count: difficulty.length },
    { key: 'cuisine', label: '菜系', count: cuisine.length },
    { key: 'tag', label: '口味', count: tag.length },
  ];

  const goDetail = (recipeId: string) => {
    if (!allowTap('result-go-detail')) return;
    Taro.navigateTo({ url: `/pages/detail/index?id=${recipeId}` }).catch(() => {
      releaseTap('result-go-detail');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const goBack = () => {
    if (!allowTap('result-go-back')) return;
    goBackSafely().catch(() => {
      releaseTap('result-go-back');
      Taro.showToast({ title: '返回失败，请重试', icon: 'none' });
    });
  };

  const goShopping = () => {
    if (!ensureLogin()) return;
    if (!allowTap('result-go-shopping')) return;
    Taro.navigateTo({ url: '/pages/shopping/index' }).catch(() => {
      releaseTap('result-go-shopping');
      Taro.showToast({ title: '打开清单失败，请重试', icon: 'none' });
    });
  };

  const activeIndex = statusTabs.findIndex((tab) => tab.key === status);

  return (
    <View style={themeVars} className={`page-shell result-page ${headerCollapsed ? 'result-page--collapsed' : ''}`}>
      <CollapsingHeader
        title={isDiscover ? '发现好吃的' : '能做这些菜'}
        summary={`${baseMatches.length} 道匹配`}
        onCollapse={setHeaderCollapsed}
      />
      <View className='result-hero'>
        <View className='result-hero__nav'>
          <View className='result-hero__back' hoverClass='press-text' onClick={goBack}>
            <View className='back-arrow' />
            <Text className='result-hero__back-text'>返回选食材</Text>
          </View>
          <View className='result-hero__actions'>
            <View
              className='result-hero__icon-btn'
              hoverClass='press-icon'
              onClick={() => setSearchOpen((open) => !open)}
            >
              <View className='result-hero__search-icon' />
            </View>
            <View className='result-hero__shopping' hoverClass='press-text' onClick={goShopping}>
              <Text>购物清单</Text>
            </View>
          </View>
        </View>
        <Text className='result-hero__title'>{isDiscover ? '发现好吃的' : '能做这些菜'}</Text>
        <Text className='result-hero__summary'>
          {isDiscover
            ? trimmedQuery
              ? `找到 ${baseMatches.length} 道相关菜谱`
              : '按菜系和难度均衡推荐，换一批看看新口味'
            : loggedIn
              ? `冰箱 ${fridgeList.length} · 想吃 ${selected.length} · 匹配 ${baseMatches.length} 道菜 · ${readyTotal} 道可直接做`
              : `想吃 ${selected.length} 种 · 匹配 ${baseMatches.length} 道菜`}
        </Text>
        {searchOpen || query ? (
          <View className='result-search'>
            <View className='result-search__icon' />
            <Input
              className='result-search__input'
              value={query}
              focus={searchOpen}
              placeholder='按菜名、口味或菜系搜索'
              placeholderClass='result-search__placeholder'
              confirmType='search'
              onInput={(event) => setQuery(event.detail.value)}
              onBlur={() => {
                if (!query.trim()) setSearchOpen(false);
              }}
            />
            {query ? (
              <View className='result-search__clear' hoverClass='press-text' onClick={() => setQuery('')}>
                <Text>清除</Text>
              </View>
            ) : null}
            <View className='result-search__cancel' hoverClass='press-text' onClick={clearSearch}>
              <Text>取消</Text>
            </View>
          </View>
        ) : null}
      </View>

      <View className='filter-sticky'>
        {!isDiscover ? (
          <View className='segmented'>
            <View
              className='segmented__thumb'
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {statusTabs.map((tab) => (
              <View
                key={tab.key}
                className={`segmented__item ${status === tab.key ? 'segmented__item--active' : ''}`}
                hoverClass='press-text'
                onClick={() => {
                  if (status !== tab.key) hapticLight();
                  setStatus(tab.key);
                }}
              >
                <Text className='segmented__label'>{tab.label}</Text>
                <Text className='segmented__count'>{counts[tab.key]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View className='filter-row'>
          <View className='filter-entries'>
            {filterEntries.map((entry) => (
              <View
                key={entry.key}
                className={`filter-entry ${entry.count > 0 ? 'filter-entry--active' : ''} ${panel === entry.key ? 'filter-entry--open' : ''}`}
                hoverClass='press-chip'
                onClick={() => togglePanel(entry.key)}
              >
                <Text className='filter-entry__label'>
                  {entry.count > 0 ? `${entry.label} · ${entry.count}` : entry.label}
                </Text>
                <Text className={`filter-entry__caret ${panel === entry.key ? 'filter-entry__caret--open' : ''}`}>
                  ▾
                </Text>
              </View>
            ))}
          </View>
          {hasFilter ? (
            <View className='filter-reset' hoverClass='press-text' onClick={resetFilters}>
              <Text>重置</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* 面板与遮罩必须是 filter-sticky 的页面级兄弟节点：
          吸顶栏的 backdrop-filter 会为 fixed 后代创建 containing block，子元素定位会失效 */}
      {panelConfig ? (
        <>
          <View className='filter-scrim' catchMove onClick={() => setPanel(null)} />
          <View className='filter-panel' style={{ top: `${panelTop}px` }}>
            <View className='filter-panel__head'>
              <Text className='filter-panel__summary'>已选 {panelConfig.selected.length} 项</Text>
              <View className='filter-panel__clear' hoverClass='press-text' onClick={panelConfig.clear}>
                <Text>清空</Text>
              </View>
            </View>
            <ScrollView
              scrollY
              className='filter-panel__scroll'
              style={{ height: `${Math.min(panelConfig.options.length + 1, PANEL_MAX_ROWS) * PANEL_ROW_HEIGHT}rpx` }}
              showScrollbar={false}
            >
              <View
                className={`filter-panel__option ${panelConfig.selected.length === 0 ? 'filter-panel__option--active' : ''}`}
                hoverClass='press-text'
                onClick={() => {
                  hapticLight();
                  panelConfig.clear();
                }}
              >
                <View className={`filter-panel__check ${panelConfig.selected.length === 0 ? 'filter-panel__check--on' : ''}`} />
                <Text className='filter-panel__option-label'>不限</Text>
              </View>
              {panelConfig.options.map((option) => {
                const active = panelConfig.selected.includes(option.key);
                return (
                  <View
                    key={option.key}
                    className={`filter-panel__option ${active ? 'filter-panel__option--active' : ''}`}
                    hoverClass='press-text'
                    onClick={() => {
                      hapticLight();
                      panelConfig.toggle(option.key);
                    }}
                  >
                    <View className={`filter-panel__check ${active ? 'filter-panel__check--on' : ''}`} />
                    <Text className='filter-panel__option-label'>{option.label}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </>
      ) : null}

      {isDiscover && !trimmedQuery ? (
        <View className='discovery-refresh' hoverClass='press-text' onClick={() => setDiscoverySeed((seed) => seed + 1)}>
          <Text>换一批</Text>
        </View>
      ) : null}

      <View className='result-list'>
        {baseMatches.length === 0 ? (
          <EmptyState
            icon='search'
            title={trimmedQuery ? '没有找到相关菜谱' : '暂时没有匹配的菜谱'}
            description={
              trimmedQuery
                ? '换个菜名、口味或菜系试试'
                : '试试再添一两样常见主料，能做的菜会更多'
            }
            actionText={trimmedQuery ? '清空搜索' : '返回调整食材'}
            onAction={trimmedQuery ? clearSearch : goBack}
          />
        ) : filtered.length > 0 ? (
          <>
            {visibleMatches.map((item, index) => (
              <DishCard
                key={item.recipe.id}
                match={item}
                index={index}
                onTap={() => goDetail(item.recipe.id)}
              />
            ))}
            {filtered.length > RECIPE_PAGE_SIZE ? (
              <View className='list-footer'>
                <Text>
                  {visibleMatches.length < filtered.length
                    ? `上拉加载更多 · 已显示 ${visibleMatches.length}/${filtered.length}`
                    : `共 ${filtered.length} 道，已经到底了`}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <EmptyState
            icon='search'
            title='没有符合筛选条件的菜'
            description='试试放宽耗时、难度、菜系或口味，或者清空搜索'
            actionText='重置筛选'
            onAction={resetFilters}
          />
        )}
      </View>

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热</View>
    </View>
  );
}

export default withErrorBoundary(Result);
