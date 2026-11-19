const cloud = require('wx-server-sdk')
const logic = require('./logic')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const posts = db.collection('posts')
const users = db.collection('users')

/**
 * 内容安全开关：个人主体暂未开通 msgSecCheck / mediaCheckAsync，
 * M1 的私有作品跳过；主体升级后置 true 并在 publish 内接审核，其余逻辑零改动。
 */
const CONTENT_CHECK = false

function fail(code, message) {
  return { ok: false, code, message }
}

function ok(data) {
  return { ok: true, ...data }
}

function isCollectionMissing(error) {
  const raw = error || {}
  return (
    raw.errCode === -502005 ||
    /collection.*not\s*exist|集合.*不存在|Db or Table not exist/i.test(String(raw.errMsg || raw.message || ''))
  )
}

/** 发布：服务端产出 openid 与作者快照，前端不能伪造作者身份 */
async function publish(event, openid) {
  const checked = logic.validatePublish(event, openid)
  if (!checked.ok) return checked

  const user = await users
    .doc(openid)
    .get()
    .then((res) => res.data)
    .catch(() => null)
  if (!user) return fail('NOT_LOGGED_IN', '请先完成微信登录')

  const now = Date.now()
  const doc = {
    openid,
    nickname: typeof user.nickname === 'string' && user.nickname ? user.nickname : '厨房新手',
    avatarUrl: typeof user.avatarUrl === 'string' ? user.avatarUrl : '',
    images: checked.value.images,
    text: checked.value.text,
    recipeId: checked.value.recipeId || '',
    recipeName: checked.value.recipeName || '',
    // M1 全部私有，仅作者本人可见；M3 依开关与审核结果改为 public
    visibility: 'private',
    status: 'normal',
    likeCount: 0,
    likeOpenids: [],
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  // TODO(M3): CONTENT_CHECK 为 true 时在此调用 msgSecCheck / mediaCheckAsync
  const result = await posts.add({ data: doc })
  return ok({ postId: result._id })
}

/** 我的作品：按 createdAt 降序游标分页，排除软删 */
async function myPosts(event, openid) {
  const limit = logic.normalizeLimit(event.limit)
  const cursor = typeof event.cursor === 'number' && event.cursor > 0 ? event.cursor : 0
  const where = { openid, status: _.neq('deleted') }
  if (cursor > 0) where.createdAt = _.lt(cursor)
  const result = await posts.where(where).orderBy('createdAt', 'desc').limit(limit).get()
  const list = result.data || []
  return ok({ posts: list, nextCursor: logic.buildNextCursor(list, limit) })
}

/** 单帖详情：M1 私有帖仅作者可见，不可见与不存在统一返回 NOT_FOUND，避免泄露存在性 */
async function postDetail(event, openid) {
  const id = typeof event.id === 'string' ? event.id : ''
  if (!id) return fail('INVALID_ARGUMENT', '缺少作品 id')
  const post = await posts
    .doc(id)
    .get()
    .then((res) => res.data)
    .catch(() => null)
  if (!logic.canView(post, openid)) return fail('NOT_FOUND', '作品不存在或已删除')
  return ok({ post })
}

/** 删除：软删 status='deleted'，仅作者本人 */
async function deletePost(event, openid) {
  const id = typeof event.id === 'string' ? event.id : ''
  if (!id) return fail('INVALID_ARGUMENT', '缺少作品 id')
  const post = await posts
    .doc(id)
    .get()
    .then((res) => res.data)
    .catch(() => null)
  if (!post) return fail('NOT_FOUND', '作品不存在或已删除')
  if (!logic.canDelete(post, openid)) return fail('FORBIDDEN', '只能删除自己的作品')
  await posts.doc(id).update({ data: { status: 'deleted', updatedAt: Date.now() } })
  return ok({})
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return fail('NO_OPENID', '未获取到微信身份')

  const action = event.action || 'myPosts'
  try {
    if (action === 'publish') return await publish(event, OPENID)
    if (action === 'myPosts') return await myPosts(event, OPENID)
    if (action === 'postDetail') return await postDetail(event, OPENID)
    if (action === 'deletePost') return await deletePost(event, OPENID)
    return fail('INVALID_ACTION', '未知操作')
  } catch (error) {
    if (isCollectionMissing(error)) {
      return fail('COLLECTION_MISSING', '请先在云开发控制台创建 posts 集合')
    }
    console.error('[community]', action, error)
    return fail('INTERNAL', '服务繁忙，请稍后重试')
  }
}
