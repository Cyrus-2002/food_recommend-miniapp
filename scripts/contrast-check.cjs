#!/usr/bin/env node
/**
 * WCAG 2.1 对比度校验（零依赖，可重复执行）
 *
 * 门槛：正文 4.5:1；大字（>=18pt 常规 或 >=14pt 粗体）3:1；图形/图标 3:1。
 * 本项目 designWidth=750，375pt 视口下 1rpx=0.5pt：
 *   $font-body 28rpx + 600 -> 14pt 粗体，按大字 3:1
 *   $font-small/$font-tiny -> 按正文 4.5:1
 *
 * 运行：node scripts/contrast-check.cjs
 * 未达标时退出码为 1。
 */
const PAIRS = [
  // 编号, 说明, 前景, 背景, 门槛
  ['1', '正文标题 / 背景', '#2d2119', '#fff7ee', 4.5],
  ['2', '次要正文 / 背景', '#6f6157', '#fff7ee', 4.5],
  ['3', '次要正文 / 卡片白底', '#6f6157', '#ffffff', 4.5],
  ['4', '弱化文字 / 背景', '#7e6f64', '#fff7ee', 4.5],
  ['5', '弱化文字 / 卡片白底', '#7e6f64', '#ffffff', 4.5],
  ['6', '弱化文字 / surface-soft', '#7e6f64', '#fffaf4', 4.5],
  ['7', '次要正文 / hero 渐变最亮端', '#6f6157', '#ffe7d2', 4.5],
  ['8', '主 CTA 白字 / 主色（大字）', '#ffffff', '#e4572e', 3.0],
  ['9', '主色小字 / 背景', '#cc421a', '#fff7ee', 4.5],
  ['10', '主色小字 / 白底', '#cc421a', '#ffffff', 4.5],
  ['11', 'soft 底上的主色文字', '#bd3f1d', '#fde8df', 4.5],
  ['12', 'ready 徽章', '#3c7857', '#e6f2ea', 4.5],
  ['13', 'near 徽章 / amber 提示', '#966319', '#fdf1da', 4.5],
  ['14', 'far 徽章', '#6f6157', '#f2ece7', 4.5],
  ['15', 'tabBar 未选中文字', '#827367', '#ffffff', 4.5],
  ['16', 'tabBar 选中文字', '#cc421a', '#ffffff', 4.5],
  ['17', '收藏 active 文字 / 白底', '#c8431f', '#ffffff', 4.5],
  ['18', '详情返回箭头（白 / 亮图最坏叠加）', '#ffffff', '#818181', 3.0],
  ['19', '主体白字 / 主色（收藏按钮大字）', '#ffffff', '#e4572e', 3.0],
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
