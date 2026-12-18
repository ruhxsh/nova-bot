// Dependency-free pixel-art renderer + PNG encoder for Nova pets.
const zlib = require('zlib');
const W = 96, H = 64, SC = 4;
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
const dk = (c, t = 0.3) => mix(c, [6, 10, 28], t);
const lt = (c, t = 0.35) => mix(c, [255, 255, 255], t);
const OL = [8, 12, 30], DARK = [10, 14, 34], WHITE = [255, 255, 255];

class Cv {
  constructor() { this.d = new Uint8Array(W * H * 4); }
  a(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? 0 : this.d[(y * W + x) * 4 + 3]; }
  px(x, y, c, al = 1) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4, d = this.d, sa = al * (c[3] === undefined ? 255 : c[3]) / 255;
    if (sa >= 0.999) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
    const da = d[i + 3] / 255, oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    for (let k = 0; k < 3; k++) d[i + k] = Math.round((c[k] * sa + d[i + k] * da * (1 - sa)) / oa);
    d[i + 3] = Math.round(oa * 255);
  }
  rect(x, y, w, h, c, al) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, al); }
  ell(cx, cy, rx, ry, c, al, half) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (half === 'top' && y + 0.5 > cy) continue;
      if (half === 'bottom' && y + 0.5 < cy) continue;
      this.px(x, y, c, al);
    }
  }
  ring(cx, cy, rx, ry, t, c, half, al) {
    for (let y = Math.floor(cy - ry - t); y <= Math.ceil(cy + ry + t); y++) for (let x = Math.floor(cx - rx - t); x <= Math.ceil(cx + rx + t); x++) {
      const o = ((x + 0.5 - cx) / (rx + t)) ** 2 + ((y + 0.5 - cy) / (ry + t)) ** 2, i = ((x + 0.5 - cx) / Math.max(0.1, rx - t)) ** 2 + ((y + 0.5 - cy) / Math.max(0.1, ry - t)) ** 2;
      if (o > 1 || i < 1) continue;
      if (half === 'top' && y + 0.5 > cy) continue;
      if (half === 'bottom' && y + 0.5 < cy) continue;
      this.px(x, y, c, al);
    }
  }
  tri(ax, ay, bx, by, cx, cy, c, al) {
    const s = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.ceil(Math.max(ay, by, cy)); y++) for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.ceil(Math.max(ax, bx, cx)); x++) {
      const px = x + 0.5, py = y + 0.5, d1 = s(px, py, ax, ay, bx, by), d2 = s(px, py, bx, by, cx, cy), d3 = s(px, py, cx, cy, ax, ay);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) this.px(x, y, c, al);
    }
  }
  line(x1, y1, x2, y2, c, t = 2, al) {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
    for (let i = 0; i <= n; i++) this.ell(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, t / 2, t / 2, c, al);
  }
  blit(o) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (o.d[i + 3]) this.px(x, y, [o.d[i], o.d[i + 1], o.d[i + 2]], o.d[i + 3] / 255); } }
  bmp(x, y, rows, c) { rows.forEach((r, j) => [...r].forEach((ch, i) => ch === '#' && this.px(x + i, y + j, c))); }
}
const outline = (L) => {
  const O = new Cv();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!L.a(x, y) && (L.a(x - 1, y) || L.a(x + 1, y) || L.a(x, y - 1) || L.a(x, y + 1))) O.px(x, y, OL);
  return O;
};
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------------- backgrounds ----------------
const vgrad = (C, y0, y1, top, bot) => { for (let y = y0; y < y1; y++) C.rect(0, y, W, 1, mix(top, bot, (y - y0) / Math.max(1, y1 - y0 - 1))); };
function floorGrid(C, y, col, al) {
  C.rect(0, y, W, 1, col, 0.95);
  for (let k = -9; k <= 9; k++) C.line(48, y - 6, 48 + k * 13, H, col, 1, al);
  [y + 3, y + 7, y + 12].forEach((yy) => C.rect(0, yy, W, 1, col, al));
}
const BGS = {
  grid(C) { vgrad(C, 0, H, [3, 8, 26], [9, 24, 64]); const r = rng(5); for (let i = 0; i < 28; i++) C.px(r() * W, r() * 44, [140, 200, 255], 0.3 + r() * 0.5); C.rect(0, 50, W, 14, [4, 10, 30]); floorGrid(C, 50, [0, 212, 255], 0.4); },
  space(C) { vgrad(C, 0, H, [2, 3, 14], [14, 8, 40]); const r = rng(9); for (let i = 0; i < 70; i++) C.px(r() * W, r() * H, [200 + r() * 55, 210, 255], 0.3 + r() * 0.7); C.ell(76, 17, 9, 9, [120, 70, 200]); C.ell(73, 14, 5, 4, [160, 110, 235], 0.8); C.ring(76, 17, 16, 3.5, 1, [200, 170, 255], null, 0.85); C.ell(14, 12, 4, 4, [210, 215, 230]); C.rect(0, 58, W, 6, [5, 6, 22]); },
  sunset(C) { vgrad(C, 0, 50, [28, 8, 66], [255, 112, 92]); C.ell(48, 46, 17, 17, [255, 205, 90], 1, 'top'); for (let k = 0; k < 5; k++) C.rect(28, 36 + k * 3, 40, 1 + (k > 2 ? 1 : 0), [150, 40, 110], 0.85); C.rect(0, 50, W, 14, [28, 8, 52]); floorGrid(C, 50, [255, 70, 190], 0.5); },
  matrix(C) { C.rect(0, 0, W, H, [0, 6, 4]); const r = rng(3); for (let x = 1; x < W; x += 4) { const len = 6 + Math.floor(r() * 26), y0 = Math.floor(r() * 30); for (let j = 0; j < len; j++) if (r() > 0.25) C.px(x, y0 + j * 2, [40, 255, 120], 0.15 + 0.8 * (j / len)); } C.rect(0, 57, W, 7, [0, 20, 10]); C.rect(0, 57, W, 1, [40, 255, 120], 0.8); },
  city(C) { vgrad(C, 0, H, [8, 10, 36], [52, 22, 88]); const r = rng(7); let x = 0; while (x < W) { const w = 7 + Math.floor(r() * 9), h = 16 + Math.floor(r() * 26); C.rect(x, 56 - h, w, h, [12, 14, 40]); for (let wy = 56 - h + 3; wy < 54; wy += 4) for (let wx = x + 2; wx < x + w - 1; wx += 3) if (r() > 0.45) C.px(wx, wy, r() > 0.5 ? [255, 220, 110] : [90, 230, 255]); x += w + 1; } C.rect(0, 56, W, 8, [10, 12, 30]); C.rect(0, 56, W, 1, [255, 60, 190], 0.9); },
};

