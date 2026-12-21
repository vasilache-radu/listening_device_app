// Draws the app icons (concentric sound rings) as PNGs with no dependencies.
// Run with: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BACKGROUND = [0x0d, 0x0f, 0x12];
const ACCENT = [0xff, 0xb4, 0x54];

// Radii are fractions of the icon width. Everything stays inside 0.4, the
// maskable-icon safe zone.
const SHAPES = [
  { inner: 0, outer: 0.1, alpha: 1 },
  { inner: 0.17, outer: 0.205, alpha: 0.85 },
  { inner: 0.265, outer: 0.293, alpha: 0.5 },
  { inner: 0.35, outer: 0.372, alpha: 0.25 },
];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function renderIcon(size) {
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const stride = size * 3 + 1; // leading filter byte (0) on every row
  const raw = Buffer.alloc(stride * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      let alpha = 0;
      for (const s of SHAPES) {
        // One-pixel soft edge for antialiasing.
        const outer = clamp01(s.outer * size - r + 0.5);
        const inner = s.inner ? clamp01(r - s.inner * size + 0.5) : 1;
        alpha = Math.max(alpha, outer * inner * s.alpha);
      }
      for (let c = 0; c < 3; c++) {
        raw[y * stride + 1 + x * 3 + c] = Math.round(
          BACKGROUND[c] + (ACCENT[c] - BACKGROUND[c]) * alpha,
        );
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB, no interlacing

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = new URL('../public/', import.meta.url);
mkdirSync(publicDir, { recursive: true });
for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(new URL(name, publicDir), renderIcon(size));
  console.log(`public/${name} (${size}x${size})`);
}
