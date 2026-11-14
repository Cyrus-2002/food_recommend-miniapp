import { useMemo, useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { recipeMap } from '../../data/recipes';
import type { Recipe } from '../../data/types';
import { matchRecipe } from '../../utils/recommend';
import { readFavorites, readSelected, sameIdList, toggleFavorite } from '../../utils/storage';
import { allowTap, releaseTap } from '../../utils/tap';
import DishCard from '../../components/DishCard';
import EmptyState from '../../components/EmptyState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import './index.scss';

function Mine() {
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [selected, setSelected] = useState<string[]>(readSelected);

  useDidShow(() => {
    const nextFavorites = readFavorites();
    const nextSelected = readSelected();
    setFavorites((prev) => (sameIdList(prev, nextFavorites) ? prev : nextFavorites));
    setSelected((prev) => (sameIdList(prev, nextSelected) ? prev : nextSelected));
  });

  const matches = useMemo(
    () =>
      favorites
        .map((id) => recipeMap[id])
        .filter((recipe): recipe is Recipe => Boolean(recipe))
        .map((recipe) => matchRecipe(recipe, selected)),
    [favorites, selected],
  );

  const goDetail = (recipeId: string) => {
    if (!allowTap('mine-go-detail')) return;
    Taro.navigateTo({ url: `/pages/detail/index?id=${recipeId}` }).catch(() => {
      releaseTap('mine-go-detail');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const removeFavorite = (recipeId: string) => {
    if (!allowTap('mine-remove-favorite', 400)) return;
    toggleFavorite(recipeId);
    setFavorites(readFavorites());
  };

  return (
    <View className='page-shell mine-page'>
      <View className='mine-hero'>
        <Text className='mine-hero__title'>我的收藏</Text>
        <Text className='mine-hero__summary'>
          已收藏 {matches.length} 道菜 · 当前已选 {selected.length} 种食材
        </Text>
        <View
          className='mine-hero__action'
          hoverClass='press-chip'
          onClick={() => Taro.switchTab({ url: '/pages/index/index' })}
        >
          <Text>{selected.length > 0 ? '调整食材' : '去选食材'}</Text>
        </View>
      </View>

      {matches.length === 0 ? (
        <EmptyState
          title='还没有收藏菜谱'
          description='看到喜欢的菜，在详情页点一下收藏就会出现在这里'
          actionText='去选食材'
          onAction={() => Taro.switchTab({ url: '/pages/index/index' })}
        />
      ) : (
        <View className='fav-list'>
          {matches.map((match) => (
            <View className='fav-item' key={match.recipe.id}>
              <DishCard match={match} onTap={() => goDetail(match.recipe.id)} />
              <View
                className='fav-item__remove'
                hoverClass='press-text'
                onClick={() => removeFavorite(match.recipe.id)}
              >
                <Text>取消收藏</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热</View>
    </View>
  );
}

export default withErrorBoundary(Mine);
