// 程序化生成车模展示全景图（PPM P6），再用 ffmpeg 转 webp。
// 每个场景生成上下两半（各约 1448x543），拼成 1448x1086 的 equirectangular 全景。
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 1448, H = 1086, HALF = H / 2; // 上下两半各 543
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'viewer');

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(c1, c2, t) { return c1.map((v, i) => lerp(v, c2[i], t)); }
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }

// 简单的值噪声（用于天空云、沙丘纹理等）
function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi + seed, yi + seed), b = hash(xi + 1 + seed, yi + seed);
  const c = hash(xi + seed, yi + 1 + seed), d = hash(xi + 1 + seed, yi + 1 + seed);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}
function fbm(x, y, seed, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * noise(x * f, y * f, seed + i * 17); amp *= 0.5; f *= 2; }
  return v;
}

// ---- 场景绘制函数（返回 [r,g,b]）----
// 每个场景：上半（far 远景，地平线 ~0.55）与下半（near 近景，地平线 ~0.85，地面占比大）
// 地面用明亮材质，而非剪影，保证车模站立的观感。
const scenes = {
  // 黄昏：暖橙到紫的渐变天空 + 落日 + 远山剪影；暖色地面
  dusk(nx, ny, x, y, seed, near) {
    const horizon = near ? 0.85 : 0.55;
    const skyTop = hex('#2b1e4a'), skyMid = hex('#c86a4a'), skyLow = hex('#f2c078');
    let c;
    if (ny < horizon * 0.55) c = mix(skyTop, skyMid, ny / (horizon * 0.55));
    else if (ny < horizon) c = mix(skyMid, skyLow, (ny - horizon * 0.55) / (horizon * 0.45));
    else {
      const t = clamp((ny - horizon) / (1 - horizon), 0, 1);
      const ground = mix(hex('#8a5a3a'), hex('#3a2438'), t);
      const tex = fbm(x * 0.05, y * 0.04, seed + 9, 3) * 0.12;
      c = mix(ground, hex('#2a1a2a'), tex);
    }
    // 落日
    const dx = (nx - 0.5) * 1.8, dy = (ny - horizon * 0.72) * 1.8;
    const sun = Math.exp(-(dx * dx + dy * dy) * 26);
    c = mix(c, hex('#ffd98a'), clamp(sun, 0, 1) * 0.85);
    // 远山剪影（仅 far 且恰在地平线附近）
    if (!near) {
      const ridge = horizon + fbm(x * 0.015, seed * 7, seed + 3, 3) * 0.03;
      if (ny > ridge && ny < horizon + 0.05) c = mix(c, hex('#3a2438'), clamp((ny - ridge) * 10, 0, 1) * 0.7);
    }
    return c;
  },
  // 蓝图：深蓝底 + 发光网格（无地面，整体科技感）
  blueprint(nx, ny) {
    const base = hex('#071831');
    const gx = Math.abs(((nx * 24) % 1) - 0.5) * 2;
    const gy = Math.abs(((ny * 12) % 1) - 0.5) * 2;
    const line = Math.min(gx, gy);
    let c = mix(base, hex('#1d4b7a'), clamp(1 - line * 14, 0, 1) * 0.6);
    const band = Math.exp(-Math.pow((ny - 0.5) * 12, 2));
    c = mix(c, hex('#2f7fd6'), band * 0.5);
    // 底部提亮成地面光
    if (ny > 0.8) c = mix(c, hex('#123a5e'), (ny - 0.8) / 0.2);
    return c;
  },
  // 沙漠：金色天空 + 沙丘 + 沙地
  desert(nx, ny, x, y, seed, near) {
    const horizon = near ? 0.82 : 0.55;
    let c;
    if (ny < horizon) {
      const skyTop = hex('#f7e7c4'), skyMid = hex('#eecf8a');
      c = mix(skyTop, skyMid, clamp(ny / horizon * 1.5, 0, 1));
      const sun = Math.exp(-Math.pow((nx - 0.5) * 6, 2) - Math.pow((ny - horizon * 0.6) * 8, 2));
      c = mix(c, hex('#fff3d0'), sun * 0.8);
    } else {
      const t = clamp((ny - horizon) / (1 - horizon), 0, 1);
      const sand = mix(hex('#d9a95c'), hex('#b8834a'), t);
      const tex = fbm(x * 0.05, y * 0.04, seed + 23, 4) * 0.16;
      c = mix(sand, hex('#8a5b22'), tex);
    }
    // 远沙丘剪影
    if (!near) {
      const dune = horizon + fbm(x * 0.01, seed * 5, seed + 11, 4) * 0.03;
      if (ny > dune && ny < horizon + 0.04) c = mix(c, hex('#a8732f'), (ny - dune) * 20);
    }
    return c;
  },
  // 海洋：蓝天白云 + 海面（下半是海）
  ocean(nx, ny, x, y, seed, near) {
    const horizon = near ? 0.7 : 0.5;
    let c;
    if (ny < horizon) {
      const skyTop = hex('#3d7fd6'), skyLow = hex('#d8ecf7');
      c = mix(skyTop, skyLow, clamp(ny / horizon * 1.4, 0, 1));
      const cloud = fbm(x * 0.008, y * 0.02, seed, 5);
      if (ny < horizon * 0.7) c = mix(c, hex('#ffffff'), clamp((cloud - 0.55) * 2.2, 0, 1) * 0.7);
    } else {
      const t = clamp((ny - horizon) / (1 - horizon), 0, 1);
      const sea = mix(hex('#3a86b8'), hex('#143a5c'), t);
      const ripple = fbm(x * 0.08, y * 0.04, seed + 7, 4) * 0.18;
      c = mix(sea, hex('#0c2a42'), ripple);
      // 反光
      const glint = Math.exp(-Math.pow((nx - 0.5) * 4, 2) - Math.pow((ny - horizon - 0.02) * 20, 2));
      c = mix(c, hex('#cfe8ff'), glint * 0.4);
    }
    return c;
  },
  // 都市夜景：深蓝夜空 + 楼宇灯光（下半街道）
  city(nx, ny, x, y, seed, near) {
    const horizon = near ? 0.8 : 0.55;
    let c;
    const skyTop = hex('#0a1024'), skyLow = hex('#1a2a4a');
    c = mix(skyTop, skyLow, ny);
    // 星星
    if (ny < horizon * 0.8) {
      const star = hash(Math.floor(x * 0.9), Math.floor(y * 1.8)) > 0.995 ? 1 : 0;
      if (star) c = hex('#dfe8ff');
    }
    // 楼宇剪影
    if (ny > horizon - 0.25) {
      const bx = Math.floor(x * 0.05);
      const bh = hash(bx, seed) * 0.28 + 0.04;
      const roof = horizon - bh;
      if (ny > roof && ny < horizon + 0.02) {
        const win = hash(Math.floor(x * 0.13), Math.floor(y * 0.1)) > 0.55 ? 1 : 0;
        const bcolor = win ? hex('#e8c06a') : hex('#0d1526');
        c = mix(hex('#0d1526'), bcolor, win * 0.9);
      }
    }
    // 地面街道
    if (ny > horizon) {
      const t = clamp((ny - horizon) / (1 - horizon), 0, 1);
      c = mix(hex('#1c2436'), hex('#0b1220'), t);
      const road = Math.abs(nx - 0.5) < 0.12 ? 1 : 0;
      if (road) c = mix(c, hex('#2a3348'), 0.5);
    }
    return c;
  },
  // 山间晨雾：青绿山峦 + 草地
  mountain(nx, ny, x, y, seed, near) {
    const horizon = near ? 0.8 : 0.5;
    let c;
    const skyTop = hex('#bfe0d9'), skyLow = hex('#eef7f2');
    c = mix(skyTop, skyLow, clamp(ny / horizon * 1.3, 0, 1));
    // 层叠山（仅在天空区域）
    if (!near) {
      for (let layer = 0; layer < 3; layer++) {
        const base = horizon - 0.28 + layer * 0.1;
        const ridge = base + fbm(x * (0.012 + layer * 0.006), seed * 3 + layer * 13, seed + 5 + layer * 29, 4) * 0.2;
        if (ny > ridge && ny < ridge + 0.14) {
          const t = (ny - ridge) / 0.14;
          const col = mix(hex('#4a7a5c'), hex('#2e5a44'), t);
          c = mix(c, col, 1 - layer * 0.18);
        }
      }
    }
    // 草地地面
    if (ny > horizon) {
      const t = clamp((ny - horizon) / (1 - horizon), 0, 1);
      const grass = mix(hex('#5d8a5a'), hex('#2f5238'), t);
      const tex = fbm(x * 0.05, y * 0.04, seed + 33, 4) * 0.14;
      c = mix(grass, hex('#1f3a28'), tex);
    }
    // 雾
    const fog = fbm(x * 0.01, y * 0.04, seed + 41, 3);
    c = mix(c, hex('#dcebe6'), clamp((fog - 0.4) * 1.2, 0, 1) * 0.35);
    return c;
  },
};

