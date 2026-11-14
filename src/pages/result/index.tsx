import { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow, useReachBottom } from '@tarojs/taro';
import type { Cuisine } from '../../data/types';
import { cuisineOptions } from '../../data/recipes';
import DishCard from '../../components/DishCard';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import {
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
import { readSelected, sameIdList } from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import { goBackSafely } from '../../utils/navigation';
import { RECIPE_PAGE_SIZE, nextVisibleCount, paginate } from '../../utils/pagination';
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
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [status, setStatus] = useState<'all' | MatchStatus>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [difficulty, setDifficulty] = useState<'all' | 1 | 2 | 3>('all');
  const [cuisine, setCuisine] = useState<'all' | Cuisine>('all');
  const [visibleCount, setVisibleCount] = useState(RECIPE_PAGE_SIZE);

  useDidShow(() => {
    const next = readSelected();
    setSelected((prev) => (sameIdList(prev, next) ? prev : next));
  });

  const matches = useMemo(() => recommend(selected), [selected]);

  const readyTotal = useMemo(
    () => matches.filter((item) => item.status === 'ready').length,
    [matches],
  );

  // 状态 tab 的计数只受耗时 / 难度 / 菜系影响，保证数字与点开后的结果一致
  const scoped = useMemo(
    () => filterByConditions(matches, { time: timeFilter, difficulty, cuisine }),
    [matches, timeFilter, difficulty, cuisine],
  );

  const counts = useMemo(() => countByStatus(scoped), [scoped]);

  const filtered = useMemo(() => filterByStatus(scoped, status), [scoped, status]);

  const visibleMatches = useMemo(
    () => paginate(filtered, visibleCount),
    [filtered, visibleCount],
  );

  // 任一筛选条件或已选食材变化后，列表必须回到第一页
  useEffect(() => {
    setVisibleCount(RECIPE_PAGE_SIZE);
  }, [status, timeFilter, difficulty, cuisine, selected]);

  useReachBottom(() => {
    if (visibleCount < filtered.length) {
      setVisibleCount(nextVisibleCount(visibleCount, filtered.length));
    }
  });

  const hasFilter =
    status !== 'all' ||
    timeFilter !== 'all' ||
    difficulty !== 'all' ||
    cuisine !== 'all';

  const resetFilters = () => {
    setStatus('all');
    setTimeFilter('all');
    setDifficulty('all');
    setCuisine('all');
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

  if (selected.length === 0) {
    return (
      <View className='page-shell result-page'>
        <EmptyState
          title='还没有选择食材'
          description='回到首页勾选手头食材，就能看到能做的家常菜'
          actionText='去选食材'
          onAction={goBack}
        />
      </View>
    );
  }

  return (
    <View className='page-shell result-page'>
      <View className='result-hero'>
        <View className='result-hero__nav'>
          <View className='result-hero__back' hoverClass='press-text' onClick={goBack}>
            <View className='back-arrow' />
            <Text className='result-hero__back-text'>返回选食材</Text>
          </View>
        </View>
        <Text className='result-hero__title'>能做这些菜</Text>
        <Text className='result-hero__summary'>
          已选 {selected.length} 种食材 · 匹配到 {matches.length} 道菜 · {readyTotal} 道可以直接做
        </Text>
      </View>

      <View className='filter-sticky'>
        <ScrollView scrollX className='status-scroll' showScrollbar={false}>
          <View className='status-list'>
            {statusTabs.map((tab) => (
              <View
                key={tab.key}
                className={`status-tab ${status === tab.key ? 'status-tab--active' : ''}`}
                hoverClass={status === tab.key ? 'press-chip-active' : 'press-chip'}
                onClick={() => setStatus(tab.key)}
              >
                <Text>{tab.label}</Text>
                <Text className='status-tab__count'>{counts[tab.key]}</Text>
              </View>
            ))}
          </View>
        </ScrollView>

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
            </View>
          </ScrollView>
          {hasFilter ? (
            <View className='filter-reset' hoverClass='press-text' onClick={resetFilters}>
              <Text>重置</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View className='result-list'>
        {matches.length === 0 ? (
          <EmptyState
            title='暂时没有匹配的菜谱'
            description='试试再添一两样常见主料，能做的菜会更多'
            actionText='返回调整食材'
            onAction={goBack}
          />
        ) : filtered.length > 0 ? (
          <>
            {visibleMatches.map((item) => (
              <DishCard
                key={item.recipe.id}
                match={item}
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
            title='没有符合筛选条件的菜'
            description='试试放宽耗时、难度或菜系，或者回去再添一两样食材'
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
