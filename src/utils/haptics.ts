import Taro from '@tarojs/taro';

// iOS 风格触觉反馈统一封装：仅 weapp 端生效，H5 全部静默；
// try/catch + catch 双降级，部分环境不支持 vibrateShort 时忽略。
const vibrate = (type: 'light' | 'medium' | 'heavy'): void => {
  if (process.env.TARO_ENV !== 'weapp') return;
  try {
    Taro.vibrateShort({ type }).catch(() => undefined);
  } catch {
    // 部分环境不支持，忽略
  }
};

/** 轻触：勾选食材 / 分类与分段切换 / 大标题收缩瞬间 / Dock 切 tab */
export const hapticLight = (): void => vibrate('light');

/** 中触：收藏成功 / 取消收藏等「确认级」操作 */
export const hapticMedium = (): void => vibrate('medium');

/** 成功语义：当前等价 medium，预留后续通知级反馈扩展 */
export const hapticSuccess = (): void => vibrate('medium');
