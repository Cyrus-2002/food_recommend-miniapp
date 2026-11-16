import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useDidShow, useReachBottom, useRouter } from '@tarojs/taro';
import type { Cuisine } from '../../data/types';
import { cuisineOptions, recipes } from '../../data/recipes';
import DishCard from '../../components/DishCard';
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
} from '../../utils/recipeFilters';
import { discoverMatches } from '../../utils/discovery';
import { searchRecipes, tasteTagOptions } from '../../utils/recipeSearch';
import { readProfile } from '../../utils/profile';
import { readSelected, sameIdList } from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import { goBackSafely } from '../../utils/navigation';
import { RECIPE_PAGE_SIZE, nextVisibleCount, paginate } from '../../utils/pagination';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

const difficultyOptions = [
  { key: 'all', label: '不限' },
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

function Result() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [profile, setProfile] = useState(readProfile);
  const [status, setStatus] = useState<'all' | MatchStatus>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [difficulty, setDifficulty] = useState<'all' | 1 | 2 | 3>('all');
  const [cuisine, setCuisine] = useState<'all' | Cuisine>('all');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('all');
  const [discoverySeed, setDiscoverySeed] = useState(1);
  const [visibleCount, setVisibleCount] = useState(RECIPE_PAGE_SIZE);
  const [searchOpen, setSearchOpen] = useState(router.params.focus === 'dish');
  const filterKeyRef = useRef('');
  const filterMountedRef = useRef(false);

  const isDiscover = router.params.mode === 'discover' || selected.length === 0;
  const trimmedQuery = query.trim();

  useDidShow(() => {
    const next = readSelected();
    setSelected((prev) => (sameIdList(prev, next) ? prev : next));
    setProfile(readProfile());
  });

  const baseMatches = useMemo(() => {
    if (!isDiscover) return recommend(selected, profile);
    const discovered = trimmedQuery
      ? searchRecipes(recipes, trimmedQuery).map((recipe) => matchRecipe(recipe, selected))
      : discoverMatches(selected, discoverySeed);
    return discovered.map((item) => ({
      ...item,
      avoided: getAvoidedIngredients(item.recipe, profile).length > 0,
    }));
  }, [isDiscover, selected, profile, discoverySeed, trimmedQuery]);

  const readyTotal = useMemo(
    () => baseMatches.filter((item) => item.status === 'ready').length,
    [baseMatches],
  );

  // 计数与列表使用同一组筛选条件，保证数字与点开后的结果一致
  const scoped = useMemo(
    () => filterByConditions(baseMatches, { time: timeFilter, difficulty, cuisine, query: trimmedQuery, tag }),
    [baseMatches, timeFilter, difficulty, cuisine, trimmedQuery, tag],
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

  // 任一筛选条件或数据源变化后，列表必须回到第一页
  useEffect(() => {
    setVisibleCount(RECIPE_PAGE_SIZE);
  }, [status, timeFilter, difficulty, cuisine, tag, trimmedQuery, selected, discoverySeed, isDiscover]);

  // 仅筛选条件变化时回到顶部；从详情返回（selected 变化）保持原滚动位置
  useEffect(() => {
    const key = [status, timeFilter, difficulty, cuisine, tag, trimmedQuery, discoverySeed, isDiscover].join(
      '|',
    );
    if (!filterMountedRef.current) {
      filterMountedRef.current = true;
      filterKeyRef.current = key;
      return;
    }
    if (filterKeyRef.current === key) return;
    filterKeyRef.current = key;
    Taro.pageScrollTo({ scrollTop: 0, duration: 200 }).catch(() => undefined);
  }, [status, timeFilter, difficulty, cuisine, tag, trimmedQuery, discoverySeed, isDiscover]);

  useReachBottom(() => {
    if (visibleCount < filtered.length) {
      setVisibleCount(nextVisibleCount(visibleCount, filtered.length));
    }
  });

  const hasFilter =
    (!isDiscover && status !== 'all') ||
    timeFilter !== 'all' ||
    difficulty !== 'all' ||
    cuisine !== 'all' ||
    tag !== 'all' ||
    Boolean(trimmedQuery);

  const resetFilters = () => {
    setStatus('all');
    setTimeFilter('all');
    setDifficulty('all');
    setCuisine('all');
    setTag('all');
    setQuery('');
    setSearchOpen(false);
  };

  const clearSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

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
    if (!allowTap('result-go-shopping')) return;
    Taro.navigateTo({ url: '/pages/shopping/index' }).catch(() => {
      releaseTap('result-go-shopping');
      Taro.showToast({ title: '打开清单失败，请重试', icon: 'none' });
    });
  };

  const activeIndex = statusTabs.findIndex((tab) => tab.key === status);

  return (
    <View style={themeVars} className='page-shell result-page'>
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
            : `已选 ${selected.length} 种食材 · 匹配到 ${baseMatches.length} 道菜 · ${readyTotal} 道可以直接做`}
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
                onClick={() => setStatus(tab.key)}
              >
                <Text className='segmented__label'>{tab.label}</Text>
                <Text className='segmented__count'>{counts[tab.key]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View className='filter-row'>
          <ScrollView scrollX className='filter-scroll' showScrollbar={false}>
            <View className='filter-list'>
              <Text className='filter-group'>耗时</Text>
              {timeFilterMeta.map((item) => (
                <View
                  key={`time-${item.key}`}
                  className={`filter-option ${timeFilter === item.key ? 'filter-option--active' : ''}`}
                  hoverClass={timeFilter === item.key ? 'press-chip-active' : 'press-chip'}
                  onClick={() => setTimeFilter(item.key)}
                >
                  <Text>{item.label}</Text>
                </View>
              ))}
              <View className='filter-gap' />
              <Text className='filter-group'>难度</Text>
              {difficultyOptions.map((item) => (
                <View
                  key={`difficulty-${item.key}`}
                  className={`filter-option ${difficulty === item.key ? 'filter-option--active' : ''}`}
                  hoverClass={difficulty === item.key ? 'press-chip-active' : 'press-chip'}
                  onClick={() => setDifficulty(item.key)}
                >
                  <Text>{item.label}</Text>
                </View>
              ))}
              <View className='filter-gap' />
              <Text className='filter-group'>菜系</Text>
              <View
                className={`filter-option ${cuisine === 'all' ? 'filter-option--active' : ''}`}
                hoverClass={cuisine === 'all' ? 'press-chip-active' : 'press-chip'}
                onClick={() => setCuisine('all')}
              >
                <Text>全部</Text>
              </View>
              {cuisineOptions.map((item) => (
                <View
                  key={`cuisine-${item}`}
                  className={`filter-option ${cuisine === item ? 'filter-option--active' : ''}`}
                  hoverClass={cuisine === item ? 'press-chip-active' : 'press-chip'}
                  onClick={() => setCuisine(item)}
                >
                  <Text>{item}</Text>
                </View>
              ))}
              <View className='filter-gap' />
              <Text className='filter-group'>口味</Text>
              <View
                className={`filter-option ${tag === 'all' ? 'filter-option--active' : ''}`}
                hoverClass={tag === 'all' ? 'press-chip-active' : 'press-chip'}
                onClick={() => setTag('all')}
              >
                <Text>全部</Text>
              </View>
              {tasteTagOptions.map((item) => (
                <View
                  key={`tag-${item}`}
                  className={`filter-option ${tag === item ? 'filter-option--active' : ''}`}
                  hoverClass={tag === item ? 'press-chip-active' : 'press-chip'}
                  onClick={() => setTag(item)}
                >
                  <Text>{item}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          {hasFilter ? (
            <View className='filter-reset' hoverClass='press-text' onClick={resetFilters}>
              <Text>重置</Text>
            </View>
          ) : null}
        </View>
      </View>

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

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热；部分配图由 AI 生成</View>
    </View>
  );
}

export default withErrorBoundary(Result);
