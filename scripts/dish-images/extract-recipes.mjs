// 从 src/data/recipes*.ts 正则提取菜谱清单（id/名称/前两个主料），
// 供 generate.mjs 构建生图 prompt。纯静态解析，不引入 TS 运行时。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_COUNT = 174;

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

/** 食材 id -> 名称（解析 ingredients.ts 的 ing(...) 工厂调用） */
function buildIngredientNames() {
  const names = new Map();
  const text = read('src/data/ingredients.ts');
  const pattern = /ing\('([a-z_]+)',\s*'([^']+)'/g;
  let match = pattern.exec(text);
  while (match) {
    names.set(match[1], match[2]);
    match = pattern.exec(text);
  }
  return names;
}

/** 解析单个 recipes 文件中的全部菜谱对象 */
function extractFromFile(fileName, ingredientNames) {
  const text = read(fileName);
  const recipes = [];
  const header = /id: '(r\d+)',\s*\n\s*name: '([^']+)'/g;
  let headerMatch = header.exec(text);
  while (headerMatch) {
    const [, id, name] = headerMatch;
    // 主料取该菜谱对象内前两个 pick(...)（主料按数据约定总是 pick 形式）
    const sectionEnd = text.indexOf('steps: [', headerMatch.index);
    const section = text.slice(headerMatch.index, sectionEnd > 0 ? sectionEnd : headerMatch.index + 1200);
    const ingredients = [];
    const pickPattern = /pick\('([a-z_]+)'/g;
    let pickMatch = pickPattern.exec(section);
    while (pickMatch && ingredients.length < 2) {
      const name2 = ingredientNames.get(pickMatch[1]);
      if (name2 && !ingredients.includes(name2)) ingredients.push(name2);
      pickMatch = pickPattern.exec(section);
    }
    recipes.push({ id, name, ingredients });
    headerMatch = header.exec(text);
  }
  return recipes;
}

export function buildManifest() {
  const ingredientNames = buildIngredientNames();
  if (ingredientNames.size === 0) throw new Error('ingredients.ts 解析失败');
  const files = [1, 2, 3, 4, 5, 6].map((n) => `src/data/recipes${n}.ts`);
  const recipes = files
    .flatMap((file) => extractFromFile(file, ingredientNames))
    .sort((a, b) => a.id.localeCompare(b.id));

  const ids = new Set(recipes.map((item) => item.id));
  if (ids.size !== recipes.length) throw new Error('菜谱 id 存在重复');
  if (recipes.length !== EXPECTED_COUNT) {
    throw new Error(`菜谱数量 ${recipes.length} ≠ 期望 ${EXPECTED_COUNT}`);
  }
  return {
    generatedAt: new Date().toISOString(),
    count: recipes.length,
    promptTemplate:
      '中式家常菜美食摄影，{name}（主料：{ingredients}），45度俯拍，白底青花瓷盘，自然侧光，浅景深，色彩自然，构图居中，干净浅色背景，无文字，无水印',
    recipes,
  };
}

export function writeManifest(outputPath) {
  const manifest = buildManifest();
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const manifest = writeManifest(join(root, 'dish-images', 'manifest.json'));
  console.log(`✓ 提取 ${manifest.count} 道菜 -> dish-images/manifest.json`);
  console.log(`  示例: ${JSON.stringify(manifest.recipes[0])}`);
}
