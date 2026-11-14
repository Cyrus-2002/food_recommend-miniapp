/**
 * 结果页分页：174 道菜全量渲染会产生 174 个多层 View 节点，首屏明显卡顿。
 * 每页 20 条，兼顾首屏速度与触底次数（典型 37 条结果只需触底 1 次）。
 */
export const RECIPE_PAGE_SIZE = 20

export function paginate<T>(list: T[], visibleCount: number): T[] {
  return list.slice(0, Math.min(visibleCount, list.length))
}

export function nextVisibleCount(
  current: number,
  total: number,
  pageSize: number = RECIPE_PAGE_SIZE,
): number {
  return Math.min(current + pageSize, total)
}
