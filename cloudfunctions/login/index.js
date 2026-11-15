const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const users = db.collection('users')

const DEFAULT_NICKNAME = '厨房新手'

function sanitizeNickname(value) {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, 20)
}

function sanitizeAvatar(value) {
  if (typeof value !== 'string') return ''
  return value.startsWith('cloud://') ? value : ''
}

/**
 * 微信登录与资料维护
 * - 默认：用 OPENID 换取/创建用户档案（openid 只在服务端产出，前端不参与拼装）
 * - action = 'updateProfile'：更新昵称/头像（头像需先上传到云存储）
 */
exports.main = async (event = {}) => {
  const { OPENID, UNIONID } = cloud.getWXContext()
  if (!OPENID) {
    return { ok: false, code: 'NO_OPENID', message: '未获取到微信身份，请在微信小程序内登录' }
  }

  const now = Date.now()
  const action = event.action || 'login'
  const existing = await users
    .doc(OPENID)
    .get()
    .then((res) => res.data)
    .catch(() => null)

  if (action === 'updateProfile') {
    if (!existing) {
      return { ok: false, code: 'NOT_LOGGED_IN', message: '请先完成微信登录' }
    }
    const patch = { updatedAt: now }
    const nickname = sanitizeNickname(event.nickname)
    const avatarUrl = sanitizeAvatar(event.avatarUrl)
    if (nickname) patch.nickname = nickname
    if (avatarUrl) patch.avatarUrl = avatarUrl
    await users.doc(OPENID).update({ data: patch })
    return {
      ok: true,
      openid: OPENID,
      user: { ...existing, ...patch },
    }
  }

  if (existing) {
    await users.doc(OPENID).update({ data: { lastLoginAt: now } })
    return {
      ok: true,
      openid: OPENID,
      user: { ...existing, lastLoginAt: now },
    }
  }

  const user = {
    _id: OPENID,
    openid: OPENID,
    unionid: UNIONID || '',
    nickname: DEFAULT_NICKNAME,
    avatarUrl: '',
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  }
  await users.add({ data: user })
  return { ok: true, openid: OPENID, user }
}
