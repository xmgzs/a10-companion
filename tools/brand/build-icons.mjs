#!/usr/bin/env node
/**
 * 生成 A10 随行 品牌图标（纯几何图形，不依赖字体）：网页图标、Android 各密度图标。
 * 用法：node tools/brand/build-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const NAVY = '#10263D';
const TEAL = '#149A86';
const AMBER = '#F2A33A';

// 512 画布上的字形：A10，其中 0 化作带笑眼的“嘻嘻”车灯前脸。
const glyph = `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M98 330 L152 134 L206 330" stroke="${NAVY}" stroke-width="36"/>
    <path d="M120 270 H184" stroke="${NAVY}" stroke-width="36"/>
    <path d="M234 176 L264 146 V330" stroke="${NAVY}" stroke-width="36"/>
    <ellipse cx="360" cy="238" rx="54" ry="90" stroke="${NAVY}" stroke-width="36"/>
    <path d="M334 236 q 11 -13 22 0" stroke="${TEAL}" stroke-width="12"/>
    <path d="M364 236 q 11 -13 22 0" stroke="${TEAL}" stroke-width="12"/>
    <path d="M176 396 H326" stroke="${TEAL}" stroke-width="18"/>
    <circle cx="366" cy="396" r="10" fill="${AMBER}" stroke="none"/>
  </g>`;

const glyphSafe = `<g transform="translate(256 256) scale(0.82) translate(-268 -262)">${glyph}</g>`;

const defs = (id) => `
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.55" stop-color="#E8F2FB"/>
      <stop offset="1" stop-color="#CFE3F5"/>
    </linearGradient>
    <linearGradient id="bgfull-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#EAF4FD"/>
      <stop offset="1" stop-color="#BBD8F1"/>
    </linearGradient>
  </defs>`;

function roundedSquare(id) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    ${defs(id)}
    <rect x="0" y="0" width="512" height="512" rx="118" fill="url(#bg-${id})"/>
    <rect x="5" y="5" width="502" height="502" rx="114" fill="none" stroke="#10263D" stroke-opacity="0.08" stroke-width="6"/>
    ${glyph}
  </svg>`;
}

function fullSquare(id) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    ${defs(id)}
    <rect width="512" height="512" fill="url(#bgfull-${id})"/>
    <circle cx="436" cy="72" r="150" fill="#FFFFFF" fill-opacity="0.35"/>
    <circle cx="64" cy="452" r="170" fill="#8CC6F0" fill-opacity="0.28"/>
    ${glyph}
  </svg>`;
}

function foreground() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${glyphSafe}</svg>`;
}

function circleIcon(id) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    ${defs(id)}
    <circle cx="256" cy="256" r="256" fill="url(#bg-${id})"/>
    <g transform="translate(256 256) scale(0.86) translate(-256 -256)">${glyph}</g>
  </svg>`;
}

const svg = {
  simple: roundedSquare('simple'),
  original: fullSquare('original'),
  foreground: foreground(),
  round: circleIcon('round'),
};

async function render(svgText, size, out, { flatten } = {}) {
  mkdirSync(dirname(out), { recursive: true });
  let pipeline = sharp(Buffer.from(svgText), { density: Math.max(72, Math.ceil(size / 512 * 72 * 4)) }).resize(size, size, { fit: 'fill' });
  if (flatten) pipeline = pipeline.flatten({ background: '#EEF5FB' });
  await pipeline.png({ compressionLevel: 9 }).toFile(out);
  console.log('  ' + out.replace(root + '/', '').replace(root + '\\', '') + '  ' + size + 'x' + size);
}

// 品牌资源
await render(svg.simple, 512, resolve(root, 'icons/brand/leaplink-icon-simple.png'));
await render(svg.original, 512, resolve(root, 'icons/brand/leaplink-icon.png'));
await render(svg.simple, 1024, resolve(root, 'icons/brand/leaplink-lockup.png'));
// 同时写入 app/public 便于无构建直接引用
await render(svg.simple, 512, resolve(root, 'app/public/assets/leaplink-icon-simple.png'));
await render(svg.original, 512, resolve(root, 'app/public/assets/leaplink-icon.png'));
await render(svg.simple, 1024, resolve(root, 'app/public/assets/leaplink-lockup.png'));

// Android 密度：launcher 48/72/96/144/192，foreground 108/162/216/324/432
const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
for (const [density, size] of Object.entries(legacy)) {
  await render(svg.simple, size, resolve(root, 'icons/android/mipmap-' + density, 'ic_launcher.png'));
  await render(svg.round, size, resolve(root, 'icons/android/mipmap-' + density, 'ic_launcher_round.png'));
  await render(svg.foreground, adaptive[density], resolve(root, 'icons/android/mipmap-' + density, 'ic_launcher_foreground.png'));
}
writeFileSync(resolve(root, 'icons/android/values/ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#E8F2FB</color>\n</resources>\n');
console.log('Done.');
