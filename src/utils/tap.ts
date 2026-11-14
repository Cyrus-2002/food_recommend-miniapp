const lastTapAt: Record<string, number> = {};

/**
 * 快速连点防护：同一动作在 interval 毫秒内只允许触发一次。
 * 用于跳转、收藏等非幂等操作，避免重复入栈或状态被连点反转。
 */
export function allowTap(key: string, interval = 500): boolean {
  const now = Date.now();
  if (now - (lastTapAt[key] ?? 0) < interval) {
    return false;
  }
  lastTapAt[key] = now;
  return true;
}
