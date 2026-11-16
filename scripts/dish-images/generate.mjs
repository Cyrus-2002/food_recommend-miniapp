// 批量生成 174 张菜品专属配图：
//   IMAGE_API_KEY=xxx npm run gen:dish-images [-- --provider zhipu --model cogview-3-flash --limit 5]
// 默认智谱 CogView-4；--provider dashscope / volcengine 可切换。
// 断点续跑：输出目录已存在的目标文件自动跳过；--force 强制重生成。
// -n 2 候选模式：输出 dish-images/choices/{id}-{n}.jpg，人工挑选后改名到 dish-images/{id}.jpg。
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadPromptMap, buildDishPrompt } from './prompts.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outDir = join(scriptDir, '..', '..', 'dish-images');
const choicesDir = join(outDir, 'choices');
const OUT_WIDTH = 1200;
const OUT_HEIGHT = 832; // 1.44:1，对齐详情页头图比例

// ---------- 参数 ----------
const argv = process.argv.slice(2);
const getArg = (flag) => {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
};

const providerName = getArg('--provider') ?? process.env.IMAGE_PROVIDER ?? 'zhipu';
const model = getArg('--model');
const promptsPath =
  getArg('--prompts') ?? join(scriptDir, '..', '..', '..', 'zai', '04-菜名库与图片提示词.csv');
const candidates = Math.max(1, Number(getArg('-n') ?? 1));
const limit = Number(getArg('--limit') ?? Number.POSITIVE_INFINITY);
const onlyArg = getArg('--only');
const onlySet = onlyArg ? new Set(onlyArg.split(',')) : null;
const force = argv.includes('--force');
const apiKey = process.env.IMAGE_API_KEY;

