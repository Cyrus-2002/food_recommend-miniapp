import { useState } from 'react';
import { View, Text, Image } from '@tarojs/components';
import { RecipeMatch, statusMeta, difficultyLabel, formatMissing } from '../../utils/recommend';
import { ingredientMap } from '../../data/ingredients';
import { dishImageFor } from '../../utils/images';
import './index.scss';

interface DishCardProps {
  match: RecipeMatch;
  onTap: () => void;
  /** 仅用于首屏 stagger 入场（前 6 张，40ms 间隔） */
  index?: number;
  /** 收藏列表等场景不展示状态标签、覆盖率与缺失食材 */
  showMatchInfo?: boolean;
}

type ImageState = 'loading' | 'loaded' | 'error';

const STAGGER_LIMIT = 6;
const STAGGER_STEP = 40;
// 口味胶囊配色数：主题 / 绿 / 暖黄轮换
const TAG_COLOR_COUNT = 3;

export default function DishCard({ match, onTap, index, showMatchInfo = true }: DishCardProps) {
  const { recipe, coverage, missing, status } = match;
  const meta = statusMeta[status];
  const missingText = missing.length > 0 ? `还差：${formatMissing(missing)}` : '所需食材已齐全';
  // 三种来源都标注；没有任何主料命中（发现流兜底）时不显示，避免空推荐也挂标签
  const sourceLabel =
    match.hitMain === 0
      ? ''
      : match.source === 'both'
        ? '冰箱+想吃'
        : match.source === 'fridge'
          ? '冰箱现成'
          : '今天想吃';
  const [imageState, setImageState] = useState<ImageState>('loading');
  const staggered = index !== undefined && index < STAGGER_LIMIT;

  // 精简场景的补充信息：主料摘要与口味胶囊，避免右侧内容过空
  const mainNames = recipe.ingredients
    .filter((item) => item.isMain)
    .map((item) => ingredientMap[item.ingredientId]?.name ?? item.ingredientId);
  const mainText =
    mainNames.length > 3
      ? `${mainNames.slice(0, 3).join(' · ')} 等 ${mainNames.length} 样`
      : mainNames.join(' · ');
  const plainTags = recipe.tags.filter((tag) => tag !== recipe.cuisine).slice(0, 3);

  return (
    <View
      className={`dish-card dish-card--${meta.tone} ${showMatchInfo ? '' : 'dish-card--plain'} ${staggered ? 'dish-card--enter' : ''}`}
      style={staggered ? { animationDelay: `${index * STAGGER_STEP}ms` } : undefined}
      hoverClass='press-card'
      onClick={onTap}
    >
      <View className={`dish-card__media dish-card__media--${imageState}`}>
        {imageState === 'error' ? (
          <View className='dish-card__fallback'>
            <Text className='dish-card__fallback-char'>{recipe.name.slice(0, 1)}</Text>
          </View>
        ) : (
          <>
            <View className='dish-card__skeleton' />
            <Image
              className='dish-card__image'
              lazyLoad
              src={dishImageFor(recipe)}
              mode='aspectFill'
              onLoad={() => setImageState('loaded')}
              onError={() => setImageState('error')}
            />
          </>
        )}
      </View>
      <View className='dish-card__body'>
        <View className='dish-card__head'>
          <Text className='dish-card__name'>{recipe.name}</Text>
          {match.avoided ? <Text className='dish-card__avoid'>含忌口</Text> : null}
          {showMatchInfo ? (
            <Text className={`dish-card__badge badge--${meta.tone}`}>{meta.label}</Text>
          ) : null}
        </View>
        <View className='dish-card__meta'>
          {showMatchInfo && sourceLabel ? (
            <>
              <Text className={`dish-card__source dish-card__source--${match.source}`}>{sourceLabel}</Text>
              <Text className='dish-card__dot'>·</Text>
            </>
          ) : null}
          <Text className='dish-card__meta-item'>{recipe.cuisine}</Text>
          <Text className='dish-card__dot'>·</Text>
          <Text className='dish-card__meta-item'>{difficultyLabel[recipe.difficulty]}</Text>
          <Text className='dish-card__dot'>·</Text>
          <Text className='dish-card__meta-item'>{recipe.totalMinutes} 分钟</Text>
        </View>
        {showMatchInfo ? null : (
          <>
            {mainNames.length > 0 ? (
              <View className='dish-card__materials'>
                <Text className='dish-card__materials-label'>主料</Text>
                <Text className='dish-card__materials-names'>{mainText}</Text>
              </View>
            ) : null}
            {plainTags.length > 0 ? (
              <View className='dish-card__tag-list'>
                {plainTags.map((tag, tagIndex) => (
                  <Text
                    key={tag}
                    className={`dish-card__tag dish-card__tag--${tagIndex % TAG_COLOR_COUNT}`}
                  >
                    {tag}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        )}
        {showMatchInfo ? (
          <>
            <View className='dish-card__coverage'>
              <View className='dish-card__track'>
                <View className='dish-card__fill' style={{ width: `${coverage}%` }} />
              </View>
              <Text className='dish-card__percent'>{coverage}%</Text>
            </View>
            <Text className='dish-card__missing'>{missingText}</Text>
          </>
        ) : null}
      </View>
      <View className='dish-card__arrow' />
    </View>
  );
}
