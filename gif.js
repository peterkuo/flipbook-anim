'use strict';

// Pure JavaScript, zero-dependency GIF89a animated encoder.
// Supports adaptive median-cut quantization (up to 256 colors), optional transparency,
// Netscape loop extension, and crisp LZW compression. Safe offline & on iOS Safari.
const GifEncoder = (() => {
  function writeByte(out, v) { out.push(v & 0xff); }
  function writeShort(out, v) { out.push(v & 0xff, (v >> 8) & 0xff); }
  function writeAscii(out, s) {
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
  }

  // Extract representative opaque colors across sampled pixels and build a <= maxColors palette.
  function medianCut(rgba, transparent, maxColors) {
    const colorCounts = new Map();
    const totalPixels = rgba.length >> 2;
    const step = totalPixels > 120000 ? 3 : 1;

    for (let i = 0; i < totalPixels; i += step) {
      const o = i * 4;
      const a = rgba[o + 3];
      if (transparent && a < 128) continue;
      // 5-bit per channel bucketing preserves smooth gradients while keeping map compact
      const r = rgba[o] & 0xf8;
      const g = rgba[o + 1] & 0xf8;
      const b = rgba[o + 2] & 0xf8;
      const key = (r << 16) | (g << 8) | b;
      colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
    }

    const entries = [];
    for (const [key, count] of colorCounts) {
      entries.push({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255, count });
    }

    if (entries.length === 0) {
      return [[255, 255, 255], [0, 0, 0]];
    }
    if (entries.length <= maxColors) {
      return entries.map(e => [e.r, e.g, e.b]);
    }

    const boxes = [entries];
    while (boxes.length < maxColors) {
      let splitIdx = -1;
      let maxRange = -1;
      let splitChannel = 'r';

      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (box.length <= 1) continue;
        let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
        for (let j = 0; j < box.length; j++) {
          const e = box[j];
          if (e.r < minR) minR = e.r;
          if (e.r > maxR) maxR = e.r;
          if (e.g < minG) minG = e.g;
          if (e.g > maxG) maxG = e.g;
          if (e.b < minB) minB = e.b;
          if (e.b > maxB) maxB = e.b;
        }
        const rr = maxR - minR, rg = maxG - minG, rb = maxB - minB;
        const range = Math.max(rr, rg, rb);
        if (range > maxRange) {
          maxRange = range;
          splitIdx = i;
          splitChannel = rr >= rg && rr >= rb ? 'r' : (rg >= rb ? 'g' : 'b');
        }
      }

      if (splitIdx === -1 || maxRange === 0) break;
      const box = boxes[splitIdx];
      box.sort((a, b) => a[splitChannel] - b[splitChannel]);
      let total = 0;
      for (let j = 0; j < box.length; j++) total += box[j].count;
      let acc = 0;
      let mid = 1;
      for (let j = 0; j < box.length - 1; j++) {
        acc += box[j].count;
        if (acc >= total / 2) {
          mid = j + 1;
          break;
        }
      }
      boxes.splice(splitIdx, 1, box.slice(0, mid), box.slice(mid));
    }

    return boxes.map(box => {
      let r = 0, g = 0, b = 0, w = 0;
      for (let j = 0; j < box.length; j++) {
        const e = box[j];
        r += e.r * e.count;
        g += e.g * e.count;
        b += e.b * e.count;
        w += e.count;
      }
      return w > 0 ? [Math.round(r / w), Math.round(g / w), Math.round(b / w)] : [0, 0, 0];
    });
  }

  function mapPixels(rgba, palette, transparent, startIndex) {
    const len = rgba.length >> 2;
    const indices = new Uint8Array(len);
    const cache = new Map();
    const pLen = palette.length;

    for (let i = 0; i < len; i++) {
      const o = i * 4;
      if (transparent && rgba[o + 3] < 128) {
        indices[i] = 0;
        continue;
      }
      const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
      const key = ((r & 0xf8) << 10) | ((g & 0xf8) << 5) | (b & 0xf8);
      let idx = cache.get(key);
      if (idx === undefined) {
        let best = startIndex;
        let bestDist = Infinity;
        for (let j = startIndex; j < pLen; j++) {
          const pr = palette[j][0], pg = palette[j][1], pb = palette[j][2];
          const dr = r - pr, dg = g - pg, db = b - pb;
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (dist < bestDist) {
            bestDist = dist;
            best = j;
            if (dist === 0) break;
          }
        }
        idx = best;
        cache.set(key, idx);
      }
      indices[i] = idx;
    }
    return indices;
  }

  function lzwEncode(out, indices, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict = new Map();

    let bitBuf = 0;
    let bitCount = 0;
    const block = [];

    const flushBlock = () => {
      if (block.length === 0) return;
      out.push(block.length);
      for (let i = 0; i < block.length; i++) out.push(block[i]);
      block.length = 0;
    };

    const writeBits = (code, bits) => {
      bitBuf |= code << bitCount;
      bitCount += bits;
      while (bitCount >= 8) {
        block.push(bitBuf & 0xff);
        bitBuf >>>= 8;
        bitCount -= 8;
        if (block.length === 255) flushBlock();
      }
    };

    const resetDict = () => {
      dict = new Map();
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };

    writeBits(clearCode, codeSize);
    if (indices.length > 0) {
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        const found = dict.get(key);
        if (found !== undefined) {
          prefix = found;
        } else {
          writeBits(prefix, codeSize);
          if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
          } else {
            writeBits(clearCode, codeSize);
            resetDict();
          }
          prefix = k;
        }
      }
      writeBits(prefix, codeSize);
    }
    writeBits(eoiCode, codeSize);
    if (bitCount > 0) {
      block.push(bitBuf & 0xff);
    }
    flushBlock();
    out.push(0); // block terminator
  }

  function encode({ width, height, frames, delayMs = 125, loop = 0, transparent = false, onProgress = null }) {
    const out = [];
    const delayCs = Math.max(2, Math.round(delayMs / 10));

    writeAscii(out, 'GIF89a');
    writeShort(out, width);
    writeShort(out, height);
    // Global color table flag = 0 (use per-frame local color tables for crisp accuracy)
    writeByte(out, 0x70);
    writeByte(out, 0);
    writeByte(out, 0);

    // Netscape 2.0 application extension for looping (0 = infinite)
    if (loop !== false) {
      writeByte(out, 0x21);
      writeByte(out, 0xff);
      writeByte(out, 11);
      writeAscii(out, 'NETSCAPE2.0');
      writeByte(out, 3);
      writeByte(out, 1);
      writeShort(out, loop === true || loop === 0 ? 0 : Math.max(0, loop - 1));
      writeByte(out, 0);
    }

    for (let f = 0; f < frames.length; f++) {
      const rgba = frames[f];
      const maxColors = transparent ? 255 : 256;
      const rawPalette = medianCut(rgba, transparent, maxColors);
      const startIndex = transparent ? 1 : 0;
      const palette = transparent ? [[0, 0, 0], ...rawPalette] : rawPalette;

      // Choose smallest power-of-2 local color table >= 4 entries (minCodeSize >= 2)
      let colorTableSize = 4;
      let colorBits = 2;
      while (colorTableSize < palette.length && colorBits < 8) {
        colorTableSize <<= 1;
        colorBits++;
      }
      while (palette.length < colorTableSize) palette.push([0, 0, 0]);

      // Graphic Control Extension
      writeByte(out, 0x21);
      writeByte(out, 0xf9);
      writeByte(out, 4);
      // Disposal: 2 (restore background) if transparent, else 1 (keep)
      writeByte(out, transparent ? 0x09 : 0x04);
      writeShort(out, delayCs);
      writeByte(out, 0); // transparent color index
      writeByte(out, 0);

      // Image Descriptor
      writeByte(out, 0x2c);
      writeShort(out, 0);
      writeShort(out, 0);
      writeShort(out, width);
      writeShort(out, height);
      // Local color table flag = 1, size = colorBits - 1
      writeByte(out, 0x80 | (colorBits - 1));

      for (let i = 0; i < colorTableSize; i++) {
        out.push(palette[i][0], palette[i][1], palette[i][2]);
      }

      const indices = mapPixels(rgba, palette, transparent, startIndex);
      const minCodeSize = Math.max(2, colorBits);
      writeByte(out, minCodeSize);
      lzwEncode(out, indices, minCodeSize);

      if (onProgress) onProgress((f + 1) / frames.length);
    }

    writeByte(out, 0x3b); // GIF Trailer
    return new Uint8Array(out);
  }

  return { encode };
})();
