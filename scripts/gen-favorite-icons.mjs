/**
 * 零依赖生成收藏图标（72×72 RGBA PNG）。
 * 运行：node scripts/gen-favorite-icons.mjs
 * 产物：src/assets/icons/heart-outline.png（未收藏）、heart-filled.png（已收藏）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src', 'assets', 'icons');
const SIZE = 72;
const SAMPLES = 4;

const COLORS = {
  outline: [255, 255, 255],
  filled: [200, 67, 31],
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
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function heartInside(sampleX, sampleY, scale, centerX, centerY) {
  const x = (sampleX - centerX) / scale;
  const y = -(sampleY - centerY) / scale;
  return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0;
}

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

function heartOutline(px, py) {
  const outer = coverage(px, py, (x, y) => heartInside(x, y, 27, 36, 38));
  const inner = coverage(px, py, (x, y) => heartInside(x, y, 19, 36, 38));
  return Math.max(0, outer - inner);
}

function heartFilled(px, py) {
  return coverage(px, py, (x, y) => heartInside(x, y, 27, 36, 38));
}

function render(color, shape) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const alpha = Math.round(Math.min(1, Math.max(0, shape(x, y))) * 255);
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
  { file: 'heart-outline.png', color: COLORS.outline, shape: heartOutline },
  { file: 'heart-filled.png', color: COLORS.filled, shape: heartFilled },
];

fs.mkdirSync(outDir, { recursive: true });
for (const icon of icons) {
  const buffer = render(icon.color, icon.shape);
  fs.writeFileSync(path.join(outDir, icon.file), buffer);
  console.log(`${icon.file}: ${buffer.length} bytes`);
}
