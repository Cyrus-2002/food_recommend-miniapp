import Taro from '@tarojs/taro';
import { describeCloudError, hasCloudApi, initCloud } from './cloud';

const AUTH_KEY = 'zhecai_auth';

export interface AuthUser {
  openid: string;
  nickname: string;
  avatarUrl: string;
  loginAt: number;
}

interface CloudLoginResult {
  ok?: boolean;
  code?: string;
  message?: string;
  openid?: string;
  user?: {
    openid?: string;
    nickname?: string;
    avatarUrl?: string;
  };
}

export class AuthError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

const CLOUD_UNAVAILABLE_MSG = '当前基础库不支持云开发，请升级微信或在开发者工具中重新编译';

/** 仅微信小程序端且存在 wx.cloud 时可用 */
export function isCloudAvailable(): boolean {
  return hasCloudApi();
}

export function readAuth(): AuthUser | null {
  try {
    const value = Taro.getStorageSync(AUTH_KEY) as Partial<AuthUser> | undefined;
    if (!value || typeof value.openid !== 'string' || !value.openid) return null;
    return {
      openid: value.openid,
      nickname: typeof value.nickname === 'string' ? value.nickname : '厨房新手',
      avatarUrl: typeof value.avatarUrl === 'string' ? value.avatarUrl : '',
      loginAt: typeof value.loginAt === 'number' ? value.loginAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveAuth(user: AuthUser): void {
  try {
    Taro.setStorageSync(AUTH_KEY, user);
  } catch {
    // 存储失败不阻塞登录流程
  }
}

export function clearAuth(): void {
  try {
    Taro.removeStorageSync(AUTH_KEY);
  } catch {
    // 忽略清理失败
  }
}

export const isLoggedIn = (): boolean => Boolean(readAuth());

function toAuthUser(result: CloudLoginResult, fallback?: AuthUser | null): AuthUser {
  const openid = result.openid || result.user?.openid || fallback?.openid || '';
  if (!openid) throw new AuthError('NO_OPENID', '未获取到微信身份，请稍后重试');
  return {
    openid,
    nickname: result.user?.nickname || fallback?.nickname || '厨房新手',
    avatarUrl: result.user?.avatarUrl || fallback?.avatarUrl || '',
    loginAt: fallback?.loginAt ?? Date.now(),
  };
}

async function callLogin(data: Record<string, unknown>): Promise<CloudLoginResult> {
  if (!hasCloudApi()) {
    throw new AuthError('CLOUD_UNAVAILABLE', CLOUD_UNAVAILABLE_MSG);
  }
  initCloud();
  try {
    const response = await Taro.cloud.callFunction({ name: 'login', data });
    const result = (response.result ?? {}) as CloudLoginResult;
    if (!result.ok) {
      throw new AuthError(result.code || 'LOGIN_FAILED', result.message || '登录失败，请稍后重试');
    }
    return result;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError('CLOUD_ERROR', describeCloudError(error, '登录失败，请稍后重试'));
  }
}

/** 微信登录：openid 由云函数用 OPENID 上下文产出 */
export async function loginWithWechat(): Promise<AuthUser> {
  const result = await callLogin({ action: 'login' });
  const user = toAuthUser(result, readAuth());
  saveAuth(user);
  return user;
}

/** 更新昵称/头像；头像需先经 uploadAvatar 换成 cloud:// 文件 ID */
export async function updateProfile(patch: {
  nickname?: string;
  avatarUrl?: string;
}): Promise<AuthUser> {
  const current = readAuth();
  if (!current) throw new AuthError('NOT_LOGGED_IN', '请先完成微信登录');
  const result = await callLogin({ action: 'updateProfile', ...patch });
  const user = toAuthUser(result, current);
  saveAuth(user);
  return user;
}

/** 头像上传到云存储，返回 cloud:// 文件 ID */
export async function uploadAvatar(tempFilePath: string): Promise<string> {
  const current = readAuth();
  if (!current) throw new AuthError('NOT_LOGGED_IN', '请先完成微信登录');
  if (!hasCloudApi()) throw new AuthError('CLOUD_UNAVAILABLE', CLOUD_UNAVAILABLE_MSG);
  initCloud();
  const extension = tempFilePath.split('.').pop() || 'png';
  try {
    const response = await Taro.cloud.uploadFile({
      cloudPath: `avatars/${current.openid}-${Date.now()}.${extension}`,
      filePath: tempFilePath,
    });
    return response.fileID;
  } catch (error) {
    throw new AuthError('UPLOAD_FAILED', describeCloudError(error, '头像上传失败，可先保存昵称'));
  }
}

/**
 * 为后续社区等需要身份的功能提供统一守卫：
 * 已登录返回用户；未登录提示并跳转登录页，返回 null。
 */
export function ensureLogin(): AuthUser | null {
  const user = readAuth();
  if (user) return user;
  Taro.showToast({ title: '请先微信登录', icon: 'none' });
  Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
  return null;
}

/**
 * 未登录点击「开始摇滚」时的提醒：说明登录后可用冰箱让推荐更准，
 * 但允许继续查看推荐，不阻断主流程。返回 true 表示继续进入推荐。
 */
export function remindLoginForRecommendation(): Promise<boolean> {
  // H5 / 无云环境没有登录能力，直接放行
  if (!hasCloudApi() || readAuth()) return Promise.resolve(true);
  return Taro.showModal({
    title: '登录后推荐更准',
    content: '登录后可以记录冰箱里已有的食材，推荐会标出哪些能直接做；现在也可以先看推荐。',
    confirmText: '先看推荐',
    cancelText: '去登录',
  })
    .then((result) => {
      if (!result.confirm) {
        Taro.navigateTo({ url: '/pages/login/index' }).catch(() => undefined);
        return false;
      }
      return true;
    })
    .catch(() => true);
}