// ---------------- animals ----------------
const blob = (L, cx, cy, rx, ry, p) => { L.ell(cx, cy, rx, ry, p.s); L.ell(cx - 1, cy - 1, rx - 1.5, ry - 1.5, p.b); L.ell(cx - rx * 0.35, cy - ry * 0.45, rx * 0.28, ry * 0.2, p.l, 0.8); };
const pal = (b, a) => ({ b, s: dk(b, 0.32), l: lt(b, 0.4), bl: lt(b, 0.62), a: a || lt(b, 0.5) });
const PINK = [255, 140, 170];

function face(F, mood, o = {}) {
  const ex = o.ex || [42, 54], ey = o.ey ?? 30, my = o.my ?? 35;
  if (!o.skipEyes) for (const x of ex) {
    if (mood === 'sleep') { F.rect(x - 2, ey + 1, 5, 1, DARK); F.px(x - 2, ey, DARK); F.px(x + 2, ey, DARK); }
    else if (mood === 'happy' || mood === 'cheer') [[-2, 1], [-1, 0], [0, -1], [1, 0], [2, 1]].forEach(([dx, dy]) => { F.px(x + dx, ey + dy, DARK); F.px(x + dx, ey + dy + 1, DARK); });
    else {
      F.rect(x - 1, ey - 2, 3, 5, DARK); F.px(x - 1, ey - 2, WHITE);
      if (mood === 'sad') { F.px(x, ey + 3, [120, 200, 255]); F.px(x, ey + 4, [120, 200, 255]); F.line(x - (x < 48 ? 2 : -2), ey - 5 + (x < 48 ? 0 : 0), x + (x < 48 ? 2 : -2), ey - 4 - 0, DARK, 1); }
    }
  }
  if (o.noMouth) return;
  const mx = o.mx ?? 48;
  if (mood === 'cheer') { F.rect(mx - 2, my, 5, 3, DARK); F.rect(mx - 1, my + 2, 3, 1, PINK); }
  else if (mood === 'happy') { F.px(mx - 3, my - 1, DARK); F.rect(mx - 2, my, 5, 1, DARK); F.px(mx + 3, my - 1, DARK); F.px(mx - 1, my + 1, DARK); F.px(mx, my + 1, DARK); F.px(mx + 1, my + 1, DARK); }
  else if (mood === 'sad') { F.px(mx - 2, my + 1, DARK); F.rect(mx - 1, my, 3, 1, DARK); F.px(mx + 2, my + 1, DARK); }
  else if (mood === 'sleep') F.rect(mx - 1, my, 3, 1, DARK);
  else F.rect(mx - 1, my, 3, 1, DARK);
}
const cheeks = (F, y = 34) => { F.ell(38, y, 2.2, 1.3, PINK, 0.7); F.ell(58, y, 2.2, 1.3, PINK, 0.7); };
const whiskers = (F) => { for (const s of [-1, 1]) { F.line(48 + s * 10, 33, 48 + s * 17, 32, WHITE, 1, 0.8); F.line(48 + s * 10, 36, 48 + s * 17, 37, WHITE, 1, 0.8); } };
const nose = (F, c = DARK, y = 32.5) => F.ell(48, y, 2, 1.2, c);
function wing(L, side, kind, col, col2) {
  const x0 = 48 + side * 11;
  if (kind === 'bird') { L.ell(48 + side * 12.5, 45, 4, 8.5, col); return; }
  const big = kind === 'bat' ? 1.35 : 1;
  L.tri(x0, 39, x0 + side * 26 * big, 15, x0 + side * 22 * big, 46, col);
  L.tri(x0, 39, x0 + side * 26 * big, 15, x0 + side * 9, 47, col2 || col, 0.9);
  L.line(x0, 39, x0 + side * 26 * big, 15, dk(col, 0.4), 1);
}

