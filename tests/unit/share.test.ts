import { describe, expect, it } from 'vitest'
import { buildIndexShareTitle, buildRecipeShareTitle } from '../../src/utils/share'
import { statusMeta } from '../../src/utils/recommend'
import type { MatchStatus } from '../../src/utils/recommend'

describe('分享标题口径', () => {
  const statuses: MatchStatus[] = ['ready', 'near', 'far']

  it.each(statuses)('%s 状态使用 statusMeta 的同一文案', (status) => {
    const title = buildRecipeShareTitle('番茄炒蛋', status)
    expect(title).toBe(`番茄炒蛋 · ${statusMeta[status].label}`)
  })

  it('菜名在前，状态在后，不含 emoji', () => {
    const title = buildRecipeShareTitle('鱼香茄子', 'near')
    expect(title.startsWith('鱼香茄子 · ')).toBe(true)
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(title)).toBe(false)
  })

  it('首页分享标题体现产品定位', () => {
    expect(buildIndexShareTitle()).toContain('食材')
  })

  it('首页分享标题用合并池计数：备菜空 + 冰箱有菜仍能出推荐', () => {
    expect(buildIndexShareTitle([], { fridge: ['p_egg', 'v_tomato'] })).toContain('我家冰箱有 2 样菜')
  })

  it('合并池跨表别名去重后计数', () => {
    expect(buildIndexShareTitle(['土豆'], { fridge: ['马铃薯'] })).toContain('我家冰箱有 1 样菜')
  })
})
