import { useEffect, useMemo, useState } from 'react';
import { View, Text, Image } from '@tarojs/components';
import Taro, { useRouter, useDidShow, useShareAppMessage } from '@tarojs/taro';
import { recipeMap } from '../../data/recipes';
import { ingredientMap } from '../../data/ingredients';
import { analyzeRecipe, statusMeta, difficultyLabel } from '../../utils/recommend';
import type { IngredientGroups } from '../../utils/recommend';
import { readSelected, sameIdList, isFavorite, toggleFavorite } from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import { goBackSafely } from '../../utils/navigation';
import { buildMissingListText } from '../../utils/clipboard';
import { buildRecipeShareTitle } from '../../utils/share';
import { dishImageMap } from '../../utils/images';
import heartOutline from '../../assets/icons/heart-outline.png';
import heartFilled from '../../assets/icons/heart-filled.png';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import type { RecipeIngredient } from '../../data/types';
import './index.scss';

function IngredientGroupView({
  title,
  items,
  tone,
  emptyText,
  actionText,
  onAction,
}: {
  title: string;
  items: RecipeIngredient[];
  tone: 'owned' | 'missing' | 'pantry' | 'optional';
  emptyText?: string;
  actionText?: string;
  onAction?: () => void;
}) {
  if (items.length === 0 && !emptyText) return null;
  return (
    <View className='ing-group'>
      <View className='ing-group__head'>
        <View className={`ing-group__dot ing-group__dot--${tone}`} />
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
  const recipeId = router.params.id ?? '';
  const recipe = recipeMap[recipeId];
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [favorited, setFavorited] = useState<boolean>(() =>
    recipeId ? isFavorite(recipeId) : false,
  );
  const [heroState, setHeroState] = useState<'loading' | 'loaded' | 'error'>('loading');

  useDidShow(() => {
    const next = readSelected();
    setSelected((prev) => (sameIdList(prev, next) ? prev : next));
    setFavorited(recipeId ? isFavorite(recipeId) : false);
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
  }, [recipeId]);

  const analysis = useMemo(
    () => (recipe ? analyzeRecipe(recipe, selected) : null),
    [recipe, selected],
  );
  const match = analysis?.match ?? null;
  const groups = analysis?.groups ?? null;

  useShareAppMessage(() => {
    if (!recipe || !match) {
      return { title: '这菜能做吗', path: '/pages/index/index' };
    }
    return {
      title: buildRecipeShareTitle(recipe.name, match.status),
      path: `/pages/detail/index?id=${recipe.id}`,
    };
  });

  if (!recipe || !match || !groups) {
    return (
      <View className='page-shell detail-page'>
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
    const next = toggleFavorite(recipe.id);
    setFavorited(next);
    Taro.showToast({
      title: next ? '已加入收藏' : '已取消收藏',
      icon: 'none',
    });
  };

  const onCopyMissing = () => {
    if (match.missing.length === 0) return;
    if (!allowTap('detail-copy-missing', 400)) return;
    Taro.setClipboardData({ data: buildMissingListText(match.missing) })
      .then(() => {
        Taro.showToast({
          title: `已复制 ${match.missing.length} 样食材`,
          icon: 'none',
        });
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

  return (
    <View className='page-shell detail-page'>
      <View className={`detail-hero-wrap detail-hero-wrap--${heroState}`}>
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
              src={dishImageMap[recipe.image]}
              mode='aspectFill'
              onLoad={() => setHeroState('loaded')}
              onError={() => setHeroState('error')}
            />
          </>
        )}
        <View className='detail-back' hoverClass='press-icon' onClick={goBack}>
          <View className='back-arrow back-arrow--light' />
        </View>
      </View>
      <View className='detail-head'>
        <View className='detail-head__top'>
          <Text className='detail-head__name'>{recipe.name}</Text>
          <Text className={`detail-head__badge badge--${meta.tone}`}>{meta.label}</Text>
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
        <View className='match-card'>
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
      </View>

      <View className='detail-section'>
        <View className='detail-section__head'>
          <Text className='detail-section__title'>食材清单</Text>
          <Text className='detail-section__extra'>{recipe.ingredients.length} 样</Text>
        </View>
        <View className='detail-card'>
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
            />
          ))}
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
                <Text className='step__time'>约 {step.minutes} 分钟</Text>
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

      <View className='detail-action'>
        <View
          className={`favorite-button ${favorited ? 'favorite-button--active' : ''}`}
          hoverClass={favorited ? 'press-chip' : 'press-button'}
          onClick={onToggleFavorite}
        >
          <Image
            className='favorite-button__mark'
            src={favorited ? heartFilled : heartOutline}
            mode='aspectFit'
          />
          <Text>{favorited ? '已收藏' : '收藏这道菜'}</Text>
        </View>
      </View>
    </View>
  );
}

export default withErrorBoundary(Detail);
