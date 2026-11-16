// 解析 zai/04-菜名库与图片提示词.csv，按菜名映射主体提示词，
// 并按 03-美食图片生成指南.md 的统一风格模板拼装最终 prompt。
// CSV 可能在仓库外（默认 ../zai/ 相对仓库根），路径可用 --prompts 覆盖。
import { existsSync, readFileSync } from 'node:fs';

/** RFC4180 风格 CSV 解析：支持引号包裹字段内的逗号/换行/双引号转义 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** 统一风格模板（来自 03-美食图片生成指南.md，勿改写） */
const STYLE_TEMPLATE =
  '，专业美食摄影，45度俯拍构图，白色陶瓷餐具，浅色原木桌面，柔和自然窗光从左侧照入，食物表面自然油润光泽，微微升腾的热气，浅景深背景虚化，米白色极简背景，色彩鲜活自然，杂志封面级质感，8K超高清细节';

/** 指南第四节的一致性技巧：汤面用侧 45 度、炖焖热气浓郁、凉菜清爽冰感 */
function applyVariants(prompt, category, name) {
  let result = prompt;
  const haystack = `${category}${name}`;
  if (/汤|面|粥|粉/.test(haystack)) {
    result = result.replace('45度俯拍构图', '侧45度视角，突出汤面层次');
  }
  if (/炖|焖|煲|火锅/.test(haystack)) {
    result = result.replace('微微升腾的热气', '浓郁升腾的热气');
  } else if (/凉菜|凉拌|冰/.test(haystack)) {
    result = result.replace('微微升腾的热气', '清爽冰感');
  }
  return result;
}

/**
 * 加载 CSV 菜名 -> 主体提示词映射。同名条目取最先出现的。
 * 返回 { byName: Map<菜名, {category, prompt}> }
 */
export function loadPromptMap(csvPath) {
  if (!existsSync(csvPath)) return { byName: new Map() };
  const rows = parseCsv(readFileSync(csvPath, 'utf8'));
  if (rows.length < 2) return { byName: new Map() };
  const header = rows[0];
  const nameCol = header.indexOf('菜名');
  const cnCol = header.indexOf('中文主体提示词');
  const catCol = header.indexOf('分类');
  if (nameCol < 0 || cnCol < 0) return { byName: new Map() };

  const byName = new Map();
  for (const row of rows.slice(1)) {
    const name = (row[nameCol] ?? '').trim();
    const prompt = (row[cnCol] ?? '').trim();
    if (!name || !prompt || byName.has(name)) continue;
    byName.set(name, { category: catCol >= 0 ? (row[catCol] ?? '').trim() : '', prompt });
  }
  return { byName };
}

/**
 * 组装最终 prompt：CSV 命中 -> 手工主体词 + 风格模板（含分型变体）；
 * 未命中 -> 菜名+主料自动组主体词，拼同一条风格模板，保证全局风格统一。
 */
export function buildDishPrompt(recipe, promptMap, _fallbackTemplate) {
  const entry = promptMap.byName.get(recipe.name);
  if (entry) {
    return {
      prompt: applyVariants(`${entry.prompt}${STYLE_TEMPLATE}`, entry.category, recipe.name),
      source: 'csv',
    };
  }
  const subject = `${recipe.name}（主料：${recipe.ingredients.join('、') || '常见家常食材'}）`;
  return {
    prompt: applyVariants(`中式家常菜${subject}${STYLE_TEMPLATE}`, '', recipe.name),
    source: 'fallback',
  };
}
