/* eslint-disable */
// Generates the app icons and the iPhone splash screen as plain black-and-white PNG files.
// Uses only Node's built-in modules, nothing to install.
// Run it once from the project folder:   node scripts/make-icons.mjs
import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAMPLES = 4; // 4 x 4 samples per pixel for smooth edges

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

// width x height gray values (0-255) -> RGB PNG without transparency
function encodePng(width, height, gray) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bits per channel
  header[9] = 2; // RGB
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * stride;
    raw[row] = 0; // no filter
    for (let x = 0; x < width; x += 1) {
      const v = gray[y * width + x];
      const i = row + 1 + x * 3;
      raw[i] = v;
      raw[i + 1] = v;
      raw[i + 2] = v;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A fuel gauge: half-circle ring, needle and hub. R is the outer radius of the ring.
function insideGauge(px, py, cx, cy, R) {
  const dx = px - cx;
  const dy = py - cy;
  const dist = Math.hypot(dx, dy);

  if (dy <= 0 && dist <= R && dist >= R * 0.8) return true; // ring (upper half)
  if (dist <= R * 0.17) return true; // hub

  const angle = -Math.PI / 3; // needle points up and to the right
  const length = R * 0.74;
  const vx = Math.cos(angle) * length;
  const vy = Math.sin(angle) * length;
  const t = Math.max(0, Math.min(1, (dx * vx + dy * vy) / (vx * vx + vy * vy)));
  const needleDist = Math.hypot(dx - t * vx, dy - t * vy);
  return needleDist <= R * 0.075 * (1 - 0.45 * t);
}

function renderGauge(width, height, R) {
  const pixels = new Uint8Array(width * height); // starts all black
  const cx = width / 2;
  const cy = height / 2 + R * 0.415; // centers the whole shape vertically
  const x0 = Math.max(0, Math.floor(cx - R - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + R + 2));
  const y0 = Math.max(0, Math.floor(cy - R - 2));
  const y1 = Math.min(height - 1, Math.ceil(cy + R * 0.2 + 2));

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          if (insideGauge(x + (sx + 0.5) / SAMPLES, y + (sy + 0.5) / SAMPLES, cx, cy, R)) {
            hits += 1;
          }
        }
      }
      pixels[y * width + x] = Math.round((255 * hits) / (SAMPLES * SAMPLES));
    }
  }
  return pixels;
}

function write(relativePath, width, height, R) {
  const target = join(ROOT, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  const png = encodePng(width, height, renderGauge(width, height, R));
  writeFileSync(target, png);
  console.log(`${relativePath}  ${width}x${height}  ${(png.length / 1024).toFixed(1)} KB`);
}

write("public/icons/icon-192.png", 192, 192, 192 * 0.4);
write("public/icons/icon-512.png", 512, 512, 512 * 0.4);
write("public/icons/icon-maskable-512.png", 512, 512, 512 * 0.33); // stays inside the safe zone
write("public/icons/apple-touch-icon.png", 180, 180, 180 * 0.36);
write("public/splash/iphone-1284x2778.png", 1284, 2778, 210); // iPhone 13 Pro Max launch screen
