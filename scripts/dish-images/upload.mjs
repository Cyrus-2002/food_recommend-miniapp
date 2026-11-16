// 上传 dish-images/*.jpg 到微信云存储并生成 src/data/dishImages.ts：
//   npm run upload:dish-images
// 需要环境变量（腾讯云 API 密钥，云开发控制台/腾讯云控制台可获取）：
//   TCB_SECRET_ID / TCB_SECRET_KEY / TCB_ENV_ID
// 上传后请确认云存储权限为「所有用户可读」，否则图片无法公开访问。
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = join(scriptDir, '..', '..');
const imagesDir = join(root, 'dish-images');

const secretId = process.env.TCB_SECRET_ID;
const secretKey = process.env.TCB_SECRET_KEY;
const envId = process.env.TCB_ENV_ID;
if (!secretId || !secretKey || !envId) {
  console.error('缺少 TCB_SECRET_ID / TCB_SECRET_KEY / TCB_ENV_ID 环境变量');
  console.error('获取方式：腾讯云控制台「访问管理 -> API 密钥」+ 云开发环境 ID（.env 的 TARO_APP_CLOUD_ENV）');
  process.exit(1);
}

const files = readdirSync(imagesDir).filter((name) => /^r\d{3}\.jpg$/.test(name));
if (files.length === 0) {
  console.error('dish-images/ 下没有 rNNN.jpg，请先运行 npm run gen:dish-images');
  process.exit(1);
}
console.log(`待上传 ${files.length} 张`);

const CloudBase = (await import('@cloudbase/manager-node')).default;
const app = new CloudBase({ secretId, secretKey, envId });
const { storage } = app;

// 并发 5 上传
const uploaded = [];
let done = 0;
const tasks = files.map((name) => async () => {
  const cloudPath = `dish-images/${name}`;
  const fileID = await storage.uploadFile({
    localPath: join(imagesDir, name),
    cloudPath,
  });
  if (typeof fileID !== 'string' || !fileID.startsWith('cloud://')) {
    throw new Error(`${name} 上传返回异常: ${String(fileID).slice(0, 120)}`);
  }
  done += 1;
  console.log(`[${done}/${files.length}] ${cloudPath}`);
  uploaded.push({ id: name.replace(/\.jpg$/, ''), fileID });
});
// 简易并发池
let cursor = 0;
async function lane() {
  while (cursor < tasks.length) {
    const task = tasks[cursor];
    cursor += 1;
    await task();
  }
}
await Promise.all(Array.from({ length: Math.min(5, tasks.length) }, lane));

// cloud://{envId}.{bucket}/{path} -> https://{bucket}.tcb.qcloud.la/{path}
function fileIDToHttps(fileID) {
  const match = fileID.match(/^cloud:\/\/[^.]+\.([^/]+)\/(.+)$/);
  if (!match) throw new Error(`无法换算公网地址: ${fileID}`);
  return `https://${match[1]}.tcb.qcloud.la/${match[2]}`;
}

uploaded.sort((a, b) => a.id.localeCompare(b.id));
const lines = uploaded.map((item) => `  '${item.id}': '${fileIDToHttps(item.fileID)}',`);
const ts = `// 由 scripts/dish-images/upload.mjs 自动生成，请勿手改。
// 每道菜的专属配图（微信云存储公网地址）；缺失的 id 由 utils/images.ts 回退到分类占位图。
export const dishImageUrl: Record<string, string> = {
${lines.join('\n')}
};
`;
writeFileSync(join(root, 'src', 'data', 'dishImages.ts'), ts, 'utf8');

console.log(`\n✓ 已上传 ${uploaded.length} 张，并生成 src/data/dishImages.ts（${uploaded.length} 条）`);
console.log('  示例:', fileIDToHttps(uploaded[0].fileID));
console.log('  请到云开发控制台确认存储权限为「所有用户可读」，并在开发者工具中重新编译查看效果。');
