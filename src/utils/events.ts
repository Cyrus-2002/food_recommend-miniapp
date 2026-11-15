import Taro from '@tarojs/taro';

const EVENTS_KEY = 'zhecai_events';
const MAX_LOCAL_EVENTS = 50;

export interface LocalEvent {
  name: string;
  payload?: Record<string, string | number | boolean>;
  createdAt: number;
}

/** P0 无后端时的轻量埋点：保留最近 50 条，后续可替换为真实分析通道 */
export function trackEvent(
  name: string,
  payload?: Record<string, string | number | boolean>,
): void {
  try {
    const stored = Taro.getStorageSync(EVENTS_KEY);
    const previous = Array.isArray(stored) ? (stored as LocalEvent[]) : [];
    const next = [...previous, { name, payload, createdAt: Date.now() }].slice(-MAX_LOCAL_EVENTS);
    Taro.setStorageSync(EVENTS_KEY, next);
  } catch {
    // 埋点失败不影响业务动作
  }
}
