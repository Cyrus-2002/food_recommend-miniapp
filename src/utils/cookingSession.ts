import Taro from '@tarojs/taro';
import { recipeMap } from '../data/recipes';

const COOKING_SESSION_KEY = 'zhecai_cooking_session';

export interface CookingSession {
  recipeId: string;
  stepIndex: number;
  remainingSeconds: number;
  status: 'running' | 'paused' | 'completed';
  updatedAt: number;
}

export function readCookingSession(now = Date.now()): CookingSession | null {
  try {
    const value = Taro.getStorageSync(COOKING_SESSION_KEY) as Partial<CookingSession>;
    if (!value || typeof value !== 'object') return null;
    const recipe = typeof value.recipeId === 'string' ? recipeMap[value.recipeId] : undefined;
    if (!recipe) return null;
    const rawStepIndex = value.stepIndex;
    const stepIndex = Math.min(
      recipe.steps.length - 1,
      Math.max(
        0,
        typeof rawStepIndex === 'number' && Number.isFinite(rawStepIndex)
          ? Math.floor(rawStepIndex)
          : 0,
      ),
    );
    const updatedAt =
      typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt)
        ? value.updatedAt
        : now;
    const elapsed = value.status === 'running' ? Math.max(0, Math.floor((now - updatedAt) / 1000)) : 0;
    const remaining =
      typeof value.remainingSeconds === 'number' && Number.isFinite(value.remainingSeconds)
        ? value.remainingSeconds
        : 0;
    return {
      recipeId: recipe.id,
      stepIndex,
      remainingSeconds: Math.max(0, remaining - elapsed),
      status:
        value.status === 'paused' || value.status === 'completed' || value.status === 'running'
          ? value.status
          : 'paused',
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

export function saveCookingSession(session: CookingSession): void {
  try {
    Taro.setStorageSync(COOKING_SESSION_KEY, session);
  } catch {
    // 存储失败不阻塞做饭流程
  }
}

export function clearCookingSession(): void {
  try {
    Taro.removeStorageSync(COOKING_SESSION_KEY);
  } catch {
    // 忽略清理失败
  }
}
