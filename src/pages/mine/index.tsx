import { useMemo, useRef, useState } from 'react';
import { View, Text, Image } from '@tarojs/components';
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro';
import { recipeMap } from '../../data/recipes';
import type { Recipe } from '../../data/types';
import { matchRecipe } from '../../utils/recommend';
import { readFavorites, readSelected, readVisibleFridgeList, sameIdList, toggleFavorite } from '../../utils/storage';
import { ensureLogin, readAuth, type AuthUser } from '../../utils/auth';
import { readLastSyncAt } from '../../utils/sync';
import { useRemoteApplied } from '../../utils/syncState';
import { allowTap, releaseTap } from '../../utils/tap';
import { hapticMedium } from '../../utils/haptics';
import DishCard from '../../components/DishCard';
import CollapsingHeader from '../../components/CollapsingHeader';
import EmptyState from '../../components/EmptyState';
import LightToast, { useLightToast } from '../../components/LightToast';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import logo from '../../assets/logo.jpg';
import './index.scss';

const SWIPE_OPEN_OFFSET = -88;
const SWIPE_THRESHOLD = -44;

// Taro 触摸事件结构（事件对象类型声明中未带 touches，运行时存在）
type TouchEventLike = { touches?: { clientX: number; clientY: number }[] };

function Mine() {
  const themeVars = useThemeVars();
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [selected, setSelected] = useState<string[]>(readSelected);
  const [fridgeList, setFridgeList] = useState<string[]>(readVisibleFridgeList);
  const [swipe, setSwipe] = useState<{ id: string; offset: number }>({ id: '', offset: 0 });
  const [auth, setAuth] = useState<AuthUser | null>(readAuth);
  const [lastSyncAt, setLastSyncAt] = useState(readLastSyncAt);
  const touchStart = useRef<{ id: string; x: number; y: number } | null>(null);
  const { toast, show } = useLightToast();

  const syncFromStorage = () => {
    const nextFavorites = readFavorites();
    const nextSelected = readSelected();
    const nextFridge = readVisibleFridgeList();
    setFavorites((prev) => (sameIdList(prev, nextFavorites) ? prev : nextFavorites));
    setSelected((prev) => (sameIdList(prev, nextSelected) ? prev : nextSelected));
    setFridgeList((prev) => (sameIdList(prev, nextFridge) ? prev : nextFridge));
    setAuth(readAuth());
    setLastSyncAt(readLastSyncAt());
  };

  useDidShow(() => {
    // 同步悬浮玻璃 Dock 选中态
    Taro.eventCenter.trigger('tabbar:select', 1);
    syncFromStorage();
  });

  // 下拉刷新：重读收藏/列表
  usePullDownRefresh(() => {
    syncFromStorage();
    Taro.stopPullDownRefresh();
  });

  useRemoteApplied(syncFromStorage);

  const sources = useMemo(() => ({ fridge: fridgeList }), [fridgeList]);
  const matches = useMemo(
    () =>
      favorites
        .map((id) => recipeMap[id])
        .filter((recipe): recipe is Recipe => Boolean(recipe))
        .map((recipe) => matchRecipe(recipe, selected, sources)),
    [favorites, selected, sources],
  );

  const goDetail = (recipeId: string) => {
    if (!allowTap('mine-go-detail')) return;
    Taro.navigateTo({ url: `/pages/detail/index?id=${recipeId}&simple=1` }).catch(() => {
      releaseTap('mine-go-detail');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const removeFavorite = (recipeId: string) => {
    if (!allowTap('mine-remove-favorite', 400)) return;
    toggleFavorite(recipeId);
    hapticMedium();
    setFavorites(readFavorites());
    setSwipe({ id: '', offset: 0 });
    show('已取消收藏');
  };

  const goIndex = () => {
    Taro.switchTab({ url: '/pages/index/index' }).catch(() => {
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const goLogin = () => {
    if (!allowTap('mine-go-login')) return;
    Taro.navigateTo({ url: '/pages/login/index' }).catch(() => {
      releaseTap('mine-go-login');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  // 功能入口统一守卫：未登录引导登录，连点只入栈一次
  // requireLogin=false 用于外观主题等本机偏好，未登录也可调整
  const goFeature = (key: string, url: string, requireLogin = true) => {
    if (requireLogin && !ensureLogin()) return;
    if (!allowTap(key)) return;
    Taro.navigateTo({ url }).catch(() => {
      releaseTap(key);
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const syncLabel = auth
    ? lastSyncAt
      ? `已登录 · 上次同步 ${new Date(lastSyncAt).getMonth() + 1}月${new Date(lastSyncAt).getDate()}日`
      : '已登录 · 尚未同步'
    : '未登录 · 登录后可跨设备同步';

  // 左滑露出「取消收藏」（纵向滚动优先；兜底按钮始终保留）
  const onTouchStart = (id: string, event: TouchEventLike) => {
    const touch = event.touches?.[0];
    if (!touch) return;
    touchStart.current = { id, x: touch.clientX, y: touch.clientY };
  };

  const onTouchMove = (id: string, event: TouchEventLike) => {
    const start = touchStart.current;
    const touch = event.touches?.[0];
    if (!start || !touch || start.id !== id) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dy) > Math.abs(dx)) return;
    const offset = Math.max(SWIPE_OPEN_OFFSET, Math.min(0, dx));
    // 4px 内不触发重渲染，降低长列表滑动时的 setState 频率
    setSwipe((prev) =>
      prev.id === id && Math.abs(prev.offset - offset) < 4 ? prev : { id, offset },
    );
  };

  const onTouchEnd = (id: string) => {
    touchStart.current = null;
    setSwipe((prev) => {
      if (prev.id !== id) return prev;
      return { id, offset: prev.offset < SWIPE_THRESHOLD ? SWIPE_OPEN_OFFSET : 0 };
    });
  };

  return (
    <View style={themeVars} className='page-shell mine-page'>
      <CollapsingHeader
        title={auth ? auth.nickname : '我的'}
        summary={`收藏 ${auth ? matches.length : 0} · 冰箱 ${auth ? fridgeList.length : 0}`}
        avatar={auth?.avatarUrl || logo}
      />
      <View className={`profile-card ${auth ? '' : 'profile-card--guest'}`}>
        <View className='profile-card__avatar'>
          {auth?.avatarUrl ? (
            <Image className='profile-card__avatar-image' src={auth.avatarUrl} mode='aspectFill' />
          ) : auth ? (
            <Text>{auth.nickname.slice(0, 1) || '这'}</Text>
          ) : (
            <Image className='profile-card__avatar-image' src={logo} mode='aspectFill' />
          )}
        </View>
        <View className='profile-card__info'>
          {auth ? <Text className='profile-card__name'>{auth.nickname}</Text> : null}
          <Text className='profile-card__login'>{syncLabel}</Text>
          <View className='profile-card__stats'>
            <View className='profile-stat'>
              <Text className='profile-stat__num'>{auth ? matches.length : 0}</Text>
              <Text className='profile-stat__label'>收藏</Text>
            </View>
            <View className='profile-stat'>
              <Text className='profile-stat__num'>{auth ? fridgeList.length : 0}</Text>
              <Text className='profile-stat__label'>我的冰箱</Text>
            </View>
          </View>
        </View>
        <View className='profile-card__action' hoverClass='press-chip' onClick={goLogin}>
          <Text>{auth ? '账号' : '微信登录'}</Text>
        </View>
      </View>

      <View className='mine-links'>
        <View
          className='mine-links__item'
          hoverClass='press-text'
          onClick={() => goFeature('mine-go-fridge', '/pages/fridge/index')}
        >
          <Text>我的冰箱</Text>
          <Text className='mine-links__arrow'>›</Text>
        </View>
        <View
          className='mine-links__item'
          hoverClass='press-text'
          onClick={() => goFeature('mine-go-community', '/pages/community/mine/index')}
        >
          <Text>我的作品</Text>
          <Text className='mine-links__arrow'>›</Text>
        </View>
        <View
          className='mine-links__item'
          hoverClass='press-text'
          onClick={() => goFeature('mine-go-shopping', '/pages/shopping/index')}
        >
          <Text>购物清单</Text>
          <Text className='mine-links__arrow'>›</Text>
        </View>
        <View
          className='mine-links__item'
          hoverClass='press-text'
          onClick={() => goFeature('mine-go-profile', '/pages/profile/index')}
        >
          <Text>口味档案</Text>
          <Text className='mine-links__arrow'>›</Text>
        </View>
        <View
          className='mine-links__item'
          hoverClass='press-text'
          onClick={() => goFeature('mine-go-appearance', '/pages/appearance/index', false)}
        >
          <Text>外观主题</Text>
          <Text className='mine-links__arrow'>›</Text>
        </View>
      </View>

      {!auth ? (
        <EmptyState
          icon='bookmark'
          title='登录后查看收藏'
          description='收藏与微信身份绑定，登录后跨设备同步'
          actionText='去登录'
          onAction={goLogin}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          icon='bookmark'
          title='还没有收藏菜谱'
          actionText='去选食材'
          onAction={goIndex}
        />
      ) : (
        <View className='fav-list'>
          {matches.map((match) => {
            const id = match.recipe.id;
            const open = swipe.id === id ? swipe.offset : 0;
            return (
              <View className='fav-item' key={id}>
                <View className='fav-item__slider'>
                  <View
                    className='fav-item__swipe-action'
                    hoverClass='press-text'
                    onClick={() => removeFavorite(id)}
                  >
                    <Text>取消收藏</Text>
                  </View>
                  <View
                    className='fav-item__front'
                    style={{ transform: `translateX(${open}px)` }}
                    onTouchStart={(event) => onTouchStart(id, event as unknown as TouchEventLike)}
                    onTouchMove={(event) => onTouchMove(id, event as unknown as TouchEventLike)}
                    onTouchEnd={() => onTouchEnd(id)}
                  >
                    <DishCard
                      match={match}
                      showMatchInfo={false}
                      onTap={() => {
                        // 滑动已展开时，点卡片先收起，避免直接跳走
                        if (open !== 0) {
                          setSwipe({ id: '', offset: 0 });
                          return;
                        }
                        goDetail(id);
                      }}
                    />
                  </View>
                </View>
                <View
                  className='fav-item__remove'
                  hoverClass='press-text'
                  onClick={() => removeFavorite(id)}
                >
                  <Text>取消收藏</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热</View>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Mine);