function critter(ctx, o = {}) {
  const { L, F, p, mood } = ctx, a = o.accent || p.a, T = o.tail;
  const wings = (m) => { if (o.wings) for (const s of [-1, 1]) wing(L, s, o.wings, o.wingCol || a, o.wingCol2); void m; };
  wings();
  if (T === 'cat') { L.line(58, 50, 66, 49, p.b, 4); L.line(66, 49, 70, 42, p.b, 4); L.line(70, 42, 69, 35, p.b, 4); L.ell(69, 35, 2.2, 2.2, p.s); }
  else if (T === 'dog') { L.line(58, 47, 67, 38, p.b, 4); L.ell(67, 38, 2.5, 2.5, p.s); }
  else if (T === 'fox') { blob(L, 68, 46, 9, 6.5, p); L.ell(74, 44, 4, 4, o.tip || WHITE); }
  else if (T === 'drag') { for (let i = 0; i < 9; i++) L.ell(60 + i * 2.3, 50 + i * 0.25, 4.3 - i * 0.4, 4.3 - i * 0.4, i % 2 ? p.s : p.b); L.tri(76, 46, 85, 50.5, 76, 55, a); }
  else if (T === 'curl') { L.line(58, 50, 66, 52, p.b, 3); L.line(66, 52, 70, 46, p.b, 3); L.line(70, 46, 66, 42, p.b, 3); L.line(66, 42, 63, 44, p.b, 3); }
  else if (T === 'puff') L.ell(60, 52, 4.5, 4.5, [250, 250, 255]);
  else if (T === 'lion') { L.line(58, 50, 67, 47, p.b, 2.5); L.ell(69, 45.5, 3.5, 4.5, a); }
  else if (T === 'small') L.ell(60, 52, 2.5, 2.5, p.s);
  if (o.mane) blob(L, 48, 30, 19.5, 17, pal(a));
  const E = o.ears;
  if (E === 'cat') for (const s of [-1, 1]) { L.tri(48 + s * 13, 26, 48 + s * 10, 11, 48 + s * 1, 20, p.b); L.tri(48 + s * 11, 24, 48 + s * 9.5, 15, 48 + s * 4, 21, o.earIn || PINK); }
  if (E === 'fox') for (const s of [-1, 1]) { L.tri(48 + s * 14, 26, 48 + s * 12, 5, 48 + s * 1, 20, p.b); L.tri(48 + s * 11.5, 22, 48 + s * 11.5, 10, 48 + s * 5, 20, o.earIn || dk(p.b, 0.55)); }
  if (E === 'round') for (const s of [-1, 1]) { L.ell(48 + s * 11, 21, 5.7, 5.7, o.earCol || p.s); L.ell(48 + s * 11, 21, 4.6, 4.6, o.earCol || p.b); L.ell(48 + s * 11, 21.5, 2.6, 2.6, o.earIn || PINK); }
  if (E === 'long') for (const s of [-1, 1]) { L.ell(48 + s * 6, 10, 4.2, 11.5, p.s); L.ell(48 + s * 6, 10.5, 3.2, 10.5, p.b); L.ell(48 + s * 6, 11.5, 1.6, 7.5, o.earIn || PINK); }
  if (E === 'floppy') for (const s of [-1, 1]) { L.ell(48 + s * 13.5, 28, 4.6, 9, dk(p.b, 0.35)); }
  if (E === 'bat') for (const s of [-1, 1]) { L.tri(48 + s * 14, 28, 48 + s * 17, 4, 48 + s * 2, 20, p.b); L.tri(48 + s * 12.5, 25, 48 + s * 15, 10, 48 + s * 5, 20, a); }
  if (E === 'tuft') for (const s of [-1, 1]) L.tri(48 + s * 11, 24, 48 + s * 13, 9, 48 + s * 2, 21, p.b);
  blob(L, 48, 45, 12.5, 10.5, p);
  if (o.armCol !== null) for (const s of [-1, 1]) L.ell(48 + s * 12.5, 46, 3, 5, o.armCol || p.b);
  L.ell(41, 55, 5, 3, o.feetCol || p.s); L.ell(55, 55, 5, 3, o.feetCol || p.s);
  if (o.belly !== false) L.ell(48, 47, 7, 6, o.belly || p.bl);
  if (o.horns) for (const s of [-1, 1]) L.tri(48 + s * 8, 21, 48 + s * 12, 9, 48 + s * 3, 19, o.horns);
  blob(L, 48, 29, 13.5, 11.5, p);
  if (o.spikes) for (const x of [43, 48, 53]) L.tri(x - 2.5, 19, x, 12, x + 2.5, 19, a);
  if (o.crest) { L.tri(43, 20, 45, 7, 49, 19, a); L.tri(47, 19, 52, 5, 53, 20, o.crest2 || a); L.tri(50, 20, 57, 9, 55, 22, a); }
  if (o.snout) { L.ell(48, 34, o.snoutW || 6.5, 4.5, o.snoutCol || p.bl); }
  if (o.cheeksFace) { F.ell(41, 34, 6, 4, o.cheeksFace); F.ell(55, 34, 6, 4, o.cheeksFace); }
  if (o.facePatch) F.ell(48, 32, 8.5, 6.5, o.facePatch);
  if (o.stripes) { const c = o.stripes; F.rect(47, 19, 2, 5, c); F.rect(42, 20, 2, 4, c); F.rect(52, 20, 2, 4, c); for (const y of [40, 45, 50]) { F.rect(36, y, 4, 2, c); F.rect(56, y, 4, 2, c); } }
  if (o.patches) { F.ell(41, 30, 4.2, 5.2, o.patches); F.ell(55, 30, 4.2, 5.2, o.patches); }
  if (o.beak) { F.tri(44, 31, 52, 31, 48, 39, o.beak); F.line(45, 33, 51, 33, dk(o.beak, 0.35), 1); }
  face(F, mood, { skipEyes: false, noMouth: !!o.beak, ey: o.ey, my: o.my });
  if (o.patches) { for (const x of [41, 55]) F.px(x - 0.5, 28, WHITE); }
  if (o.nose === 'pink') nose(F, [255, 120, 150], 33); else if (o.nose === 'dark') nose(F, DARK, 32.5); else if (o.nose === 'big') F.ell(48, 33, 3.2, 3.8, DARK);
  if (o.whiskers) whiskers(F);
  if (o.cheeks !== false && !o.beak) cheeks(F);
  if (o.fangs) { F.px(46, 36, WHITE); F.px(50, 36, WHITE); }
  if (o.horn) { L.tri(45, 21, 48, 3, 51, 21, [255, 215, 90]); L.line(46, 14, 50, 12, [255, 245, 190], 1); }
  if (o.mane2) { L.ell(35, 27, 4, 8, o.mane2); L.ell(34, 36, 3.5, 6, o.mane2); }
}

