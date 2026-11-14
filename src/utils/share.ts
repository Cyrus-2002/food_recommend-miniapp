import type { MatchStatus } from './recommend';
import { statusMeta } from './recommend';

/** 详情页分享标题：菜名 + 与页面完全一致的状态文案 */
export function buildRecipeShareTitle(recipeName: string, status: MatchStatus): string {
  return `${recipeName} · ${statusMeta[status].label}`;
}

export function buildIndexShareTitle(): string {
  return '看看手头这些食材能做什么菜';
}
