'use strict';

// Read the pixel dimensions of a WebP / PNG / JPEG / GIF file from its header,
// without decoding it. Used by the figure-* layouts: the image's own aspect
// ratio decides how much of the slide it gets, so compile.js and
// lint-storyboard.js both need the numbers before anything renders.
//
//   const { imageDims } = require('./image-dims');
//   imageDims('course/assets/images/1S04.webp')  →  { w: 1200, h: 819 }  |  null

const fs = require('fs');

function readHead(file, bytes) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(bytes);
    const n = fs.readSync(fd, buf, 0, bytes, 0);
    return buf.subarray(0, n);
  } catch (_) {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function webp(b) {
  if (b.length < 30 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { w: (bits & 0x3FFF) + 1, h: ((bits >> 14) & 0x3FFF) + 1 };
  }
  if (chunk === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3FFF, h: b.readUInt16LE(28) & 0x3FFF };
  return null;
}

function png(b) {
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504E47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function gif(b) {
  if (b.length < 10 || b.toString('ascii', 0, 3) !== 'GIF') return null;
  return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
}

function jpeg(file) {
  const b = readHead(file, 256 * 1024);
  if (!b || b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const marker = b[i + 1];
    if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
    const len = b.readUInt16BE(i + 2);
    // SOF0..SOF15 except DHT (C4), JPG (C8), DAC (CC)
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

function imageDims(file) {
  if (!file || !fs.existsSync(file)) return null;
  const b = readHead(file, 64);
  if (!b) return null;
  return webp(b) || png(b) || gif(b) || jpeg(file);
}

module.exports = { imageDims };