const ANIMALS = {
  dragon: { c: 0x4fd16a, a: [255, 204, 51], hy: 17, d: (x, p) => critter(x, { tail: 'drag', wings: 'drag', wingCol: [150, 80, 210], wingCol2: [190, 120, 240], horns: [255, 204, 51], spikes: true, nose: null, cheeks: true, accent: [255, 204, 51] }) },
  cat: { c: 0xf0a35e, hy: 17, d: (x) => critter(x, { tail: 'cat', ears: 'cat', nose: 'pink', whiskers: true }) },
  dog: { c: 0xc98b55, hy: 18, d: (x) => critter(x, { tail: 'dog', ears: 'floppy', snout: true, nose: 'dark' }) },
  rabbit: { c: 0xf1eeff, hy: 4, d: (x) => critter(x, { tail: 'puff', ears: 'long', nose: 'pink' }) },
  fox: { c: 0xff8a3d, hy: 15, d: (x) => critter(x, { tail: 'fox', ears: 'fox', cheeksFace: [255, 244, 232], belly: [255, 244, 232], nose: 'dark' }) },
  panda: { c: 0xf4f6ff, hy: 15, d: (x) => critter(x, { tail: 'small', ears: 'round', earCol: [24, 28, 46], earIn: [24, 28, 46], patches: [24, 28, 46], armCol: [24, 28, 46], feetCol: [24, 28, 46], belly: false, nose: 'dark', cheeks: true, snout: true, snoutCol: [255, 255, 255] }) },
  wolf: { c: 0x8b93a8, hy: 14, d: (x) => critter(x, { tail: 'fox', tip: [230, 235, 245], ears: 'fox', snout: true, snoutW: 7.5, nose: 'dark', cheeks: false }) },
  lion: { c: 0xe3b04b, a: [184, 107, 31], hy: 11, d: (x) => critter(x, { mane: true, accent: [184, 107, 31], tail: 'lion', ears: 'round', earIn: [184, 107, 31], snout: true, nose: 'dark' }) },
  bear: { c: 0x8a5a3c, hy: 15, d: (x) => critter(x, { tail: 'small', ears: 'round', earIn: [60, 36, 24], snout: true, snoutCol: [214, 170, 130], nose: 'dark', cheeks: false }) },
  tiger: { c: 0xffa133, hy: 15, d: (x) => critter(x, { tail: 'cat', ears: 'round', earIn: [255, 240, 220], stripes: [60, 30, 10], snout: true, snoutCol: [255, 244, 232], nose: 'pink', whiskers: true }) },
  monkey: { c: 0x9a6a46, hy: 15, d: (x) => critter(x, { tail: 'curl', ears: 'round', earIn: [241, 208, 165], facePatch: [241, 208, 165], belly: [241, 208, 165], cheeks: false, nose: null }) },
  koala: { c: 0xaab2c0, hy: 14, d: (x) => critter(x, { tail: null, ears: 'round', earIn: [240, 242, 248], nose: 'big', cheeks: true }) },
  hamster: { c: 0xf0c27b, hy: 17, d: (x) => critter(x, { ears: 'round', earIn: PINK, tail: null, nose: 'pink', cheeksFace: [255, 232, 200] }) },
  unicorn: { c: 0xf5f0ff, a: [255, 122, 217], hy: 12, d: (x) => critter(x, { tail: 'fox', tip: [255, 122, 217], ears: 'cat', earIn: PINK, horn: true, mane2: [255, 122, 217], nose: 'pink' }) },
  dino: { c: 0x59c97a, a: [255, 190, 60], hy: 17, d: (x) => critter(x, { tail: 'drag', accent: [255, 190, 60], spikes: true, snout: true, snoutW: 8, snoutCol: p2(0x59c97a), nose: 'dark', fangs: true }) },
  bat: { c: 0x6a5aa0, a: [150, 90, 200], hy: 6, d: (x) => critter(x, { ears: 'bat', wings: 'bat', wingCol: [95, 60, 150], wingCol2: [130, 90, 190], nose: null, fangs: true, tail: 'small', belly: lt([106, 90, 160], 0.3) }) },
  parrot: { c: 0xff4d4d, a: [61, 123, 255], hy: 8, d: (x) => critter(x, { wings: 'bird', wingCol: [61, 123, 255], crest: true, accent: [61, 123, 255], crest2: [255, 210, 60], beak: [255, 205, 70], belly: false, tail: null, armCol: null }) },
  phoenix: { c: 0xff6a2b, a: [255, 210, 63], hy: 5, d: (x) => critter(x, { wings: 'drag', wingCol: [255, 120, 30], wingCol2: [255, 210, 63], crest: true, accent: [255, 210, 63], crest2: [255, 140, 40], beak: [255, 225, 90], belly: [255, 215, 110], tail: 'drag', armCol: null }) },
};
function p2(h) { return lt(hex(h), 0.55); }

