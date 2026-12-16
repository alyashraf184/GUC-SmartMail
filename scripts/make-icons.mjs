// Renders public/assets/icon.svg's shapes to the PNG sizes Chrome needs (public/icon/<size>.png).
// Dependency-free: the icon is simple enough to rasterize directly. Run: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const SIZES = [16, 32, 48, 128];
const SAMPLES = 4; // per axis

const hex = (value) => [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));

// Shapes in the SVG's 128x128 coordinate space, painted in order.
const shapes = [
  { color: hex("#23313f"), inside: (x, y) => inRoundedRect(x, y, 0, 0, 128, 128, 18) },
  { color: hex("#f6f8fb"), inside: (x, y) => inRoundedRect(x, y, 18, 38, 92, 64, 8) },
  { color: hex("#8c2b3a"), inside: (x, y) => nearPolyline(x, y, [[22, 46], [64, 77], [106, 46]], 4) },
  { color: hex("#f3b43f"), inside: (x, y) => inPolygon(x, y, [[86, 24], [74, 54], [94, 54], [82, 88], [112, 40], [92, 40], [102, 24]]) }
];

function inRoundedRect(x, y, left, top, width, height, radius) {
  if (x < left || y < top || x > left + width || y > top + height) return false;
  const cx = Math.min(Math.max(x, left + radius), left + width - radius);
  const cy = Math.min(Math.max(y, top + radius), top + height - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function nearPolyline(x, y, points, halfWidth) {
  for (let index = 0; index < points.length - 1; index += 1) {
    const [ax, ay] = points[index];
    const [bx, by] = points[index + 1];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    if ((x - (ax + t * (bx - ax))) ** 2 + (y - (ay + t * (by - ay))) ** 2 <= halfWidth ** 2) return true;
  }
  return false;
}

function inPolygon(x, y, points) {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const [xi, yi] = points[index];
    const [xj, yj] = points[previous];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function render(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = 128 / size;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x = (px + (sx + 0.5) / SAMPLES) * scale;
          const y = (py + (sy + 0.5) / SAMPLES) * scale;
          const shape = shapes.findLast((candidate) => candidate.inside(x, y));
          if (shape) {
            sum[0] += shape.color[0];
            sum[1] += shape.color[1];
            sum[2] += shape.color[2];
            sum[3] += 255;
          }
        }
      }
      const count = SAMPLES * SAMPLES;
      const alpha = sum[3] / count;
      const offset = (py * size + px) * 4;
      // Colors are averaged over covered samples only, so edges blend with alpha instead of black.
      const covered = alpha > 0 ? sum[3] / 255 : 1;
      pixels[offset] = Math.round(sum[0] / covered);
      pixels[offset + 1] = Math.round(sum[1] / covered);
      pixels[offset + 2] = Math.round(sum[2] / covered);
      pixels[offset + 3] = Math.round(alpha);
    }
  }
  return encodePng(size, pixels);
}

function encodePng(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let row = 0; row < size; row += 1) {
    raw[row * (size * 4 + 1)] = 0; // no filter
    pixels.copy(raw, row * (size * 4 + 1) + 1, row * size * 4, (row + 1) * size * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

mkdirSync("public/icon", { recursive: true });
for (const size of SIZES) {
  writeFileSync(`public/icon/${size}.png`, render(size));
  console.log(`public/icon/${size}.png`);
}