if (!apiKey) {
  console.error('缺少 IMAGE_API_KEY 环境变量（对应平台的 API Key）');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(url, options = {}, timeoutMs = 90_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Provider 适配器（统一返回图片临时下载地址） ----------
const providers = {
  async zhipu(prompt) {
    const response = await fetchWithTimeout('https://open.bigmodel.cn/api/paas/v4/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: model ?? 'cogview-4', prompt, size: '1152x864' }),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(`zhipu ${response.status}: ${JSON.stringify(json).slice(0, 200)}`);
    return json.data[0].url;
  },

  async dashscope(prompt) {
    // 通义万相为异步任务：创建 -> 轮询
    const create = await fetchWithTimeout(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-DashScope-Async': 'enable',
        },
        body: JSON.stringify({
          model: model ?? 'wan2.6-t2i-flash',
          input: { prompt },
          parameters: { size: '1344*768', n: 1 },
        }),
      },
    );
    const created = await create.json();
    if (!create.ok) throw new Error(`dashscope ${create.status}: ${JSON.stringify(created).slice(0, 200)}`);
    const taskId = created.output?.task_id;
    for (let polled = 0; polled < 60; polled += 1) {
      await sleep(3000);
      const poll = await fetchWithTimeout(`https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const status = await poll.json();
      if (status.output?.task_status === 'SUCCEEDED') return status.output.results[0].url;
      if (status.output?.task_status === 'FAILED' || status.output?.task_status === 'CANCELED') {
        throw new Error(`dashscope task failed: ${JSON.stringify(status.output).slice(0, 200)}`);
      }
    }
    throw new Error('dashscope task 轮询超时');
  },

  async volcengine(prompt) {
    const response = await fetchWithTimeout('https://ark.cn-beijing.volces.com/api/v3/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model ?? 'doubao-seedream-4-0-250828',
        prompt,
        response_format: 'url',
        size: '2K',
      }),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(`volcengine ${response.status}: ${JSON.stringify(json).slice(0, 200)}`);
    return json.data[0].url;
  },
};

const generate = providers[providerName];
if (!generate) {
  console.error(`未知 provider: ${providerName}（可选 zhipu / dashscope / volcengine）`);
  process.exit(1);
}

// ---------- 单张生成 + 压缩（含重试） ----------
async function generateOne(recipe, prompt, outFile) {
  if (existsSync(outFile) && !force) return { id: recipe.id, status: 'skipped' };

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const url = await generate(prompt);
      const imageResponse = await fetchWithTimeout(url, {}, 120_000);
      if (!imageResponse.ok) throw new Error(`下载图片失败 ${imageResponse.status}`);
      const buffer = Buffer.from(await imageResponse.arrayBuffer());
      // 裁掉底部水印条（CogView 默认在右下角加「AI生成」角标；如已在
      // 智谱平台签署免责声明并启用 watermark=false，此裁切仅轻微收窄构图）
      const meta = await sharp(buffer).metadata();
      const stripHeight = Math.round((meta.height ?? 0) * 0.09);
      const body =
        stripHeight > 0 && (meta.width ?? 0) > 0
          ? await sharp(buffer)
              .extract({ left: 0, top: 0, width: meta.width, height: (meta.height ?? 0) - stripHeight })
              .toBuffer()
          : buffer;
      await sharp(body)
        .resize(OUT_WIDTH, OUT_HEIGHT, { fit: 'cover', position: 'centre' })
        .jpeg({ quality: 75, mozjpeg: true })
        .toFile(outFile);
      const sizeKB = Math.round(statSync(outFile).size / 1024);
      return { id: recipe.id, status: 'ok', kb: sizeKB };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(2000 * attempt);
    }
  }
  return { id: recipe.id, status: 'failed', error: String(lastError).slice(0, 200) };
}

// 简易并发池
async function runPool(tasks, worker, concurrency) {
  const results = [];
  let cursor = 0;
  async function lane() {
    while (cursor < tasks.length) {
      const task = tasks[cursor];
      cursor += 1;
      results.push(await worker(task));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, lane));
  return results;
}

async function main() {
  const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));
  mkdirSync(choicesDir, { recursive: true });

  let recipes = manifest.recipes;
  if (onlySet) recipes = recipes.filter((recipe) => onlySet.has(recipe.id));
  recipes = recipes.slice(0, limit);

  const promptMap = loadPromptMap(promptsPath);
  const csvHits = recipes.filter((recipe) => promptMap.byName.has(recipe.name));
  const fallbackRecipes = recipes.filter((recipe) => !promptMap.byName.has(recipe.name));
  console.log(
    `provider=${providerName} model=${model ?? '(默认)'} 目标 ${recipes.length} 张 × ${candidates} 候选，并发 4`,
  );
  console.log(
    `prompt 库：CSV 命中 ${csvHits.length}/${recipes.length}（共 ${promptMap.byName.size} 条），回退内置模板 ${fallbackRecipes.length}`,
  );
  if (fallbackRecipes.length > 0) {
    console.log('  未命中:', fallbackRecipes.map((recipe) => `${recipe.id}${recipe.name}`).join('、'));
  }

  const tasks = recipes.flatMap((recipe) => {
    const { prompt } = buildDishPrompt(recipe, promptMap, manifest.promptTemplate);
    return Array.from({ length: candidates }, (_unused, index) => ({
      recipe,
      prompt,
      outFile:
        candidates > 1
          ? join(choicesDir, `${recipe.id}-${index + 1}.jpg`)
          : join(outDir, `${recipe.id}.jpg`),
    }));
  });

  const startedAt = Date.now();
  let done = 0;
  const results = await runPool(tasks, async (task) => {
    const result = await generateOne(task.recipe, task.prompt, task.outFile);
    done += 1;
    const tail = result.status === 'ok' ? `${result.kb}KB` : result.status;
    console.log(`[${done}/${tasks.length}] ${result.id} ${tail}`);
    return result;
  }, 4);

  const ok = results.filter((item) => item.status === 'ok');
  const skipped = results.filter((item) => item.status === 'skipped');
  const failed = results.filter((item) => item.status === 'failed');
  writeFileSync(
    join(outDir, 'report.json'),
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        provider: providerName,
        ok: ok.length,
        skipped: skipped.length,
        failed: failed.length,
        failures: failed,
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `\n完成：成功 ${ok.length} · 跳过 ${skipped.length} · 失败 ${failed.length}，耗时 ${Math.round((Date.now() - startedAt) / 1000)}s`,
  );
  if (failed.length > 0) {
    console.log('失败清单（重跑本命令断点续跑）：');
    failed.forEach((item) => console.log(`  ${item.id}: ${item.error}`));
    process.exitCode = 1;
  }
  if (candidates > 1) {
    console.log(`候选图在 dish-images/choices/，挑选后重命名为 dish-images/{id}.jpg 再执行上传。`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