// ---- special bodies ----
ANIMALS.penguin = { c: 0x39507a, hy: 24, ny: 40, d: ({ L, F, p, mood }) => {
  for (const s of [-1, 1]) L.ell(48 + s * 14, 44, 3.6, 8.5, p.s);
  blob(L, 48, 41, 13, 15.5, p); L.ell(48, 46, 8.5, 10, [245, 248, 255]); L.ell(48, 30, 8.8, 7.2, [245, 248, 255]);
  L.ell(42, 56, 5.5, 2.5, [255, 160, 40]); L.ell(54, 56, 5.5, 2.5, [255, 160, 40]);
  F.tri(45, 32, 51, 32, 48, 37, [255, 170, 40]); face(F, mood, { ey: 29, noMouth: true }); cheeks(F, 34); } };
ANIMALS.owl = { c: 0xa8794e, hy: 22, ny: 40, d: ({ L, F, p, mood }) => {
  for (const s of [-1, 1]) { L.tri(48 + s * 11, 25, 48 + s * 14, 9, 48 + s * 3, 22, p.b); L.ell(48 + s * 14, 44, 4, 9, p.s); }
  blob(L, 48, 40, 14.5, 16, p); L.ell(48, 46, 9, 9.5, p.bl);
  for (const [x, y] of [[44, 44], [48, 47], [52, 44], [46, 51], [50, 51]]) F.ring(x, y, 2, 1.4, 0.7, p.s, 'bottom');
  L.ell(42, 56, 5, 2.5, [255, 170, 50]); L.ell(54, 56, 5, 2.5, [255, 170, 50]);
  for (const x of [41, 55]) { F.ell(x, 32, 6.8, 6.8, [252, 244, 224]); F.ring(x, 32, 6, 6, 0.8, p.s);
    if (mood === 'sleep') F.rect(x - 3, 32, 7, 1, DARK); else if (mood === 'happy' || mood === 'cheer') { F.ell(x, 32, 3, 3, DARK); F.px(x - 1, 31, WHITE); } else { F.ell(x, 32, 3.2, 3.2, DARK); F.px(x - 1, 31, WHITE); } }
  F.tri(45.5, 36, 50.5, 36, 48, 41, [255, 175, 50]); } };
