import { useRef, useState } from 'react';
import { View, Text, Image } from '@tarojs/components';
import Taro, { useDidShow, usePullDownRefresh, useReachBottom } from '@tarojs/taro';
import {
  CommunityError,
  fetchMyPosts,
  isCommunityAvailable,
  type CommunityPost,
} from '../../../utils/community';
import { readAuth } from '../../../utils/auth';
import { allowTap, releaseTap } from '../../../utils/tap';
import EmptyState from '../../../components/EmptyState';
import { withErrorBoundary } from '../../../components/ErrorBoundary';
import { useThemeVars } from '../../../utils/theme';
import './index.scss';

const PAGE_SIZE = 10;

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function CommunityMine() {
  const themeVars = useThemeVars();
  const available = isCommunityAvailable();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loggedIn, setLoggedIn] = useState(() => Boolean(readAuth()));
  const loadingRef = useRef(false);

  const load = async (reset: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (reset) {
      setLoading(true);
      setError('');
    }
    try {
      const page = await fetchMyPosts(reset ? null : cursor, PAGE_SIZE);
      setPosts((prev) => (reset ? page.posts : [...prev, ...page.posts]));
      setCursor(page.nextCursor);
    } catch (err) {
      setError(err instanceof CommunityError ? err.message : '加载失败，请稍后重试');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  useDidShow(() => {
    const logged = Boolean(readAuth());
    setLoggedIn(logged);
    if (available && logged) {
      void load(true);
      return;
    }
    setLoading(false);
  });

  // 下拉刷新：重置拉取第一页
  usePullDownRefresh(() => {
    if (available && loggedIn) {
      void load(true).finally(() => Taro.stopPullDownRefresh());
    } else {
      Taro.stopPullDownRefresh();
    }
  });

  useReachBottom(() => {
    if (!available || !loggedIn) return;
    if (loadingRef.current || cursor === null) return;
    void load(false);
  });

  const goDetail = (id: string) => {
    if (!allowTap('community-mine-go-detail')) return;
    Taro.navigateTo({ url: `/pages/community/detail/index?id=${id}` }).catch(() => {
      releaseTap('community-mine-go-detail');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const goPublish = () => {
    if (!allowTap('community-mine-go-publish')) return;
    Taro.navigateTo({ url: '/pages/community/publish/index' }).catch(() => {
      releaseTap('community-mine-go-publish');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  const goLogin = () => {
    if (!allowTap('community-mine-go-login')) return;
    Taro.navigateTo({ url: '/pages/login/index' }).catch(() => {
      releaseTap('community-mine-go-login');
      Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
    });
  };

  return (
    <View style={themeVars} className='page-shell community-mine-page'>
      <View className='community-hero'>
        <View className='community-hero__main'>
          <Text className='community-hero__title'>我的作品</Text>
          <Text className='community-hero__desc'>
            {posts.length > 0 ? `共 ${posts.length} 件下厨记录` : '做完一道菜，拍张照记录下来'}
          </Text>
        </View>
        {available && loggedIn ? (
          <View className='community-hero__action' hoverClass='press-text' onClick={goPublish}>
            <Text>记录新作品</Text>
          </View>
        ) : null}
      </View>

      {!available ? (
        <View className='community-notice'>
          <Text className='community-notice__title'>作品功能仅在微信小程序内可用</Text>
          <Text className='community-notice__desc'>请用微信打开「做菜啦」查看你的下厨记录</Text>
        </View>
      ) : null}

      {available && !loggedIn ? (
        <EmptyState
          icon='bookmark'
          title='登录后查看我的作品'
          description='作品与微信身份绑定，换设备也能找回'
          actionText='去登录'
          onAction={goLogin}
        />
      ) : null}

      {available && loggedIn && loading && posts.length === 0 ? (
        <View className='community-loading'>
          <Text>加载中…</Text>
        </View>
      ) : null}

      {available && loggedIn && !loading && error && posts.length === 0 ? (
        <EmptyState
          icon='search'
          title='加载失败'
          description={error}
          actionText='重试'
          onAction={() => void load(true)}
        />
      ) : null}

      {available && loggedIn && !loading && !error && posts.length === 0 ? (
        <EmptyState
          icon='list'
          title='还没有作品'
          description='做完一道菜，把成品拍下来，只给自己看'
          actionText='去记录'
          onAction={goPublish}
        />
      ) : null}

      {posts.length > 0 ? (
        <>
          <View className='post-grid'>
            {posts.map((post) => (
              <View
                key={post._id}
                className='post-card'
                hoverClass='press-card'
                onClick={() => goDetail(post._id)}
              >
                <View className='post-card__media'>
                  <Image
                    className='post-card__image'
                    src={post.images[0]}
                    mode='aspectFill'
                    lazyLoad
                  />
                  {post.images.length > 1 ? (
                    <View className='post-card__count'>
                      <Text>{post.images.length}</Text>
                    </View>
                  ) : null}
                </View>
                <View className='post-card__body'>
                  <Text className='post-card__title'>{post.recipeName || '下厨记录'}</Text>
                  <Text className='post-card__meta'>{formatDate(post.createdAt)}</Text>
                </View>
              </View>
            ))}
          </View>
          <View className='post-footer'>
            <Text>{cursor !== null ? '上拉加载更多' : `共 ${posts.length} 件作品`}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

export default withErrorBoundary(CommunityMine);
