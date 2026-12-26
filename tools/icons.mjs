// Original Flipbook Studio icon: stacked cream pages, curled corner, vermilion ball & arc.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function roundedBoxDist(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function segmentDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function renderIcon(size) {
  const BG = 0x2f5d50;       // studio pine
  const BG_DEEP = 0x24493f;  // subtle lower desk shadow
  const PAGE_BACK = 0xcfc8b8;
  const PAGE_MID = 0xe8e2d4;
  const PAGE_FRONT = 0xfaf7ef;
  const CURL = 0xdad2c0;
  const INK = 0x232629;
  const RED = 0xc84b31;
  const BLUE = 0x2d6a9f;

  const data = Buffer.alloc((size * 3 + 1) * size);
  const aa = 1.4 / size;

  const cover = d => Math.max(0, Math.min(1, 0.5 - d / aa));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 3 + 1);
    data[rowStart] = 0;
    const ny = (y + 0.5) / size;
    const baseBg = mix(BG, BG_DEEP, Math.pow(ny, 1.8) * 0.45);

    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      let col = baseBg;

      // Soft shadow beneath flipbook stack
      const sd = roundedBoxDist(nx, ny, 0.505, 0.545, 0.30, 0.27, 0.055);
      col = mix(col, 0x162d26, Math.max(0, Math.min(1, 0.38 * (1 - Math.max(0, sd + 0.015) / 0.075))));

      // Back page (offset right-up)
      const p3 = roundedBoxDist(nx, ny, 0.54, 0.47, 0.275, 0.245, 0.042);
      col = mix(col, PAGE_BACK, cover(p3));

      // Middle page
      const p2 = roundedBoxDist(nx, ny, 0.512, 0.495, 0.275, 0.245, 0.042);
      col = mix(col, PAGE_MID, cover(p2));

      // Front cream page
      const p1 = roundedBoxDist(nx, ny, 0.482, 0.52, 0.275, 0.245, 0.042);
      const p1Mask = cover(p1);
      if (p1Mask > 0) {
        let sheetCol = PAGE_FRONT;
        // Onion-skin ghost blue ring & vermilion bounce arc inside page
        const g1 = Math.abs(Math.hypot(nx - 0.39, ny - 0.44) - 0.068) - 0.014;
        sheetCol = mix(sheetCol, BLUE, cover(g1) * 0.35);

        const g2 = segmentDist(nx, ny, 0.39, 0.44, 0.50, 0.59);
        const arcLine = Math.abs(g2 - 0.0) - 0.008;
        sheetCol = mix(sheetCol, INK, cover(arcLine) * 0.22);

        // Floor baseline
        const floor = segmentDist(nx, ny, 0.29, 0.65, 0.65, 0.65) - 0.010;
        sheetCol = mix(sheetCol, INK, cover(floor) * 0.72);

        // Spine binding notches on left
        for (const sy of [0.38, 0.48, 0.58]) {
          const ring = roundedBoxDist(nx, ny, 0.225, sy, 0.028, 0.013, 0.012);
          sheetCol = mix(sheetCol, 0x777368, cover(ring) * 0.65);
        }

        // Hero vermilion bouncing ball
        const ballDist = Math.hypot((nx - 0.515) / 1.04, (ny - 0.555) / 0.94) - 0.078;
        sheetCol = mix(sheetCol, RED, cover(ballDist));
        // Subtle specular highlight
        const spec = Math.hypot(nx - 0.488, ny - 0.525) - 0.022;
        sheetCol = mix(sheetCol, 0xfaf7ef, cover(spec) * 0.55);

        // Clean diagonal folded top-right dog-ear corner curl
        // Fold diagonal passes through (0.635, 0.275) and (0.757, 0.397)
        const foldLine = (nx - 0.635) - (ny - 0.275);
        if (foldLine > 0) {
          // Upper-right outside the fold: reveal middle page or background
          const m = cover(p2);
          sheetCol = m > 0 ? mix(baseBg, PAGE_MID, m) : baseBg;
        } else if (nx >= 0.633 && ny <= 0.397 && foldLine > -0.025) {
          // Subtle fold crease shadow right beneath the diagonal flap
          sheetCol = mix(sheetCol, 0xc2b9a7, Math.max(0, 1 + foldLine / 0.025) * 0.45);
        }
        if (nx >= 0.635 && ny <= 0.397 && foldLine <= 0) {
          // Inside the square corner [0.635..0.757] x [0.275..0.397] below diagonal = curled back face
          const dist = -foldLine;
          sheetCol = mix(CURL, 0xf2ece0, Math.min(1, dist * 7));
        }

        col = mix(col, sheetCol, p1Mask);
      }

      const off = rowStart + 1 + x * 3;
      data[off] = (col >> 16) & 255;
      data[off + 1] = (col >> 8) & 255;
      data[off + 2] = col & 255;
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const force = process.argv.includes('--force');
mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const out = `icons/app-${n}.png`;
  if (existsSync(out) && !force) {
    console.log('Exists, skipping', out);
    continue;
  }
  writeFileSync(out, renderIcon(n));
  console.log('Generated', out);
}