ANIMALS.turtle = { c: 0x7ed957, a: [63, 158, 90], hy: 21, ny: 38, d: ({ L, F, p, mood }) => {
  const sh = pal([63, 158, 90]);
  L.tri(60, 51, 67, 53, 60, 55, p.b); for (const [x, y] of [[36, 54], [60, 54], [42, 57], [54, 57]]) L.ell(x, y, 4.2, 3, p.s);
  blob(L, 48, 44, 16.5, 12.5, sh); F.ring(48, 44, 9, 6.5, 0.8, dk(sh.b, 0.5)); F.line(39, 44, 57, 44, dk(sh.b, 0.5), 1); F.line(43, 38, 45, 44, dk(sh.b, 0.5), 1); F.line(53, 38, 51, 44, dk(sh.b, 0.5), 1);
  blob(L, 48, 29, 9.5, 8.5, p); face(F, mood, { ex: [44, 52], ey: 28, my: 33 }); cheeks(F, 32); } };
ANIMALS.frog = { c: 0x6bd65f, hy: 16, ny: 41, d: ({ L, F, p, mood }) => {
  for (const s of [-1, 1]) { L.ell(48 + s * 12, 52, 5.5, 4.5, p.s); L.ell(48 + s * 15, 56, 6.5, 2.5, p.s); }
  blob(L, 48, 44, 13, 11, p); L.ell(48, 47, 8, 6.5, p.bl); blob(L, 48, 32, 14.5, 10.5, p);
  for (const s of [-1, 1]) blob(L, 48 + s * 9, 22, 5.8, 5.8, p);
  for (const x of [39, 57]) { F.ell(x, 22, 4.2, 4.2, WHITE);
    if (mood === 'sleep') F.rect(x - 3, 22, 7, 1, DARK); else if (mood === 'happy' || mood === 'cheer') { F.ring(x, 23, 3, 2.5, 0.9, DARK, 'top'); } else { F.ell(x, 22, 2.2, 2.2, DARK); F.px(x - 1, 21, WHITE); } }
  F.line(37, 36, 59, 36, DARK, 1); F.px(36, 35, DARK); F.px(60, 35, DARK); cheeks(F, 34); } };
ANIMALS.octopus = { c: 0xff6fa5, hy: 17, ny: 44, d: ({ L, F, p, mood }) => {
  for (let i = 0; i < 6; i++) { const x = 36 + i * 5.6; L.ell(x, 52, 3.2, 8, p.s); L.ell(x, 51, 2.2, 7, p.b); L.ell(x + (i % 2 ? 2.2 : -2.2), 59, 2.4, 1.8, p.b); }
  blob(L, 48, 32, 15.5, 15.5, p); for (const [x, y] of [[40, 24], [56, 25], [48, 21], [60, 33]]) F.ell(x, y, 1.6, 1.6, p.l, 0.8);
  face(F, mood, { ex: [41, 55], ey: 34, my: 40 }); cheeks(F, 38); } };
ANIMALS.fish = { c: 0x4fb3ff, hy: 24, hx: 46, ny: 44, d: ({ L, F, p, mood }) => {
  L.tri(62, 40, 79, 27, 79, 53, p.s); L.tri(62, 40, 77, 31, 77, 49, p.b); L.tri(42, 30, 54, 30, 49, 19, p.s); L.tri(46, 50, 56, 50, 54, 58, p.s);
  blob(L, 46, 40, 18.5, 12.5, p); L.ell(46, 46, 14, 5, p.bl);
  for (const [x, y] of [[50, 36], [56, 40], [50, 42], [44, 38]]) F.ring(x, y, 3, 3, 0.8, p.l, 'bottom', 0.7);
  F.line(41, 33, 41, 46, p.s, 1);
  if (mood === 'sleep') F.rect(32, 37, 6, 1, DARK); else if (mood === 'happy' || mood === 'cheer') F.ring(35, 38, 3, 2.5, 0.9, DARK, 'top'); else { F.ell(35, 37, 3.8, 3.8, WHITE); F.ell(35, 37, 2.2, 2.2, DARK); F.px(34, 36, WHITE); }
  F.px(27, 42, DARK); F.px(28, 43, DARK); F.px(29, 43, DARK); } };
