const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const users = db.collection('users')

const MAX_LIST = 500
const MAX_TEXT = 200

function isStringArray(value, max = MAX_LIST) {
  return Array.isArray(value) && value.length <= max && value.every((item) => typeof item === 'string')
}

function isValidFridge(value) {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LIST &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.ingredientId === 'string' &&
        typeof item.addedAt === 'number' &&
        (item.expiresAt === undefined || typeof item.expiresAt === 'number'),
    )
  )
}

function isValidShopping(value) {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LIST &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.ingredientId === 'string' &&
        typeof item.amount === 'string' &&
        item.amount.length <= MAX_TEXT &&
        isStringArray(item.fromRecipeIds) &&
        typeof item.checked === 'boolean' &&
        typeof item.addedAt === 'number',
    )
  )
}

function isValidProfile(value) {
  if (!value || typeof value !== 'object') return false
  return (
    typeof value.spice === 'number' &&
    isStringArray(value.avoidIngredientIds) &&
    isStringArray(value.avoidCategories) &&
    typeof value.skill === 'string' &&
    typeof value.goal === 'string'
  )
}

function sanitizeSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null
  const { fridge, favorites, shopping, profile, dataUpdatedAt } = snapshot
  if (!isValidFridge(fridge)) return null
  if (!isStringArray(favorites)) return null
  if (!isValidShopping(shopping)) return null
  if (!isValidProfile(profile)) return null
  if (typeof dataUpdatedAt !== 'number') return null
  return { fridge, favorites, shopping, profile, dataUpdatedAt }
}

/**
 * 用户数据云同步
 * - action = 'push'：把前端本地快照写入该 openid 的用户文档
 * - action = 'pull'：读取该 openid 的云端快照
 */
exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) {
    return { ok: false, code: 'NO_OPENID', message: '未获取到微信身份' }
  }

  const userRef = users.doc(OPENID)
  const existing = await userRef
    .get()
    .then((res) => res.data)
    .catch(() => null)

  if (!existing) {
    return { ok: false, code: 'NOT_LOGGED_IN', message: '请先完成微信登录' }
  }

  if (event.action === 'push') {
    const snapshot = sanitizeSnapshot(event.snapshot)
    if (!snapshot) {
      return { ok: false, code: 'INVALID_SNAPSHOT', message: '同步数据格式不正确' }
    }
    const now = Date.now()
    await userRef.update({
      data: {
        snapshot,
        snapshotUpdatedAt: now,
        updatedAt: now,
      },
    })
    return { ok: true, snapshotUpdatedAt: now }
  }

  return {
    ok: true,
    snapshot: existing.snapshot || null,
    snapshotUpdatedAt: existing.snapshotUpdatedAt || 0,
    user: {
      openid: existing.openid,
      nickname: existing.nickname,
      avatarUrl: existing.avatarUrl,
    },
  }
}
