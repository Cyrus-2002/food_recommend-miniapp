#!/usr/bin/env node
/**
 * WCAG 2.1 对比度校验（零依赖，可重复执行）
 *
 * 门槛：正文 4.5:1；大字（>=18pt 常规 或 >=14pt 粗体）3:1；图形/图标 3:1。
 * 本项目 designWidth=750，375pt 视口下 1rpx=0.5pt：
 *   30rpx 及以上粗体/大字按 3:1；小字一律按 4.5:1。
 * 软底颜色按 rgba 叠白/叠暗色卡片后的实际显示值计算（soft 透明度低，取叠加值）。
 *
 * 运行：node scripts/contrast-check.cjs
 * 未达标时退出码为 1。
 */
const PAIRS = [
  // 编号, 说明, 前景, 背景, 门槛
  ['1', '主文本 / 页面底', '#0a0a0c', '#f2f2f7', 4.5],
  ['2', '主文本 / 卡片白底', '#0a0a0c', '#ffffff', 4.5],
  ['3', '次文本 / 页面底', '#6e6e73', '#f2f2f7', 4.5],
  ['4', '次文本 / 卡片白底', '#6e6e73', '#ffffff', 4.5],
  ['5', '次文本 / 二级表面', '#6e6e73', '#f7f7fa', 4.5],
  ['6', '强调小字 / 白底', '#c2410c', '#ffffff', 4.5],
  ['7', '强调小字 / 页面底', '#c2410c', '#f2f2f7', 4.5],
  ['8', '强调小字 / 强调软底（叠白）', '#c2410c', '#ffede6', 4.5],
  ['9', '主按钮白字 / 强调底（大字）', '#ffffff', '#e5551f', 3.0],
  ['10', '主按钮白字 / 按压加深（大字）', '#ffffff', '#c74416', 3.0],
  ['11', 'ready 徽标 / 绿软底（叠白）', '#217a38', '#e6f8eb', 4.5],
  ['12', 'near 徽标 / 琥珀软底（叠白）', '#9c5700', '#fff1e1', 4.5],
  ['13', 'far 徽标 / 灰软底（叠白）', '#68686d', '#f1f1f1', 4.5],
  ['14', 'CTA 计数文字 / 玻璃底（叠底色）', '#0a0a0c', '#fbfbfc', 4.5],
  ['15', '暗色主文本 / 暗色卡片', '#f5f5f7', '#1c1c1e', 4.5],
  ['16', '暗色次文本 / 暗色卡片', '#a1a1a6', '#1c1c1e', 4.5],
  ['17', '暗色强调小字 / 暗色卡片', '#ff8a5c', '#1c1c1e', 4.5],
  ['18', '暗色 near 徽标 / 琥珀软底（叠暗卡）', '#ffb340', '#443319', 4.5],
  ['19', '白色头图按钮图标 / 玻璃底（亮图最坏叠加）', '#0a0a0c', '#818181', 3.0],
];

function channel(value) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const h = hex.replace('#', '');
  return (
    0.2126 * channel(parseInt(h.slice(0, 2), 16)) +
    0.7152 * channel(parseInt(h.slice(2, 4), 16)) +
    0.0722 * channel(parseInt(h.slice(4, 6), 16))
  );
}

function ratio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

let failed = 0;
console.log('编号 | 说明 | 前景 / 背景 | 实测 | 门槛 | 判定');
console.log('---|---|---|---|---|---');
for (const [id, label, fg, bg, min] of PAIRS) {
  const value = ratio(fg, bg);
  const pass = value >= min;
  if (!pass) failed += 1;
  console.log(
    `${id} | ${label} | ${fg} / ${bg} | ${value.toFixed(2)} | ${min} | ${pass ? 'PASS' : 'FAIL'}`,
  );
}
console.log(`\n未达标: ${failed} 项`);
process.exit(failed === 0 ? 0 : 1);
