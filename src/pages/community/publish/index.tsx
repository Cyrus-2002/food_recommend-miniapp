import { useMemo, useRef, useState } from 'react';
import { View, Text, Image, Input, Textarea } from '@tarojs/components';
import Taro, { useDidShow, useRouter } from '@tarojs/taro';
import { recipes, recipeMap } from '../../../data/recipes';
import { searchRecipes } from '../../../utils/recipeSearch';
import { difficultyLabel } from '../../../utils/recommend';
import { ensureLogin, readAuth } from '../../../utils/auth';
import {
  CommunityError,
  MAX_POST_IMAGES,
  MAX_POST_TEXT,
  discardPostImage,
  isCommunityAvailable,
  publishPost,
  sanitizePostText,
  uploadPostImage,
} from '../../../utils/community';
import LightToast, { useLightToast } from '../../../components/LightToast';
import EmptyState from '../../../components/EmptyState';
import { withErrorBoundary } from '../../../components/ErrorBoundary';
import { useThemeVars } from '../../../utils/theme';
import './index.scss';

type DraftStatus = 'uploading' | 'ready' | 'error';

interface DraftImage {
  key: string;
  path: string;
  /** 命名后缀，保证同一草稿内多个文件不冲突 */
  seq: number;
  status: DraftStatus;
  fileID?: string;
}