ANIMALS.snail = { c: 0xe9c78f, a: [143, 107, 214], hy: 33, hx: 24, ny: 52, d: ({ L, F, p, mood }) => {
  const sh = pal([143, 107, 214]);
  blob(L, 40, 53, 23, 5.2, p); blob(L, 22, 46, 5.8, 8.5, p); L.line(20, 41, 18, 31, p.b, 2); L.line(26, 41, 29, 31, p.b, 2);
  blob(L, 55, 40, 13.5, 13.5, sh); for (const r of [9, 5]) F.ring(55, 40, r, r, 0.8, dk(sh.b, 0.5)); F.px(55, 40, dk(sh.b, 0.5));
  for (const [x, y] of [[18, 30], [29, 30]]) { F.ell(x, y, 2.6, 2.6, WHITE);
    if (mood === 'sleep') F.rect(x - 2, y, 5, 1, DARK); else F.ell(x, y, 1.4, 1.4, DARK); }
  if (mood === 'happy' || mood === 'cheer') { F.px(20, 50, DARK); F.px(21, 51, DARK); F.px(22, 51, DARK); F.px(23, 50, DARK); } else F.rect(20, 50, 4, 1, DARK); } };

const NAMES = Object.keys(ANIMALS);

// ---------------- customization ----------------
const COLORS = { default: null, cyan: 0x35d8ff, violet: 0xa56bff, orange: 0xff9a3c, crimson: 0xff4d6d, mint: 0x4dffb0, gold: 0xffe14d, snow: 0xeaf2ff, shadow: 0x3b4560 };
const HATS = {
  cap(L, x, y) { const c = [230, 60, 90]; L.ell(x, y + 5, 11, 7, c, 1, 'top'); L.rect(x - 11, y + 5, 22, 2, dk(c, 0.4)); L.rect(x + 2, y + 6, 14, 2, dk(c, 0.25)); L.px(x, y - 2, lt(c, 0.5)); },
  crown(L, x, y) { const g = [255, 205, 70]; L.rect(x - 9, y + 2, 18, 5, g); L.tri(x - 9, y + 2, x - 7, y - 5, x - 4, y + 2, g); L.tri(x - 3, y + 2, x, y - 7, x + 3, y + 2, g); L.tri(x + 4, y + 2, x + 7, y - 5, x + 9, y + 2, g); L.px(x, y + 4, [255, 70, 90]); L.px(x - 5, y + 4, [90, 190, 255]); L.px(x + 5, y + 4, [90, 190, 255]); },
  wizard(L, x, y) { const c = [90, 50, 170]; L.tri(x - 10, y + 4, x, y - 17, x + 10, y + 4, c); L.ell(x, y + 4, 14.5, 3, dk(c, 0.2)); L.rect(x - 8, y, 16, 2, [255, 205, 70]); for (const [dx, dy] of [[-2, -6], [3, -10], [1, -2]]) L.px(x + dx, y + dy, [255, 240, 150]); },
  headphones(L, x, y) { L.ring(x, y + 11, 14, 12, 1.4, [60, 70, 100], 'top'); for (const s of [-1, 1]) { L.ell(x + s * 14, y + 12, 3.2, 5.2, [30, 40, 70]); L.ell(x + s * 14.5, y + 12, 1.8, 3.6, [0, 212, 255]); } },
  halo(L, x, y) { L.ring(x, y - 5, 9, 3, 1.4, [255, 225, 120]); },
  antenna(L, x, y) { L.line(x, y + 2, x, y - 7, [150, 160, 190], 1); L.ell(x, y - 9, 2.2, 2.2, [0, 230, 255]); L.ell(x, y - 9, 4, 4, [0, 230, 255], 0.25); },
};
const FACES = {
  shades(F, ex, ey) { for (const x of ex) { F.rect(x - 4, ey - 3, 8, 5, [12, 14, 28]); F.px(x - 3, ey - 2, [120, 160, 255]); F.px(x - 2, ey - 2, [120, 160, 255]); } F.rect(ex[0] + 4, ey - 2, ex[1] - ex[0] - 8, 1, [12, 14, 28]); },
  visor(F, ex, ey) { F.rect(ex[0] - 6, ey - 3, ex[1] - ex[0] + 12, 5, [0, 215, 255], 0.9); F.rect(ex[0] - 6, ey - 3, ex[1] - ex[0] + 12, 1, [200, 250, 255]); F.rect(ex[0] - 6, ey + 1, ex[1] - ex[0] + 12, 1, [0, 110, 170]); },
  monocle(F, ex, ey) { F.ring(ex[1], ey, 5, 5, 0.9, [255, 205, 70]); F.line(ex[1] + 3, ey + 5, ex[1] + 5, ey + 14, [255, 205, 70], 1, 0.8); },
};
const NECKS = {
  bow(L, x, y) { const c = [230, 50, 80]; L.tri(x - 8, y - 3, x - 1, y, x - 8, y + 3, c); L.tri(x + 8, y - 3, x + 1, y, x + 8, y + 3, c); L.rect(x - 1, y - 1, 3, 3, dk(c, 0.3)); },
  scarf(L, x, y) { const c = [255, 80, 190]; L.rect(x - 12, y - 1, 24, 4, c); L.rect(x + 4, y + 2, 5, 10, c); L.rect(x + 4, y + 6, 5, 1, dk(c, 0.3)); L.rect(x - 12, y + 1, 24, 1, dk(c, 0.2)); },
  collar(L, x, y) { L.ring(x, y, 11.5, 3, 1.4, [0, 215, 255], 'bottom'); L.px(x, y + 4, WHITE); },
};
const capeBack = (L, y) => { const c = [190, 40, 80]; L.tri(36, y - 1, 60, y - 1, 67, 58, c); L.tri(36, y - 1, 67, 58, 29, 58, c); L.line(36, y - 1, 29, 58, lt(c, 0.3), 1); };
const ITEMS = {
  color: { default: 0, cyan: 0, violet: 0, orange: 0, crimson: 0, mint: 0, gold: 0, snow: 0, shadow: 0 },
  hat: { none: 0, cap: 15, headphones: 25, halo: 30, wizard: 40, crown: 60, antenna: 35 },
  face: { none: 0, shades: 15, visor: 25, monocle: 20 },
  neck: { none: 0, bow: 10, scarf: 15, collar: 20, cape: 35 },
  bg: { grid: 0, space: 20, sunset: 25, matrix: 30, city: 40 },
};

