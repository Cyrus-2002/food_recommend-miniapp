import { useState } from 'react';
import { View, Text, Image } from '@tarojs/components';
import { RecipeMatch, statusMeta, difficultyLabel, formatMissing } from '../../utils/recommend';
import { dishImageMap } from '../../utils/images';
import './index.scss';

interface DishCardProps {
  match: RecipeMatch;
  onTap: () => void;
}

type ImageState = 'loading' | 'loaded' | 'error';

export default function DishCard({ match, onTap }: DishCardProps) {
  const { recipe, coverage, missing, status } = match;
  const meta = statusMeta[status];
  const missingText = missing.length > 0 ? `还差：${formatMissing(missing)}` : '所需食材已齐全';
  const [imageState, setImageState] = useState<ImageState>('loading');

  return (
    <View className={`dish-card dish-card--${meta.tone}`} hoverClass='press-card' onClick={onTap}>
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
              src={dishImageMap[recipe.image]}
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
          <Text className={`dish-card__badge badge--${meta.tone}`}>{meta.label}</Text>
        </View>
        <View className='dish-card__meta'>
          <Text className='dish-card__meta-item'>{recipe.cuisine}</Text>
          <Text className='dish-card__dot'>·</Text>
          <Text className='dish-card__meta-item'>{difficultyLabel[recipe.difficulty]}</Text>
          <Text className='dish-card__dot'>·</Text>
          <Text className='dish-card__meta-item'>{recipe.totalMinutes} 分钟</Text>
        </View>
        <View className='dish-card__coverage'>
          <View className='dish-card__track'>
            <View className='dish-card__fill' style={{ width: `${coverage}%` }} />
          </View>
          <Text className='dish-card__percent'>{coverage}%</Text>
        </View>
        <Text className='dish-card__missing'>{missingText}</Text>
      </View>
      <View className='dish-card__arrow' />
    </View>
  );
}
