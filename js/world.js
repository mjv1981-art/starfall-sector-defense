/* STARFALL // OUTPOST KESTREL — procedural battlefield, command core & portal
 * Extends Art with generateWorld(). Everything is painted once at load time.
 */
(function () {
  'use strict';
  const Art = window.Art;
  const C = window.SF_CONFIG;
  const U = Art.util;
  const rr = U.rr, rrectPath = U.rrectPath, fillPoly = U.fillPoly, ell = U.ell, circ = U.circ;
  const line = U.line, curve = U.curve, lg = U.lg, rg = U.rg, glow = U.glow;
  const hash = U.hash, fbm = U.fbm, vnoise = U.vnoise, clamp = U.clamp, smooth01 = U.smooth01, TAU = U.TAU;

  const W = C.MAP_W;
  const H = C.MAP_H;
  const HALF = C.PATH_HALF_WIDTH;

  // ---------------------------------------------------------------- spline + path utilities
  function catmull(points, seg) {
    const out = [];
    const n = points.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(n - 1, i + 2)];
      for (let s = 0; s < seg; s++) {
        const t = s / seg;
        const t2 = t * t;
        const t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([x, y]);
      }
    }
    out.push([points[n - 1][0], points[n - 1][1]]);
    return out;
  }

  function poly(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
  }

  function stroke(ctx, pts, color, width, dash, cap) {
    ctx.save();
    poly(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = cap || 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  function offsetPath(pts, d) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0];
      let ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      out.push([pts[i][0] - ty * d, pts[i][1] + tx * d]);
    }
    return out;
  }

  // ---------------------------------------------------------------- terrain
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function paintTerrain(ctx) {
    const img = ctx.createImageData(W, H);
    const d = img.data;
    let i = 0;
    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const big = fbm(x * 0.0047 + 2.1, y * 0.0046 + 9.2, 11, 3);
        const mid = fbm(x * 0.0155 + 31.4, y * 0.0158 + 7.7, 29, 2);
        const fine = vnoise(x * 0.061, y * 0.061, 53);
        const n = clamp(big * 0.95 + (mid - 0.5) * 0.44 + (fine - 0.5) * 0.1, 0, 1);
        let r, g, b;
        if (n < 0.4) {
          const t = n / 0.4;
          r = lerp(10, 22, t); g = lerp(14, 27, t); b = lerp(20, 30, t);
        } else if (n < 0.64) {
          const t = (n - 0.4) / 0.24;
          r = lerp(22, 44, t); g = lerp(27, 34, t); b = lerp(30, 29, t);
        } else if (n < 0.8) {
          const t = (n - 0.64) / 0.16;
          r = lerp(44, 66, t); g = lerp(34, 47, t); b = lerp(29, 34, t);
        } else {
          const t = (n - 0.8) / 0.2;
          r = lerp(66, 92, t); g = lerp(47, 67, t); b = lerp(34, 47, t);
        }
        const cool = smooth01((0.62 - nx) * 1.3 + (0.48 - ny) * 0.9);
        r -= cool * 6; g += cool * 2; b += cool * 11;
        const warm = smooth01((nx - 0.5) * 1.4) * 0.5 + smooth01((ny - 0.52) * 1.5) * 0.38;
        r += warm * 9; g += warm * 2; b -= warm * 2;
        const rust = smooth01((fbm(x * 0.0108 + 44, y * 0.011 + 13, 71, 2) - 0.55) * 4.5);
        r = lerp(r, 100, rust * 0.46); g = lerp(g, 57, rust * 0.4); b = lerp(b, 37, rust * 0.35);
        const c = Math.abs(vnoise(x * 0.036 + 70, y * 0.034 + 10, 83) - 0.5);
        if (c < 0.017) {
          const k = 1 - c / 0.017;
          r *= 1 - 0.45 * k; g *= 1 - 0.45 * k; b *= 1 - 0.4 * k;
        }
        const grain = (hash(x, y, 103) - 0.5) * 10;
        r += grain; g += grain; b += grain;
        d[i++] = clamp(r, 0, 255) | 0;
        d[i++] = clamp(g, 0, 255) | 0;
        d[i++] = clamp(b, 0, 255) | 0;
        d[i++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function softBlob(ctx, x, y, rx, ry, color, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawCrater(ctx, x, y, r, seed) {
    ctx.save();
    ell(ctx, x + 3, y + 5, r * 1.14, r * 0.82, 'rgba(0,0,0,0.26)');
    ell(ctx, x, y, r * 1.23, r * 0.9, 'rgba(120,96,70,0.11)');
    ell(ctx, x, y, r, r * 0.72, rg(ctx, x - r * 0.18, y - r * 0.15, r * 0.08, x, y, r, [[0, '#35302b'], [0.45, '#1d1d1d'], [0.82, '#0c0f12'], [1, '#080b0e']]), 'rgba(90,72,52,0.35)', 2.0);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.9, r * 0.63, 0, 0, TAU);
    ctx.clip();
    ell(ctx, x + r * 0.2, y + r * 0.16, r * 0.9, r * 0.6, 'rgba(0,0,0,0.35)');
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.0, r * 0.73, 0, Math.PI * 0.94, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(176,143,108,0.42)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.05, r * 0.77, 0, Math.PI * 0.1, Math.PI * 0.86);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const a = 0.25 + k * 1.22 + hash(k, seed, 5) * 0.4;
      const r0 = r * (0.72 + hash(k, seed, 6) * 0.16);
      const r1 = r * (1.16 + hash(k, seed, 7) * 0.28);
      const sx = x + Math.cos(a) * r0;
      const sy = y + Math.sin(a) * r0 * 0.72;
      const ex = x + Math.cos(a + 0.15) * r1;
      const ey = y + Math.sin(a + 0.15) * r1 * 0.72;
      const mx = (sx + ex) / 2 + (hash(k, seed, 8) - 0.5) * 8;
      const my = (sy + ey) / 2 + (hash(k, seed, 9) - 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.strokeStyle = 'rgba(6,8,10,0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx, sy + 1.2);
      ctx.quadraticCurveTo(mx + 0.8, my + 1.2, ex, ey + 1.2);
      ctx.strokeStyle = 'rgba(170,140,105,0.16)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
    for (let k = 0; k < 10; k++) {
      const a = hash(k, seed, 21) * TAU;
      const rr0 = r * (1.08 + hash(k, seed, 22) * 0.26);
      const px = x + Math.cos(a) * rr0;
      const py = y + Math.sin(a) * rr0 * 0.72;
      ell(ctx, px, py, 1.4 + hash(k, seed, 23) * 2.2, 1 + hash(k, seed, 24) * 1.6, 'rgba(30,27,24,0.8)', 'rgba(140,112,82,0.3)', 0.6);
    }
    ctx.restore();
  }

  function drawFissure(ctx, pts, seed) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.shadowColor = 'rgba(255,96,32,0.8)';
    ctx.shadowBlur = 22;
    poly(ctx, pts);
    ctx.strokeStyle = 'rgba(255,96,32,0.35)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.restore();
    poly(ctx, pts);
    ctx.strokeStyle = 'rgba(10,7,6,0.9)';
    ctx.lineWidth = 9.5;
    ctx.stroke();
    poly(ctx, pts);
    ctx.strokeStyle = '#1a0c08';
    ctx.lineWidth = 6.5;
    ctx.stroke();
    poly(ctx, pts);
    ctx.strokeStyle = '#ff6b1e';
    ctx.lineWidth = 3.0;
    ctx.stroke();
    poly(ctx, pts);
    ctx.strokeStyle = '#ffc35a';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const a = hash(i, seed, 31) * TAU;
      const len = 12 + hash(i, seed, 32) * 22;
      const q = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len * 0.7];
      const mid = [(p[0] + q[0]) / 2 + (hash(i, seed, 33) - 0.5) * 12, (p[1] + q[1]) / 2 + (hash(i, seed, 34) - 0.5) * 10];
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo(mid[0], mid[1], q[0], q[1]);
      ctx.strokeStyle = 'rgba(8,6,6,0.8)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo(mid[0], mid[1], q[0], q[1]);
      ctx.strokeStyle = 'rgba(255,116,44,0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    const p0 = pts[0];
    const poolR = 8 + hash(seed, 2, 7) * 5;
    ctx.save();
    ctx.shadowColor = 'rgba(255,100,30,0.8)';
    ctx.shadowBlur = 16;
    ell(ctx, p0[0] + 4, p0[1] + 2, poolR * 1.5, poolR, rg(ctx, p0[0] + 2, p0[1], 1, p0[0] + 4, p0[1] + 2, poolR * 1.5, [[0, '#ffe09a'], [0.35, '#ff9330'], [0.7, '#b23610'], [1, '#331008']]), '#180b07', 1.4);
    ctx.restore();
    ctx.restore();
  }

  // ---------------------------------------------------------------- crystals & rocks
  const CRYSTAL_PALETTES = {
    violet: { light: '#e0b8ff', mid: '#a05cd8', dark: '#4a227e', deep: '#1c0d3c', glow: 'rgba(186,104,255,0.5)' },
    cyan: { light: '#c8f5ff', mid: '#57bfe0', dark: '#1d668c', deep: '#0a2b42', glow: 'rgba(101,220,255,0.45)' },
    rose: { light: '#ffd0e8', mid: '#e263a5', dark: '#7c285f', deep: '#331033', glow: 'rgba(255,100,180,0.45)' },
  };

  function drawCrystalShard(ctx, bx, by, h, w, lean, pal) {
    const tipX = bx + lean;
    const tipY = by - h;
    fillPoly(ctx, [[bx - w / 2, by], [bx - w * 0.22 + lean * 0.45, by - h * 0.58], [tipX, tipY], [bx + w * 0.26 + lean * 0.5, by - h * 0.5], [bx + w / 2, by]], pal.mid, pal.deep, 1.0);
    fillPoly(ctx, [[bx - w / 2, by], [bx - w * 0.22 + lean * 0.45, by - h * 0.58], [tipX, tipY], [bx - w * 0.02 + lean * 0.3, by - h * 0.18]], pal.light, null, 0);
    fillPoly(ctx, [[tipX, tipY], [bx + w * 0.26 + lean * 0.5, by - h * 0.5], [bx + w / 2, by], [bx + w * 0.06 + lean * 0.25, by - h * 0.2]], pal.dark, null, 0);
    line(ctx, tipX, tipY, bx - w * 0.02, by - 2, 'rgba(255,255,255,0.35)', 0.8);
    line(ctx, tipX, tipY, bx, by, 'rgba(8,4,14,0.3)', 0.7);
  }

  function drawCrystalCluster(ctx, x, y, size, type, seed) {
    const pal = CRYSTAL_PALETTES[type] || CRYSTAL_PALETTES.violet;
    ctx.save();
    ell(ctx, x + 3, y + 3, size * 1.25, size * 0.55, 'rgba(0,0,0,0.45)');
    glow(ctx, x, y - size * 0.5, size * 2.4, pal.glow, 'rgba(0,0,0,0)');
    const shards = 4 + Math.floor(hash(seed, 1, 3) * 3);
    for (let i = 0; i < shards; i++) {
      const t = (i + 0.5) / shards;
      const bx = x + (t - 0.5) * size * 1.5 + (hash(seed, i, 4) - 0.5) * size * 0.4;
      const by = y + (hash(seed, i, 5) - 0.5) * size * 0.24 + 2;
      const h = size * (0.7 + hash(seed, i, 6) * 0.9) * (1 - Math.abs(t - 0.5) * 0.55);
      const w = size * (0.26 + hash(seed, i, 7) * 0.16);
      const lean = (t - 0.5) * size * 0.8 + (hash(seed, i, 8) - 0.5) * size * 0.35;
      drawCrystalShard(ctx, bx, by, h, w, lean, pal);
    }
    for (let i = 0; i < 2; i++) {
      const bx = x + (hash(seed, i, 11) - 0.5) * size * 1.7;
      const by = y + size * 0.2 + hash(seed, i, 12) * 3;
      drawCrystalShard(ctx, bx, by, size * (0.3 + hash(seed, i, 13) * 0.25), size * 0.18, (hash(seed, i, 14) - 0.5) * 7, pal);
    }
    ctx.restore();
  }

  function drawRock(ctx, x, y, r, seed) {
    ctx.save();
    ell(ctx, x + r * 0.2, y + r * 0.22, r * 1.15, r * 0.56, 'rgba(0,0,0,0.42)');
    const n = 6;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      const rad = r * (0.72 + hash(seed, i, 41) * 0.4);
      pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.6]);
    }
    fillPoly(ctx, pts, '#181a1b', '#07090a', 1.6);
    fillPoly(ctx, [pts[4], pts[5], pts[0], [x - r * 0.05, y - r * 0.06], [x - r * 0.45, y + r * 0.08]], '#3c3934', null, 0);
    fillPoly(ctx, [pts[3], pts[4], [x - r * 0.45, y + r * 0.08], [x - r * 0.12, y + r * 0.02]], '#4a433a', null, 0);
    line(ctx, pts[0][0], pts[0][1], x - r * 0.05, y - r * 0.06, 'rgba(8,9,10,0.5)', 1.0);
    line(ctx, pts[1][0], pts[1][1], x + r * 0.16, y + r * 0.14, 'rgba(8,9,10,0.4)', 0.9);
    curve(ctx, pts[5][0] + 3, pts[5][1] + 2, x - r * 0.5, y - r * 0.2, x - r * 0.1, y - r * 0.4, 'rgba(206,182,146,0.35)', 1.1);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.2, y - r * 0.1);
    ctx.lineTo(x + r * 0.05, y + r * 0.08);
    ctx.lineTo(x + r * 0.18, y + r * 0.05);
    ctx.strokeStyle = 'rgba(6,7,8,0.5)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  function drawRockCluster(ctx, x, y, r, seed) {
    if (r > 18) drawRock(ctx, x + r * 0.75, y + r * 0.2, r * 0.55, seed + 3);
    if (r > 22) drawRock(ctx, x - r * 0.85, y + r * 0.3, r * 0.45, seed + 5);
    drawRock(ctx, x, y, r, seed);
  }

  // ---------------------------------------------------------------- the lane
  function drawPath(ctx, path) {
    const shifted = path.map(function (p) { return [p[0], p[1] + 5]; });
    stroke(ctx, shifted, 'rgba(0,0,0,0.38)', HALF * 2 + 26);
    stroke(ctx, path, '#0e0c0b', HALF * 2 + 10);
    stroke(ctx, path, lg(ctx, 0, 0, W, H, [[0, '#5e4b3a'], [0.35, '#4c3c30'], [0.7, '#3d312a'], [1, '#2f2724']]), HALF * 2);
    stroke(ctx, path, lg(ctx, 0, 0, W, H, [[0, 'rgba(122,96,70,0.30)'], [0.55, 'rgba(98,78,62,0.20)'], [1, 'rgba(60,48,42,0.16)']]), HALF * 1.45);
    stroke(ctx, path, 'rgba(18,13,10,0.34)', HALF * 2 - 5, [30, 17, 56, 23]);
    stroke(ctx, offsetPath(path, 21), 'rgba(18,13,11,0.32)', 7, [42, 20, 84, 26]);
    stroke(ctx, offsetPath(path, -21), 'rgba(18,13,11,0.32)', 7, [58, 22, 40, 24]);
    stroke(ctx, offsetPath(path, 20), 'rgba(156,126,92,0.13)', 4, [30, 30, 70, 34]);
    stroke(ctx, offsetPath(path, -22), 'rgba(156,126,92,0.1)', 4, [44, 28, 34, 38]);
    stroke(ctx, offsetPath(path, HALF - 2), 'rgba(180,142,100,0.16)', 2.2);
    stroke(ctx, offsetPath(path, -HALF + 2), 'rgba(0,0,0,0.42)', 3.0);
    stroke(ctx, offsetPath(path, HALF - 6), 'rgba(0,0,0,0.3)', 1.6);

    const n = path.length;
    for (let i = 12; i < n - 8; i += 9) {
      const p = path[i];
      const a = path[i - 1];
      const b = path[i + 1];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      const nx = -ty / l;
      const ny = tx / l;
      const side = (Math.floor(i / 9) % 2 === 0) ? 1 : -1;
      const off = (18 + hash(i, 2, 61) * 20) * side;
      const cx = p[0] + nx * off;
      const cy = p[1] + ny * off;
      const rx = 20 + hash(i, 3, 62) * 20;
      const ry = 9 + hash(i, 4, 63) * 9;
      const rot = Math.atan2(ty, tx);
      softBlob(ctx, cx, cy, rx, ry * 1.8, 'rgba(68,24,96,0.36)', rot);
      softBlob(ctx, cx + 3, cy - 1, rx * 0.55, ry, 'rgba(167,72,222,0.14)', rot);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.65, 0);
      ctx.quadraticCurveTo(-rx * 0.2, -ry * 0.9, rx * 0.1, 0);
      ctx.quadraticCurveTo(rx * 0.35, ry * 0.9, rx * 0.65, 0);
      ctx.strokeStyle = 'rgba(214,108,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx * 0.1, 0, 2.0, 0, TAU);
      ctx.fillStyle = 'rgba(255,150,245,0.45)';
      ctx.fill();
      ctx.restore();
    }

    for (let i = 4; i < n - 4; i += 3) {
      const p = path[i];
      const a = path[i - 1];
      const b = path[i + 1];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      const nx = -ty / l;
      const ny = tx / l;
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? 1 : -1;
        if (hash(i, s, 71) < 0.28) continue;
        const off = side * (HALF - 1 + hash(i, s, 72) * 8);
        const px = p[0] + nx * off + (hash(i, s, 73) - 0.5) * 5;
        const py = p[1] + ny * off + (hash(i, s, 74) - 0.5) * 5;
        const rr0 = 1.3 + hash(i, s, 75) * 2.2;
        ell(ctx, px, py, rr0, rr0 * 0.62, hash(i, s, 76) > 0.5 ? 'rgba(25,21,18,0.8)' : 'rgba(110,88,66,0.55)', 'rgba(8,7,6,0.5)', 0.6);
      }
    }

    for (let i = 28; i < n - 10; i += 34) {
      const p = path[i];
      const a = path[i - 2];
      const b = path[i + 2];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255,179,71,0.22)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let c = 0; c < 2; c++) {
        ctx.beginPath();
        ctx.moveTo(-5 - c * 7, -7);
        ctx.lineTo(2 - c * 7, 0);
        ctx.lineTo(-5 - c * 7, 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let k = 0; k < 150; k++) {
      const idx = Math.floor(hash(k, 3, 81) * (n - 2)) + 1;
      const p = path[idx];
      const side = (hash(k, 4, 82) - 0.5) * 2 * (HALF - 10);
      const a = path[idx - 1];
      const b = path[idx + 1];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      const gx = p[0] + (-ty / l) * side;
      const gy = p[1] + (tx / l) * side;
      const r1 = 0.7 + hash(k, 5, 83) * 1.5;
      ell(ctx, gx, gy, r1, r1 * 0.65, hash(k, 6, 84) > 0.5 ? 'rgba(20,16,13,0.6)' : 'rgba(146,116,86,0.35)', 'rgba(0,0,0,0.35)', 0.5);
    }
  }

  // ---------------------------------------------------------------- outpost pad, core pad & props
  function octagon(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * TAU;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }

  function drawCorePad(ctx, cx, cy) {
    ctx.save();
    ell(ctx, cx + 4, cy + 14, 112, 98, 'rgba(0,0,0,0.5)');
    fillPoly(ctx, octagon(cx, cy + 11, 102), '#05090d', '#030609', 2.4);
    fillPoly(ctx, octagon(cx, cy, 100), lg(ctx, cx - 80, cy - 90, cx + 80, cy + 90, [[0, '#5d7584'], [0.3, '#3c5261'], [0.65, '#243744'], [1, '#101c25']]), '#04080b', 3.2);
    fillPoly(ctx, octagon(cx, cy, 87), 'rgba(8,16,22,0.4)', 'rgba(180,215,235,0.16)', 1.2);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,179,71,0.55)';
    ctx.lineWidth = 4.4;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(cx, cy, 94.4, 0, TAU);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * TAU;
      line(ctx, cx + Math.cos(a) * 86, cy + Math.sin(a) * 86, cx + Math.cos(a) * 99, cy + Math.sin(a) * 99, 'rgba(0,0,0,0.45)', 2.0);
      line(ctx, cx + Math.cos(a) * 86 + 1.2, cy + Math.sin(a) * 86 + 1.2, cx + Math.cos(a) * 99 + 1.2, cy + Math.sin(a) * 99 + 1.2, 'rgba(180,214,235,0.16)', 1.0);
      circ(ctx, cx + Math.cos(a) * 92, cy + Math.sin(a) * 92, 2.4, '#0b1218', '#6b8393', 0.7);
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(101,230,255,0.35)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, -0.95, -0.15);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      const bx = cx + Math.cos(a) * 74;
      const by = cy + Math.sin(a) * 74;
      circ(ctx, bx, by, 5.4, '#050a0e', '#04070a', 1.2);
      circ(ctx, bx, by, 3.7, rg(ctx, bx - 1, by - 1, 0.3, bx, by, 4, [[0, '#f0fdff'], [0.4, '#5ad0ea'], [1, '#144556']]), '#06161e', 0.7);
    }
    ctx.restore();
  }

  function drawPad(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 2, y + 6, 49, 42, 'rgba(0,0,0,0.5)');
    circ(ctx, x, y + 5, 45, '#05090d', '#030609', 2.0);
    ctx.beginPath();
    ctx.arc(x, y + 5, 42.8, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = 'rgba(146,182,204,0.2)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    circ(ctx, x, y, 44, rg(ctx, x - 16, y - 17, 2, x, y, 46, [[0, '#526673'], [0.31, '#354752'], [0.68, '#1e2b34'], [1, '#0d151b']]), '#04080b', 2.6);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,179,71,0.42)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6.5, 5.0]);
    ctx.beginPath();
    ctx.arc(x, y, 39.4, 0, TAU);
    ctx.stroke();
    ctx.restore();
    circ(ctx, x, y, 31, rg(ctx, x - 4, y - 6, 2, x, y, 32, [[0, '#405560'], [0.55, '#263842'], [1, '#111b22']]), '#05090c', 1.5);
    for (let i = 0; i < 8; i++) {
      const a = i * (TAU / 8) + 0.39;
      line(ctx, x + Math.cos(a) * 24.5, y + Math.sin(a) * 24.5, x + Math.cos(a) * 36.6, y + Math.sin(a) * 36.6, 'rgba(0,0,0,0.36)', 1.0);
      line(ctx, x + Math.cos(a) * 24.5 + 0.8, y + Math.sin(a) * 24.5 + 0.8, x + Math.cos(a) * 36.6 + 0.8, y + Math.sin(a) * 36.6 + 0.8, 'rgba(185,215,235,0.1)', 0.8);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * (TAU / 12) + 0.2;
      const bx = x + Math.cos(a) * 41.6;
      const by = y + Math.sin(a) * 41.6;
      circ(ctx, bx, by, 1.8, '#0b1117', '#697f8e', 0.6);
      circ(ctx, bx - 0.5, by - 0.5, 0.65, 'rgba(235,247,255,0.55)');
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(101,230,255,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(x, y, 27.4, a - 0.31, a + 0.31);
      ctx.stroke();
    }
    ctx.restore();
    circ(ctx, x, y, 18.5, '#070d12', '#03070a', 1.5);
    circ(ctx, x, y, 15.5, rg(ctx, x - 4, y - 5, 1, x, y, 16, [[0, '#354a57'], [0.55, '#1c2d38'], [1, '#0b141a']]), '#050a0d', 1.0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(101,230,255,0.45)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-7.2, -7.2, 14.4, 14.4);
    ctx.strokeStyle = 'rgba(101,230,255,0.28)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-10.4, -10.4, 20.8, 20.8);
    ctx.restore();
    line(ctx, x - 4.5, y, x + 4.5, y, 'rgba(101,230,255,0.62)', 1.5);
    line(ctx, x, y - 4.5, x, y + 4.5, 'rgba(101,230,255,0.62)', 1.5);
    ctx.restore();
  }

  function drawCrateLocal(ctx, x, y, w, h, a, b, trim) {
    rr(ctx, x, y, w, h, 2.6, '#04080b');
    rr(ctx, x + 1.2, y + 1.2, w - 2.4, h - 2.4, 2.0, lg(ctx, 0, y, 0, y + h, [[0, a], [0.55, b], [1, '#0a1117']]), '#17222a', 1.0);
    line(ctx, x + 3.4, y + 3.6, x + w - 3.4, y + 3.6, 'rgba(255,255,255,0.22)', 0.9);
    rr(ctx, x + w * 0.22, y + h * 0.38, w * 0.56, h * 0.24, 1.2, trim, 'rgba(0,0,0,0.35)', 0.7);
    line(ctx, x + w * 0.5, y + h * 0.1, x + w * 0.5, y + h * 0.9, 'rgba(0,0,0,0.35)', 1.0);
    const d = [[x + 3.4, y + 3.4], [x + w - 3.4, y + 3.4], [x + 3.4, y + h - 3.4], [x + w - 3.4, y + h - 3.4]];
    for (let i = 0; i < 4; i++) circ(ctx, d[i][0], d[i][1], 0.9, '#aab9c3', '#0b1116', 0.45);
  }

  function drawSupplyCrates(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 4, y + 12, 42, 22, 'rgba(0,0,0,0.4)');
    drawCrateLocal(ctx, x - 30, y - 8, 28, 22, '#5f7351', '#34432f', '#e1a03b');
    ctx.save();
    ctx.translate(x + 15, y + 4);
    ctx.rotate(-0.12);
    drawCrateLocal(ctx, -17, -14, 34, 26, '#6e5236', '#3f2d1d', '#ff8a3c');
    ctx.restore();
    circ(ctx, x + 38, y - 10, 11, '#05090d', '#030609', 1.6);
    circ(ctx, x + 38, y - 10, 9, rg(ctx, x + 34, y - 15, 1, x + 38, y - 10, 10, [[0, '#92a8b6'], [0.45, '#4c6170'], [0.8, '#23333f'], [1, '#0c161d']]), '#050a0d', 1.0);
    circ(ctx, x + 38, y - 10, 3.4, '#0b1318', '#7b93a2', 0.8);
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 8);
    ctx.bezierCurveTo(x - 48, y + 22, x - 12, y + 28, x + 8, y + 16);
    ctx.strokeStyle = '#060a0d';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 8);
    ctx.bezierCurveTo(x - 48, y + 22, x - 12, y + 28, x + 8, y + 16);
    ctx.strokeStyle = 'rgba(101,230,255,0.3)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
  }

  function drawRelay(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 3, y + 6, 34, 26, 'rgba(0,0,0,0.48)');
    fillPoly(ctx, octagon(x, y + 4, 28), '#05090d', '#030609', 2.0);
    fillPoly(ctx, octagon(x, y, 27), lg(ctx, x - 20, y - 22, x + 22, y + 22, [[0, '#5e7787'], [0.45, '#334b5a'], [1, '#12212c']]), '#04080b', 2.0);
    fillPoly(ctx, octagon(x, y, 19), 'rgba(8,16,22,0.35)', 'rgba(175,210,230,0.18)', 1.0);
    circ(ctx, x, y, 9, '#070d12', '#030609', 1.4);
    circ(ctx, x, y, 6.5, rg(ctx, x - 2, y - 2, 0.5, x, y, 7, [[0, '#99b1be'], [0.5, '#4a6170'], [1, '#1a2a35']]), '#050a0d', 0.9);
    ctx.save();
    ctx.translate(x - 7, y - 3);
    ctx.rotate(-0.52);
    ell(ctx, 0, 0, 25, 11.5, lg(ctx, 0, -11, 0, 11, [[0, '#d7e3e9'], [0.45, '#8398a5'], [0.8, '#3c5260'], [1, '#16242e']]), '#04080b', 1.8);
    ell(ctx, 1, -0.6, 20.5, 8.6, 'rgba(8,18,26,0.38)', 'rgba(210,235,246,0.25)', 0.9);
    ell(ctx, 0, -1.5, 8, 3.6, '#334c5c', '#071016', 0.8);
    line(ctx, 0, -3, 20, -15, '#0a151c', 2.0);
    line(ctx, 0, -3, 20, -15, '#8ea6b4', 0.9);
    circ(ctx, 20, -15, 2.4, '#f1b25a', '#4a2a0a', 0.8);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      const bx = x + Math.cos(a) * 23.5;
      const by = y + Math.sin(a) * 23.5;
      circ(ctx, bx, by, 1.8, '#f0b55d', '#4c2a0b', 0.6);
      glow(ctx, bx, by, 5, 'rgba(255,170,70,0.3)', 'rgba(255,170,70,0)');
    }
    ctx.restore();
  }

  function drawPortalStatic(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 2, y + 4, 32, 48, 'rgba(0,0,0,0.55)');
    ell(ctx, x - 2, y, 25, 42, rg(ctx, x - 2, y, 2, x - 2, y, 28, [[0, '#05030a'], [0.55, '#170a2a'], [0.85, '#35104d'], [1, '#100819']]), '#07040c', 2.5);
    const pts = [[x + 2, y - 48], [x + 20, y - 40], [x + 30, y - 22], [x + 33, y + 2], [x + 28, y + 26], [x + 16, y + 42], [x + 1, y + 48]];
    ctx.beginPath();
    ctx.moveTo(pts[0][0] - 6, pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 4, pts[i][1]);
    ctx.strokeStyle = '#07060a';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#3a1d4e';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(203,126,255,0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const pal = CRYSTAL_PALETTES.violet;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const ang = -1.15 + t * 2.3;
      const r = 32 + (i % 2) * 5;
      const bx = x + Math.cos(ang) * r - 3;
      const by = y + Math.sin(ang) * (r + 14) + 2;
      drawCrystalShard(ctx, bx, by, 10 + (i % 3) * 3, 4.2, 4.5, pal);
    }
    ctx.strokeStyle = 'rgba(255,95,180,0.35)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.ellipse(x - 2, y, 17, 32, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- command core sprite
  function drawCore(ctx) {
    const cx = 120;
    const cy = 118;
    ell(ctx, 126, 138, 98, 82, 'rgba(0,0,0,0.58)');
    fillPoly(ctx, octagon(cx, cy + 10, 86), '#05090d', '#030609', 2.4);
    fillPoly(ctx, octagon(cx, cy, 84), lg(ctx, 30, 35, 210, 210, [[0, '#607b8e'], [0.28, '#3c5568'], [0.6, '#213647'], [0.86, '#11202c'], [1, '#09131b']]), '#04080c', 3.0);
    fillPoly(ctx, octagon(cx, cy, 74), 'rgba(7,14,20,0.3)', 'rgba(190,222,240,0.18)', 1.2);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,179,71,0.62)';
    ctx.lineWidth = 3.6;
    ctx.setLineDash([7.5, 5.0]);
    ctx.beginPath();
    ctx.arc(cx, cy, 68.5, 0, TAU);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + i * (TAU / 8);
      line(ctx, cx + Math.cos(a) * 71, cy + Math.sin(a) * 71, cx + Math.cos(a) * 83, cy + Math.sin(a) * 83, 'rgba(0,0,0,0.5)', 2.2);
      line(ctx, cx + Math.cos(a) * 71 + 1.2, cy + Math.sin(a) * 71 + 1.2, cx + Math.cos(a) * 83 + 1.2, cy + Math.sin(a) * 83 + 1.2, 'rgba(195,226,242,0.2)', 1.0);
      circ(ctx, cx + Math.cos(a) * 77.2, cy + Math.sin(a) * 77.2, 2.4, '#0b1218', '#6d8595', 0.7);
      circ(ctx, cx + Math.cos(a) * 77.2 - 0.6, cy + Math.sin(a) * 77.2 - 0.6, 0.8, 'rgba(235,247,255,0.5)');
    }
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      const bx = cx + s * 66;
      const by = cy + 28;
      circ(ctx, bx, by + 4, 26, '#04080b', '#030609', 2.0);
      circ(ctx, bx, by, 24, rg(ctx, bx - 8, by - 8, 1, bx, by, 25, [[0, '#708794'], [0.35, '#3d5464'], [0.72, '#1d303e'], [1, '#0b161f']]), '#04080b', 2.0);
      circ(ctx, bx, by, 15.5, '#0a1218', '#05090c', 1.4);
      circ(ctx, bx, by, 11.5, rg(ctx, bx - 3, by - 3, 1, bx, by, 12, [[0, '#9ab0bc'], [0.5, '#4d6473'], [1, '#1c2c38']]), '#040a0e', 1.0);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(s === -1 ? 2.45 : 0.7);
      rr(ctx, 4, -7.5, 25, 5.2, 2.2, '#04080b');
      rr(ctx, 4, 2.3, 25, 5.2, 2.2, '#04080b');
      rr(ctx, 5, -6.8, 22, 3.8, 1.8, '#7f96a4');
      rr(ctx, 5, 3.0, 22, 3.8, 1.8, '#566e7e');
      rr(ctx, 22, -4.2, 7, 3.0, 1.2, '#c9a057');
      rr(ctx, 22, 5.4, 7, 3.0, 1.2, '#c9a057');
      ctx.restore();
      glow(ctx, bx - s * 15, by + 13, 10, 'rgba(101,230,255,0.4)', 'rgba(101,230,255,0)');
      circ(ctx, bx - s * 15, by + 13, 2.2, '#eafcff', '#1a718b', 0.8);
    }
    circ(ctx, cx, cy - 8, 64, '#04090d', '#03060a', 2.8);
    circ(ctx, cx, cy - 8, 60.5, rg(ctx, cx - 20, cy - 28, 2, cx, cy - 8, 63, [[0, '#a9c0cb'], [0.35, '#668293'], [0.65, '#314c5e'], [1, '#10222e']]), '#04090c', 1.8);
    for (let i = 0; i < 10; i++) {
      const a = i * (TAU / 10) + 0.31;
      const vx = cx + Math.cos(a) * 54.2;
      const vy = cy - 8 + Math.sin(a) * 54.2;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(a + Math.PI / 2);
      rr(ctx, -4.6, -1.8, 9.2, 3.6, 1.6, 'rgba(9,18,25,0.85)', '#020609', 0.7);
      if (i % 2 === 0) rr(ctx, -3.0, -0.9, 6.0, 1.8, 0.8, 'rgba(255,179,71,0.85)');
      ctx.restore();
    }
    const dx = cx;
    const dy = cy - 12;
    const dr = 50;
    circ(ctx, dx, dy, dr, rg(ctx, dx - 17, dy - 20, 2, dx, dy, dr + 2, [[0, '#d6f4fb'], [0.16, '#8ecfe0'], [0.4, '#4a93ac'], [0.66, '#25607c'], [0.86, '#123b54'], [1, '#0a2437']]), '#050e15', 2.6);
    ctx.save();
    ctx.beginPath();
    ctx.arc(dx, dy, dr - 1, 0, TAU);
    ctx.clip();
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(dx, dy + 6, dr * (0.35 + i * 0.2), dr * (0.78 + i * 0.06), 0, 0, TAU);
      ctx.strokeStyle = 'rgba(5,22,34,0.32)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const a = -0.65 + i * 0.65;
      line(ctx, dx + Math.cos(a) * (dr + 2) * 0.866 - 12, dy - dr, dx + Math.cos(a) * dr * 0.55, dy - 4, 'rgba(4,20,30,0.35)', 1.1);
    }
    ctx.fillStyle = lg(ctx, 0, dy + 8, 0, dy + dr, [[0, 'rgba(2,12,22,0)'], [1, 'rgba(2,10,18,0.62)']]);
    ctx.fillRect(dx - dr, dy, dr * 2, dr + 2);
    ell(ctx, dx - 16, dy - 22, 24, 11, 'rgba(255,255,255,0.2)', null, 0, -0.42);
    ell(ctx, dx - 22, dy - 27, 9, 4, 'rgba(255,255,255,0.38)', null, 0, -0.42);
    ctx.restore();
    ctx.save();
    ctx.translate(dx, dy + 3);
    ctx.strokeStyle = 'rgba(5,22,34,0.55)';
    ctx.lineWidth = 2.0;
    const hp = [];
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3) - Math.PI / 2;
      hp.push([Math.cos(a) * 19, Math.sin(a) * 19]);
    }
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      if (i === 0) ctx.moveTo(hp[i][0], hp[i][1]);
      else ctx.lineTo(hp[i][0], hp[i][1]);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,179,71,0.86)';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * (Math.PI / 5) - Math.PI / 2;
      const r = i % 2 === 0 ? 13.2 : 5.7;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,32,4,0.75)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
    curve(ctx, dx - 32, dy - 18, dx - 22, dy - 35, dx - 4, dy - 41, 'rgba(240,253,255,0.5)', 1.6);
    curve(ctx, dx - 30, dy - 14, dx - 24, dy - 26, dx - 14, dy - 34, 'rgba(240,253,255,0.22)', 1.1);

    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      const px = cx + Math.cos(a) * 56;
      const py = cy - 8 + Math.sin(a) * 56;
      circ(ctx, px, py + 1.5, 8.2, '#04080b', '#030609', 1.6);
      circ(ctx, px, py, 6.4, rg(ctx, px - 2, py - 2, 0.5, px, py, 7, [[0, '#c4eff8'], [0.4, '#4aa7c1'], [0.8, '#1a526b'], [1, '#0c2c3e']]), '#05121a', 1.0);
      glow(ctx, px, py, 13, 'rgba(101,230,255,0.32)', 'rgba(101,230,255,0)');
      circ(ctx, px - 1.2, py - 1.2, 1.7, 'rgba(240,253,255,0.75)');
    }

    ctx.save();
    ctx.translate(cx + 40, cy - 56);
    circ(ctx, 0, 2, 14, '#04080b', '#030609', 1.6);
    circ(ctx, 0, 0, 11.5, rg(ctx, -4, -4, 1, 0, 0, 12, [[0, '#9ab1be'], [0.45, '#4f6878'], [0.82, '#223746'], [1, '#0c1821']]), '#04080b', 1.2);
    ell(ctx, 0, 0, 4.0, 4.0, '#0c171f', '#6f8796', 0.8);
    ctx.save();
    ctx.translate(-4, -6);
    ctx.rotate(-0.55);
    ell(ctx, 0, 0, 25, 11, lg(ctx, 0, -11, 0, 11, [[0, '#dfeaef'], [0.4, '#8a9fad'], [0.78, '#3f5868'], [1, '#172832']]), '#04090d', 1.8);
    ell(ctx, 1.3, -0.8, 20, 8.2, 'rgba(12,28,40,0.35)', 'rgba(215,238,248,0.25)', 0.9);
    ell(ctx, 0, -1.6, 7.4, 3.4, '#2d4758', '#071017', 0.8);
    line(ctx, -2, -3, 19, -15, '#0a151c', 2.0);
    line(ctx, -2, -3, 19, -15, '#93a9b6', 0.9);
    circ(ctx, 19, -15, 2.4, '#ffb347', '#4a2a0a', 0.8);
    ctx.restore();
    ctx.restore();
    curve(ctx, cx + 34, cy - 54, cx + 22, cy - 46, cx + 14, cy - 40, '#061018', 3.0);
    curve(ctx, cx + 34, cy - 54, cx + 22, cy - 46, cx + 14, cy - 40, 'rgba(101,230,255,0.55)', 0.9);

    line(ctx, cx - 34, cy - 42, cx - 44, cy - 84, '#07121a', 3.2);
    line(ctx, cx - 34, cy - 42, cx - 44, cy - 84, '#8ba3b1', 1.3);
    line(ctx, cx - 41, cy - 70, cx - 31, cy - 73, '#8ba3b1', 1.1);
    glow(ctx, cx - 44, cy - 85, 8.5, 'rgba(255,170,70,0.6)', 'rgba(255,170,70,0)');
    circ(ctx, cx - 44, cy - 85, 2.5, '#ffe5ae', '#8d4d12', 0.8);

    ctx.save();
    ctx.translate(cx, cy + 40);
    rr(ctx, -23, -12, 46, 28, 5.0, '#04080b');
    rr(ctx, -21, -10.5, 42, 25, 4.2, lg(ctx, 0, -10, 0, 15, [[0, '#6a8393'], [0.45, '#3c5565'], [0.85, '#152732'], [1, '#0b171f']]), '#050a0e', 1.4);
    rr(ctx, -17.5, -7, 35, 8.5, 2.2, 'rgba(6,15,21,0.65)', 'rgba(0,0,0,0.4)', 0.8);
    for (let i = 0; i < 4; i++) line(ctx, -14 + i * 9.2, -6.5, -14 + i * 9.2, 1, 'rgba(130,160,178,0.32)', 1.1);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-6 + i * 6, 5.5);
      ctx.lineTo(0 + i * 6, 9.2);
      ctx.lineTo(6 + i * 6, 5.5);
      ctx.strokeStyle = 'rgba(255,179,71,0.85)';
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const a = -0.2 + i * 0.55;
      const lx = cx + Math.cos(a) * 75;
      const ly = cy + 28 + Math.sin(a) * 34;
      if (i === 2 || i === 3) continue;
      glow(ctx, lx, ly, 7.5, 'rgba(101,230,255,0.38)', 'rgba(101,230,255,0)');
      circ(ctx, lx, ly, 1.8, '#dffbff', '#155d74', 0.6);
    }
    line(ctx, cx - 42, cy + 58, cx - 66, cy + 70, 'rgba(6,12,17,0.8)', 3.2);
    line(ctx, cx - 42, cy + 58, cx - 66, cy + 70, 'rgba(101,230,255,0.22)', 1.0);
    line(ctx, cx + 42, cy + 58, cx + 66, cy + 70, 'rgba(6,12,17,0.8)', 3.2);
    line(ctx, cx + 42, cy + 58, cx + 66, cy + 70, 'rgba(101,230,255,0.22)', 1.0);

    ctx.beginPath();
    ctx.moveTo(cx - 76, cy - 34);
    ctx.lineTo(cx - 62, cy - 62);
    ctx.lineTo(cx - 34, cy - 76);
    ctx.strokeStyle = 'rgba(225,245,255,0.22)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // ---------------------------------------------------------------- assemble the battlefield
  Art.generateWorld = function () {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    paintTerrain(ctx);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    softBlob(ctx, 90, 60, 360, 300, 'rgba(44,98,122,0.16)');
    softBlob(ctx, 1010, 810, 340, 280, 'rgba(154,66,34,0.14)');
    softBlob(ctx, 540, 380, 520, 310, 'rgba(44,60,92,0.1)');
    softBlob(ctx, 80, 510, 180, 260, 'rgba(104,44,150,0.14)');
    ctx.restore();

    const craters = [
      [836, 166, 38, 1],
      [157, 80, 34, 2],
      [500, 798, 34, 3],
      [238, 744, 28, 4],
      [1008, 212, 42, 5],
      [44, 312, 24, 6],
      [1012, 436, 27, 7],
      [628, 516, 24, 8],
    ];
    for (let i = 0; i < craters.length; i++) drawCrater(ctx, craters[i][0], craters[i][1], craters[i][2], craters[i][3]);

    const fissures = [
      [[14, 118], [58, 146], [98, 132], [140, 162], [176, 148]],
      [[8, 772], [48, 750], [86, 780], [138, 800], [204, 786]],
      [[306, 806], [338, 772], [372, 798], [406, 820]],
      [[860, 44], [902, 72], [946, 62], [986, 94], [1042, 80]],
      [[958, 806], [996, 814], [1040, 790], [1082, 812]],
      [[612, 60], [648, 78], [690, 66], [720, 92]],
    ];
    for (let i = 0; i < fissures.length; i++) drawFissure(ctx, fissures[i], i + 1);

    const path = catmull(C.PATH, 26);
    drawPath(ctx, path);

    const rocks = [
      [214, 98, 20, 11],
      [988, 142, 18, 12],
      [598, 504, 15, 13],
      [24, 334, 17, 14],
      [518, 804, 16, 15],
      [892, 264, 14, 16],
      [1080, 418, 15, 17],
      [414, 442, 13, 18],
      [770, 808, 13, 19],
      [266, 210, 12, 20],
      [996, 772, 15, 21],
    ];
    for (let i = 0; i < rocks.length; i++) drawRockCluster(ctx, rocks[i][0], rocks[i][1], rocks[i][2], rocks[i][3]);

    const crystals = [
      [306, 512, 15, 'violet', 1],
      [762, 122, 16, 'violet', 2],
      [618, 102, 12, 'rose', 3],
      [688, 168, 11, 'cyan', 4],
      [158, 316, 13, 'violet', 5],
      [980, 330, 13, 'cyan', 6],
      [254, 710, 14, 'rose', 7],
      [524, 720, 12, 'violet', 8],
      [36, 154, 12, 'cyan', 9],
      [206, 46, 11, 'violet', 10],
      [826, 796, 13, 'violet', 11],
      [1074, 560, 11, 'rose', 12],
      [556, 456, 10, 'cyan', 13],
      [40, 716, 11, 'cyan', 14],
      [1058, 458, 10, 'rose', 15],
    ];
    for (let i = 0; i < crystals.length; i++) drawCrystalCluster(ctx, crystals[i][0], crystals[i][1], crystals[i][2], crystals[i][3], crystals[i][4]);

    drawCorePad(ctx, C.CORE.x, C.CORE.y);
    drawRelay(ctx, 1008, 586);
    drawSupplyCrates(ctx, 946, 802);
    drawSupplyCrates(ctx, 520, 640);
    drawPortalStatic(ctx, C.SPAWN.x, C.SPAWN.y);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(968, 700);
    ctx.bezierCurveTo(986, 668, 1024, 648, 1008, 606);
    ctx.strokeStyle = 'rgba(4,8,11,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,96,110,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([7, 10]);
    ctx.strokeStyle = 'rgba(101,230,255,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < C.PADS.length; i++) drawPad(ctx, C.PADS[i].x, C.PADS[i].y);

    ctx.save();
    softBlob(ctx, 420, 690, 260, 90, 'rgba(116,90,64,0.08)', -0.2);
    softBlob(ctx, 870, 330, 210, 80, 'rgba(100,86,68,0.07)', 0.3);
    softBlob(ctx, 260, 120, 180, 70, 'rgba(74,92,104,0.07)', 0.1);
    ctx.restore();

    ctx.strokeStyle = 'rgba(101,230,255,0.13)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

    this.background = cv;
    this.core = Art._makeStill(240, drawCore);
    this.ready = true;
  };
})();
