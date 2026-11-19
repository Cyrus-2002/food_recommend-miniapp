import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

// 云函数校验逻辑是纯 CJS 模块（不依赖 wx-server-sdk），可直接在单测中加载
const require = createRequire(import.meta.url)

interface PublishValue {
  images: string[]
  text: string
  recipeId?: string
  recipeName?: string
}

type ValidateResult =
  | { ok: true; value: PublishValue }
  | { ok: false; code: string; message: string }

interface PostFixture {
  openid?: string
  visibility?: string
  status?: string
  createdAt?: number
}

const logic = require('../../cloudfunctions/community/logic.js') as {
  MAX_IMAGES: number
  MAX_TEXT: number
  sanitizeText: (value: unknown, max: number) => string
  isValidImageForUser: (fileID: unknown, openid: string) => boolean
  validatePublish: (input: unknown, openid: string) => ValidateResult
  canView: (post: PostFixture | null, openid: string) => boolean
  canDelete: (post: PostFixture | null, openid: string) => boolean
  normalizeLimit: (value: unknown, fallback?: number, max?: number) => number
  buildNextCursor: (posts: PostFixture[], limit: number) => number | null
}

const openid = 'openid-test'
const imageAt = (index = 0): string => `cloud://env-bucket/posts/${openid}/${index}.jpg`

describe('community 发布入参校验', () => {
  it('没有 openid 一律拒绝', () => {
    const result = logic.validatePublish({ images: [imageAt()] }, '')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('NOT_LOGGED_IN')
  })

  it('没有图片拒绝', () => {
    const result = logic.validatePublish({ images: [], text: '今天下厨' }, openid)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('INVALID_ARGUMENT')
  })

  it('超过 9 张图片拒绝', () => {
    const images = Array.from({ length: logic.MAX_IMAGES + 1 }, (_item, index) => imageAt(index))
    expect(logic.validatePublish({ images }, openid).ok).toBe(false)
  })

  it('图片不在本人目录拒绝（防伪造他人文件 ID）', () => {
    const foreign = 'cloud://env-bucket/posts/other-openid/1.jpg'
    expect(logic.validatePublish({ images: [foreign] }, openid).ok).toBe(false)
    expect(logic.isValidImageForUser(foreign, openid)).toBe(false)
  })

  it('重复图片拒绝', () => {
    expect(logic.validatePublish({ images: [imageAt(), imageAt()] }, openid).ok).toBe(false)
  })

  it('超长文本拒绝', () => {
    const result = logic.validatePublish(
      { images: [imageAt()], text: '下'.repeat(logic.MAX_TEXT + 1) },
      openid,
    )
    expect(result.ok).toBe(false)
  })

  it('合法入参通过，文本去除首尾空白', () => {
    const result = logic.validatePublish({ images: [imageAt()], text: '  番茄炒蛋  ' }, openid)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.images).toEqual([imageAt()])
      expect(result.value.text).toBe('番茄炒蛋')
    }
  })

  it('仅图片、不写文字也允许发布', () => {
    const result = logic.validatePublish({ images: [imageAt()] }, openid)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.text).toBe('')
  })

  it('关联菜谱可选；一旦关联必须携带菜名', () => {
    const withoutRecipe = logic.validatePublish({ images: [imageAt()] }, openid)
    expect(withoutRecipe.ok).toBe(true)
    if (withoutRecipe.ok) {
      expect(withoutRecipe.value.recipeId).toBeUndefined()
    }

    const missingName = logic.validatePublish(
      { images: [imageAt()], recipeId: 'r001' },
      openid,
    )
    expect(missingName.ok).toBe(false)

    const withRecipe = logic.validatePublish(
      { images: [imageAt()], recipeId: 'r001', recipeName: '番茄炒蛋' },
      openid,
    )
    expect(withRecipe.ok).toBe(true)
    if (withRecipe.ok) {
      expect(withRecipe.value.recipeId).toBe('r001')
      expect(withRecipe.value.recipeName).toBe('番茄炒蛋')
    }
  })

  it('文本清洗去掉控制字符', () => {
    expect(logic.sanitizeText('  番\u0000茄\u001f炒蛋  ', 10)).toBe('番茄炒蛋')
  })
})

describe('community 权限与分页', () => {
  it('私有作品仅作者可见', () => {
    const post = { openid, visibility: 'private', status: 'normal' }
    expect(logic.canView(post, openid)).toBe(true)
    expect(logic.canView(post, 'other-openid')).toBe(false)
  })

  it('已删除与封禁作品任何人不可见', () => {
    expect(logic.canView({ openid, visibility: 'private', status: 'deleted' }, openid)).toBe(false)
    expect(logic.canView({ openid, visibility: 'public', status: 'blocked' }, openid)).toBe(false)
    expect(logic.canView(null, openid)).toBe(false)
  })

  it('public + normal 对他人可见（M3 预留语义）', () => {
    expect(logic.canView({ openid, visibility: 'public', status: 'normal' }, 'other')).toBe(true)
  })

  it('非本人删除被拒绝', () => {
    expect(logic.canDelete({ openid, status: 'normal' }, 'other-openid')).toBe(false)
    expect(logic.canDelete({ openid, status: 'normal' }, '')).toBe(false)
    expect(logic.canDelete({ openid, status: 'deleted' }, openid)).toBe(false)
  })

  it('本人在未删除时可删除', () => {
    expect(logic.canDelete({ openid, status: 'normal' }, openid)).toBe(true)
  })

  it('游标：不足一页返回 null，满页取最后一条 createdAt', () => {
    expect(logic.buildNextCursor([{ createdAt: 10 }], 10)).toBeNull()
    expect(logic.buildNextCursor([{ createdAt: 10 }, { createdAt: 6 }], 2)).toBe(6)
  })

  it('单页条数兜底 10、上限 20', () => {
    expect(logic.normalizeLimit(undefined)).toBe(10)
    expect(logic.normalizeLimit(0)).toBe(10)
    expect(logic.normalizeLimit(8)).toBe(8)
    expect(logic.normalizeLimit(100)).toBe(20)
  })
})
