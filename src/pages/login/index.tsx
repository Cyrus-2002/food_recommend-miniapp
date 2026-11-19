import { useState } from 'react';
import { View, Text, Input, Button, Image } from '@tarojs/components';
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro';
import {
  AuthError,
  clearAuth,
  isCloudAvailable,
  loginWithWechat,
  readAuth,
  updateProfile,
  uploadAvatar,
  type AuthUser,
} from '../../utils/auth';
import {
  applySnapshot,
  collectLocalSnapshot,
  isSyncBusy,
  mergeSnapshots,
  pullSnapshot,
  pushSnapshot,
  readLastSyncAt,
  resetAutoSyncState,
} from '../../utils/sync';
import LightToast, { useLightToast } from '../../components/LightToast';
import { useRemoteApplied } from '../../utils/syncState';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useThemeVars } from '../../utils/theme';
import { clearSelectedIngredients } from '../../utils/storage';
import logo from '../../assets/logo.jpg';
import './index.scss';

function formatTime(timestamp: number): string {
  if (!timestamp) return '尚未同步';
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Login() {
  const themeVars = useThemeVars();
  const [user, setUser] = useState<AuthUser | null>(readAuth);
  const [nickname, setNickname] = useState(() => readAuth()?.nickname ?? '');
  const [pendingAvatar, setPendingAvatar] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [busy, setBusy] = useState<'save' | 'push' | 'pull' | ''>('');
  const [lastSyncAt, setLastSyncAt] = useState(readLastSyncAt);
  const { toast, show } = useLightToast();
  const cloudReady = isCloudAvailable();

  const refreshFromStorage = () => {
    const current = readAuth();
    setUser(current);
    setNickname(current?.nickname ?? '');
    setLastSyncAt(readLastSyncAt());
  };

  useDidShow(refreshFromStorage);
  useRemoteApplied(refreshFromStorage);

  useShareAppMessage(() => ({
    title: '做菜啦 · 勾选食材看今天能做什么菜',
    path: '/pages/index/index',
  }));

  const onLogin = async () => {
    if (loggingIn) return;
    setLoggingIn(true);
    try {
      const next = await loginWithWechat();
      setUser(next);
      setNickname(next.nickname);
      // 重新登录不保留上一次的想吃记录；冰箱库存与收藏不受影响
      clearSelectedIngredients();
      show('登录成功');
      // 首次登录把本地与云端取并集，失败不阻断登录态
      try {
        const cloud = await pullSnapshot();
        if (cloud) applySnapshot(mergeSnapshots(collectLocalSnapshot(), cloud));
        await pushSnapshot();
        setLastSyncAt(readLastSyncAt());
      } catch {
        // 同步失败时保留登录态，用户可稍后手动重试
      }
    } catch (error) {
      const message =
        error instanceof AuthError ? error.message : '登录失败，请稍后重试';
      Taro.showModal({ title: '登录未完成', content: message, showCancel: false }).catch(
        () => undefined,
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const onChooseAvatar = async (event: unknown) => {
    const detail = (event as { detail?: { avatarUrl?: string } }).detail;
    if (detail?.avatarUrl) setPendingAvatar(detail.avatarUrl);
  };

  const onSaveProfile = async () => {
    if (!user || busy) return;
    const trimmed = nickname.trim();
    if (!trimmed) {
      show('昵称不能为空');
      return;
    }
    setBusy('save');
    try {
      let avatarUrl: string | undefined;
      if (pendingAvatar) {
        try {
          avatarUrl = await uploadAvatar(pendingAvatar);
        } catch {
          show('头像上传失败，已先保存昵称');
        }
      }
      const next = await updateProfile({ nickname: trimmed, avatarUrl });
      setUser(next);
      setPendingAvatar('');
      show('资料已保存');
    } catch (error) {
      Taro.showToast({
        title: error instanceof AuthError ? error.message : '保存失败，请重试',
        icon: 'none',
      });
    } finally {
      setBusy('');
    }
  };

  const onPush = async () => {
    if (busy) return;
    if (isSyncBusy()) {
      show('正在同步中，请稍候');
      return;
    }
    setBusy('push');
    try {
      const timestamp = await pushSnapshot();
      setLastSyncAt(timestamp);
      show('已同步到云端');
    } catch (error) {
      Taro.showToast({ title: error instanceof Error ? error.message : '同步失败', icon: 'none' });
    } finally {
      setBusy('');
    }
  };

  const onPull = async () => {
    if (busy) return;
    if (isSyncBusy()) {
      show('正在同步中，请稍候');
      return;
    }
    setBusy('pull');
    try {
      const cloud = await pullSnapshot();
      if (!cloud) {
        show('云端还没有数据，可先同步一次');
        setLastSyncAt(readLastSyncAt());
        return;
      }
      applySnapshot(mergeSnapshots(collectLocalSnapshot(), cloud));
      await pushSnapshot();
      setLastSyncAt(readLastSyncAt());
      show('已从云端恢复并合并');
    } catch (error) {
      Taro.showToast({ title: error instanceof Error ? error.message : '恢复失败', icon: 'none' });
    } finally {
      setBusy('');
    }
  };

  const onLogout = () => {
    Taro.showModal({
      title: '退出登录',
      content: '退出后将清空「今天想吃什么」的选择；冰箱与收藏仍保留在本机，但不再自动同步到云端。',
      confirmText: '退出',
      confirmColor: '#FF3B30',
    }).then((result) => {
      if (!result.confirm) return;
      // 取消挂起的自动同步并复位节流窗口，防止换号后旧账号改动串写新账号
      resetAutoSyncState();
      clearAuth();
      // 先清登录态再清选择：避免清空动作触发一次面向旧账号的云同步
      clearSelectedIngredients();
      setUser(null);
      setNickname('');
      setPendingAvatar('');
      show('已退出登录');
    }).catch(() => undefined);
  };

  const avatarSrc = pendingAvatar || user?.avatarUrl || '';

  return (
    <View style={themeVars} className='page-shell login-page'>
      <View className='login-hero'>
        <View className='login-hero__avatar'>
          {avatarSrc ? (
            <Image className='login-hero__avatar-image' src={avatarSrc} mode='aspectFill' />
          ) : user ? (
            <Text>{user.nickname.slice(0, 1) || '这'}</Text>
          ) : (
            <Image className='login-hero__avatar-image' src={logo} mode='aspectFill' />
          )}
        </View>
        <Text className='login-hero__title'>{user ? user.nickname : '做菜啦'}</Text>
        <Text className='login-hero__desc'>
          {user
            ? '已登录，收藏、冰箱与购物清单会同步到云端'
            : '微信一键登录，换设备也能找回收藏和冰箱'}
        </Text>
      </View>

      {!cloudReady ? (
        <View className='login-notice'>
          <Text className='login-notice__title'>当前环境暂不支持登录</Text>
          <Text className='login-notice__desc'>
            请在微信小程序内打开；若已在小程序内，请重新编译，并确认已开通云开发、云函数已部署。
          </Text>
        </View>
      ) : null}

      {!user ? (
        <>
          <View className='login-card'>
            <View
              className={`login-primary ${loggingIn || !cloudReady ? 'login-primary--disabled' : ''}`}
              hoverClass={loggingIn || !cloudReady ? '' : 'press-button'}
              onClick={onLogin}
            >
              <Text>{loggingIn ? '登录中…' : '微信一键登录'}</Text>
            </View>
            <Text className='login-card__hint'>
              登录仅获取微信身份标识与头像昵称，用于同步数据；不会读取你的手机号或通讯录。
            </Text>
          </View>

          <View className='login-features'>
            <View className='login-feature'>
              <Text className='login-feature__title'>跨设备同步</Text>
              <Text className='login-feature__desc'>收藏、冰箱、购物清单、口味档案</Text>
            </View>
            <View className='login-feature'>
              <Text className='login-feature__title'>身份预留</Text>
              <Text className='login-feature__desc'>后续晒作品与评论需要登录身份</Text>
            </View>
          </View>
        </>
      ) : (
        <>
          <View className='login-card'>
            <Text className='login-card__title'>个人资料</Text>
            <Button className='login-avatar' openType='chooseAvatar' onChooseAvatar={onChooseAvatar}>
              <Text>更换头像</Text>
            </Button>
            <View className='login-field'>
              <Text className='login-field__label'>昵称</Text>
              <Input
                className='login-field__input'
                type='nickname'
                value={nickname}
                maxlength={20}
                placeholder='点击填写微信昵称'
                placeholderClass='login-field__placeholder'
                onInput={(event) => setNickname(event.detail.value)}
              />
            </View>
            <View
              className={`login-primary ${busy === 'save' ? 'login-primary--disabled' : ''}`}
              hoverClass={busy === 'save' ? '' : 'press-button'}
              onClick={onSaveProfile}
            >
              <Text>{busy === 'save' ? '保存中…' : '保存资料'}</Text>
            </View>
          </View>

          <View className='login-card'>
            <Text className='login-card__title'>云同步</Text>
            <Text className='login-card__meta'>最近同步：{formatTime(lastSyncAt)}</Text>
            <View className='login-sync'>
              <View
                className='login-sync__item'
                hoverClass='press-chip'
                onClick={onPush}
              >
                <Text>{busy === 'push' ? '同步中…' : '同步到云端'}</Text>
              </View>
              <View
                className='login-sync__item'
                hoverClass='press-chip'
                onClick={onPull}
              >
                <Text>{busy === 'pull' ? '恢复中…' : '从云端恢复'}</Text>
              </View>
            </View>
            <Text className='login-card__hint'>同一数据在两端都有改动时，以最近修改的一端为准；日常改动会自动同步。</Text>
          </View>

          <View className='login-logout' hoverClass='press-text' onClick={onLogout}>
            <Text>退出登录</Text>
          </View>
        </>
      )}

      <View className='disclaimer'>菜谱仅供参考，请确保食材新鲜并彻底加热</View>
      <LightToast message={toast} visible={!!toast} />
    </View>
  );
}

export default withErrorBoundary(Login);