// 要生成的场景列表
const targets = ['dusk', 'blueprint', 'desert', 'ocean', 'city', 'mountain'];

// 上下两半分别用 far / near 渲染
function renderScene(name) {
  const paint = scenes[name];
  const full = Buffer.alloc(W * H * 3);
  const seed = 123 + (name.length * 7) % 100;
  for (let y = 0; y < H; y++) {
    const near = y >= HALF; // 上半远景，下半近景
    const yy = y % HALF;
    renderHalfWithNear(paint, y, yy, full, seed, near);
  }
  return full;
}

function renderHalfWithNear(paint, y, yy, out, seed, near) {
  const ny = yy / HALF;
  const base = y * W * 3; // 绝对行偏移
  for (let x = 0; x < W; x++) {
    const nx = x / W;
    const px = base + (x * 3);
    const [r, g, b] = paint(nx, ny, x, yy, seed, near);
    out[px] = clamp(Math.round(r), 0, 255);
    out[px + 1] = clamp(Math.round(g), 0, 255);
    out[px + 2] = clamp(Math.round(b), 0, 255);
  }
}

function writePPM(path, w, h, buf) {
  const header = Buffer.from(`P6\n${w} ${h}\n255\n`, 'ascii');
  const out = Buffer.concat([header, buf]);
  writeFileSync(path, out);
}

mkdirSync(root, { recursive: true });
const outDir = join(root, '.gen');
mkdirSync(outDir, { recursive: true });

for (const name of targets) {
  console.log('rendering', name, '...');
  const full = renderScene(name);
  const ppm = join(outDir, name + '.ppm');
  writePPM(ppm, W, H, full);
  // hd webp
  execFileSync('ffmpeg', ['-y', '-i', ppm, '-q:v', '85', join(root, 'hd-' + name + '.webp')], { stdio: 'ignore' });
  // thumb webp（缩放）
  execFileSync('ffmpeg', ['-y', '-i', ppm, '-vf', 'scale=240:180', '-q:v', '80', join(root, 'thumb-' + name + '.webp')], { stdio: 'ignore' });
  console.log('done', name);
}
console.log('all done');
