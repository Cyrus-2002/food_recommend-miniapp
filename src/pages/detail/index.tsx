import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Image, Button } from '@tarojs/components';
import Taro, { useRouter, useDidShow, usePageScroll, useShareAppMessage, useShareTimeline } from '@tarojs/taro';
import { recipeMap } from '../../data/recipes';
import { ingredientMap } from '../../data/ingredients';
import { analyzeRecipe, statusMeta, difficultyLabel } from '../../utils/recommend';
import type { IngredientGroups } from '../../utils/recommend';
import { readVisibleFridgeList, sameIdList, isFavorite, toggleFavorite } from '../../utils/storage';
import { useRemoteApplied } from '../../utils/syncState';
import { ensureLogin, isLoggedIn } from '../../utils/auth';
import { allowTap, releaseTap } from '../../utils/tap';
import { hapticMedium } from '../../utils/haptics';
import { goBackSafely } from '../../utils/navigation';
import { buildMissingListText } from '../../utils/clipboard';
import { buildRecipeShareTitle } from '../../utils/share';
import { createRecipeShareImage } from '../../utils/shareImage';
import { dishImageFor } from '../../utils/images';
import { addIngredientToShopping, addMissingToShopping } from '../../utils/shopping';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import type { RecipeIngredient } from '../../data/types';
import { useThemeVars } from '../../utils/theme';
import './index.scss';

// 头图视差：0.5 倍速位移，cap 防止跑飞
const HERO_SHIFT_CAP = 150;

