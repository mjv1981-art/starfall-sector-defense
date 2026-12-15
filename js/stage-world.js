/* STARFALL // deployment-zone art
 * Kestrel keeps its original procedural battlefield. Emberfall Foundry and
 * Sable Reach are painted here as full stage backgrounds (terrain, lanes,
 * pads, portals and theme props) and registered under Art.stages.
 */
(function () {
  'use strict';
  const C = window.SF_CONFIG;
  const A = window.Art;
  const W = C.MAP_W;
  const H = C.MAP_H;
  const HALF = C.PATH_HALF_WIDTH;
  const TAU = Math.PI * 2;
  const U = A.util;
  const clamp = U.clamp;
  const hash = U.hash;
  const vnoise = U.vnoise;
  const fbm = U.fbm;
  const ell = U.ell;
  const circ = U.circ;
  const line = U.line;
  const curve = U.curve;
  const rr = U.rr;
  const lg = U.lg;
  const rg = U.rg;
  const glow = U.glow;
  const fillPoly = U.fillPoly;
  const softBlob = function (ctx, x, y, rx, ry, color, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  function catmull(points, seg) {
    const out = [];
    const n = points.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n - 1, i + 2)];
      for (let s = 0; s < seg; s++) {
        const t = s / seg, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    out.push([points[n - 1][0], points[n - 1][1]]);
    return out;
  }

  function stroke(ctx, pts, color, width, dash, cap) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = cap || 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  function offsetPath(pts, off) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      out.push([pts[i][0] - (dy / l) * off, pts[i][1] + (dx / l) * off]);
    }
    return out;
  }

  function rgba(hex, alpha) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function octagon(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * TAU;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }

  function makeCanvas() {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    return cv;
  }

  // Keep placed scenery from covering the lane, pads, core or spawn portal.
  function makeClear(stage) {
    const path = catmull(stage.path, 26);
    const pads = stage.pads;
    const core = stage.core;
    const spawn = stage.spawn;
    return function (x, y, r, padPad) {
      const laneMargin = r + HALF + 8;
      for (let i = 0; i < path.length; i += 2) {
        const dx = path[i][0] - x, dy = path[i][1] - y;
        if (dx * dx + dy * dy < laneMargin * laneMargin) return false;
      }
      const pp = r + (padPad == null ? 52 : padPad);
      for (let i = 0; i < pads.length; i++) {
        const dx = pads[i].x - x, dy = pads[i].y - y;
        if (dx * dx + dy * dy < pp * pp) return false;
      }
      const cr = r + 108;
      if ((core.x - x) * (core.x - x) + (core.y - y) * (core.y - y) < cr * cr) return false;
      if (spawn) {
        const sr = r + 62;
        if ((spawn.x - x) * (spawn.x - x) + (spawn.y - y) * (spawn.y - y) < sr * sr) return false;
      }
      return true;
    };
  }

  // ------------------------------------------------------------------ terrain
  function paintEmberTerrain(ctx) {
    const img = ctx.createImageData(W, H);
    const d = img.data;
    let i = 0;
    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const big = fbm(x * 0.0047 + 14.7, y * 0.0046 + 4.1, 21, 3);
        const mid = fbm(x * 0.0155 + 5.8, y * 0.0158 + 28.3, 43, 2);
        const fine = vnoise(x * 0.061 + 3.2, y * 0.061 + 9.4, 67);
        const n = clamp(big * 0.95 + (mid - 0.5) * 0.44 + (fine - 0.5) * 0.1, 0, 1);
        let r, g, b;
        if (n < 0.38) {
          const t = n / 0.38;
          r = 9 + 20 * t; g = 7 + 6 * t; b = 9 + 6 * t;
        } else if (n < 0.62) {
          const t = (n - 0.38) / 0.24;
          r = 29 + 16 * t; g = 13 + 6 * t; b = 15 + 4 * t;
        } else if (n < 0.8) {
          const t = (n - 0.62) / 0.18;
          r = 45 + 27 * t; g = 19 + 6 * t; b = 19 + 4 * t;
        } else {
          const t = (n - 0.8) / 0.2;
          r = 72 + 34 * t; g = 25 + 10 * t; b = 23 + 7 * t;
        }
        const ash = smooth01((fbm(x * 0.0092 + 8, y * 0.0094 + 22, 81, 2) - 0.55) * 5);
        r = lerp(r, 64, ash * 0.45); g = lerp(g, 39, ash * 0.4); b = lerp(b, 36, ash * 0.36);
        const heat = smooth01((fbm(x * 0.006 + 31, y * 0.006 + 5, 97, 2) - 0.6) * 5);
        r += heat * 22; g += heat * 6; b += heat * 2;
        const ridge = Math.abs(vnoise(x * 0.022 + 10, y * 0.022 + 30, 109) - 0.5);
        if (ridge < 0.014) {
          const k = 1 - ridge / 0.014;
          r = lerp(r, 255, k * 0.18); g = lerp(g, 118, k * 0.22); b = lerp(b, 48, k * 0.2);
        }
        const crack = Math.abs(vnoise(x * 0.036 + 40, y * 0.034 + 60, 127) - 0.5);
        if (crack < 0.013) {
          const k = 1 - crack / 0.013;
          r *= 1 - 0.5 * k; g *= 1 - 0.5 * k; b *= 1 - 0.45 * k;
        }
        const grain = (hash(x, y, 131) - 0.5) * 10;
        r += grain; g += grain; b += grain;
        const vignette = (nx - 0.5) * (nx - 0.5) + (ny - 0.5) * (ny - 0.5);
        r *= 1 - vignette * 0.2; g *= 1 - vignette * 0.2; b *= 1 - vignette * 0.2;
        d[i++] = clamp(r, 0, 255) | 0;
        d[i++] = clamp(g, 0, 255) | 0;
        d[i++] = clamp(b, 0, 255) | 0;
        d[i++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function paintSableTerrain(ctx) {
    const img = ctx.createImageData(W, H);
    const d = img.data;
    let i = 0;
    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const big = fbm(x * 0.0049 + 5.4, y * 0.0048 + 17.6, 31, 3);
        const mid = fbm(x * 0.0152 + 19.1, y * 0.0156 + 2.9, 59, 2);
        const fine = vnoise(x * 0.058 + 4, y * 0.058 + 12, 71);
        const n = clamp(big * 0.94 + (mid - 0.5) * 0.46 + (fine - 0.5) * 0.11, 0, 1);
        let r, g, b;
        if (n < 0.36) {
          const t = n / 0.36;
          r = 7 + 16 * t; g = 13 + 17 * t; b = 22 + 22 * t;
        } else if (n < 0.6) {
          const t = (n - 0.36) / 0.24;
          r = 23 + 26 * t; g = 30 + 28 * t; b = 44 + 24 * t;
        } else if (n < 0.79) {
          const t = (n - 0.6) / 0.19;
          r = 49 + 40 * t; g = 58 + 38 * t; b = 68 + 30 * t;
        } else {
          const t = (n - 0.79) / 0.21;
          r = 89 + 70 * t; g = 96 + 78 * t; b = 98 + 82 * t;
        }
        const snow = smooth01((fbm(x * 0.007 + 4, y * 0.007 + 12, 83, 2) - 0.52) * 5) * smooth01((ny - 0.05) * 2.5);
        r = lerp(r, 178, snow * 0.55); g = lerp(g, 214, snow * 0.55); b = lerp(b, 234, snow * 0.55);
        const rift = smooth01((fbm(x * 0.0055 + 25, y * 0.0055 + 7, 103, 2) - 0.56) * 5);
        r = lerp(r, 48, rift * 0.25); g = lerp(g, 102, rift * 0.34); b = lerp(b, 143, rift * 0.34);
        const crack = Math.abs(vnoise(x * 0.027 + 55, y * 0.028 + 31, 117) - 0.5);
        if (crack < 0.012) {
          const k = 1 - crack / 0.012;
          r = lerp(r, 21, k * 0.5); g = lerp(g, 60, k * 0.45); b = lerp(b, 94, k * 0.42);
        }
        const grain = (hash(x, y, 139) - 0.5) * 8;
        r += grain; g += grain; b += grain;
        const vignette = (nx - 0.5) * (nx - 0.5) + (ny - 0.5) * (ny - 0.5);
        r *= 1 - vignette * 0.24; g *= 1 - vignette * 0.2; b *= 1 - vignette * 0.16;
        d[i++] = clamp(r, 0, 255) | 0;
        d[i++] = clamp(g, 0, 255) | 0;
        d[i++] = clamp(b, 0, 255) | 0;
        d[i++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth01(x) { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }

  // ------------------------------------------------------------------ themed lane
  const PATH_STYLE = {
    emberfall: {
      shadow: 'rgba(0,0,0,0.46)',
      edge: '#080403',
      base: [[0, '#573327'], [0.32, '#49271d'], [0.66, '#381a14'], [1, '#28110e']],
      sheen: [[0, 'rgba(255,150,80,0.24)'], [0.55, 'rgba(190,95,48,0.14)'], [1, 'rgba(90,40,26,0.08)']],
      rut: 'rgba(10,5,4,0.4)',
      rutLight: 'rgba(255,164,96,0.1)',
      rimDark: 'rgba(0,0,0,0.45)',
      rimLight: 'rgba(255,166,92,0.2)',
      chevron: 'rgba(255,150,70,0.26)',
      creep1: 'rgba(255,96,32,0.36)',
      creep2: 'rgba(255,198,96,0.22)',
      speck: ['rgba(255,132,58,0.32)', 'rgba(18,9,7,0.55)'],
    },
    sable: {
      shadow: 'rgba(0,0,0,0.42)',
      edge: '#060c14',
      base: [[0, '#435a69'], [0.3, '#334a5c'], [0.65, '#26394a'], [1, '#192837']],
      sheen: [[0, 'rgba(168,225,255,0.22)'], [0.55, 'rgba(102,170,210,0.13)'], [1, 'rgba(42,84,120,0.08)']],
      rut: 'rgba(8,15,24,0.38)',
      rutLight: 'rgba(180,230,255,0.14)',
      rimDark: 'rgba(0,0,0,0.4)',
      rimLight: 'rgba(170,230,255,0.22)',
      chevron: 'rgba(126,224,255,0.24)',
      creep1: 'rgba(80,170,230,0.34)',
      creep2: 'rgba(206,244,255,0.2)',
      speck: ['rgba(160,218,244,0.3)', 'rgba(7,14,22,0.55)'],
    },
  };

  function drawThemedPath(ctx, path, style) {
    const shifted = path.map(function (p) { return [p[0], p[1] + 5]; });
    stroke(ctx, shifted, style.shadow, HALF * 2 + 26);
    stroke(ctx, path, style.edge, HALF * 2 + 10);
    stroke(ctx, path, lg(ctx, 0, 0, W, H, style.base), HALF * 2);
    stroke(ctx, path, lg(ctx, 0, 0, W, H, style.sheen), HALF * 1.45);
    stroke(ctx, path, style.rut, HALF * 2 - 5, [30, 17, 56, 23]);
    stroke(ctx, offsetPath(path, 21), style.rut, 7, [42, 20, 84, 26]);
    stroke(ctx, offsetPath(path, -21), style.rut, 7, [58, 22, 40, 24]);
    stroke(ctx, offsetPath(path, 20), style.rutLight, 4, [30, 30, 70, 34]);
    stroke(ctx, offsetPath(path, -22), style.rutLight, 4, [44, 28, 34, 38]);
    stroke(ctx, offsetPath(path, HALF - 2), style.rimLight, 2.2);
    stroke(ctx, offsetPath(path, -HALF + 2), style.rimDark, 3.0);
    stroke(ctx, offsetPath(path, HALF - 6), style.rimDark, 1.6);

    const n = path.length;
    for (let i = 12; i < n - 8; i += 11) {
      const p = path[i];
      const a = path[i - 1];
      const b = path[i + 1];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      const nx = -ty / l;
      const ny = tx / l;
      const side = (Math.floor(i / 11) % 2 === 0) ? 1 : -1;
      const off = (18 + hash(i, 2, 61) * 20) * side;
      const cx = p[0] + nx * off;
      const cy = p[1] + ny * off;
      const rx = 20 + hash(i, 3, 62) * 20;
      const ry = 9 + hash(i, 4, 63) * 9;
      const rot = Math.atan2(ty, tx);
      softBlob(ctx, cx, cy, rx, ry * 1.8, style.creep1, rot);
      softBlob(ctx, cx + 3, cy - 1, rx * 0.55, ry, style.creep2, rot);
    }
    for (let i = 4; i < n - 4; i += 4) {
      const p = path[i];
      const a = path[i - 1];
      const b = path[i + 1];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      const nx = -ty / l;
      const ny = tx / l;
      for (let s = 0; s < 2; s++) {
        if (hash(i, s, 71) < 0.3) continue;
        const side = s === 0 ? 1 : -1;
        const off = side * (HALF - 1 + hash(i, s, 72) * 8);
        const px = p[0] + nx * off + (hash(i, s, 73) - 0.5) * 5;
        const py = p[1] + ny * off + (hash(i, s, 74) - 0.5) * 5;
        const rad = 1.3 + hash(i, s, 75) * 2.2;
        ell(ctx, px, py, rad, rad * 0.62, hash(i, s, 76) > 0.5 ? style.speck[0] : style.speck[1], 'rgba(0,0,0,0.3)', 0.5);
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
      ctx.strokeStyle = style.chevron;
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
  }

  // ------------------------------------------------------------------ pads and core dais
  function drawThemedPad(ctx, x, y, accent) {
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
    ctx.strokeStyle = rgba(accent, 0.45);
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
    ctx.strokeStyle = rgba(accent, 0.55);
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
    ctx.strokeStyle = rgba(accent, 0.5);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-7.2, -7.2, 14.4, 14.4);
    ctx.strokeStyle = rgba(accent, 0.28);
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-10.4, -10.4, 20.8, 20.8);
    ctx.restore();
    line(ctx, x - 4.5, y, x + 4.5, y, rgba(accent, 0.65), 1.5);
    line(ctx, x, y - 4.5, x, y + 4.5, rgba(accent, 0.65), 1.5);
    ctx.restore();
  }

  function drawThemedCorePad(ctx, cx, cy, accent) {
    ctx.save();
    ell(ctx, cx + 4, cy + 14, 112, 98, 'rgba(0,0,0,0.5)');
    fillPoly(ctx, octagon(cx, cy + 11, 102), '#05090d', '#030609', 2.4);
    fillPoly(ctx, octagon(cx, cy, 100), lg(ctx, cx - 80, cy - 90, cx + 80, cy + 90, [[0, '#5d7584'], [0.3, '#3c5261'], [0.65, '#243744'], [1, '#101c25']]), '#04080b', 3.2);
    fillPoly(ctx, octagon(cx, cy, 87), 'rgba(8,16,22,0.4)', 'rgba(180,215,235,0.16)', 1.2);
    ctx.save();
    ctx.strokeStyle = rgba(accent, 0.55);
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
    ctx.strokeStyle = rgba(accent, 0.4);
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
      circ(ctx, bx, by, 3.7, rg(ctx, bx - 1, by - 1, 0.3, bx, by, 4, [[0, '#f0fdff'], [0.4, accent], [1, '#144556']]), '#06161e', 0.7);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ portal
  const PORTAL_ART = {
    emberfall: {
      frame: '#180a06', rim: '#5c2414', rimLight: 'rgba(255,150,74,0.45)',
      void: [[0, '#ffe4a6'], [0.32, '#ff8d3b'], [0.68, '#8c2511'], [1, '#1a0604']],
      coreGlow: 'rgba(255,120,48,0.75)',
      shards: { light: '#ffe3a1', mid: '#ff8c35', dark: '#8c2b10', deep: '#2e0b05', glow: 'rgba(255,120,40,0.5)' },
      shardCount: 7,
    },
    sable: {
      frame: '#07101a', rim: '#224a6a', rimLight: 'rgba(160,230,255,0.45)',
      void: [[0, '#e6fdff'], [0.3, '#66dfff'], [0.68, '#3445b0'], [1, '#05071b']],
      coreGlow: 'rgba(110,190,255,0.7)',
      shards: { light: '#e8fdff', mid: '#7adbff', dark: '#23628f', deep: '#081f3a', glow: 'rgba(110,220,255,0.45)' },
      shardCount: 7,
    },
  };

  const CRYSTAL_PALETTES = {
    ember: { light: '#ffe8aa', mid: '#ff8a36', dark: '#8c2c10', deep: '#2d0a05', glow: 'rgba(255,120,42,0.5)' },
    ice: { light: '#e8fdff', mid: '#7bd9ff', dark: '#246a9b', deep: '#08223d', glow: 'rgba(110,220,255,0.45)' },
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

  function drawCrystalCluster(ctx, x, y, size, pal, seed) {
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

  function drawPortalStatic(ctx, x, y, art) {
    ctx.save();
    ell(ctx, x + 2, y + 4, 32, 48, 'rgba(0,0,0,0.55)');
    ell(ctx, x - 2, y, 25, 42, rg(ctx, x - 2, y, 2, x - 2, y, 28, art.void), art.frame, 2.5);
    ctx.save();
    ctx.shadowColor = art.coreGlow;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = art.rimLight;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x - 2, y, 19, 34, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    const pts = [[x + 2, y - 48], [x + 20, y - 40], [x + 30, y - 22], [x + 33, y + 2], [x + 28, y + 26], [x + 16, y + 42], [x + 1, y + 48]];
    ctx.beginPath();
    ctx.moveTo(pts[0][0] - 6, pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 4, pts[i][1]);
    ctx.strokeStyle = art.frame;
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = art.rim;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = art.rimLight;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const pal = art.shards;
    for (let i = 0; i < art.shardCount; i++) {
      const t = i / Math.max(1, art.shardCount - 1);
      const ang = -1.15 + t * 2.3;
      const r = 32 + (i % 2) * 5;
      const bx = x + Math.cos(ang) * r - 3;
      const by = y + Math.sin(ang) * (r + 14) + 2;
      drawCrystalShard(ctx, bx, by, 10 + (i % 3) * 3, 4.2, 4.5, pal);
    }
    ctx.strokeStyle = rgba('#ffffff', 0.3);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.ellipse(x - 2, y, 17, 32, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ rocks & shallow props
  function drawRock(ctx, x, y, r, seed, pal) {
    ctx.save();
    ell(ctx, x + r * 0.2, y + r * 0.22, r * 1.15, r * 0.56, 'rgba(0,0,0,0.42)');
    const n = 6;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      const rad = r * (0.72 + hash(seed, i, 41) * 0.4);
      pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.6]);
    }
    fillPoly(ctx, pts, pal.dark, '#050607', 1.6);
    fillPoly(ctx, [pts[4], pts[5], pts[0], [x - r * 0.05, y - r * 0.06], [x - r * 0.45, y + r * 0.08]], pal.mid, null, 0);
    fillPoly(ctx, [pts[3], pts[4], [x - r * 0.45, y + r * 0.08], [x - r * 0.12, y + r * 0.02]], pal.light, null, 0);
    line(ctx, pts[0][0], pts[0][1], x - r * 0.05, y - r * 0.06, 'rgba(8,9,10,0.5)', 1.0);
    line(ctx, pts[1][0], pts[1][1], x + r * 0.16, y + r * 0.14, 'rgba(8,9,10,0.4)', 0.9);
    curve(ctx, pts[5][0] + 3, pts[5][1] + 2, x - r * 0.5, y - r * 0.2, x - r * 0.1, y - r * 0.4, pal.edge || 'rgba(206,182,146,0.35)', 1.1);
    ctx.restore();
  }

  function drawRockCluster(ctx, x, y, r, seed, pal) {
    if (r > 18) drawRock(ctx, x + r * 0.75, y + r * 0.2, r * 0.55, seed + 3, pal);
    if (r > 22) drawRock(ctx, x - r * 0.85, y + r * 0.3, r * 0.45, seed + 5, pal);
    drawRock(ctx, x, y, r, seed, pal);
  }

  const ROCK_PALETTES = {
    ember: { dark: '#181412', mid: '#3a2b23', light: '#564134', edge: 'rgba(255,160,92,0.25)' },
    ice: { dark: '#101b26', mid: '#344b5d', light: '#6f8da1', edge: 'rgba(206,240,255,0.35)' },
  };

  // ------------------------------------------------------------------ Emberfall props
  function drawLavaPool(ctx, x, y, rx, ry, seed) {
    ctx.save();
    ell(ctx, x + 4, y + 6, rx * 1.1, ry * 1.05, 'rgba(0,0,0,0.45)');
    ell(ctx, x, y, rx * 1.06, ry * 1.04, '#140806', '#090302', 1.6);
    ell(ctx, x, y, rx, ry, rg(ctx, x - rx * 0.25, y - ry * 0.3, 2, x, y, rx, [[0, '#ffe8a4'], [0.25, '#ffb24e'], [0.58, '#ff6b25'], [0.85, '#8d270c'], [1, '#2d0904']]), '#321009', 1.4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ell(ctx, x, y, rx * 0.8, ry * 0.7, rg(ctx, x - rx * 0.2, y - ry * 0.3, 2, x, y, rx * 0.8, [[0, 'rgba(255,246,197,0.55)'], [0.4, 'rgba(255,136,46,0.26)'], [1, 'rgba(0,0,0,0)']]));
    ctx.restore();
    for (let i = 0; i < 9; i++) {
      const a = hash(seed, i, 5) * TAU;
      const rr = (0.2 + hash(seed, i, 6) * 0.6) * rx;
      const bx = x + Math.cos(a) * rr;
      const by = y + Math.sin(a) * rr * 0.6;
      const br = 2 + hash(seed, i, 7) * 5;
      circ(ctx, bx, by, br, '#3d1007', '#160503', 1.0);
      circ(ctx, bx - 1, by - 1, br * 0.55, rgba('#ffb550', 0.8));
    }
    for (let i = 0; i < 5; i++) {
      const a = hash(seed, i, 15) * TAU;
      const rr = (0.7 + hash(seed, i, 16) * 0.35) * rx;
      const bx = x + Math.cos(a) * rr;
      const by = y + Math.sin(a) * rr * 0.6;
      line(ctx, bx, by, bx + Math.cos(a + 1.2) * 18, by + Math.sin(a + 1.2) * 10, 'rgba(255,128,48,0.55)', 2.0);
    }
    ctx.restore();
  }

  function drawLavaRiver(ctx, pts, width, seed) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.shadowColor = 'rgba(255,94,28,0.75)';
    ctx.shadowBlur = 22;
    stroke(ctx, pts, '#150806', width + 14);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(255,120,36,0.8)';
    ctx.shadowBlur = 16;
    stroke(ctx, pts, '#ff6a22', width);
    stroke(ctx, pts, '#ffb44c', width * 0.62);
    stroke(ctx, pts, '#ffecad', width * 0.26);
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,12,6,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const idx = Math.floor(hash(seed, i, 2) * (pts.length - 2));
      const p = pts[idx];
      circ(ctx, p[0] + (hash(seed, i, 3) - 0.5) * width, p[1] + (hash(seed, i, 4) - 0.5) * width * 0.8, 2 + hash(seed, i, 5) * 2.6, 'rgba(34,10,6,0.7)');
    }
    ctx.restore();
  }

  function drawFurnaceTank(ctx, x, y, r, scale) {
    const s = scale || 1;
    ctx.save();
    ell(ctx, x + 5 * s, y + r * 0.75, r * 1.35, r * 1.05, 'rgba(0,0,0,0.48)');
    // base plinth
    ell(ctx, x, y + r * 0.56, r * 1.15, r * 0.6, '#151010', '#070404', 2);
    // cylindrical body
    ctx.beginPath();
    ctx.moveTo(x - r * 0.86, y - r * 0.55);
    ctx.lineTo(x - r * 0.86, y + r * 0.5);
    ctx.quadraticCurveTo(x - r * 0.86, y + r * 0.85, x, y + r * 0.85);
    ctx.quadraticCurveTo(x + r * 0.86, y + r * 0.85, x + r * 0.86, y + r * 0.5);
    ctx.lineTo(x + r * 0.86, y - r * 0.55);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, x - r, 0, x + r, 0, [[0, '#1c1412'], [0.28, '#583c2e'], [0.55, '#6d4a35'], [0.8, '#33221b'], [1, '#120b09']]);
    ctx.fill();
    ctx.strokeStyle = '#080403';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // dome top
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.55, r * 0.86, r * 0.34, 0, Math.PI, TAU);
    ctx.fillStyle = lg(ctx, x - r, 0, x + r, 0, [[0, '#2d1e18'], [0.5, '#8a5b3e'], [1, '#281811']]);
    ctx.fill();
    ctx.strokeStyle = '#0a0504';
    ctx.lineWidth = 2;
    ctx.stroke();
    // bands
    for (let i = 0; i < 3; i++) {
      const yy = y - r * 0.35 + i * r * 0.38;
      ctx.beginPath();
      ctx.ellipse(x, yy, r * 0.88, r * 0.22, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(10,6,5,0.75)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, yy + 2, r * 0.88, r * 0.2, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(255,146,66,0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // glowing furnace mouth
    ctx.save();
    ctx.shadowColor = 'rgba(255,110,38,0.8)';
    ctx.shadowBlur = 18;
    rr(ctx, x - r * 0.36, y + r * 0.02, r * 0.72, r * 0.42, 4, rg(ctx, x, y + r * 0.05, 1, x, y + r * 0.24, r * 0.5, [[0, '#ffe7a0'], [0.4, '#ff8e3a'], [0.8, '#b23610'], [1, '#3a0e05']]), '#120604', 1.6);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      line(ctx, x - r * 0.28 + i * r * 0.18, y + r * 0.05, x - r * 0.28 + i * r * 0.18, y + r * 0.38, 'rgba(16,8,6,0.7)', 2.2);
    }
    // side pipe
    ctx.strokeStyle = '#080403';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.8, y - r * 0.24);
    ctx.lineTo(x + r * 1.35, y - r * 0.24);
    ctx.lineTo(x + r * 1.35, y + r * 0.35);
    ctx.stroke();
    ctx.strokeStyle = '#6a4e3d';
    ctx.lineWidth = 3.6 * s;
    ctx.stroke();
    line(ctx, x + r * 0.95, y - r * 0.24, x + r * 0.95, y + r * 0.35, 'rgba(255,150,76,0.25)', 1.1);
    // bolts
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      circ(ctx, x + Math.cos(a) * r * 0.78, y - r * 0.2 + Math.sin(a) * r * 0.26, 2.1, '#1d1410', '#a47a58', 0.6);
    }
    ctx.restore();
  }

  function drawPipeRun(ctx, pts, width, hue) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    stroke(ctx, pts, '#050302', width + 7);
    stroke(ctx, pts, hue.dark, width);
    stroke(ctx, pts, hue.mid, width * 0.6);
    stroke(ctx, pts, hue.hi, 2.2);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.floor(len / 62));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cy = a[1] + (b[1] - a[1]) * t;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        rr(ctx, -3.5, -width * 0.8, 7, width * 1.6, 1.5, '#2d211b', '#0b0706', 1.2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawGrate(ctx, x, y, w, h, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ell(ctx, 0, h * 0.15, w * 0.6, h * 0.55, 'rgba(0,0,0,0.35)');
    rr(ctx, -w / 2, -h / 2, w, h, 3, lg(ctx, 0, -h / 2, 0, h / 2, [[0, '#231b18'], [1, '#0c0807']]), '#050303', 2.2);
    ctx.strokeStyle = 'rgba(160,112,76,0.18)';
    ctx.lineWidth = 1;
    for (let i = -w / 2 + 6; i < w / 2 - 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, -h / 2 + 3);
      ctx.lineTo(i, h / 2 - 3);
      ctx.stroke();
    }
    for (let i = -h / 2 + 5; i < h / 2 - 2; i += 7) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3, i);
      ctx.lineTo(w / 2 - 3, i);
      ctx.stroke();
    }
    rr(ctx, -w / 2, -h / 2, w, h, 3, null, 'rgba(255,146,66,0.2)', 1.1);
    ctx.restore();
  }

  function drawCrates(ctx, x, y, trim) {
    ctx.save();
    ell(ctx, x + 4, y + 12, 42, 22, 'rgba(0,0,0,0.4)');
    const crate = function (dx, dy, w, h, a, b, rot) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      ctx.rotate(rot || 0);
      rr(ctx, -w / 2, -h / 2, w, h, 2.6, '#04080b');
      rr(ctx, -w / 2 + 1.2, -h / 2 + 1.2, w - 2.4, h - 2.4, 2.0, lg(ctx, 0, -h / 2, 0, h / 2, [[0, a], [0.55, b], [1, '#080808']]), '#1c1714', 1.0);
      line(ctx, -w / 2 + 3, -h / 2 + 3.2, w / 2 - 3, -h / 2 + 3.2, 'rgba(255,255,255,0.2)', 0.9);
      rr(ctx, -w * 0.2, -h * 0.12, w * 0.4, h * 0.24, 1.2, trim, 'rgba(0,0,0,0.35)', 0.7);
      ctx.restore();
    };
    crate(-18, -4, 28, 22, '#5f4636', '#34251b', -0.04);
    crate(14, 3, 34, 26, '#6e4b34', '#3f281b', -0.12);
    circ(ctx, x + 38, y - 10, 10, '#05090d', '#030609', 1.6);
    circ(ctx, x + 38, y - 10, 8, rg(ctx, x + 34, y - 15, 1, x + 38, y - 10, 9, [[0, '#c9a582'], [0.45, '#6d4a35'], [0.8, '#2d1d15'], [1, '#0c0806']]), '#050302', 1.0);
    ctx.restore();
  }

  function drawEmberRelay(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 3, y + 6, 34, 26, 'rgba(0,0,0,0.48)');
    fillPoly(ctx, octagon(x, y + 4, 28), '#05090d', '#030609', 2.0);
    fillPoly(ctx, octagon(x, y, 27), lg(ctx, x - 20, y - 22, x + 22, y + 22, [[0, '#7a5a45'], [0.45, '#4a3125'], [1, '#1a100c']]), '#04080b', 2.0);
    fillPoly(ctx, octagon(x, y, 19), 'rgba(20,12,8,0.35)', 'rgba(255,196,130,0.18)', 1.0);
    circ(ctx, x, y, 9, '#070d12', '#030609', 1.4);
    circ(ctx, x, y, 6.5, rg(ctx, x - 2, y - 2, 0.5, x, y, 7, [[0, '#e6b386'], [0.5, '#7e4d30'], [1, '#2a170d']]), '#050a0d', 0.9);
    ctx.save();
    ctx.translate(x - 7, y - 3);
    ctx.rotate(-0.52);
    ell(ctx, 0, 0, 25, 11.5, lg(ctx, 0, -11, 0, 11, [[0, '#ffdfb5'], [0.45, '#b5794e'], [0.8, '#5a3520'], [1, '#1b100b']]), '#04080b', 1.8);
    ell(ctx, 1, -0.6, 20.5, 8.6, 'rgba(28,14,6,0.38)', 'rgba(255,206,150,0.25)', 0.9);
    ell(ctx, 0, -1.5, 8, 3.6, '#5c3a26', '#071016', 0.8);
    line(ctx, 0, -3, 20, -15, '#0a151c', 2.0);
    line(ctx, 0, -3, 20, -15, '#c6946d', 0.9);
    circ(ctx, 20, -15, 2.4, '#ffb54f', '#4a2a0a', 0.8);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      const bx = x + Math.cos(a) * 23.5;
      const by = y + Math.sin(a) * 23.5;
      circ(ctx, bx, by, 1.8, '#ffb557', '#4c2a0b', 0.6);
      glow(ctx, bx, by, 5, 'rgba(255,170,70,0.3)', 'rgba(255,170,70,0)');
    }
    ctx.restore();
  }

  function buildEmberfall(stage) {
    const cv = makeCanvas();
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    paintEmberTerrain(ctx);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    softBlob(ctx, 480, 190, 400, 250, 'rgba(255,96,30,0.18)');
    softBlob(ctx, 930, 600, 330, 300, 'rgba(255,140,50,0.12)');
    softBlob(ctx, 120, 520, 240, 320, 'rgba(150,40,24,0.13)');
    softBlob(ctx, 820, 80, 300, 200, 'rgba(255,170,80,0.1)');
    ctx.restore();

    const clear = makeClear(stage);
    const path = catmull(stage.path, 26);

    const pools = [[500, 192, 94, 56, 1], [1030, 664, 54, 36, 2], [868, 66, 66, 38, 3]];
    for (let i = 0; i < pools.length; i++) {
      const p = pools[i];
      if (clear(p[0], p[1], Math.max(p[2], p[3]) + 12, 64)) drawLavaPool(ctx, p[0], p[1], p[2], p[3], p[4]);
    }
    const rivers = [
      [[1062, 420], [1052, 560], [1060, 740], [1040, 800]],
      [[26, 852], [26, 800], [120, 786], [260, 800], [420, 792]],
    ];
    for (let i = 0; i < rivers.length; i++) {
      const r = rivers[i];
      let ok = true;
      for (let k = 0; k < r.length; k++) if (!clear(r[k][0], r[k][1], 28, 62)) ok = false;
      if (ok) drawLavaRiver(ctx, r, 16, i + 1);
    }

    // foundry floor plates
    const grates = [[344, 420, 176, 96, -0.22], [142, 300, 92, 70, 0.1], [612, 178, 150, 74, 0.06], [716, 640, 138, 84, 0.2], [1030, 300, 80, 80, 0.3]];
    for (let i = 0; i < grates.length; i++) {
      const gr = grates[i];
      if (clear(gr[0], gr[1], Math.max(gr[2], gr[3]) * 0.5, 60)) drawGrate(ctx, gr[0], gr[1], gr[2], gr[3], gr[4]);
    }

    // lava cracks
    const fissures = [
      [[386, 252], [430, 228], [476, 246], [522, 218]],
      [[640, 468], [676, 448], [706, 470], [748, 452]],
      [[250, 786], [286, 800], [326, 786], [360, 808]],
      [[990, 130], [1018, 112], [1048, 136], [1084, 112]],
      [[760, 112], [800, 92], [840, 110], [886, 82]],
      [[36, 232], [68, 250], [102, 232], [138, 258]],
      [[680, 772], [730, 790], [772, 768], [814, 790]],
    ];
    for (let i = 0; i < fissures.length; i++) {
      const f = fissures[i];
      let ok = true;
      for (let k = 0; k < f.length; k++) if (!clear(f[k][0], f[k][1], 12, 52)) ok = false;
      if (ok) {
        ctx.save();
        ctx.shadowColor = 'rgba(255,96,28,0.8)';
        ctx.shadowBlur = 9;
        stroke(ctx, f, '#1b0905', 4.2);
        stroke(ctx, f, 'rgba(255,122,40,0.68)', 2.2);
        stroke(ctx, f, 'rgba(255,212,128,0.34)', 0.8);
        ctx.restore();
      }
    }

    drawThemedPath(ctx, path, PATH_STYLE.emberfall);

    const rocks = [[330, 114, 21, 11], [940, 214, 19, 12], [668, 624, 18, 13], [26, 320, 17, 14], [520, 812, 16, 15], [184, 754, 16, 16], [1042, 418, 18, 17], [414, 448, 14, 18], [800, 838, 14, 19], [280, 292, 16, 20], [204, 46, 15, 21]];
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      if (clear(r[0], r[1], r[2] + 4, 54)) drawRockCluster(ctx, r[0], r[1], r[2], r[3], ROCK_PALETTES.ember);
    }
    const crystals = [[372, 540, 16, 1], [560, 430, 13, 2], [694, 132, 14, 3], [1020, 384, 12, 4], [44, 612, 13, 5], [254, 428, 14, 6], [728, 772, 13, 7], [468, 96, 12, 8], [996, 756, 12, 9], [80, 118, 12, 10], [654, 806, 11, 11]];
    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      if (clear(c[0], c[1], c[2] * 1.5 + 4, 54)) drawCrystalCluster(ctx, c[0], c[1], c[2], CRYSTAL_PALETTES.ember, c[3]);
    }

    // forge architecture
    const tanks = [[1020, 160, 32, 1], [62, 350, 27, 0.94], [1028, 752, 31, 1], [520, 58, 25, 0.88], [1018, 480, 22, 0.8]];
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      if (clear(t[0], t[1], t[2] * 1.35 + 6, 58)) drawFurnaceTank(ctx, t[0], t[1], t[2], t[3]);
    }
    const pipes = [
      [[10, 120], [120, 120], [120, 62], [296, 62], [296, 128]],
      [[1004, 208], [1004, 268], [1060, 268]],
      [[782, 818], [894, 818], [894, 766], [1012, 766]],
    ];
    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      let ok = true;
      for (let k = 0; k < p.length; k++) if (!clear(p[k][0], p[k][1], 18, 52)) ok = false;
      if (ok) drawPipeRun(ctx, p, 9, { dark: '#1b110d', mid: '#5c3f2d', hi: 'rgba(255,170,96,0.3)' });
    }

    drawThemedCorePad(ctx, stage.core.x, stage.core.y, '#ffad5a');
    drawEmberRelay(ctx, 1028, 752);
    if (clear(1040, 268, 42, 56)) drawCrates(ctx, 1040, 268, '#ffb55f');
    if (clear(700, 776, 42, 56)) drawCrates(ctx, 700, 776, '#ff9a45');
    drawPortalStatic(ctx, stage.spawn.x, stage.spawn.y, PORTAL_ART.emberfall);
    for (let i = 0; i < stage.pads.length; i++) drawThemedPad(ctx, stage.pads[i].x, stage.pads[i].y, '#ffa544');

    ctx.save();
    softBlob(ctx, 430, 690, 260, 90, 'rgba(90,44,30,0.1)', -0.2);
    softBlob(ctx, 860, 330, 210, 80, 'rgba(140,50,28,0.08)', 0.3);
    softBlob(ctx, 240, 120, 180, 70, 'rgba(120,90,74,0.06)', 0.1);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,150,72,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    return { background: cv, core: A.core };
  }

  // ------------------------------------------------------------------ Sable props
  function drawIceSheet(ctx, x, y, rx, ry, rot, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ell(ctx, 4, 8, rx * 1.06, ry * 1.06, 'rgba(0,0,0,0.34)');
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.clip();
    const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
    g.addColorStop(0, '#0e2638');
    g.addColorStop(0.35, '#1f506e');
    g.addColorStop(0.62, '#377794');
    g.addColorStop(0.82, '#82c5da');
    g.addColorStop(1, '#c6edf8');
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    const glowG = ctx.createRadialGradient(-rx * 0.25, -ry * 0.35, 2, 0, 0, rx);
    glowG.addColorStop(0, 'rgba(210,248,255,0.32)');
    glowG.addColorStop(0.5, 'rgba(92,192,230,0.1)');
    glowG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowG;
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    // fracture web
    ctx.strokeStyle = 'rgba(219,248,255,0.27)';
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 5; k++) {
      let px = (hash(seed, k, 2) - 0.5) * rx * 1.2;
      let py = (hash(seed, k, 3) - 0.5) * ry * 1.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += (hash(seed, k * 5 + s, 4) - 0.5) * rx * 0.5;
        py += (hash(seed, k * 5 + s, 5) - 0.5) * ry * 0.5;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(3,12,22,0.75)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(203,245,255,0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -1, rx - 2.5, ry - 2.5, 0, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowDrift(ctx, x, y, rx, ry, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    softBlob(ctx, 0, 0, rx, ry, 'rgba(200,234,246,0.11)');
    softBlob(ctx, -rx * 0.18, -ry * 0.15, rx * 0.62, ry * 0.55, 'rgba(236,251,255,0.11)');
    ctx.restore();
  }

  function drawIceShards(ctx, x, y, size, seed) {
    ctx.save();
    ell(ctx, x + 3, y + 3, size * 1.3, size * 0.55, 'rgba(0,0,0,0.36)');
    glow(ctx, x, y - size * 0.4, size * 2.5, 'rgba(120,220,255,0.34)');
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const bx = x + (t - 0.5) * size * 1.6 + (hash(seed, i, 4) - 0.5) * size * 0.4;
      const h = size * (0.8 + hash(seed, i, 6) * 1.1) * (1 - Math.abs(t - 0.5) * 0.4);
      const w = size * (0.22 + hash(seed, i, 7) * 0.13);
      const lean = (t - 0.5) * size * 0.7 + (hash(seed, i, 8) - 0.5) * size * 0.4;
      drawCrystalShard(ctx, bx, y + 2, h, w, lean, CRYSTAL_PALETTES.ice);
    }
    ctx.restore();
  }

  function drawFrozenFissure(ctx, pts, seed) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.shadowColor = 'rgba(90,200,255,0.65)';
    ctx.shadowBlur = 16;
    stroke(ctx, pts, 'rgba(8,22,34,0.9)', 7);
    stroke(ctx, pts, 'rgba(54,142,190,0.65)', 3.2);
    stroke(ctx, pts, 'rgba(178,240,255,0.4)', 1.2);
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      const idx = Math.floor(hash(seed, i, 6) * (pts.length - 2));
      const p = pts[idx];
      const a = hash(seed, i, 7) * TAU;
      line(ctx, p[0], p[1], p[0] + Math.cos(a) * 22, p[1] + Math.sin(a) * 12, 'rgba(180,235,250,0.28)', 1.1);
    }
    ctx.restore();
  }

  function drawMonolith(ctx, x, y, s, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s || 1, s || 1);
    ell(ctx, 4, 6, 36, 18, 'rgba(0,0,0,0.4)');
    fillPoly(ctx, [[-28, 6], [28, 6], [20, -6], [-20, -6]], '#0b131b', '#04080d', 1.8);
    fillPoly(ctx, [[-17, -6], [-12, -94], [-4, -112], [2, -156], [10, -112], [18, -94], [22, -6]], lg(ctx, -20, -140, 24, 8, [[0, '#7d9aad'], [0.35, '#4d687c'], [0.75, '#263c4d'], [1, '#11202d']]), '#040b12', 2.2);
    fillPoly(ctx, [[-4, -112], [2, -156], [10, -112], [3, -8], [-2, -8]], '#263c4d', null, 0);
    fillPoly(ctx, [[2, -156], [10, -112], [18, -94], [22, -6], [3, -8]], '#1a2e3f', null, 0);
    // snow cap
    fillPoly(ctx, [[-12, -94], [-4, -112], [2, -156], [10, -112], [18, -94], [10, -101], [2, -120], [-4, -101]], '#d7eff8');
    // runes
    ctx.save();
    ctx.shadowColor = 'rgba(95,221,255,0.85)';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(132,238,255,0.75)';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 5; i++) {
      const yy = -42 - i * 14;
      const w = 7 - i * 0.4;
      ctx.beginPath();
      ctx.moveTo(-w, yy);
      ctx.lineTo(w, yy);
      if (hash(seed, i, 3) > 0.45) {
        ctx.moveTo(0, yy - 5);
        ctx.lineTo(0, yy + 5);
      }
      if (hash(seed, i, 4) > 0.5) {
        ctx.moveTo(-w + 1, yy);
        ctx.lineTo(-w + 4, yy - 4);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawIceRelay(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 3, y + 6, 34, 26, 'rgba(0,0,0,0.48)');
    fillPoly(ctx, octagon(x, y + 4, 28), '#05090d', '#030609', 2.0);
    fillPoly(ctx, octagon(x, y, 27), lg(ctx, x - 20, y - 22, x + 22, y + 22, [[0, '#708fa5'], [0.45, '#3a566c'], [1, '#122130']]), '#04080b', 2.0);
    fillPoly(ctx, octagon(x, y, 19), 'rgba(8,16,22,0.35)', 'rgba(175,225,250,0.2)', 1.0);
    circ(ctx, x, y, 9, '#070d12', '#030609', 1.4);
    circ(ctx, x, y, 6.5, rg(ctx, x - 2, y - 2, 0.5, x, y, 7, [[0, '#bfeaf8'], [0.5, '#4a7c9d'], [1, '#162f43']]), '#050a0d', 0.9);
    ctx.save();
    ctx.translate(x - 7, y - 3);
    ctx.rotate(-0.52);
    ell(ctx, 0, 0, 25, 11.5, lg(ctx, 0, -11, 0, 11, [[0, '#e8fbff'], [0.45, '#8bb9d0'], [0.8, '#3e6079'], [1, '#162835']]), '#04080b', 1.8);
    ell(ctx, 1, -0.6, 20.5, 8.6, 'rgba(8,18,26,0.38)', 'rgba(210,240,250,0.25)', 0.9);
    ell(ctx, 0, -1.5, 8, 3.6, '#334c5c', '#071016', 0.8);
    line(ctx, 0, -3, 20, -15, '#0a151c', 2.0);
    line(ctx, 0, -3, 20, -15, '#8eb7cc', 0.9);
    circ(ctx, 20, -15, 2.4, '#a9e7ff', '#163c55', 0.8);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      const bx = x + Math.cos(a) * 23.5;
      const by = y + Math.sin(a) * 23.5;
      circ(ctx, bx, by, 1.8, '#bcecff', '#1d4158', 0.6);
      glow(ctx, bx, by, 5, 'rgba(120,220,255,0.35)', 'rgba(120,220,255,0)');
    }
    ctx.restore();
  }

  function drawIceCrates(ctx, x, y) {
    ctx.save();
    ell(ctx, x + 4, y + 12, 42, 22, 'rgba(0,0,0,0.4)');
    const crate = function (dx, dy, w, h, a, b, rot) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      ctx.rotate(rot || 0);
      rr(ctx, -w / 2, -h / 2, w, h, 2.6, '#04080b');
      rr(ctx, -w / 2 + 1.2, -h / 2 + 1.2, w - 2.4, h - 2.4, 2.0, lg(ctx, 0, -h / 2, 0, h / 2, [[0, a], [0.5, b], [1, '#0a1016']]), '#16222c', 1.0);
      line(ctx, -w / 2 + 3, -h / 2 + 3.2, w / 2 - 3, -h / 2 + 3.2, 'rgba(255,255,255,0.22)', 0.9);
      rr(ctx, -w * 0.2, -h * 0.12, w * 0.4, h * 0.24, 1.2, '#82d5f4', 'rgba(0,0,0,0.35)', 0.7);
      ctx.restore();
    };
    crate(-18, -4, 28, 22, '#54718a', '#2b3d4d', -0.04);
    crate(14, 3, 34, 26, '#5d7f94', '#31495b', -0.12);
    ctx.restore();
  }

  function buildSable(stage) {
    const cv = makeCanvas();
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    paintSableTerrain(ctx);
    const clear = makeClear(stage);
    const path = catmull(stage.path, 26);

    // snow fields & glacial washes
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    softBlob(ctx, 740, 500, 390, 260, 'rgba(140,218,255,0.16)');
    softBlob(ctx, 600, 110, 400, 220, 'rgba(190,238,255,0.11)');
    softBlob(ctx, 1020, 700, 260, 280, 'rgba(82,142,255,0.11)');
    softBlob(ctx, 130, 520, 260, 300, 'rgba(116,152,255,0.1)');
    ctx.restore();
    const drifts = [[230, 70, 150, 50, 0.1], [860, 110, 190, 55, -0.1], [520, 690, 180, 55, 0.15], [1040, 370, 70, 40, 0.4], [70, 260, 100, 42, 0.2], [760, 830, 180, 38, 0.0]];
    for (let i = 0; i < drifts.length; i++) drawSnowDrift(ctx, drifts[i][0], drifts[i][1], drifts[i][2], drifts[i][3], drifts[i][4]);

    const iceSheets = [[700, 500, 88, 49, -0.14, 1], [704, 734, 76, 42, 0.16, 2], [1026, 716, 48, 27, 0.12, 3], [318, 126, 65, 35, -0.2, 4], [570, 786, 64, 32, 0.05, 5]];
    for (let i = 0; i < iceSheets.length; i++) {
      const p = iceSheets[i];
      if (clear(p[0], p[1], Math.max(p[2], p[3]) + 12, 64)) drawIceSheet(ctx, p[0], p[1], p[2], p[3], p[4], p[5]);
    }

    drawThemedPath(ctx, path, PATH_STYLE.sable);

    const fissures = [
      [[1076, 118], [1032, 146], [992, 132], [950, 162], [914, 148]],
      [[1082, 772], [1042, 750], [1004, 780], [952, 800], [886, 786]],
      [[784, 806], [752, 772], [718, 798], [684, 820]],
      [[230, 44], [188, 72], [144, 62], [104, 94], [48, 80]],
      [[132, 806], [94, 814], [50, 790], [8, 812]],
      [[478, 60], [442, 78], [400, 66], [370, 92]],
    ];
    for (let i = 0; i < fissures.length; i++) {
      const f = fissures[i];
      let ok = true;
      for (let k = 0; k < f.length; k++) if (!clear(f[k][0], f[k][1], 12, 52)) ok = false;
      if (ok) drawFrozenFissure(ctx, f, i + 1);
    }

    const rocks = [[876, 98, 21, 11], [102, 142, 20, 12], [492, 504, 18, 13], [1066, 334, 17, 14], [572, 804, 16, 15], [198, 264, 15, 16], [16, 418, 15, 17], [676, 442, 14, 18], [320, 808, 13, 19], [824, 210, 14, 20], [94, 772, 15, 21]];
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      if (clear(r[0], r[1], r[2] + 4, 54)) drawRockCluster(ctx, r[0], r[1], r[2], r[3], ROCK_PALETTES.ice);
    }
    const crystals = [
      [784, 512, 17, 1], [328, 122, 16, 2], [472, 102, 12, 3], [402, 168, 12, 4], [932, 316, 13, 5], [110, 330, 14, 6],
      [836, 710, 15, 7], [566, 720, 13, 8], [1054, 154, 12, 9], [884, 46, 11, 10], [264, 796, 14, 11], [16, 560, 12, 12],
      [534, 456, 12, 13], [1050, 716, 12, 14], [32, 458, 12, 15], [660, 62, 11, 16], [382, 620, 11, 17],
    ];
    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      if (clear(c[0], c[1], c[2] * 1.5 + 4, 54)) drawCrystalCluster(ctx, c[0], c[1], c[2], CRYSTAL_PALETTES.ice, c[3]);
    }
    const iceClusters = [[940, 660, 17, 1], [420, 70, 16, 2], [840, 760, 15, 3], [104, 186, 14, 4], [748, 570, 14, 5], [260, 560, 12, 6]];
    for (let i = 0; i < iceClusters.length; i++) {
      const c = iceClusters[i];
      if (clear(c[0], c[1], c[2] * 1.7 + 4, 58)) drawIceShards(ctx, c[0], c[1], c[2], c[3]);
    }

    const monoliths = [[940, 480, 1.15, 1], [580, 660, 0.92, 2], [250, 220, 0.85, 3], [1008, 96, 0.8, 4]];
    for (let i = 0; i < monoliths.length; i++) {
      const m = monoliths[i];
      if (clear(m[0], m[1], 26 + m[2] * 30, 58)) drawMonolith(ctx, m[0], m[1], m[2], m[3]);
    }

    drawThemedCorePad(ctx, stage.core.x, stage.core.y, '#7de3ff');
    drawIceRelay(ctx, 82, 586);
    if (clear(570, 640, 42, 56)) drawIceCrates(ctx, 570, 640);
    if (clear(144, 802, 42, 56)) drawIceCrates(ctx, 144, 802);
    drawPortalStatic(ctx, stage.spawn.x, stage.spawn.y, PORTAL_ART.sable);
    for (let i = 0; i < stage.pads.length; i++) drawThemedPad(ctx, stage.pads[i].x, stage.pads[i].y, '#7de3ff');

    ctx.save();
    softBlob(ctx, 620, 700, 300, 100, 'rgba(100,160,200,0.08)', -0.2);
    softBlob(ctx, 860, 330, 220, 80, 'rgba(130,180,230,0.07)', 0.3);
    softBlob(ctx, 260, 120, 180, 70, 'rgba(90,130,180,0.07)', 0.1);
    ctx.restore();
    ctx.strokeStyle = 'rgba(128,222,255,0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    return { background: cv, core: A.core };
  }

  // ------------------------------------------------------------------ theme registry
  A.themes = {
    kestrel: {
      coreAura: '120,235,255',
      portal: {}, // render uses the original Kestrel rift colours
      ambient: [
        { x: 20, y: 505, palette: 'purple', weight: 0.42 },
        { x: 18, y: 120, palette: 'orange', weight: 0.15 },
        { x: 12, y: 775, palette: 'orange', weight: 0.15 },
        { x: 864, y: 48, palette: 'orange', weight: 0.14 },
        { x: 1008, y: 586, palette: 'purple', weight: 0.14 },
      ],
    },
    emberfall: {
      coreAura: '255,170,90',
      portal: { a: '255,150,70', b: '255,60,30', ringA: '255,190,100', ringB: '255,90,60' },
      ambient: [
        { x: 20, y: 170, palette: 'ember', weight: 0.24 },
        { x: 500, y: 192, palette: 'orange', weight: 0.34 },
        { x: 1030, y: 664, palette: 'ember', weight: 0.12 },
        { x: 868, y: 66, palette: 'orange', weight: 0.12 },
        { x: 1020, y: 160, palette: 'ember', weight: 0.1 },
        { x: 1028, y: 752, palette: 'orange', weight: 0.08 },
      ],
    },
    sable: {
      coreAura: '150,225,255',
      portal: { a: '130,230,255', b: '80,110,255', ringA: '180,245,255', ringB: '120,160,255' },
      ambient: [
        { x: 1056, y: 505, palette: 'cyan', weight: 0.26 },
        { x: 250, y: 80, palette: 'frost', weight: 0.11 },
        { x: 600, y: 70, palette: 'frost', weight: 0.1 },
        { x: 900, y: 110, palette: 'frost', weight: 0.1 },
        { x: 720, y: 300, palette: 'frost', weight: 0.11 },
        { x: 360, y: 380, palette: 'frost', weight: 0.1 },
        { x: 700, y: 650, palette: 'frost', weight: 0.12 },
        { x: 980, y: 730, palette: 'frost', weight: 0.1 },
      ],
    },
  };

  A.generateWorlds = function () {
    this.stages = {};
    // Outpost Kestrel keeps the original 945-line battlefield generator.
    this.generateWorld();
    this.stages.kestrel = { background: this.background, core: this.core };
    this.stages.emberfall = buildEmberfall(C.STAGES.emberfall);
    this.stages.sable = buildSable(C.STAGES.sable);
    this.ready = true;
  };
})();
