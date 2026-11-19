import Taro from '@tarojs/taro';
import { describeCloudError, hasCloudApi, initCloud } from './cloud';
import { readAuth } from './auth';

export const MAX_POST_IMAGES = 9;
export const MAX_POST_TEXT = 500;

export type PostVisibility = 'private' | 'public';
export type PostStatus = 'normal' | 'deleted' | 'blocked' | 'reported';

/** posts 集合的客户端视图（M1 只读写私有作品，字段按 M3 社区帖子预留） */
export interface CommunityPost {
  _id: string;
  openid: string;
  nickname: string;
  avatarUrl: string;
  images: string[];
  text: string;
  recipeId?: string;
  recipeName?: string;
  visibility: PostVisibility;
  status: PostStatus;
  likeCount: number;
  commentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PostListPage {
  posts: CommunityPost[];
  nextCursor: number | null;
}

export interface PublishPostInput {
  images: string[];
  text?: string;
  recipeId?: string;
  recipeName?: string;
}

export class CommunityError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CommunityError';
    this.code = code;
  }
}

interface CloudResult {
  ok?: boolean;
  code?: string;
  message?: string;
  postId?: string;
  post?: CommunityPost;
  posts?: CommunityPost[];
  nextCursor?: number | null;
}

const CLOUD_UNAVAILABLE_MSG = '作品功能需在微信小程序内使用';

/** 作品功能依赖云开发，H5 端不可用 */
export const isCommunityAvailable = (): boolean => hasCloudApi();

/** 去掉控制字符并裁剪到上限，与服务端 sanitizeText 保持同一口径 */
export function sanitizePostText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_POST_TEXT);
}

async function callCommunity(data: Record<string, unknown>): Promise<CloudResult> {
  if (!hasCloudApi()) throw new CommunityError('CLOUD_UNAVAILABLE', CLOUD_UNAVAILABLE_MSG);
  initCloud();
  try {
    const response = await Taro.cloud.callFunction({ name: 'community', data });
    const result = (response.result ?? {}) as CloudResult;
    if (!result.ok) {
      throw new CommunityError(result.code || 'COMMUNITY_FAILED', result.message || '操作失败，请稍后重试');
    }
    return result;
  } catch (error) {
    if (error instanceof CommunityError) throw error;
    throw new CommunityError('CLOUD_ERROR', describeCloudError(error, '操作失败，请检查网络后重试'));
  }
}

/** 作品图上传到 posts/{openid}/ 目录，服务端会校验归属前缀 */
export async function uploadPostImage(tempFilePath: string, index: number): Promise<string> {
  const current = readAuth();
  if (!current) throw new CommunityError('NOT_LOGGED_IN', '请先完成微信登录');
  if (!hasCloudApi()) throw new CommunityError('CLOUD_UNAVAILABLE', CLOUD_UNAVAILABLE_MSG);
  initCloud();
  const extension = tempFilePath.split('.').pop() || 'jpg';
  const cloudPath = `posts/${current.openid}/${Date.now()}-${index}.${extension}`;
  try {
    const response = await Taro.cloud.uploadFile({ cloudPath, filePath: tempFilePath });
    return response.fileID;
  } catch (error) {
    throw new CommunityError('UPLOAD_FAILED', describeCloudError(error, '图片上传失败，请重试'));
  }
}

/** 移除草稿图时尽力清理已上传文件；失败不影响本地交互 */
export function discardPostImage(fileID: string): void {
  const cloud = Taro.cloud as unknown as {
    deleteFile?: (options: { fileList: string[] }) => Promise<unknown>;
  };
  try {
    cloud.deleteFile?.({ fileList: [fileID] }).catch(() => undefined);
  } catch {
    // 清理失败留给后续人工处理，不阻塞用户
  }
}

export async function publishPost(input: PublishPostInput): Promise<string> {
  const result = await callCommunity({
    action: 'publish',
    images: input.images,
    text: sanitizePostText(input.text ?? ''),
    recipeId: input.recipeId,
    recipeName: input.recipeName,
  });
  if (!result.postId) throw new CommunityError('INVALID_RESPONSE', '发布失败，请稍后重试');
  return result.postId;
}

export async function fetchMyPosts(cursor: number | null = null, limit = 10): Promise<PostListPage> {
  if (!readAuth()) throw new CommunityError('NOT_LOGGED_IN', '请先完成微信登录');
  const result = await callCommunity({ action: 'myPosts', cursor: cursor ?? 0, limit });
  return { posts: result.posts ?? [], nextCursor: result.nextCursor ?? null };
}

/** 详情不强制本地登录：M1 由服务端按作者身份判定可见性 */
export async function fetchPostDetail(id: string): Promise<CommunityPost> {
  const result = await callCommunity({ action: 'postDetail', id });
  if (!result.post) throw new CommunityError('NOT_FOUND', '作品不存在或已删除');
  return result.post;
}

export async function deletePost(id: string): Promise<void> {
  if (!readAuth()) throw new CommunityError('NOT_LOGGED_IN', '请先完成微信登录');
  await callCommunity({ action: 'deletePost', id });
}
