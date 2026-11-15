import Taro from '@tarojs/taro';

/** 云开发环境 ID：由 .env 中的 TARO_APP_CLOUD_ENV 在构建时注入 */
export const CLOUD_ENV = process.env.TARO_APP_CLOUD_ENV || '';

type CloudLike = {
  init?: (options: { env?: string; traceUser?: boolean }) => void;
  callFunction?: (options: { name: string; data?: Record<string, unknown> }) => Promise<unknown>;
  uploadFile?: (options: { cloudPath: string; filePath: string }) => Promise<{ fileID: string }>;
};

function getCloud(): CloudLike | undefined {
  return (Taro as unknown as { cloud?: CloudLike }).cloud;
}

/**
 * 微信云能力检测：直接判断 wx.cloud 是否存在。
 * 不用 canIUse('cloud')，部分基础库该方法对 cloud 返回 false 导致误判。
 */
export function hasCloudApi(): boolean {
  if (process.env.TARO_ENV !== 'weapp') return false;
  return Boolean(getCloud());
}

let initialized = false;

/** 幂等初始化；页面内调用可兜底 app.ts 初始化失败的情况 */
export function initCloud(): boolean {
  if (initialized) return true;
  const cloud = getCloud();
  if (!cloud || typeof cloud.init !== 'function') return false;
  try {
    cloud.init({ env: CLOUD_ENV || undefined, traceUser: true });
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

/** 把云调用异常翻译成可执行的提示，避免只显示底层 errMsg */
export function describeCloudError(error: unknown, fallback: string): string {
  const raw = error as { errMsg?: string; errCode?: number | string; message?: string } | undefined;
  const text = `${raw?.errMsg ?? ''} ${raw?.message ?? ''} ${raw?.errCode ?? ''}`;
  if (/FUNCTION_NOT_FOUND|-501000|FunctionName.*not\s*found/i.test(text)) {
    return '云函数未部署：请在 cloudfunctions 目录右键上传并部署';
  }
  if (/INVALID_ENV|env.*not\s*exist|环境不存在|invalid env/i.test(text)) {
    return '云环境 ID 不正确：请检查 .env 中的 TARO_APP_CLOUD_ENV';
  }
  if (/Cloud API isn't enabled|cloud.*not\s*enabled|请先调用.*init|not\s*initialized/i.test(text)) {
    return '云开发未初始化：请重新编译后重试';
  }
  if (/timeout|network|超时|网络/i.test(text)) {
    return '网络不给力，请稍后重试';
  }
  return fallback;
}
