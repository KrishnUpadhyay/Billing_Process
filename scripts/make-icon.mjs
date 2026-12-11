// Generates a valid 64x64 Windows .ico (PNG-in-ICO) for Maa Majic Billing
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const size = 256;
const raw = Buffer.alloc(size * (1 + size * 4));

for (let y = 0; y < size; y++) {
  const rowStart = y * (1 + size * 4);
  raw[rowStart] = 0; // filter none
  for (let x = 0; x < size; x++) {
    const idx = rowStart + 1 + x * 4;
    const border = x < 5 || x >= size - 5 || y < 5 || y >= size - 5;
    const inner = x >= 18 && x < size - 18 && y >= 18 && y < size - 18;
    if (border) {
      // Cream #FFF8ED
      raw[idx] = 255;
      raw[idx + 1] = 248;
      raw[idx + 2] = 237;
      raw[idx + 3] = 255;
    } else if (inner) {
      // Gold/Cream accent #FADDB5
      raw[idx] = 250;
      raw[idx + 1] = 221;
      raw[idx + 2] = 181;
      raw[idx + 3] = 255;
    } else {
      // Deep Maroon #800020
      raw[idx] = 128;
      raw[idx + 1] = 0;
      raw[idx + 2] = 32;
      raw[idx + 3] = 255;
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0))
]);

// Wrap PNG in ICO container
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const dir = Buffer.alloc(16);
dir[0] = 0; // 0 represents 256px in ICO directory
dir[1] = 0;
dir[2] = 0;
dir[3] = 0;
dir.writeUInt16LE(1, 4);
dir.writeUInt16LE(32, 6);
dir.writeUInt32LE(png.length, 8);
dir.writeUInt32LE(22, 12);

fs.mkdirSync(path.resolve('build'), { recursive: true });
fs.writeFileSync(path.resolve('build/icon.ico'), Buffer.concat([header, dir, png]));
console.log('Generated build/icon.ico');