function Publish() {
  const router = useRouter();
  const themeVars = useThemeVars();
  const { toast, show } = useLightToast();
  const seqRef = useRef(0);

  // 从做饭完成页进入时自带菜谱，名称从本地菜谱库解析，不接受 URL 传名
  const initialRecipe = useMemo(() => {
    const id = router.params.recipeId ?? '';
    const target = recipeMap[id];
    return target ? { id: target.id, name: target.name } : null;
  }, [router.params.recipeId]);

  const [recipe, setRecipe] = useState(initialRecipe);
  const [draftImages, setDraftImages] = useState<DraftImage[]>([]);
  const [text, setText] = useState('');
  const [recipeQuery, setRecipeQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggedIn, setLoggedIn] = useState(() => Boolean(readAuth()));

  const available = isCommunityAvailable();

  useDidShow(() => {
    setLoggedIn(Boolean(readAuth()));
  });

  const goLogin = () => {
    Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
  };

  const startUpload = async (key: string, path: string, seq: number) => {
    try {
      const fileID = await uploadPostImage(path, seq);
      setDraftImages((prev) =>
        prev.map((item) => (item.key === key ? { ...item, status: 'ready', fileID } : item)),
      );
    } catch (error) {
      setDraftImages((prev) =>
        prev.map((item) => (item.key === key ? { ...item, status: 'error' } : item)),
      );
      show(error instanceof CommunityError ? error.message : '图片上传失败，点图片重试');
    }
  };

  const addFiles = (paths: string[]) => {
    const remain = MAX_POST_IMAGES - draftImages.length;
    if (remain <= 0) return;
    const added: DraftImage[] = paths.slice(0, remain).map((path) => {
      const seq = seqRef.current;
      seqRef.current += 1;
      return { key: `img-${Date.now()}-${seq}`, path, seq, status: 'uploading' };
    });
    setDraftImages((prev) => [...prev, ...added]);
    added.forEach((item) => void startUpload(item.key, item.path, item.seq));
  };

  const pickImages = async () => {
    if (!available) {
      show('作品功能需在微信小程序内使用');
      return;
    }
    if (draftImages.length >= MAX_POST_IMAGES) {
      show(`最多 ${MAX_POST_IMAGES} 张图片`);
      return;
    }
    try {
      const result = await Taro.chooseMedia({
        count: MAX_POST_IMAGES - draftImages.length,
        mediaType: ['image'],
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
      });
      const paths = (result.tempFiles ?? [])
        .map((file) => file.tempFilePath)
        .filter((path): path is string => Boolean(path));
      if (paths.length > 0) addFiles(paths);
    } catch {
      // 用户取消选择
    }
  };

  const retryImage = (target: DraftImage) => {
    setDraftImages((prev) =>
      prev.map((item) => (item.key === target.key ? { ...item, status: 'uploading' } : item)),
    );
    void startUpload(target.key, target.path, target.seq);
  };

  const removeImage = (target: DraftImage) => {
    setDraftImages((prev) => prev.filter((item) => item.key !== target.key));
    // 移除草稿时清理已上传文件，失败不阻塞交互
    if (target.fileID) discardPostImage(target.fileID);
  };

  const recipeResults = useMemo(() => {
    const query = recipeQuery.trim();
    if (!query || recipe) return [];
    return searchRecipes(recipes, query).slice(0, 5);
  }, [recipeQuery, recipe]);

  const uploadingCount = draftImages.filter((item) => item.status === 'uploading').length;
  const failedCount = draftImages.filter((item) => item.status === 'error').length;
  const canSubmit =
    available &&
    loggedIn &&
    draftImages.length > 0 &&
    uploadingCount === 0 &&
    failedCount === 0 &&
    !submitting;

  const submit = async () => {
    if (submitting) return;
    if (!ensureLogin()) return;
    if (!available) {
      show('作品功能需在微信小程序内使用');
      return;
    }
    if (draftImages.length === 0) {
      show('先选一张成品图吧');
      return;
    }
    if (uploadingCount > 0) {
      show('图片还在上传，稍等一下');
      return;
    }
    if (failedCount > 0) {
      show('有图片上传失败，点图片重试');
      return;
    }
    setSubmitting(true);
    try {
      await publishPost({
        images: draftImages
          .map((item) => item.fileID)
          .filter((id): id is string => Boolean(id)),
        text: sanitizePostText(text),
        recipeId: recipe?.id,
        recipeName: recipe?.name,
      });
      Taro.showToast({ title: '已保存到我的作品', icon: 'success', duration: 800 });
      setTimeout(() => {
        Taro.redirectTo({ url: '/pages/community/mine/index' }).catch(() => undefined);
      }, 700);
    } catch (error) {
      Taro.showToast({
        title: error instanceof CommunityError ? error.message : '发布失败，请重试',
        icon: 'none',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 作品属账号功能：未登录/非微信端只给出口，不展示编辑表单
  if (!available || !loggedIn) {
    return (
      <View style={themeVars} className='page-shell publish-page'>
        <EmptyState
          icon='bookmark'
          title={available ? '登录后记录作品' : '作品功能仅在微信小程序内可用'}
          description={
            available
              ? '作品与微信身份绑定，登录后才能保存成品图'
              : '请用微信打开「做菜啦」记录你的成品'
          }
          actionText={available ? '去登录' : undefined}
          onAction={available ? goLogin : undefined}
        />
      </View>
    );
  }

  return (
    <View style={themeVars} className='page-shell publish-page'>
      <View className='publish-hero'>
        <Text className='publish-hero__title'>记录这次下厨</Text>
        <Text className='publish-hero__desc'>作品只保存在你自己的作品集里</Text>
      </View>

      <View className='publish-section'>
        <View className='publish-section__head'>
          <Text className='publish-section__title'>成品图</Text>
          <Text className='publish-section__extra'>
            {draftImages.length}/{MAX_POST_IMAGES}
          </Text>
        </View>
        <View className='publish-card'>
          <View className='image-grid'>
            {draftImages.map((item) => (
              <View key={item.key} className='image-slot'>
                <Image className='image-slot__img' src={item.path} mode='aspectFill' />
                {item.status === 'uploading' ? (
                  <View className='image-slot__mask'>
                    <Text>上传中…</Text>
                  </View>
                ) : null}
                {item.status === 'error' ? (
                  <View
                    className='image-slot__mask image-slot__mask--error'
                    hoverClass='press-icon'
                    onClick={() => retryImage(item)}
                  >
                    <Text>上传失败</Text>
                    <Text className='image-slot__retry'>点击重试</Text>
                  </View>
                ) : null}
                <View
                  className='image-slot__remove'
                  hoverClass='press-icon'
                  onClick={() => removeImage(item)}
                >
                  <Text>×</Text>
                </View>
              </View>
            ))}
            {draftImages.length < MAX_POST_IMAGES ? (
              <View className='image-slot image-slot--add' hoverClass='press-card' onClick={pickImages}>
                <View className='image-slot__add-content'>
                  <Text className='image-slot__plus'>+</Text>
                  <Text className='image-slot__hint'>添加图片</Text>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View className='publish-section'>
        <View className='publish-section__head'>
          <Text className='publish-section__title'>想说点什么</Text>
        </View>
        <View className='publish-card'>
          <Textarea
            className='publish-textarea'
            value={text}
            maxlength={MAX_POST_TEXT}
            placeholder='写下这次做菜的心得，比如火候、调味上的小发现（选填）'
            placeholderClass='publish-placeholder'
            adjustPosition
            cursorSpacing={24}
            onInput={(event) => setText(event.detail.value)}
          />
          <Text className='publish-counter'>
            {text.length}/{MAX_POST_TEXT}
          </Text>
        </View>
      </View>

      <View className='publish-section'>
        <View className='publish-section__head'>
          <Text className='publish-section__title'>关联菜谱（选填）</Text>
        </View>
        <View className='publish-card'>
          {recipe ? (
            <View className='recipe-chip'>
              <Text className='recipe-chip__name'>{recipe.name}</Text>
              <View className='recipe-chip__x' hoverClass='press-text' onClick={() => setRecipe(null)}>
                <Text>×</Text>
              </View>
            </View>
          ) : (
            <>
              <View className='recipe-search'>
                <View className='recipe-search__icon' />
                <Input
                  className='recipe-search__input'
                  value={recipeQuery}
                  placeholder='搜索菜名，如番茄炒蛋'
                  placeholderClass='publish-placeholder'
                  adjustPosition
                  onInput={(event) => setRecipeQuery(event.detail.value)}
                />
                {recipeQuery ? (
                  <View
                    className='recipe-search__clear'
                    hoverClass='press-text'
                    onClick={() => setRecipeQuery('')}
                  >
                    <Text>清除</Text>
                  </View>
                ) : null}
              </View>
              {recipeResults.length > 0 ? (
                <View className='recipe-results'>
                  {recipeResults.map((item) => (
                    <View
                      key={item.id}
                      className='recipe-result'
                      hoverClass='press-text'
                      onClick={() => {
                        setRecipe({ id: item.id, name: item.name });
                        setRecipeQuery('');
                      }}
                    >
                      <Text className='recipe-result__name'>{item.name}</Text>
                      <Text className='recipe-result__meta'>
                        {item.cuisine} · {difficultyLabel[item.difficulty]}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : recipeQuery.trim() ? (
                <Text className='recipe-empty'>没有找到这道菜，换个菜名试试</Text>
              ) : null}
            </>
          )}
        </View>
      </View>

      <View
        className={`publish-submit ${canSubmit ? '' : 'publish-submit--disabled'}`}
        hoverClass={canSubmit ? 'press-button' : ''}
        onClick={submit}
      >
        <Text>{submitting ? '保存中…' : '保存到我的作品'}</Text>
      </View>
      <Text className='publish-hint'>作品仅自己可见，可在「我的作品」中查看</Text>

      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Publish);
