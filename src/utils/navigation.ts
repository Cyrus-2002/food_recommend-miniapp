import Taro from '@tarojs/taro';

export const INDEX_PAGE = '/pages/index/index';

/**
 * 统一返回逻辑（结果页 / 详情页共用）：
 * - 页面栈 > 1：回退上一页
 * - 页面栈 = 1（分享卡片直达）：切回首页
 * - navigateBack 失败：兜底切回首页
 */
export async function goBackSafely(): Promise<void> {
  const pages = Taro.getCurrentPages();
  if (pages.length <= 1) {
    await Taro.switchTab({ url: INDEX_PAGE });
    return;
  }
  try {
    await Taro.navigateBack({ delta: 1 });
  } catch {
    await Taro.switchTab({ url: INDEX_PAGE });
  }
}