function palFor(type, color) {
  const sp = ANIMALS[type] || ANIMALS.cat;
  const base = COLORS[color] ? hex(COLORS[color]) : hex(sp.c);
  return pal(base, sp.a);
}

// ---------------- effects ----------------
const HEART = ['.#.#.', '#####', '.###.', '..#..'], ZZ = ['###', '..#', '.#.', '###'];
function effects(E, mood) {
  if (mood === 'sleep') { E.bmp(64, 16, ZZ, [170, 210, 255]); E.bmp(70, 9, ZZ, [200, 230, 255]); E.bmp(76, 3, ZZ, WHITE); }
  if (mood === 'happy') { E.bmp(66, 14, HEART, [255, 90, 140]); E.bmp(24, 9, HEART, [255, 120, 170]); }
  if (mood === 'cheer') { E.bmp(66, 12, HEART, [255, 90, 140]); E.bmp(22, 8, HEART, [255, 120, 170]); E.bmp(72, 24, HEART, [255, 150, 190]);
    for (const [x, y] of [[18, 22], [78, 8], [14, 40], [82, 36]]) { E.px(x, y, WHITE); E.px(x - 1, y, [255, 240, 150]); E.px(x + 1, y, [255, 240, 150]); E.px(x, y - 1, [255, 240, 150]); E.px(x, y + 1, [255, 240, 150]); } }
  if (mood === 'sad') { E.ell(70, 18, 5, 3, [90, 100, 130]); E.ell(66, 19, 4, 2.5, [90, 100, 130]); E.ell(74, 19, 4, 2.5, [90, 100, 130]); for (const [x, y] of [[66, 24], [71, 26], [75, 23]]) E.rect(x, y, 1, 2, [120, 190, 255]); }
}

// ---------------- PNG ----------------
const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
function encode(d) {
  const w = W * SC, h = H * SC, stride = w * 4 + 1, raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(y / SC); raw[y * stride] = 0;
    for (let x = 0; x < w; x++) { const si = (sy * W + Math.floor(x / SC)) * 4, di = y * stride + 1 + x * 4; raw[di] = d[si]; raw[di + 1] = d[si + 1]; raw[di + 2] = d[si + 2]; raw[di + 3] = 255; }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

function render({ type = 'cat', look = {}, mood = 'neutral' } = {}) {
  const sp = ANIMALS[type] || ANIMALS.cat, p = palFor(type, look.color);
  const C = new Cv(); (BGS[look.bg] || BGS.grid)(C);
  C.ell(48, 57.5, 18, 3, [0, 0, 0], 0.4);
  const L = new Cv(), F = new Cv(), E = new Cv(), hx = sp.hx || 48, hy = sp.hy ?? 18, ny = sp.ny || 39;
  if (look.neck === 'cape') capeBack(L, ny);
  sp.d({ L, F, p, mood });
  if (HATS[look.hat]) HATS[look.hat](L, hx, hy);
  if (NECKS[look.neck]) NECKS[look.neck](L, 48, ny);
  if (FACES[look.face]) FACES[look.face](F, sp.ex || [42, 54], sp.ey || 30);
  if (look.neck === 'cape') { F.ell(48, ny, 2, 1.5, [255, 205, 70]); }
  C.blit(outline(L)); C.blit(L); C.blit(F); effects(E, mood); C.blit(E);
  return encode(C.d);
}
module.exports = { render, NAMES, ITEMS, COLORS, ANIMALS, _Cv: Cv, _encode: encode };