function IngredientGroupView({
  title,
  items,
  tone,
  emptyText,
  actionText,
  onAction,
  onAdd,
}: {
  title: string;
  items: RecipeIngredient[];
  tone: 'owned' | 'missing' | 'pantry' | 'optional';
  emptyText?: string;
  actionText?: string;
  onAction?: () => void;
  onAdd?: (item: RecipeIngredient) => void;
}) {
  if (items.length === 0 && !emptyText) return null;
  return (
    <View className='ing-group'>
      <View className='ing-group__head'>
        <Text className='ing-group__title'>{title}</Text>
        <Text className='ing-group__count'>{items.length} 样</Text>
        {actionText && onAction ? (
          <View className='ing-group__action' hoverClass='press-text' onClick={onAction}>
            <Text>{actionText}</Text>
          </View>
        ) : null}
      </View>
      {items.length > 0 ? (
        <View className='ing-group__list'>
          {items.map((item) => {
            const ingredient = ingredientMap[item.ingredientId];
            return (
              <View className='ing-row' key={item.ingredientId}>
                <View className='ing-row__main'>
                  <Text className='ing-row__name'>{ingredient?.name ?? item.ingredientId}</Text>
                  <Text className='ing-row__type'>
                    {item.isMain ? '主料' : '辅料'}
                    {item.optional ? ' · 可选' : ''}
                  </Text>
                </View>
                <Text className='ing-row__amount'>{item.amount}</Text>
                {tone === 'missing' && onAdd ? (
                  <View className='ing-row__add' hoverClass='press-icon' onClick={() => onAdd(item)}>
                    <View className='ing-row__add-circle'>
                      <View className='ing-row__add-icon' />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <Text className='ing-group__empty'>{emptyText}</Text>
      )}
    </View>
  );
}

function groupsToRender(groups: IngredientGroups) {
  return [
    { key: 'owned', title: '你已有', items: groups.owned, tone: 'owned' as const },
    { key: 'missing', title: '还需购买', items: groups.missing, tone: 'missing' as const },
    { key: 'pantry', title: '家中常备', items: groups.pantry, tone: 'pantry' as const },
    { key: 'optional', title: '可选辅料', items: groups.optional, tone: 'optional' as const },
  ];
}

function Detail() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const recipeId = router.params.id ?? '';
  // 收藏等入口带 simple=1：只展示菜谱本身，不透露食材差距
  const simpleMode = router.params.simple === '1';
  const recipe = recipeMap[recipeId];
  const [fridgeList, setFridgeList] = useState<string[]>(readVisibleFridgeList);
  const [favorited, setFavorited] = useState<boolean>(() =>
    recipeId ? isFavorite(recipeId) : false,
  );
  const [heroState, setHeroState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [heroShift, setHeroShift] = useState(0);
  const heroShiftRef = useRef(0);
  const [shareImage, setShareImage] = useState<string | undefined>(undefined);
  const { toast, show } = useLightToast();

  const refreshFromStorage = () => {
    const nextFridge = readVisibleFridgeList();
    setFridgeList((prev) => (sameIdList(prev, nextFridge) ? prev : nextFridge));
    setFavorited(recipeId ? isFavorite(recipeId) : false);
  };

  useDidShow(refreshFromStorage);
  useRemoteApplied(refreshFromStorage);

  // 头图视差：仅 transform；2px 内不更新状态，减少长页面滚动重渲染
  usePageScroll(({ scrollTop }) => {
    const next = Math.min(scrollTop * 0.5, HERO_SHIFT_CAP);
    if (Math.abs(next - heroShiftRef.current) < 2) return;
    heroShiftRef.current = next;
    setHeroShift(next);
  });

  useEffect(() => {
    if (recipe) {
      Taro.setNavigationBarTitle({ title: recipe.name }).catch(() => {
        // H5 下部分环境不支持动态标题，忽略即可
      });
    }
  }, [recipe]);

  useEffect(() => {
    setHeroState('loading');
    heroShiftRef.current = 0;
    setHeroShift(0);
  }, [recipeId]);

  // 只有冰箱里的食材算「已有」；「今天想吃什么」只影响推荐范围，不算已备
  const analysis = useMemo(
    () => (recipe ? analyzeRecipe(recipe, fridgeList) : null),
    [recipe, fridgeList],
  );
  const match = analysis?.match ?? null;
  const groups = analysis?.groups ?? null;

  useEffect(() => {
    let active = true;
    // 精简模式不生成含匹配信息的分享图，回落到菜品图，避免泄露食材差距
    if (!recipe || !match || simpleMode) return undefined;
    setShareImage(undefined);
    createRecipeShareImage({
      recipeName: recipe.name,
      matchedMain: match.matchedMain,
      mainCount: match.mainCount,
      missingCount: match.missing.length,
    }).then((path) => {
      if (active && path) setShareImage(path);
    });
    return () => {
      active = false;
    };
  }, [recipe, match, simpleMode]);

  useShareAppMessage(() => {
    if (!recipe || !match) {
      return { title: '做菜啦', path: '/pages/index/index' };
    }
    return {
      title: simpleMode ? `${recipe.name} · 做菜啦` : buildRecipeShareTitle(recipe.name, match.status, match.missing.length),
      path: `/pages/detail/index?id=${recipe.id}`,
      imageUrl: shareImage ?? dishImageFor(recipe),
    };
  });

  useShareTimeline(() => {
    if (!recipe || !match) {
      return { title: '做菜啦', query: '' };
    }
    return {
      title: simpleMode ? `${recipe.name} · 做菜啦` : buildRecipeShareTitle(recipe.name, match.status, match.missing.length),
      query: `id=${recipe.id}`,
      imageUrl: shareImage ?? dishImageFor(recipe),
    };
  });

  if (!recipe || !match || !groups) {
    return (
      <View style={themeVars} className='page-shell detail-page'>
        <EmptyState
          title='没有找到这道菜'
          description='菜谱可能已经下架，回到首页重新挑一挑'
          actionText='返回首页'
          onAction={() => Taro.switchTab({ url: '/pages/index/index' })}
        />
      </View>
    );
  }

  const meta = statusMeta[match.status];
  const tips = [
    { key: 'heat', label: '火候控制', text: recipe.tips.heat },
    { key: 'substitute', label: '替代食材', text: recipe.tips.substitute },
    { key: 'failure', label: '常见失败原因', text: recipe.tips.failure },
  ].filter((item) => Boolean(item.text));

  const onToggleFavorite = () => {
    // 连点会把收藏状态连续反转，400ms 内只接受一次
    if (!allowTap('detail-toggle-favorite', 400)) return;
    // 收藏属账号功能：未登录一律引导登录（含历史本地收藏的取消）
    if (!isLoggedIn()) {
      Taro.showModal({
        title: '需要登录',
        content: '登录后才能收藏菜谱，是否去登录？',
        confirmText: '去登录',
        cancelText: '取消',
      })
        .then((result) => {
          if (!result.confirm) return;
          Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
        })
        .catch(() => undefined);
      return;
    }
    const next = toggleFavorite(recipe.id);
    setFavorited(next);
    if (next) hapticMedium();
    show(next ? '已加入收藏' : '已取消收藏');
  };

  const onCopyMissing = () => {
    if (match.missing.length === 0) return;
    if (!allowTap('detail-copy-missing', 400)) return;
    Taro.setClipboardData({ data: buildMissingListText(match.missing) })
      .then(() => {
        show(`已复制 ${match.missing.length} 样食材`);
      })
      .catch(() => {
        releaseTap('detail-copy-missing');
        Taro.showToast({ title: '复制失败，请手动记录', icon: 'none' });
      });
  };

  const goBack = () => {
    if (!allowTap('detail-go-back')) return;
    goBackSafely().catch(() => {
      releaseTap('detail-go-back');
      Taro.showToast({ title: '返回失败，请重试', icon: 'none' });
    });
  };

  const startCooking = () => {
    if (!allowTap('detail-start-cooking')) return;
    Taro.navigateTo({ url: `/pages/cooking/index?id=${recipe.id}` }).catch(() => {
      releaseTap('detail-start-cooking');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const addAllMissing = () => {
    if (match.missing.length === 0) {
      show('食材已齐全，无需补菜');
      return;
    }
    if (!ensureLogin()) return;
    if (!allowTap('detail-add-shopping')) return;
    addMissingToShopping(recipe.id, fridgeList);
    Taro.navigateTo({ url: '/pages/shopping/index' }).catch(() => {
      releaseTap('detail-add-shopping');
      Taro.showToast({ title: '打开清单失败，请重试', icon: 'none' });
    });
  };

  const addOneMissing = (item: RecipeIngredient) => {
    if (!ensureLogin()) return;
    addIngredientToShopping(item, recipe.id);
    const name = ingredientMap[item.ingredientId]?.name ?? item.ingredientId;
    show(`已加入 ${name}`);
  };

  return (
    <View style={themeVars} className='page-shell detail-page'>
      <View className={`detail-hero-wrap detail-hero-wrap--${heroState}`}>
        <View
          className='detail-hero-shift'
          style={{ transform: `translateY(${heroShift}px)` }}
        >
          {heroState === 'error' ? (
            <View className='detail-hero-fallback'>
              <Text className='detail-hero-fallback__char'>{recipe.name.slice(0, 1)}</Text>
              <Text className='detail-hero-fallback__name'>{recipe.name}</Text>
            </View>
          ) : (
            <>
              <View className='detail-hero-skeleton' />
              <Image
                className='detail-hero'
                src={dishImageFor(recipe)}
                mode='aspectFill'
                onLoad={() => setHeroState('loaded')}
                onError={() => setHeroState('error')}
              />
            </>
          )}
        </View>
        <View className='detail-nav'>
          <View className='glass-circle' hoverClass='press-icon' onClick={goBack}>
            <View className='back-arrow' />
          </View>
          <View className='detail-nav__right'>
            <Button className='glass-circle detail-share' openType='share'>
              <View className='detail-share__icon' />
            </Button>
            <View
              className={`glass-circle detail-fav ${favorited ? 'detail-fav--active' : ''}`}
              hoverClass='press-icon'
              onClick={onToggleFavorite}
            >
              <View className='detail-fav__icon' />
            </View>
          </View>
        </View>
      </View>
      <View className='detail-head'>
        <View className='detail-head__top'>
          <Text className='detail-head__name'>{recipe.name}</Text>
          {simpleMode ? null : (
            <Text className={`detail-head__badge badge--${meta.tone}`}>{meta.label}</Text>
          )}
        </View>
        <View className='detail-head__meta'>
          <Text>{recipe.cuisine}</Text>
          <Text className='detail-head__sep'>·</Text>
          <Text>{difficultyLabel[recipe.difficulty]}</Text>
          <Text className='detail-head__sep'>·</Text>
          <Text>约 {recipe.totalMinutes} 分钟（含备菜）</Text>
          <Text className='detail-head__sep'>·</Text>
          <Text>{recipe.steps.length} 个步骤</Text>
        </View>
        {simpleMode ? null : (
          <View className={`match-card match-card--${meta.tone}`}>
            <View className='match-card__row'>
              <Text className='match-card__label'>主料覆盖</Text>
              <Text className='match-card__value'>
                {match.matchedMain}/{match.mainCount} 样 · {match.coverage}%
              </Text>
            </View>
            <View className='match-card__track'>
              <View className='match-card__fill' style={{ width: `${match.coverage}%` }} />
            </View>
            <Text className='match-card__desc'>
              {match.missing.length === 0
                ? '所需食材已齐全，可以直接开做'
                : `还差 ${match.missing.length} 样：${match.missing
                    .map((item) => ingredientMap[item.ingredientId]?.name ?? item.ingredientId)
                    .join('、')}`}
            </Text>
          </View>
        )}
      </View>

      <View className='detail-section'>
        <View className='detail-section__head'>
          <Text className='detail-section__title'>食材清单</Text>
          <Text className='detail-section__extra'>{recipe.ingredients.length} 样</Text>
        </View>
        <View className='detail-card'>
          {simpleMode ? (
            <View className='ing-group'>
              <View className='ing-group__list'>
                {recipe.ingredients.map((item) => {
                  const ingredient = ingredientMap[item.ingredientId];
                  return (
                    <View className='ing-row' key={item.ingredientId}>
                      <View className='ing-row__main'>
                        <Text className='ing-row__name'>
                          {ingredient?.name ?? item.ingredientId}
                        </Text>
                        <Text className='ing-row__type'>
                          {item.isMain ? '主料' : '辅料'}
                          {item.optional ? ' · 可选' : ''}
                        </Text>
                      </View>
                      <Text className='ing-row__amount'>{item.amount}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : (
            <>
              {match.missing.length === 0 ? (
                <View className='ready-hint'>
                  <Text>食材齐全，开火吧</Text>
                </View>
              ) : null}
              {groupsToRender(groups).map((group) => (
                <IngredientGroupView
                  key={group.key}
                  title={group.title}
                  items={group.items}
                  tone={group.tone}
                  actionText={
                    group.key === 'missing' && match.missing.length > 0 ? '复制清单' : undefined
                  }
                  onAction={group.key === 'missing' ? onCopyMissing : undefined}
                  onAdd={group.key === 'missing' ? addOneMissing : undefined}
                />
              ))}
            </>
          )}
        </View>
      </View>

      <View className='detail-section'>
        <View className='detail-section__head'>
          <Text className='detail-section__title'>做法步骤</Text>
          <Text className='detail-section__extra'>共 {recipe.steps.length} 步</Text>
        </View>
        <View className='detail-card steps-card'>
          {recipe.steps.map((step, index) => (
            <View className='step' key={`step-${recipe.id}-${index}`}>
              <View className='step__index-wrap'>
                <View className='step__index'>{index + 1}</View>
                {index < recipe.steps.length - 1 ? <View className='step__line' /> : null}
              </View>
              <View className='step__body'>
                <Text className='step__text'>{step.text}</Text>
                <View className='step__time'>
                  <View className='step__time-icon' />
                  <Text>约 {step.minutes} 分钟</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      </View>

      {tips.length > 0 ? (
        <View className='detail-section'>
          <View className='detail-section__head'>
            <Text className='detail-section__title'>关键提示</Text>
          </View>
          <View className='detail-card tips-card'>
            {tips.map((tip) => (
              <View className='tip' key={tip.key}>
                <Text className='tip__label'>{tip.label}</Text>
                <Text className='tip__text'>{tip.text}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View className='detail-tags'>
        <View className='detail-tags__list'>
          {recipe.tags.map((tag) => (
            <View className='detail-tag' key={tag}>
              <Text>{tag}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热</View>

      {/* Liquid Glass 悬浮操作栏：做饭 / 购物清单为预留交互 */}
      <View className='detail-action'>
        <View
          className='action-primary'
          hoverClass='press-button'
          onClick={startCooking}
        >
          <Text>开始做饭</Text>
        </View>
        <View
          className='action-secondary'
          hoverClass='press-chip'
          onClick={addAllMissing}
        >
          <Text>加入购物清单</Text>
        </View>
      </View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Detail);
