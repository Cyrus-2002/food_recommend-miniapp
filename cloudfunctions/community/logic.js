/**
 * community 云函数的纯校验逻辑（不依赖 wx-server-sdk，便于本地单测）。
 */

const MAX_IMAGES = 9
const MAX_TEXT = 500
const MAX_RECIPE_ID = 64
const MAX_RECIPE_NAME = 40

/** 去掉控制字符并裁剪到上限；返回空串表示无有效文本 */
function sanitizeText(value, max) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max)
}

/** 图片必须位于本人的 posts/{openid}/ 目录，防止塞入他人或任意文件 ID */
function isValidImageForUser(fileID, openid) {
  if (typeof fileID !== 'string' || !fileID.startsWith('cloud://')) return false
  if (typeof openid !== 'string' || openid.length === 0) return false
  return fileID.includes(`/posts/${openid}/`)
}

function invalid(message) {
  return { ok: false, code: 'INVALID_ARGUMENT', message }
}

/**
 * 发布入参校验：
 * - 图片 1–9 张、不重复、必须归属本人目录
 * - 文字 ≤500 字，允许为空（只发图）
 * - 菜谱可选；一旦关联，必须同时携带菜名快照
 */
function validatePublish(input, openid) {
  if (typeof openid !== 'string' || openid.length === 0) {
    return { ok: false, code: 'NOT_LOGGED_IN', message: '请先完成微信登录' }
  }
  const raw = input && typeof input === 'object' ? input : {}
  const images = Array.isArray(raw.images) ? raw.images : []
  if (images.length === 0) return invalid('至少上传一张作品图')
  if (images.length > MAX_IMAGES) return invalid(`最多上传 ${MAX_IMAGES} 张图片`)
  if (!images.every((fileID) => isValidImageForUser(fileID, openid))) {
    return invalid('图片归属校验失败，请重新上传')
  }
  if (new Set(images).size !== images.length) return invalid('图片不能重复')

  if (raw.text !== undefined && raw.text !== null && typeof raw.text !== 'string') {
    return invalid('文字格式不正确')
  }
  if (typeof raw.text === 'string' && raw.text.length > MAX_TEXT) {
    return invalid(`文字不能超过 ${MAX_TEXT} 字`)
  }
  const text = sanitizeText(raw.text, MAX_TEXT)

  let recipeId
  let recipeName
  if (raw.recipeId !== undefined && raw.recipeId !== null && raw.recipeId !== '') {
    if (typeof raw.recipeId !== 'string' || raw.recipeId.length > MAX_RECIPE_ID) {
      return invalid('关联菜谱不正确')
    }
    recipeName = sanitizeText(raw.recipeName, MAX_RECIPE_NAME)
    if (!recipeName) return invalid('关联菜谱缺少菜名')
    recipeId = raw.recipeId
  }

  return { ok: true, value: { images, text, recipeId, recipeName } }
}

/** 可见性：public + normal 任何人可见；private 仅作者；已删除/封禁一律不可见 */
function canView(post, openid) {
  if (!post) return false
  if (post.status === 'deleted' || post.status === 'blocked') return false
  if (post.visibility === 'public') return true
  return Boolean(openid) && post.openid === openid
}

function canDelete(post, openid) {
  if (!post || !openid) return false
  if (post.status === 'deleted') return false
  return post.openid === openid
}

/** 单页条数：非法回退 fallback，上限 20（云函数单次查询安全上限 100，页面用 20） */
function normalizeLimit(value, fallback = 10, max = 20) {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback
  if (num <= 0) return fallback
  return Math.min(num, max)
}

/** 返回下一轮游标（上一页最后一条的 createdAt）；不足一页表示没有更多 */
function buildNextCursor(posts, limit) {
  if (!Array.isArray(posts) || posts.length < limit) return null
  const last = posts[posts.length - 1]
  return last && typeof last.createdAt === 'number' ? last.createdAt : null
}

module.exports = {
  MAX_IMAGES,
  MAX_TEXT,
  MAX_RECIPE_ID,
  MAX_RECIPE_NAME,
  sanitizeText,
  isValidImageForUser,
  validatePublish,
  canView,
  canDelete,
  normalizeLimit,
  buildNextCursor,
}
