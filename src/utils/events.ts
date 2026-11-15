import Taro from '@tarojs/taro';

const EVENTS_KEY = 'zhecai_events';
const MAX_LOCAL_EVENTS = 50;

export interface LocalEvent {
  name: string;
  payload?: Record<string, string | number | boolean>;
  createdAt: number;
}

/** P0 无后端时的轻量埋点：保留最近 50 条，由 sync 在云同步成功后批量上报 */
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

export function readLocalEvents(): LocalEvent[] {
  try {
    const stored = Taro.getStorageSync(EVENTS_KEY);
    return Array.isArray(stored) ? (stored as LocalEvent[]) : [];
  } catch {
    return [];
  }
}

/**
 * 按时间水位清理已上报事件，保留上传往返期间新写入的埋点，
 * 避免整表置空把并发产生的新埋点一起抹掉。
 */
export function clearLocalEventsBefore(watermark: number): void {
  try {
    const stored = Taro.getStorageSync(EVENTS_KEY);
    if (!Array.isArray(stored)) return;
    Taro.setStorageSync(
      EVENTS_KEY,
      stored.filter((item) => item && typeof item.createdAt === 'number' && item.createdAt > watermark),
    );
  } catch {
    // 忽略清理失败
  }
}
