import { useEffect, useState } from 'react';
import { View, Text, Image, Swiper, SwiperItem } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { recipeMap } from '../../../data/recipes';
import { difficultyLabel } from '../../../utils/recommend';
import { dishImageFor } from '../../../utils/images';
import { readAuth } from '../../../utils/auth';
import {
  CommunityError,
  deletePost,
  fetchPostDetail,
  isCommunityAvailable,
  type CommunityPost,
} from '../../../utils/community';
import { goBackSafely } from '../../../utils/navigation';
import { allowTap, releaseTap } from '../../../utils/tap';
import EmptyState from '../../../components/EmptyState';
import { withErrorBoundary } from '../../../components/ErrorBoundary';
import { useThemeVars } from '../../../utils/theme';
import './index.scss';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function CommunityDetail() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const id = router.params.id ?? '';
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [errorText, setErrorText] = useState('');
  const [imageIndex, setImageIndex] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!isCommunityAvailable()) {
      setState('error');
      setErrorText('作品功能需在微信小程序内使用');
      return undefined;
    }
    if (!id) {
      setState('missing');
      return undefined;
    }
    setState('loading');
    fetchPostDetail(id)
      .then((next) => {
        if (!active) return;
        setPost(next);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof CommunityError && error.code === 'NOT_FOUND') {
          setState('missing');
          return;
        }
        setState('error');
        setErrorText(error instanceof CommunityError ? error.message : '加载失败，请稍后重试');
      });
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const isOwner = Boolean(post && post.openid === readAuth()?.openid);

  const previewImages = async (index: number) => {
    if (!post) return;
    try {
      const result = await Taro.cloud.getTempFileURL({ fileList: post.images });
      const urls = (result.fileList ?? [])
        .map((item) => item.tempFileURL)
        .filter((url): url is string => Boolean(url));
      if (urls.length === 0) return;
      await Taro.previewImage({ current: urls[index] ?? urls[0], urls });
    } catch {
      // 预览失败不阻塞浏览
    }
  };

  const onDelete = () => {
    if (!post) return;
    Taro.showModal({
      title: '删除作品',
      content: '删除后无法恢复，确定删除这件作品吗？',
      confirmText: '删除',
      confirmColor: '#FF3B30',
    })
      .then(async (result) => {
        if (!result.confirm) return;
        try {
          await deletePost(post._id);
          Taro.showToast({ title: '已删除', icon: 'success', duration: 800 });
          setTimeout(() => {
            goBackSafely().catch(() => Taro.switchTab({ url: '/pages/mine/index' }));
          }, 500);
        } catch (error) {
          Taro.showToast({
            title: error instanceof CommunityError ? error.message : '删除失败，请重试',
            icon: 'none',
          });
        }
      })
      .catch(() => undefined);
  };

  if (state === 'loading') {
    return (
      <View style={themeVars} className='page-shell post-detail-page'>
        <View className='post-detail-loading'>
          <Text>加载中…</Text>
        </View>
      </View>
    );
  }

  if (state === 'error') {
    return (
      <View style={themeVars} className='page-shell post-detail-page'>
        <EmptyState
          icon='search'
          title='无法打开作品'
          description={errorText}
          actionText='重试'
          onAction={() => setReloadKey((key) => key + 1)}
        />
      </View>
    );
  }

  if (state === 'missing' || !post) {
    return (
      <View style={themeVars} className='page-shell post-detail-page'>
        <EmptyState
          icon='search'
          title='作品不存在或已删除'
          description='可能已被作者删除，回去看看别的菜吧'
          actionText='返回'
          onAction={() => {
            void goBackSafely();
          }}
        />
      </View>
    );
  }

  const recipe = post.recipeId ? recipeMap[post.recipeId] : undefined;

  return (
    <View style={themeVars} className='page-shell post-detail-page'>
      <View className='post-detail__gallery'>
        <Swiper
          className='post-detail__swiper'
          onChange={(event) => setImageIndex(event.detail.current)}
        >
          {post.images.map((image, index) => (
            <SwiperItem key={`${image}-${index}`} className='post-detail__slide'>
              <Image
                className='post-detail__image'
                src={image}
                mode='aspectFill'
                onClick={() => void previewImages(index)}
              />
            </SwiperItem>
          ))}
        </Swiper>
        {post.images.length > 1 ? (
          <View className='post-detail__counter'>
            <Text>
              {imageIndex + 1}/{post.images.length}
            </Text>
          </View>
        ) : null}
      </View>

      <View className='post-detail__body'>
        <View className='post-detail__author'>
          {post.avatarUrl ? (
            <Image className='post-detail__avatar-image' src={post.avatarUrl} mode='aspectFill' />
          ) : (
            <View className='post-detail__avatar-fallback'>
              <Text>{(post.nickname || '厨').slice(0, 1)}</Text>
            </View>
          )}
          <View className='post-detail__author-info'>
            <Text className='post-detail__nickname'>{post.nickname || '厨房新手'}</Text>
            <Text className='post-detail__time'>{formatDateTime(post.createdAt)}</Text>
          </View>
          <View className='post-detail__badge'>
            <Text>仅自己可见</Text>
          </View>
        </View>

        {post.text ? <Text className='post-detail__text'>{post.text}</Text> : null}

        {recipe ? (
          <View
            className='post-detail__recipe'
            hoverClass='press-card'
            onClick={() => {
              if (!allowTap('community-detail-go-recipe')) return;
              Taro.navigateTo({ url: `/pages/detail/index?id=${recipe.id}` }).catch(() => {
                releaseTap('community-detail-go-recipe');
                Taro.showToast({ title: '打开失败，请重试', icon: 'none' });
              });
            }}
          >
            <Image
              className='post-detail__recipe-image'
              src={dishImageFor(recipe)}
              mode='aspectFill'
            />
            <View className='post-detail__recipe-main'>
              <Text className='post-detail__recipe-name'>{recipe.name}</Text>
              <Text className='post-detail__recipe-meta'>
                {recipe.cuisine} · {difficultyLabel[recipe.difficulty]} · {recipe.totalMinutes} 分钟
              </Text>
            </View>
            <Text className='post-detail__recipe-arrow'>›</Text>
          </View>
        ) : post.recipeName ? (
          <Text className='post-detail__offline'>关联菜谱「{post.recipeName}」已下架</Text>
        ) : null}

        {isOwner ? (
          <View className='post-detail__delete' hoverClass='press-text' onClick={onDelete}>
            <Text>删除作品</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default withErrorBoundary(CommunityDetail);
