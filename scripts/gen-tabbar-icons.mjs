/**
 * 零依赖生成 tabBar 图标（81×81 RGBA PNG）。
 * 运行：node scripts/gen-tabbar-icons.mjs
 * 产物：src/assets/tabbar/*.png（确定性输出，重复执行字节一致）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src', 'assets', 'tabbar');
const SIZE = 81;
const SAMPLES = 3;

const COLORS = {
  normal: [142, 142, 147],
  selected: [255, 107, 53],
};

function crcTable() {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
}
const CRC_TABLE = crcTable();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return Math.hypot(px - x, py - y);
}

/** 覆盖度采样，返回 0..1 */
function coverage(px, py, inside) {
  let hits = 0;
  for (let sy = 0; sy < SAMPLES; sy += 1) {
    for (let sx = 0; sx < SAMPLES; sx += 1) {
      const x = px + (sx + 0.5) / SAMPLES;
      const y = py + (sy + 0.5) / SAMPLES;
      if (inside(x, y)) hits += 1;
    }
  }
  return hits / (SAMPLES * SAMPLES);
}

/** 「选食材」：与 weapp 悬浮 Dock 一致的 SF list 线性图标 */
function selectIcon(px, py) {
  const dot = (cx, cy) =>
    coverage(px, py, (x, y) => Math.hypot(x - cx, y - cy) <= 4.2);
  const line = (x1, x2, lineY) =>
    coverage(
      px,
      py,
      (x, y) => Math.abs(y - lineY) <= 3 && x >= x1 - 3 && x <= x2 + 3,
    );
  return Math.max(
    dot(14, 22),
    dot(14, 40.5),
    dot(14, 59),
    line(26, 68, 22),
    line(26, 68, 40.5),
    line(26, 68, 59),
  );
}

/** 「我的」：与 weapp 悬浮 Dock 一致的书签线性图标 */
function mineIcon(px, py) {
  const points = [
    [20, 13],
    [61, 13],
    [61, 67],
    [40.5, 53],
    [20, 67],
    [20, 13],
  ];
  return coverage(px, py, (x, y) => {
    for (let index = 1; index < points.length; index += 1) {
      const [ax, ay] = points[index - 1];
      const [bx, by] = points[index];
      if (distanceToSegment(x, y, ax, ay, bx, by) <= 3.4) return true;
    }
    return false;
  });
}

function renderCoverage(draw) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const color = COLORS[draw.color];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const alpha = Math.round(Math.min(1, Math.max(0, draw.shape(x, y))) * 255);
      const index = (y * SIZE + x) * 4;
      rgba[index] = color[0];
      rgba[index + 1] = color[1];
      rgba[index + 2] = color[2];
      rgba[index + 3] = alpha;
    }
  }
  return encodePng(SIZE, SIZE, rgba);
}

const icons = [
  { file: 'select-normal.png', color: 'normal', shape: selectIcon },
  { file: 'select-selected.png', color: 'selected', shape: selectIcon },
  { file: 'mine-normal.png', color: 'normal', shape: mineIcon },
  { file: 'mine-selected.png', color: 'selected', shape: mineIcon },
];

fs.mkdirSync(outDir, { recursive: true });
for (const icon of icons) {
  const buffer = renderCoverage(icon);
  fs.writeFileSync(path.join(outDir, icon.file), buffer);
  console.log(`${icon.file}: ${buffer.length} bytes`);
}
