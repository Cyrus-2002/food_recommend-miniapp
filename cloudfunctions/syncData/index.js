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
        // 新版客户端上送纯 id 字符串；旧版对象条目（含多余字段）继续放行
        typeof item === 'string' ||
        (item && typeof item === 'object' && typeof item.ingredientId === 'string'),
    )
  )
}

// 「我的冰箱」纯 id 列表：字符串数组、条数与单条长度均设上限，
// 无单条上限会被超长字符串顶爆 512KB 文档上限，导致该用户同步永久卡死
function isValidFridgeList(value) {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LIST &&
    value.every((item) => typeof item === 'string' && item.length <= MAX_TEXT)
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

// 各数据域写入时间戳（可选；旧版客户端不携带）
function isValidStamps(value) {
  if (value === undefined || value === null) return true
  if (!value || typeof value !== 'object') return false
  return ['fridge', 'fridgeList', 'favorites', 'shopping', 'profile'].every(
    (key) => value[key] === undefined || typeof value[key] === 'number',
  )
}

function sanitizeSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null
  const { fridge, favorites, shopping, profile, stamps, dataUpdatedAt, fridgeList } = snapshot
  if (!isValidFridge(fridge)) return null
  // 顺手补 favorites 单条长度上限（存量隐患）：菜谱 id 为短 slug，200 足够
  if (!isStringArray(favorites) || favorites.some((id) => id.length > MAX_TEXT)) return null
  if (!isValidShopping(shopping)) return null
  if (!isValidProfile(profile)) return null
  if (!isValidStamps(stamps)) return null
  if (typeof dataUpdatedAt !== 'number') return null
  // 旧版客户端不携带 fridgeList，宽松透传为空数组，避免拒掉存量快照
  const normalizedFridgeList = fridgeList ?? []
  if (!isValidFridgeList(normalizedFridgeList)) return null
  return {
    fridge,
    favorites,
    shopping,
    profile,
    fridgeList: normalizedFridgeList,
    stamps: stamps || undefined,
    dataUpdatedAt,
  }
}

const MAX_EVENTS = 50
const MAX_STORED_EVENTS = 200
const MAX_EVENT_PAYLOAD_KEYS = 8
const MAX_EVENT_TEXT = 128

function isValidEventPayload(value) {
  if (value === undefined) return true
  if (!value || typeof value !== 'object') return false
  const keys = Object.keys(value)
  if (keys.length > MAX_EVENT_PAYLOAD_KEYS) return false
  return keys.every((key) => {
    const item = value[key]
    if (typeof item === 'number') return Number.isFinite(item)
    if (typeof item === 'boolean') return true
    if (typeof item === 'string') return item.length <= MAX_EVENT_TEXT
    return false
  })
}

function isValidEvent(value) {
  if (!value || typeof value !== 'object') return false
  if (typeof value.name !== 'string' || value.name.length === 0 || value.name.length > 64) return false
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt) || value.createdAt <= 0) {
    return false
  }
  return isValidEventPayload(value.payload)
}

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

  // 必须在 pull 兜底分支之前显式 return，否则会误返回 ok:true 导致客户端误清埋点
  if (event.action === 'reportEvents') {
    const incoming = Array.isArray(event.events) ? event.events.slice(0, MAX_EVENTS) : []
    const valid = incoming.filter(isValidEvent)
    if (valid.length === 0) {
      return { ok: true, reportedCount: 0 }
    }
    const previous = Array.isArray(existing.events) ? existing.events : []
    const now = Date.now()
    await userRef.update({
      data: {
        events: [...previous, ...valid].slice(-MAX_STORED_EVENTS),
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
