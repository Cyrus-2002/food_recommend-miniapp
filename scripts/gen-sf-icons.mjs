#!/usr/bin/env node
/**
 * SF Symbols 风格线性图标 → base64 data-URI，输出 src/styles/icons.scss
 * 规格：24×24 视框、2px 描边、round cap/join、无填充（实心图标除外）。
 * 零依赖，node scripts/gen-sf-icons.mjs 重新生成。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const COLORS = {
  gray: '#8E8E93',
  ink: '#0A0A0C',
  accent: '#FF6B35',
  light: '#FFFFFF',
};

// path 内容：stroke 线性图标（fill:none）
const STROKED = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>',
  'chevron-right': '<path d="M9 5l7 7-7 7"/>',
  'chevron-left': '<path d="M15 5l-7 7 7 7"/>',
  heart:
    '<path d="M12 20.5C12 20.5 3.5 15.5 3.5 9.5C3.5 6.5 5.8 4.5 8.3 4.5C10 4.5 11.3 5.5 12 6.8C12.7 5.5 14 4.5 15.7 4.5C18.2 4.5 20.5 6.5 20.5 9.5C20.5 15.5 12 20.5 12 20.5Z"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3.5 2"/>',
  flame:
    '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6.5-6-11-3 4.5-6 7-6 11a6 6 0 0 0 6 6z"/><path d="M12 21a2.5 2.5 0 0 0 2.5-2.5c0-1.7-1.2-2.8-2.5-4.5-1.3 1.7-2.5 2.8-2.5 4.5A2.5 2.5 0 0 0 12 21z"/>',
  cart:
    '<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 10.5h10.3l2-7.5H6"/>',
  bookmark: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.5L6 20V5a1 1 0 0 1 1-1z"/>',
  share: '<path d="M12 3v12"/><path d="M8 6.5 12 3l4 3.5"/><path d="M5 12v8h14v-8"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  list: '<path d="M4 6h.01M4 12h.01M4 18h.01M8.5 6H20M8.5 12H20M8.5 18H20"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5"/><path d="M9.5 2.5h5"/>',
};

// 实心图标：fill 上色
const FILLED = {
  'heart-fill':
    '<path d="M12 20.5C12 20.5 3.5 15.5 3.5 9.5C3.5 6.5 5.8 4.5 8.3 4.5C10 4.5 11.3 5.5 12 6.8C12.7 5.5 14 4.5 15.7 4.5C18.2 4.5 20.5 6.5 20.5 9.5C20.5 15.5 12 20.5 12 20.5Z"/>',
};

// 每个图标需要的颜色变体（data-URI 无 currentColor，按使用场景烘焙）
const VARIANTS = {
  search: ['gray', 'ink'],
  plus: ['gray', 'accent'],
  minus: ['gray'],
  check: ['accent', 'light'],
  'chevron-right': ['gray', 'ink'],
  'chevron-left': ['ink', 'light'],
  heart: ['gray', 'ink'],
  'heart-fill': ['accent'],
  clock: ['gray', 'accent'],
  flame: ['gray', 'accent'],
  cart: ['accent', 'gray'],
  bookmark: ['accent', 'gray'],
  share: ['gray'],
  close: ['ink', 'gray'],
  list: ['accent', 'gray'],
  timer: ['accent', 'gray'],
};

function svgFor(body, color, filled) {
  const paint = filled
    ? `fill="${color}" stroke="none"`
    : `fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${paint}>${body}</svg>`;
}

const lines = [
  '// 由 scripts/gen-sf-icons.mjs 生成，请勿手改。SF Symbols 风格线性图标（24×24 / 2px / round）。',
];

for (const [name, variants] of Object.entries(VARIANTS)) {
  const filled = Object.hasOwn(FILLED, name);
  const body = filled ? FILLED[name] : STROKED[name];
  for (const variant of variants) {
    const svg = svgFor(body, COLORS[variant], filled);
    const base64 = Buffer.from(svg, 'utf8').toString('base64');
    const varName = `$icon-${name}-${variant}`;
    lines.push(`${varName}: url("data:image/svg+xml;base64,${base64}");`);
  }
}

const out = join(ROOT, 'src', 'styles', 'icons.scss');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, lines.join('\n'), 'utf8');
console.log(`generated: ${out}`);
