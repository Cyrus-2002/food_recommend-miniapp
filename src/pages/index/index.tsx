import { useMemo, useRef, useState } from 'react';
import { View, Text, Input, ScrollView, Picker } from '@tarojs/components';
import Taro, { useDidShow, usePageScroll, useShareAppMessage, useShareTimeline } from '@tarojs/taro';
import { ingredients, ingredientMap, categoryMeta } from '../../data/ingredients';
import type { IngredientCategory } from '../../data/types';
import {
  readFridge,
  readSelected,
  sameIdList,
  saveSelected,
  updateFridgeItem,
  type FridgeItem,
} from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import { searchIngredients, suggestIngredients } from '../../utils/search';
import { recommend } from '../../utils/recommend';
import {
  formatFridgeDate,
  getExpiringFridgeItems,
  getExpiryText,
  getFridgeStatus,
  isValidFridgeDates,
  startOfDay,
} from '../../utils/fridge';
import { buildIndexShareTitle } from '../../utils/share';
import { dishImageMap } from '../../utils/images';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import './index.scss';

// 大标题收缩阈值（px）
const COLLAPSE_THRESHOLD = 80;

function toDateInput(timestamp: number): string {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function fromDateInput(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
}

function Index() {
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [fridge, setFridge] = useState<FridgeItem[]>(readFridge);
  const [keyword, setKeyword] = useState('');
  const [activeCategory, setActiveCategory] = useState<IngredientCategory>('vegetable');
  const [collapsed, setCollapsed] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [editingFridgeId, setEditingFridgeId] = useState<string | null>(null);
  const [draftDates, setDraftDates] = useState<{ addedAt: number; expiresAt?: number }>({
    addedAt: startOfDay(Date.now()),
  });
  const { toast, show } = useLightToast();
  // 以 ref 作为连点时的最新值，避免同一渲染批次内重复使用旧 selected
  const selectedRef = useRef(selected);

  useDidShow(() => {
    // 同步悬浮玻璃 Dock 选中态
    Taro.eventCenter.trigger('tabbar:select', 0);
    const nextFridge = readFridge();
    setFridge(nextFridge);
    const next = nextFridge.map((item) => item.ingredientId);
    if (sameIdList(selectedRef.current, next)) return;
    selectedRef.current = next;
    setSelected(next);
  });

  // iOS Large Title 收缩：仅状态切换，样式只动 transform/opacity
  usePageScroll(({ scrollTop }) => {
    const next = scrollTop > COLLAPSE_THRESHOLD;
    setCollapsed((prev) => (prev === next ? prev : next));
  });

  const shareMatch = useMemo(() => (selected.length > 0 ? recommend(selected)[0] : undefined), [selected]);

  useShareAppMessage(() => ({
    title: buildIndexShareTitle(selected),
    path: '/pages/index/index',
    imageUrl: shareMatch ? dishImageMap[shareMatch.recipe.image] : undefined,
  }));

  useShareTimeline(() => ({
    title: buildIndexShareTitle(selected),
    query: '',
    imageUrl: shareMatch ? dishImageMap[shareMatch.recipe.image] : undefined,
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
    setFridge(readFridge());
  };

  const vibrateLight = () => {
    // H5 降级：仅小程序端触觉反馈
    if (process.env.TARO_ENV !== 'weapp') return;
    try {
      Taro.vibrateShort({ type: 'light' });
    } catch {
      // 部分环境不支持，忽略
    }
  };

  const toggleIngredient = (ingredientId: string) => {
    const base = selectedRef.current;
    const next = base.includes(ingredientId)
      ? base.filter((id) => id !== ingredientId)
      : [...base, ingredientId];
    updateSelected(next);
    vibrateLight();
  };

  const clearAll = () => {
    updateSelected([]);
  };

  const goResult = () => {
    if (selectedRef.current.length === 0) return;
    if (!allowTap('index-go-result')) return;
    Taro.navigateTo({ url: '/pages/result/index' }).catch(() => {
      releaseTap('index-go-result');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const goDishSearch = () => {
    if (!allowTap('index-go-dish-search')) return;
    Taro.navigateTo({ url: '/pages/result/index?mode=discover&focus=dish' }).catch(() => {
      releaseTap('index-go-dish-search');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const expiringItems = useMemo(() => getExpiringFridgeItems(fridge), [fridge]);
  const expiredItems = useMemo(
    () => fridge.filter((item) => getFridgeStatus(item) === 'expired'),
    [fridge],
  );
  const reminderItem = expiringItems[0];
  const reminderRecipe = useMemo(
    () => (reminderItem ? recommend([reminderItem.ingredientId])[0]?.recipe : undefined),
    [reminderItem],
  );
  const editingItem = fridge.find((item) => item.ingredientId === editingFridgeId);

  const openDateEditor = (item: FridgeItem) => {
    setEditingFridgeId(item.ingredientId);
    setDraftDates({ addedAt: item.addedAt, expiresAt: item.expiresAt });
  };

  const saveDates = () => {
    if (!editingFridgeId) return;
    if (!isValidFridgeDates(draftDates.addedAt, draftDates.expiresAt)) {
      Taro.showToast({ title: '到期日不能早于购入日', icon: 'none' });
      return;
    }
    updateFridgeItem(editingFridgeId, {
      addedAt: startOfDay(draftDates.addedAt),
      expiresAt: draftDates.expiresAt ? startOfDay(draftDates.expiresAt) : undefined,
    });
    setFridge(readFridge());
    setEditingFridgeId(null);
    show('食材日期已保存');
  };

  const goExpiringResult = () => {
    const ids = expiringItems.map((item) => item.ingredientId).join(',');
    if (!ids || !allowTap('index-go-expiring')) return;
    Taro.navigateTo({ url: `/pages/result/index?priority=${ids}` }).catch(() => {
      releaseTap('index-go-expiring');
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
    <View className='page-shell index-page'>
      {/* 毛玻璃吸顶栏：大标题收缩后出现 */}
      <View className={`nav-glass ${collapsed ? 'nav-glass--show' : ''}`}>
        <Text className='nav-glass__title'>这菜能做吗</Text>
        <Text className='nav-glass__count'>已选 {selected.length} 种</Text>
      </View>

      <View className='hero'>
        <Text className={`hero__title ${collapsed ? 'hero__title--collapsed' : ''}`}>
          这菜能做吗
        </Text>
        <Text className='hero__subtitle'>勾选日常食材，立刻告诉你今天能做什么菜</Text>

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

      {reminderItem ? (
        <View className='expiry-banner' hoverClass='press-card' onClick={goExpiringResult}>
          <View className='expiry-banner__main'>
            <Text className='expiry-banner__title'>
              {ingredientMap[reminderItem.ingredientId]?.name}
              {expiringItems.length > 1 ? ` 等 ${expiringItems.length} 样` : ''}
              {getExpiryText(reminderItem)}
            </Text>
            <Text className='expiry-banner__desc'>
              {reminderRecipe ? `优先做${reminderRecipe.name}` : '优先消耗这些食材'}
            </Text>
          </View>
          <Text className='expiry-banner__arrow'>›</Text>
        </View>
      ) : expiredItems.length > 0 ? (
        <View className='expiry-banner expiry-banner--expired'>
          <Text className='expiry-banner__title'>
            {ingredientMap[expiredItems[0].ingredientId]?.name}
            {expiredItems.length > 1 ? ` 等 ${expiredItems.length} 样` : ''}已过期，建议先移除
          </Text>
        </View>
      ) : null}

      {selected.length > 0 ? (
        <View className='selected-bar'>
          <View className='selected-bar__head'>
            <Text className='selected-bar__title'>我的冰箱 · {selected.length} 种</Text>
            <View className='selected-bar__clear' hoverClass='press-text' onClick={clearAll}>
              <Text>一键清空</Text>
            </View>
          </View>
          <ScrollView scrollX className='selected-bar__scroll' showScrollbar={false}>
            <View className='selected-bar__list'>
              {fridge.map((item) => {
                const status = getFridgeStatus(item);
                return (
                  <View key={item.ingredientId} className={`selected-chip selected-chip--${status}`}>
                    <View
                      className='selected-chip__edit'
                      hoverClass='press-text'
                      onClick={() => openDateEditor(item)}
                    >
                      <Text className='selected-chip__name'>
                        {ingredientMap[item.ingredientId]?.name ?? item.ingredientId}
                      </Text>
                      {item.expiresAt ? (
                        <Text className='selected-chip__date'>{getExpiryText(item)}</Text>
                      ) : (
                        <Text className='selected-chip__date'>添加日期</Text>
                      )}
                    </View>
                    <View
                      className='selected-chip__x'
                      hoverClass='press-text'
                      onClick={() => toggleIngredient(item.ingredientId)}
                    >
                      <Text>×</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : (
        <View className='selected-empty'>
          <Text>冰箱还是空的，从下面勾几样吧</Text>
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
          {/* iOS Segmented Control：灰胶囊容器内滑动白色滑块（等宽 140rpx/项） */}
          <ScrollView scrollX className='cat-scroll' showScrollbar={false}>
            <View className='cat-list'>
              <View
                className='cat-thumb'
                style={{ transform: `translateX(${categoryMeta.findIndex((m) => m.key === activeCategory) * 100}%)` }}
              />
              {categoryMeta.map((meta) => (
                <View
                  key={meta.key}
                  className={`cat-tab ${activeCategory === meta.key ? 'cat-tab--active' : ''}`}
                  hoverClass='press-text'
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

      <View className='disclaimer'>
        菜谱仅供参考，请确保食材新鲜并彻底加热
      </View>

      {editingItem ? (
        <View className='fridge-editor'>
          <View className='fridge-editor__mask' onClick={() => setEditingFridgeId(null)} />
          <View className='fridge-editor__panel'>
            <View className='fridge-editor__head'>
              <Text>{ingredientMap[editingItem.ingredientId]?.name}的日期</Text>
              <View className='fridge-editor__cancel' hoverClass='press-text' onClick={() => setEditingFridgeId(null)}>
                <Text>取消</Text>
              </View>
            </View>
            <Picker
              mode='date'
              value={toDateInput(draftDates.addedAt)}
              onChange={(event) =>
                setDraftDates((previous) => ({
                  ...previous,
                  addedAt: fromDateInput(String(event.detail.value)),
                }))
              }
            >
              <View className='fridge-editor__field'>
                <Text>购入日期</Text>
                <Text className='fridge-editor__value'>{formatFridgeDate(draftDates.addedAt)}</Text>
              </View>
            </Picker>
            <Picker
              mode='date'
              value={toDateInput(draftDates.expiresAt ?? draftDates.addedAt)}
              onChange={(event) =>
                setDraftDates((previous) => ({
                  ...previous,
                  expiresAt: fromDateInput(String(event.detail.value)),
                }))
              }
            >
              <View className='fridge-editor__field'>
                <Text>到期日期（可选）</Text>
                <Text className='fridge-editor__value'>
                  {draftDates.expiresAt ? formatFridgeDate(draftDates.expiresAt) : '点击选择'}
                </Text>
              </View>
            </Picker>
            <View
              className='fridge-editor__clear'
              hoverClass='press-text'
              onClick={() => setDraftDates((previous) => ({ ...previous, expiresAt: undefined }))}
            >
              <Text>清除到期日</Text>
            </View>
            <View className='fridge-editor__save' hoverClass='press-button' onClick={saveDates}>
              <Text>保存</Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* Liquid Glass 悬浮 CTA：已选 0 时按钮降饱和禁点 */}
      <View className='cta-bar'>
        <View className='cta-bar__inner'>
          <View className='cta-bar__summary'>
            <Text className='cta-bar__count'>{selected.length}</Text>
            <Text className='cta-bar__unit'>种食材已选</Text>
          </View>
          <View
            className={`cta-button ${selected.length === 0 ? 'cta-button--disabled' : ''}`}
            hoverClass={selected.length === 0 ? '' : 'press-button'}
            onClick={goResult}
          >
            <Text>看看能做什么</Text>
          </View>
        </View>
      </View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Index);
