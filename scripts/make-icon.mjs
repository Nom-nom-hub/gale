import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const resourcesDir = path.join(root, 'resources');
fs.mkdirSync(resourcesDir, { recursive: true });

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1B2B3C"/>
      <stop offset="0.52" stop-color="#0C141E"/>
      <stop offset="1" stop-color="#06090E"/>
    </linearGradient>
    <linearGradient id="mark" x1="9" y1="8" x2="41" y2="42" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#D6FF7C"/>
      <stop offset="0.5" stop-color="#72EFD6"/>
      <stop offset="1" stop-color="#77B9FF"/>
    </linearGradient>
    <radialGradient id="glowA" cx="0.22" cy="0.16" r="0.82">
      <stop offset="0" stop-color="#72EFD6" stop-opacity="0.32"/>
      <stop offset="0.55" stop-color="#72EFD6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="0.86" cy="0.94" r="0.66">
      <stop offset="0" stop-color="#B6A1FF" stop-opacity="0.3"/>
      <stop offset="0.6" stop-color="#B6A1FF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="12" y="12" width="488" height="488" rx="118" fill="url(#bg)"/>
  <rect x="12" y="12" width="488" height="488" rx="118" fill="url(#glowA)"/>
  <rect x="12" y="12" width="488" height="488" rx="118" fill="url(#glowB)"/>
  <rect x="14" y="14" width="484" height="484" rx="116" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="4"/>
  <rect x="27" y="27" width="458" height="458" rx="104" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="2"/>
  <g transform="translate(64 64) scale(8)">
    <path d="M35.2 13.6A16 16 0 1 0 38 27.2H25.4" fill="none" stroke="url(#mark)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M14.5 22.8H25.5" fill="none" stroke="url(#mark)" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>
    <circle cx="35.8" cy="13.2" r="2.4" fill="url(#mark)"/>
  </g>
</svg>
`;

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = [];
for (const size of sizes) {
  pngs.push({
    size,
    data: await sharp(Buffer.from(svg)).resize(size, size, { fit: 'contain' }).png().toBuffer(),
  });
}

// PNG for macOS and Linux packaging.
const largest = pngs[pngs.length - 1];
fs.writeFileSync(path.join(resourcesDir, 'icon.png'), largest.data);

// Multi-resolution Windows ICO. Each image is stored as PNG.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);

const entries = [];
let offset = 6 + 16 * pngs.length;
for (const png of pngs) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(png.size >= 256 ? 0 : png.size, 0);
  entry.writeUInt8(png.size >= 256 ? 0 : png.size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.data.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += png.data.length;
}

const ico = Buffer.concat([header, ...entries, ...pngs.map((png) => png.data)]);
fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), ico);

console.log(`Gale icons written: ${sizes.join(', ')} px -> resources/icon.ico and resources/icon.png`);
