const cloud = require('wx-server-sdk')
const logic = require('./logic')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const users = db.collection('users')

/**
 * 用户数据云同步
 * - action = 'push'：把前端本地快照写入该 openid 的用户文档
 * - action = 'reportEvents'：上报轻量埋点（逐条校验，坏条目丢弃计数）
 * - 其他：读取该 openid 的云端快照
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
    const snapshot = logic.sanitizeSnapshot(event.snapshot)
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

  // 必须在 pull 兜底分支之前显式 return，否则会误返回 ok:true 导致客户端误清埋点
  if (event.action === 'reportEvents') {
    const incoming = Array.isArray(event.events) ? event.events.slice(0, logic.MAX_EVENTS) : []
    const valid = incoming.filter(logic.isValidEvent)
    if (valid.length === 0) {
      return { ok: true, reportedCount: 0 }
    }
    const previous = Array.isArray(existing.events) ? existing.events : []
    const now = Date.now()
    await userRef.update({
      data: {
        events: [...previous, ...valid].slice(-logic.MAX_STORED_EVENTS),
        updatedAt: now,
      },
    })
    // 双端并发 flush 的读改写竞态最多丢一批埋点；埋点为 best-effort 数据，可接受
    return { ok: true, reportedCount: valid.length }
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
