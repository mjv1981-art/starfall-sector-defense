/* STARFALL // OUTPOST KESTREL — procedural sprite foundry (creatures + towers)
 * All artwork is painted at runtime using Canvas 2D, rendered at 2x and then
 * nearest-neighbour sampled for a crisp, pre-rendered 90s RTS look.
 * Every creature has a 10-frame looping animation sheet.
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const SS = 2; // sprite supersampling

  // ------------------------------------------------------------------ small drawing helpers
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function rrectPath(ctx, x, y, w, h, r) {
    let rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function rr(ctx, x, y, w, h, r, fill, stroke, lw) {
    rrectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }

  function polyPath(ctx, pts, close) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    if (close !== false) ctx.closePath();
  }

  function fillPoly(ctx, pts, fill, stroke, lw) {
    polyPath(ctx, pts, true);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }

  function ell(ctx, x, y, rx, ry, fill, stroke, lw, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }

  function circ(ctx, x, y, r, fill, stroke, lw) {
    ell(ctx, x, y, r, r, fill, stroke, lw, 0);
  }

  function line(ctx, x1, y1, x2, y2, color, lw, cap) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = cap || 'round';
    ctx.stroke();
  }

  function curve(ctx, x1, y1, cx, cy, x2, y2, color, lw) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function lg(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function rg(ctx, x0, y0, r0, x1, y1, r1, stops) {
    const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function glow(ctx, x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer || 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function hash(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function vnoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed);
    const b = hash(ix + 1, iy, seed);
    const c = hash(ix, iy + 1, seed);
    const d = hash(ix + 1, iy + 1, seed);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
  }

  function fbm(x, y, seed, oct) {
    let v = 0;
    let amp = 0.5;
    let fx = x;
    let fy = y;
    for (let i = 0; i < oct; i++) {
      v += amp * vnoise(fx, fy, seed + i * 17);
      fx = fx * 2.03 + 11.7;
      fy = fy * 2.03 + 5.1;
      amp *= 0.5;
    }
    return v;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function smooth01(v) {
    const t = clamp(v, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // ------------------------------------------------------------------ sprite sheet factory
  function tintCanvas(src, color, secondColor) {
    const c = mk(src.width, src.height);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    if (secondColor) {
      x.fillStyle = secondColor;
      x.fillRect(0, 0, c.width, c.height);
    }
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  function makeSheet(cell, frames, drawFn) {
    const cv = mk(cell * SS * frames, cell * SS);
    const ctx = cv.getContext('2d');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let f = 0; f < frames; f++) {
      ctx.save();
      ctx.translate(f * cell * SS, 0);
      ctx.scale(SS, SS);
      drawFn(ctx, cell, f, frames);
      ctx.restore();
    }
    const frozen = tintCanvas(cv, 'rgba(86,166,255,0.48)', 'rgba(200,240,255,0.12)');
    const white = tintCanvas(cv, 'rgba(255,255,255,0.82)');
    return { canvas: cv, frozen: frozen, white: white, cell: cell, frames: frames };
  }

  function makeStill(cell, drawFn) {
    const cv = mk(cell * SS, cell * SS);
    const ctx = cv.getContext('2d');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.scale(SS, SS);
    drawFn(ctx, cell);
    ctx.restore();
    return { canvas: cv, cell: cell, frames: 1 };
  }

  // ================================================================== ENEMY ART
  // ---------------------------------------------------------------- Ripper Crawler (10 frames)
  function drawCrawler(ctx, cell, f, frames) {
    const ph = (f / frames) * TAU;
    ctx.save();
    ctx.translate(cell / 2, cell / 2 + Math.sin(ph * 2) * 0.9);
    ctx.rotate(Math.sin(ph) * 0.022);

    // tail blades
    fillPoly(ctx, [[-18, -4], [-29, -7], [-23, -0.5], [-28, 5], [-17, 4]], '#3c1e4e', '#09060f', 1.2);
    line(ctx, -21, -2.5, -27, -5, '#8c58a2', 0.9);

    // six legs
    for (let sideI = 0; sideI < 2; sideI++) {
      const side = sideI === 0 ? -1 : 1;
      for (let i = 0; i < 3; i++) {
        const p = ph + i * 2.094 + (side === 1 ? Math.PI : 0);
        const bx = -11 + i * 11;
        const by = side * 5.5;
        const swing = Math.sin(p) * 6.4;
        const lift = Math.max(0, Math.cos(p));
        const kx = bx + swing * 0.35 + 1;
        const ky = side * (14.5 - lift * 1.2);
        const fx = bx + swing + (i - 1) * 1.0;
        const fy = side * (24.5 - lift * 3.2);
        line(ctx, bx, by, kx, ky, '#09060f', 4.6);
        line(ctx, kx, ky, fx, fy, '#09060f', 4.0);
        line(ctx, bx, by, kx, ky, side < 0 ? '#6a3b82' : '#432659', 2.6);
        line(ctx, kx, ky, fx, fy, side < 0 ? '#8e5ca6' : '#5d3678', 1.9);
        circ(ctx, kx, ky, 1.3, '#c28bd4', '#24102f', 0.6);
        line(ctx, fx, fy, fx + (i - 1) * 1.5 + 2.4, fy + side * 2.6, '#ead0a8', 1.7);
      }
    }

    // body
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.bezierCurveTo(-22, -7, -15, -11, -4, -11);
    ctx.bezierCurveTo(6, -12, 15, -11, 21, -5);
    ctx.bezierCurveTo(25, -2, 26, 2, 21, 5);
    ctx.bezierCurveTo(14, 11, 4, 12, -5, 11);
    ctx.bezierCurveTo(-14, 10, -22, 6, -22, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -12, 0, 12, [[0, '#9a5bb0'], [0.42, '#6c3883'], [1, '#30173e']]);
    ctx.fill();
    ctx.strokeStyle = '#09060f';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // overlapping chitin plates
    for (let k = 0; k < 4; k++) {
      const px = -15 + k * 8;
      ctx.beginPath();
      ctx.moveTo(px, -9.2);
      ctx.quadraticCurveTo(px + 6.2, -2, px + 1.2, 9.4);
      ctx.lineTo(px + 4.8, 8.8);
      ctx.quadraticCurveTo(px + 10.4, -2, px + 4.2, -9.7);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, 0, -10, 0, 10, [[0, '#cd94de'], [0.5, '#9559b0'], [1, '#4d2766']]);
      ctx.fill();
      ctx.strokeStyle = '#1b0c27';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      line(ctx, px + 2.2, -7.2, px + 4.8, -3.2, 'rgba(255,225,255,0.42)', 0.8);
    }

    // glowing dorsal pustules
    for (let k = 0; k < 3; k++) {
      const gx = -10 + k * 7;
      const gy = -1.2 + (k % 2) * 2.2;
      const pulse = 0.75 + 0.25 * Math.sin(ph + k * 1.4);
      glow(ctx, gx, gy, 5.2, 'rgba(190,250,90,' + (0.45 * pulse) + ')', 'rgba(190,250,90,0)');
      circ(ctx, gx, gy, 1.65, '#d8ff8a', '#4c7218', 0.55);
    }

    // head
    ctx.save();
    ctx.translate(20, 0);
    ctx.beginPath();
    ctx.moveTo(-6, -7.5);
    ctx.quadraticCurveTo(3, -9.5, 7.5, -3);
    ctx.quadraticCurveTo(10.5, 0, 7.5, 3);
    ctx.quadraticCurveTo(3, 9.5, -6, 7.5);
    ctx.quadraticCurveTo(-2, 0, -6, -7.5);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -9, 0, 9, [[0, '#b276c5'], [0.55, '#6e3a86'], [1, '#3b1d50']]);
    ctx.fill();
    ctx.strokeStyle = '#09060f';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // mandibles
    const open = 2.4 + Math.sin(ph * 2) * 1.5;
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(4.5, s * 3.4);
      ctx.quadraticCurveTo(11.5, s * (4.4 + open * 0.4), 13.5, s * (6 + open));
      ctx.strokeStyle = '#0a0610';
      ctx.lineWidth = 3.3;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#ecd3aa';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      line(ctx, 13.5, s * (6 + open), 14.8, s * (8.6 + open), '#2a1920', 1.2);
    }

    // eyes
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      glow(ctx, 1.4, s * 3.7, 4.4, 'rgba(255,170,70,0.65)', 'rgba(255,170,70,0)');
      circ(ctx, 1.4, s * 3.7, 1.65, '#ffc45c', '#4c2200', 0.7);
      circ(ctx, 1.9, s * 3.7 - 0.3, 0.55, '#fff3c9');
    }
    ctx.restore();

    // back highlight
    ctx.beginPath();
    ctx.moveTo(-16, -6.5);
    ctx.quadraticCurveTo(-6, -11, 6, -9.6);
    ctx.strokeStyle = 'rgba(255,220,255,0.28)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.restore();
  }

  // ---------------------------------------------------------------- Chitin Brute (10 frames)
  function drawBrute(ctx, cell, f, frames) {
    const ph = (f / frames) * TAU;
    ctx.save();
    ctx.translate(cell / 2, cell / 2 + Math.sin(ph * 2) * 1.0);
    ctx.rotate(Math.sin(ph) * 0.016);

    // stubby tail
    fillPoly(ctx, [[-21, -6], [-30, -3], [-27, 0], [-31, 4], [-21, 6]], '#3b1f4d', '#080510', 1.3);

    // four walking legs
    for (let sideI = 0; sideI < 2; sideI++) {
      const side = sideI === 0 ? -1 : 1;
      for (let i = 0; i < 2; i++) {
        const p = ph + i * 2.4 + (side === 1 ? Math.PI : 0);
        const bx = -16 + i * 12;
        const swing = Math.sin(p) * 5.5;
        const lift = Math.max(0, Math.cos(p));
        const kx = bx + swing * 0.3 + 1;
        const ky = side * (26 - lift * 1.6);
        const fx = bx + swing;
        const fy = side * (36 - lift * 4.4);
        line(ctx, bx, side * 11, kx, ky, '#080510', 7.4);
        line(ctx, kx, ky, fx, fy, '#080510', 6.2);
        line(ctx, bx, side * 11, kx, ky, side < 0 ? '#704184' : '#49295c', 4.2);
        line(ctx, kx, ky, fx, fy, side < 0 ? '#8d5ba3' : '#5d3774', 3.2);
        circ(ctx, kx, ky, 3.2, '#c9a779', '#1c1110', 1.0);
        fillPoly(ctx, [[fx - 1.8, fy], [fx + 3.8, fy + side * 3.4], [fx + 5.2, fy - side * 1.2]], '#e4cda4', '#1a1010', 1.0);
      }
    }

    // torso
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.bezierCurveTo(-23, -10, -16, -16, -5, -16);
    ctx.bezierCurveTo(5, -17, 14, -15, 20, -8);
    ctx.bezierCurveTo(23, -3, 23, 3, 20, 8);
    ctx.bezierCurveTo(14, 15, 5, 17, -5, 16);
    ctx.bezierCurveTo(-16, 16, -23, 10, -22, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -18, 0, 18, [[0, '#8a5393'], [0.45, '#5d316d'], [1, '#271433']]);
    ctx.fill();
    ctx.strokeStyle = '#080510';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // bone carapace plates
    for (let k = 0; k < 3; k++) {
      const px = -18 + k * 11.5;
      ctx.beginPath();
      ctx.moveTo(px, -13.5);
      ctx.quadraticCurveTo(px + 9, -13, px + 11, -5);
      ctx.quadraticCurveTo(px + 13, 6, px + 6, 13);
      ctx.quadraticCurveTo(px - 2, 11, px - 4, 2);
      ctx.quadraticCurveTo(px - 5, -7, px, -13.5);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, 0, -15, 0, 15, [[0, '#f4e3bd'], [0.45, '#cfb084'], [0.8, '#96764f'], [1, '#6b5035']]);
      ctx.fill();
      ctx.strokeStyle = '#1a100b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      curve(ctx, px + 1.3, -11.2, px + 8, -6, px + 7.5, 2, 'rgba(255,246,220,0.5)', 1.0);
      line(ctx, px + 4.5, 3, px + 6.2, 8, 'rgba(50,32,20,0.5)', 0.9);
    }
    // old scars
    line(ctx, -13, -3, -7, 5, 'rgba(32,18,28,0.55)', 1.0);
    line(ctx, 7, -8, 12, 1, 'rgba(32,18,28,0.5)', 1.0);

    // acidic sacs
    for (let k = 0; k < 4; k++) {
      const side = k < 2 ? -1 : 1;
      const gx = -18 + (k % 2) * 11;
      const gy = side * (11.4 + (k % 2) * 1.4);
      const pulse = 0.72 + 0.28 * Math.sin(ph + k * 1.7);
      glow(ctx, gx, gy, 6.6, 'rgba(182,242,90,' + (0.4 * pulse) + ')', 'rgba(182,242,90,0)');
      circ(ctx, gx, gy, 2.5, '#cbf58a', '#405f16', 0.8);
      circ(ctx, gx - 0.7, gy - 0.7, 0.8, '#f1ffd0');
    }

    // head
    ctx.save();
    ctx.translate(18, 0);
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.quadraticCurveTo(5, -9.5, 10, -4);
    ctx.quadraticCurveTo(13, 0, 10, 4);
    ctx.quadraticCurveTo(5, 9.5, -4, 9);
    ctx.quadraticCurveTo(0, 0, -4, -9);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -10, 0, 10, [[0, '#aa70b8'], [0.5, '#6d3a82'], [1, '#371b48']]);
    ctx.fill();
    ctx.strokeStyle = '#080510';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    // brow horns sweeping back
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(-1, s * 7.2);
      ctx.quadraticCurveTo(-9, s * 10, -11, s * 15);
      ctx.strokeStyle = '#180d10';
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = '#dcc59d';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // eyes
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      glow(ctx, 4.4, s * 3.6, 4.8, 'rgba(255,150,60,0.7)', 'rgba(255,150,60,0)');
      circ(ctx, 4.4, s * 3.6, 1.9, '#ffb451', '#401900', 0.8);
      circ(ctx, 5.1, s * 3.6 - 0.4, 0.6, '#fff0c6');
    }
    // maw
    const open = 1.8 + Math.sin(ph * 2) * 1.2;
    fillPoly(ctx, [[9, -2.2], [14.5, -open - 1.4], [13.4, 0], [14.5, open + 1.4], [9, 2.2]], '#2a0f18', '#0a0508', 1.0);
    line(ctx, 14.5, -open - 1.4, 16.4, -open - 2.6, '#ecd3aa', 1.2);
    line(ctx, 14.5, open + 1.4, 16.4, open + 2.6, '#ecd3aa', 1.2);
    ctx.restore();

    // massive claw arms (drawn last so they overlap the torso)
    for (let sideI = 0; sideI < 2; sideI++) {
      const side = sideI === 0 ? -1 : 1;
      const p = ph + (side === 1 ? 0.85 : 0);
      const sx = 7;
      const sy = side * 14;
      const ex = 15 + Math.sin(p) * 1.4;
      const ey = side * (26 + Math.cos(p) * 1.2);
      const wx = 26 + Math.sin(p + 0.5) * 2.0;
      const wy = side * (24.5 + Math.cos(p + 0.4) * 1.8);
      // shoulder
      circ(ctx, sx, sy, 8.4, '#0a0610');
      circ(ctx, sx, sy, 6.8, side < 0 ? '#855091' : '#5d3472');
      circ(ctx, sx - 1.5, sy - 1.5, 2.6, '#bd8bc9');
      // spikes on shoulder
      fillPoly(ctx, [[sx - 5, sy - side * 5], [sx - 3, sy - side * 11], [sx + 2.5, sy - side * 6.5]], '#dcc59d', '#180d10', 1.1);
      // upper arm and forearm
      line(ctx, sx, sy, ex, ey, '#0a0610', 10.0);
      line(ctx, ex, ey, wx, wy, '#0a0610', 8.6);
      line(ctx, sx, sy, ex, ey, side < 0 ? '#8f599c' : '#653b7b', 6.4);
      line(ctx, ex, ey, wx, wy, side < 0 ? '#744286' : '#4f2d64', 5.2);
      line(ctx, sx - 1.2, sy - 1.2, ex - 1.2, ey - side * 1.5, 'rgba(230,190,240,0.35)', 1.6);
      circ(ctx, ex, ey, 4.2, '#0a0610');
      circ(ctx, ex, ey, 2.9, '#b99160');

      // scythe claws
      const sway = Math.sin(p + 1.2) * 2.0;
      ctx.beginPath();
      ctx.moveTo(wx - 2.5, wy - side * 4.2);
      ctx.quadraticCurveTo(wx + 9, wy - side * 8.5, wx + 16.5, wy - side * 1.6 + sway);
      ctx.quadraticCurveTo(wx + 9, wy - side * 1.4 + sway * 0.5, wx + 3.2, wy + side * 4.6);
      ctx.quadraticCurveTo(wx - 1, wy + side * 2.2, wx - 2.5, wy - side * 4.2);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, wx, wy - side * 7, wx + 13, wy + side * 5, [[0, '#f2e1bd'], [0.55, '#c5a577'], [1, '#7e6242']]);
      ctx.fill();
      ctx.strokeStyle = '#170d0a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      line(ctx, wx + 1.5, wy - side * 3.2, wx + 11, wy - side * 3.2 + sway, 'rgba(255,246,220,0.55)', 1.0);

      // smaller lower talon
      ctx.beginPath();
      ctx.moveTo(wx - 1.5, wy + side * 2.5);
      ctx.quadraticCurveTo(wx + 5, wy + side * 8, wx + 10, wy + side * 5.5 + sway);
      ctx.quadraticCurveTo(wx + 5, wy + side * 4.4, wx + 1.8, wy + side * 1.2);
      ctx.closePath();
      ctx.fillStyle = '#a98a5f';
      ctx.fill();
      ctx.strokeStyle = '#170d0a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------- Vesper Wasp (10 frames)
  function drawVesper(ctx, cell, f, frames) {
    const ph = (f / frames) * TAU;
    const cx = cell / 2;
    const cy = cell / 2;
    ctx.save();
    ctx.translate(cx, cy + Math.sin(ph * 2) * 1.1);
    ctx.rotate(Math.sin(ph) * 0.02);

    // wings: hind pair first, then the long fore pair
    for (let pairI = 1; pairI >= 0; pairI--) {
      for (let sideI = 0; sideI < 2; sideI++) {
        const side = sideI === 0 ? -1 : 1;
        const pair = pairI;
        const phase = ph + pair * 0.85 + (side === 1 ? 0.18 : 0);
        const flap = Math.cos(phase);
        const span = (pair === 0 ? 28.5 : 20.5) * (0.66 + 0.34 * flap);
        const bx = pair === 0 ? 5 : -8;
        const by = side * 4.4;
        const sweep = 5.5 * Math.sin(phase);
        const tipX = bx - 7 - sweep - pair * 5;
        const tipY = by + side * span;
        const leadX = bx + (pair === 0 ? 12 : 9);
        const trailX = bx - (pair === 0 ? 20 : 15);

        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.bezierCurveTo(bx + 6, by + side * span * 0.2, leadX, by + side * span * 0.62, tipX + 4, tipY - side * 2);
        ctx.quadraticCurveTo(tipX, tipY + side * 0.4, tipX - 5, tipY - side * 2.6);
        ctx.bezierCurveTo(trailingX(tipX, trailX), tipY - side * span * 0.15, trailX + 4, by + side * span * 0.24, bx - 9, by);
        ctx.closePath();
        const wg = lg(ctx, bx, by, tipX - 4, tipY, [
          [0, 'rgba(206,148,255,0.62)'],
          [0.45, 'rgba(126,110,238,0.36)'],
          [1, 'rgba(62,196,232,0.13)'],
        ]);
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(238,206,255,0.72)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        // veins
        line(ctx, bx + 1.5, by, tipX, tipY - side * 1.4, 'rgba(22,12,44,0.55)', 0.8);
        line(ctx, bx + 3, by + side * 1, leadX - 1, by + side * span * 0.58, 'rgba(22,12,44,0.45)', 0.7);
        line(ctx, (bx + tipX) / 2, (by + tipY) / 2, trailX + 3, by + side * span * 0.28, 'rgba(22,12,44,0.4)', 0.65);
        line(ctx, bx + 4, by + side * 0.5, tipX + 2, tipY - side * 4.5, 'rgba(255,238,255,0.35)', 0.7);
      }
    }

    // tail stinger
    fillPoly(ctx, [[-19, -2.4], [-31, 0], [-19, 2.4]], '#2c133d', '#090511', 1.3);
    glow(ctx, -25, 0, 5.5, 'rgba(255,79,163,0.5)', 'rgba(255,79,163,0)');
    line(ctx, -22, 0, -29.5, 0, '#ff77b7', 1.0);

    // little legs tucked under thorax
    for (let i = 0; i < 3; i++) {
      const lx = -3 + i * 4.5;
      line(ctx, lx, -4, lx - 4, -9.5, '#150a22', 1.6);
      line(ctx, lx, 4, lx - 4, 9.5, '#150a22', 1.6);
    }

    // abdomen (glowing)
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.quadraticCurveTo(-18, -6, -9, -5.5);
    ctx.quadraticCurveTo(-4, -5, -4, 0);
    ctx.quadraticCurveTo(-4, 5, -9, 5.5);
    ctx.quadraticCurveTo(-18, 6, -19, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -6, 0, 6, [[0, '#d16bff'], [0.5, '#7f2cbd'], [1, '#3a1660']]);
    ctx.fill();
    ctx.strokeStyle = '#090511';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      curve(ctx, -15.5 + k * 3.6, -5.2, -13 + k * 3.6, 0, -15.5 + k * 3.6, 5.2, 'rgba(255,195,255,0.38)', 0.9);
    }
    const pulse = 0.75 + 0.25 * Math.sin(ph * 2);
    glow(ctx, -12, 0, 8.5, 'rgba(255,110,200,' + (0.55 * pulse) + ')', 'rgba(255,110,200,0)');
    circ(ctx, -12, 0, 2.6, '#ffc3ec', '#ff4fa3', 0.9);

    // thorax
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-5, -6.2, 2, -6.4);
    ctx.quadraticCurveTo(10, -6.2, 12, -2.5);
    ctx.quadraticCurveTo(12, 2.5, 10, 6.2);
    ctx.quadraticCurveTo(2, 6.4, -5, 6.2);
    ctx.quadraticCurveTo(-5, 2, -6, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -7, 0, 7, [[0, '#b777ff'], [0.45, '#6b36ad'], [1, '#321b5d']]);
    ctx.fill();
    ctx.strokeStyle = '#090511';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    line(ctx, -3, -4, 8, -4, 'rgba(240,215,255,0.4)', 1.0);
    curve(ctx, 1, -6, 2.5, 0, 1, 6, 'rgba(30,12,52,0.55)', 1.0);

    // head
    ell(ctx, 15.5, 0, 6.2, 5.2, lg(ctx, 0, -6, 0, 6, [[0, '#dba0ff'], [0.5, '#8e48c4'], [1, '#431f6c']]), '#090511', 1.3);
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      glow(ctx, 18, s * 2.5, 4.2, 'rgba(101,230,255,0.75)', 'rgba(101,230,255,0)');
      circ(ctx, 18, s * 2.5, 1.75, '#9df1ff', '#0d4d63', 0.7);
      circ(ctx, 18.5, s * 2.5 - 0.35, 0.55, '#ffffff');
      // long antennae
      curve(ctx, 17, s * 3.8, 24, s * 5.4, 26.5, s * 9.5, '#130a20', 1.6);
      circ(ctx, 26.5, s * 9.5, 1.0, '#ff7bc0', '#34143f', 0.4);
    }
    // mandibles
    line(ctx, 21, -2.0, 25.5, -3.2, '#e5cda5', 1.2);
    line(ctx, 21, 2.0, 25.5, 3.2, '#e5cda5', 1.2);

    ctx.restore();
  }

  function trailingX(tipX, trailX) {
    return tipX - 13 + (trailX + 13) * 0.35;
  }

  // ---------------------------------------------------------------- Hive Behemoth (10 frames)
  function drawBehemoth(ctx, cell, f, frames) {
    const ph = (f / frames) * TAU;
    ctx.save();
    ctx.translate(cell / 2, cell / 2 + Math.sin(ph * 2) * 1.8);
    ctx.rotate(Math.sin(ph) * 0.013);

    // tail blades
    fillPoly(ctx, [[-58, -11], [-78, -20], [-70, -4], [-90, -6], [-72, 4], [-84, 18], [-58, 11]], '#3a1d4d', '#08050d', 2.2);
    line(ctx, -62, -7, -78, -15, 'rgba(230,180,240,0.3)', 1.3);
    line(ctx, -62, 7, -80, 15, 'rgba(20,10,30,0.4)', 1.3);
    glow(ctx, -74, -2, 9, 'rgba(255,90,170,0.4)', 'rgba(255,90,170,0)');

    // ten walking legs
    for (let sideI = 0; sideI < 2; sideI++) {
      const side = sideI === 0 ? -1 : 1;
      for (let i = 0; i < 5; i++) {
        const p = ph + i * 1.28 + (side === 1 ? Math.PI : 0);
        const bx = -50 + i * 18.2;
        const by = side * 16;
        const swing = Math.sin(p) * 11;
        const lift = Math.max(0, Math.cos(p));
        const kx = bx + swing * 0.32 + 2;
        const ky = side * (45 - lift * 2.2);
        const fx = bx + swing + (i - 1.6) * 1.6;
        const fy = side * (67 - lift * 8);
        line(ctx, bx, by, kx, ky, '#07040c', 11.5);
        line(ctx, kx, ky, fx, fy, '#07040c', 9.2);
        line(ctx, bx, by, kx, ky, side < 0 ? '#6f3f83' : '#46275a', 7.0);
        line(ctx, kx, ky, fx, fy, side < 0 ? '#8f5aa4' : '#5d3675', 5.0);
        line(ctx, kx - 1, ky - side * 2, fx - 1, fy - side * 3.4, 'rgba(225,185,240,0.28)', 1.7);
        // chitin knee guard
        circ(ctx, kx, ky, 6.4, '#0b0711');
        circ(ctx, kx, ky, 4.8, '#d6bb8c');
        circ(ctx, kx - 1.4, ky - 1.4, 1.7, '#f4e5c4');
        // talons
        fillPoly(ctx, [[fx - 3.2, fy], [fx + 5.5, fy + side * 6.2], [fx + 8, fy - side * 2.4]], '#e4cfa6', '#170e0b', 1.5);
        fillPoly(ctx, [[fx - 2, fy + side * 1.5], [fx + 1.5, fy + side * 8], [fx + 4, fy + side * 2.5]], '#b6966a', '#170e0b', 1.2);
      }
    }

    // torso
    ctx.beginPath();
    ctx.moveTo(-61, 0);
    ctx.bezierCurveTo(-63, -18, -48, -29, -22, -29);
    ctx.bezierCurveTo(4, -31, 28, -29, 44, -19);
    ctx.bezierCurveTo(52, -12, 55, -4, 54, 0);
    ctx.bezierCurveTo(55, 4, 52, 12, 44, 19);
    ctx.bezierCurveTo(28, 29, 4, 31, -22, 29);
    ctx.bezierCurveTo(-48, 29, -63, 18, -61, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -32, 0, 32, [[0, '#9b558b'], [0.38, '#6b3569'], [0.75, '#40204a'], [1, '#211026']]);
    ctx.fill();
    ctx.strokeStyle = '#07040c';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // inter-plate glow seams
    for (let k = 1; k < 5; k++) {
      const gx = -56 + k * 20 + 8;
      ctx.beginPath();
      ctx.moveTo(gx, -25);
      ctx.quadraticCurveTo(gx + 4, -10, gx - 1, 0);
      ctx.quadraticCurveTo(gx + 4, 10, gx, 25);
      ctx.strokeStyle = 'rgba(255,120,70,0.34)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,205,140,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // colossal bone carapace plates
    for (let k = 0; k < 5; k++) {
      const px = -58 + k * 20;
      ctx.beginPath();
      ctx.moveTo(px - 8, -26);
      ctx.quadraticCurveTo(px + 8, -33, px + 18, -19);
      ctx.quadraticCurveTo(px + 24, 0, px + 15, 20);
      ctx.quadraticCurveTo(px + 4, 32, px - 11, 26);
      ctx.quadraticCurveTo(px - 2, 0, px - 8, -26);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, px - 8, -28, px + 14, 28, [[0, '#f6e6c2'], [0.32, '#dcc196'], [0.68, '#a9885c'], [1, '#6e5337']]);
      ctx.fill();
      ctx.strokeStyle = '#160e09';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      curve(ctx, px - 4, -22, px + 8, -27, px + 14, -16, 'rgba(255,250,230,0.55)', 1.8);
      curve(ctx, px - 1, -12, px + 5, -2, px + 2, 9, 'rgba(48,30,18,0.5)', 1.3);
      line(ctx, px + 9, 10, px + 11, 19, 'rgba(48,30,18,0.45)', 1.1);
      line(ctx, px + 12, -11, px + 15, -2, 'rgba(48,30,18,0.4)', 1.0);
    }

    // side spikes
    for (let k = 0; k < 4; k++) {
      for (let sI = 0; sI < 2; sI++) {
        const s = sI === 0 ? -1 : 1;
        const sx = -48 + k * 25;
        fillPoly(ctx, [[sx - 5, s * 26], [sx + 3, s * 38], [sx + 7, s * 25]], '#c7ab7e', '#170e0b', 1.6);
        line(ctx, sx, s * 28, sx + 2.2, s * 35, 'rgba(255,244,215,0.5)', 1.0);
      }
    }

    // bioluminescent brood sacs
    const sacs = [
      [-41, -18, 6.0, '#b6f25a', 0],
      [-17, 20, 6.8, '#b6f25a', 1.1],
      [8, -19, 6.2, '#b6f25a', 2.0],
      [31, 19, 5.4, '#ff69b4', 2.7],
      [-34, 17, 4.4, '#ff69b4', 0.7],
    ];
    for (let k = 0; k < sacs.length; k++) {
      const sac = sacs[k];
      const pulse = 0.76 + 0.24 * Math.sin(ph + sac[4]);
      const rgb = sac[3] === '#b6f25a' ? '182,242,90' : '255,105,180';
      glow(ctx, sac[0], sac[1], sac[2] * 3.1, 'rgba(' + rgb + ',' + (0.34 * pulse) + ')', 'rgba(' + rgb + ',0)');
      circ(ctx, sac[0], sac[1], sac[2], 'rgba(' + rgb + ',0.88)', 'rgba(30,38,12,0.75)', 1.2);
      circ(ctx, sac[0] - sac[2] * 0.3, sac[1] - sac[2] * 0.35, sac[2] * 0.33, 'rgba(255,255,235,0.6)');
    }

    // head
    ctx.save();
    ctx.translate(48, 0);
    ctx.beginPath();
    ctx.moveTo(-8, -21);
    ctx.quadraticCurveTo(10, -24, 19, -14);
    ctx.quadraticCurveTo(25, -5, 23, 0);
    ctx.quadraticCurveTo(25, 5, 19, 14);
    ctx.quadraticCurveTo(10, 24, -8, 21);
    ctx.quadraticCurveTo(2, 0, -8, -21);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -24, 0, 24, [[0, '#b16c9a'], [0.45, '#7a3d7c'], [1, '#351b48']]);
    ctx.fill();
    ctx.strokeStyle = '#07040c';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    // brow plates
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      fillPoly(ctx, [[-5, s * 16], [8, s * 21], [19, s * 13], [11, s * 10], [1, s * 11]], '#dcc095', '#160e09', 1.8);
      line(ctx, 1, s * 14.5, 12, s * 16.5, 'rgba(255,246,220,0.5)', 1.0);
    }
    // four burning eyes
    const eyePos = [[7, -9], [11, -4.5], [7, 9], [11, 4.5]];
    for (let k = 0; k < eyePos.length; k++) {
      const ex = eyePos[k][0];
      const ey = eyePos[k][1];
      glow(ctx, ex, ey, 5.5, 'rgba(190,255,120,0.8)', 'rgba(190,255,120,0)');
      circ(ctx, ex, ey, 2.0, '#dcff8f', '#36551a', 0.8);
      circ(ctx, ex + 0.5, ey - 0.4, 0.65, '#ffffff');
    }
    // mandibles
    const open = 4 + Math.sin(ph * 2) * 3;
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(20, s * 8);
      ctx.quadraticCurveTo(32, s * (11 + open * 0.4), 40, s * (17 + open));
      ctx.strokeStyle = '#08040c';
      ctx.lineWidth = 7.0;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#e4c99d';
      ctx.lineWidth = 4.0;
      ctx.stroke();
      ctx.strokeStyle = '#fff1d0';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // inner mandible
      ctx.beginPath();
      ctx.moveTo(23, s * 4);
      ctx.quadraticCurveTo(30, s * (5.5 + open * 0.4), 34, s * (8 + open * 0.7));
      ctx.strokeStyle = '#08040c';
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = '#b9966a';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    // maw glow
    glow(ctx, 27, 0, 14, 'rgba(255,120,80,' + (0.42 + 0.18 * Math.sin(ph * 2)) + ')', 'rgba(255,120,80,0)');
    ctx.restore();

    // scythe arms
    for (let sideI = 0; sideI < 2; sideI++) {
      const side = sideI === 0 ? -1 : 1;
      const p = ph + (side === 1 ? 0.7 : 0);
      const sx = 31;
      const sy = side * 25;
      const ex = 46 + Math.sin(p) * 2.4;
      const ey = side * (52 + Math.cos(p) * 2.2);
      const wx = 64 + Math.sin(p + 0.6) * 3.0;
      const wy = side * (50 + Math.cos(p + 0.4) * 3.0);
      // shoulder mass
      circ(ctx, sx, sy, 14.0, '#07040c');
      circ(ctx, sx, sy, 11.4, side < 0 ? '#84508f' : '#5a3470');
      circ(ctx, sx - 2.4, sy - 2.4, 4.2, '#bd8bc9');
      fillPoly(ctx, [[sx - 9, sy - side * 8], [sx - 4, sy - side * 20], [sx + 5, sy - side * 10]], '#d9bf94', '#160e09', 2.0);
      // arm segments
      line(ctx, sx, sy, ex, ey, '#07040c', 16.0);
      line(ctx, ex, ey, wx, wy, '#07040c', 13.5);
      line(ctx, sx, sy, ex, ey, side < 0 ? '#8d5699' : '#63397a', 10.6);
      line(ctx, ex, ey, wx, wy, side < 0 ? '#744286' : '#4e2c63', 8.6);
      line(ctx, sx - 2, sy - 2, ex - 2, ey - side * 2.5, 'rgba(232,195,242,0.32)', 2.4);
      circ(ctx, ex, ey, 6.6, '#07040c');
      circ(ctx, ex, ey, 4.6, '#b99463');
      // giant scythe claw
      const sway = Math.sin(p + 1.2) * 3.6;
      ctx.beginPath();
      ctx.moveTo(wx - 4, wy - side * 7);
      ctx.quadraticCurveTo(wx + 13, wy - side * 15, wx + 26, wy - side * 3 + sway);
      ctx.quadraticCurveTo(wx + 14, wy - side * 3 + sway * 0.5, wx + 5, wy + side * 7.5);
      ctx.quadraticCurveTo(wx - 1, wy + side * 4, wx - 4, wy - side * 7);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, wx, wy - side * 12, wx + 20, wy + side * 9, [[0, '#f6e7c4'], [0.45, '#d1b284'], [1, '#7d6142']]);
      ctx.fill();
      ctx.strokeStyle = '#150c09';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      curve(ctx, wx + 2, wy - side * 6, wx + 12, wy - side * 7, wx + 19, wy - side * 3 + sway, 'rgba(255,250,230,0.55)', 1.4);
      line(ctx, wx + 2, wy + side * 2.5, wx + 8, wy + side * 6, 'rgba(48,30,18,0.5)', 1.2);
      // lower talon
      ctx.beginPath();
      ctx.moveTo(wx - 2, wy + side * 4);
      ctx.quadraticCurveTo(wx + 8, wy + side * 13, wx + 16, wy + side * 9 + sway);
      ctx.quadraticCurveTo(wx + 8, wy + side * 7.5, wx + 3, wy + side * 2);
      ctx.closePath();
      ctx.fillStyle = '#ad8c61';
      ctx.fill();
      ctx.strokeStyle = '#150c09';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // dorsal rim light
    ctx.beginPath();
    ctx.moveTo(-48, -18);
    ctx.quadraticCurveTo(-10, -30, 30, -20);
    ctx.strokeStyle = 'rgba(255,225,245,0.2)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- Brood Leviathan (10 frames)
  function drawLeviathan(ctx, cell, f, frames) {
    const ph = (f / frames) * TAU;
    const cx = cell / 2;
    const cy = cell / 2;
    ctx.save();
    ctx.translate(cx, cy + Math.sin(ph * 2) * 1.8);
    ctx.rotate(Math.sin(ph) * 0.014);

    // four wings — hind pair first
    for (let pairI = 1; pairI >= 0; pairI--) {
      for (let sideI = 0; sideI < 2; sideI++) {
        const side = sideI === 0 ? -1 : 1;
        const pair = pairI;
        const phase = ph + pair * 0.7 + (side === 1 ? 0.16 : 0);
        const flap = Math.cos(phase);
        const baseLen = pair === 0 ? 74 : 37;
        const span = baseLen * (0.68 + 0.32 * flap);
        const rootX = pair === 0 ? 9 : -21;
        const by = side * (pair === 0 ? 8 : 7);
        const sweep = (pair === 0 ? 9 : 6) * Math.sin(phase);
        const tipX = rootX - (pair === 0 ? 13 : 9) - sweep;
        const tipY = by + side * span;
        const leadX = rootX + (pair === 0 ? 25 : 13);
        const trailX = rootX - (pair === 0 ? 47 : 26);

        ctx.beginPath();
        ctx.moveTo(rootX - 8, by);
        ctx.bezierCurveTo(rootX + 8, by + side * span * 0.15, leadX, by + side * span * 0.52, tipX + 4, tipY - side * 2);
        ctx.quadraticCurveTo(tipX, tipY + side * 0.6, tipX - 7, tipY - side * 3.2);
        ctx.bezierCurveTo(tipX - 20, tipY - side * span * 0.18, trailX + 6, by + side * span * 0.22, rootX - 8, by);
        ctx.closePath();
        const wg = lg(ctx, rootX, by, tipX, tipY, [
          [0, 'rgba(196,123,255,0.62)'],
          [0.42, 'rgba(112,76,202,0.4)'],
          [0.8, 'rgba(62,124,200,0.22)'],
          [1, 'rgba(70,220,242,0.14)'],
        ]);
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(239,206,255,0.74)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // structural ribs
        const rib = 'rgba(24,12,44,0.55)';
        line(ctx, rootX + 2, by, tipX, tipY - side * 1.5, rib, 1.5);
        line(ctx, rootX + 4, by + side * 1.6, leadX - 2, by + side * span * 0.52, rib, 1.25);
        line(ctx, (rootX + tipX) / 2 + 2, by + side * span * 0.48, trailX + 5, by + side * span * 0.3, rib, 1.1);
        line(ctx, rootX + 1, by + side * 1, tipX - 5, tipY - side * span * 0.16, rib, 1.0);
        line(ctx, rootX + 7, by + side * 2, tipX + 2, tipY - side * 6, 'rgba(255,238,255,0.3)', 1.2);
        // membrane edge glints
        line(ctx, leadX - 6, by + side * span * 0.64, tipX + 3, tipY - side * 5, 'rgba(255,230,255,0.28)', 1.0);
      }
    }

    // armored tail
    ctx.beginPath();
    ctx.moveTo(-36, -13);
    ctx.quadraticCurveTo(-56, -10, -78, -4);
    ctx.quadraticCurveTo(-89, -1, -94, 0);
    ctx.quadraticCurveTo(-89, 1, -78, 4);
    ctx.quadraticCurveTo(-56, 10, -36, 13);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -13, 0, 13, [[0, '#70438a'], [0.5, '#4a2a68'], [1, '#241436']]);
    ctx.fill();
    ctx.strokeStyle = '#07040c';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      curve(ctx, -44 - k * 11, -10 + k * 1.8, -40 - k * 11, 0, -44 - k * 11, 10 - k * 1.8, 'rgba(190,150,220,0.3)', 1.3);
    }
    // stinger blades
    fillPoly(ctx, [[-86, -3], [-103, -15], [-92, 0]], '#d6bd92', '#140c0a', 1.8);
    fillPoly(ctx, [[-86, 3], [-103, 15], [-92, 0]], '#b6986b', '#140c0a', 1.8);
    glow(ctx, -97, 0, 9, 'rgba(255,90,180,0.5)', 'rgba(255,90,180,0)');

    // dorsal spines
    for (let k = 0; k < 4; k++) {
      const sx = -32 + k * 17;
      fillPoly(ctx, [[sx - 5, -17], [sx + 2, -31], [sx + 6, -18]], '#c5a87e', '#140c0a', 1.5);
      fillPoly(ctx, [[sx - 5, 17], [sx + 2, 31], [sx + 6, 18]], '#a9895e', '#140c0a', 1.5);
    }

    // body
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.bezierCurveTo(-47, -13, -34, -22, -10, -22);
    ctx.bezierCurveTo(12, -22, 30, -19, 42, -11);
    ctx.quadraticCurveTo(48, -5, 47, 0);
    ctx.quadraticCurveTo(48, 5, 42, 11);
    ctx.bezierCurveTo(30, 19, 12, 22, -10, 22);
    ctx.bezierCurveTo(-34, 22, -47, 13, -48, 0);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -24, 0, 24, [[0, '#7d4d9a'], [0.4, '#543272'], [0.78, '#34204e'], [1, '#1a102b']]);
    ctx.fill();
    ctx.strokeStyle = '#07040c';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // carapace bands
    for (let k = 0; k < 4; k++) {
      const px = -40 + k * 17;
      ctx.beginPath();
      ctx.moveTo(px - 5, -18);
      ctx.quadraticCurveTo(px + 8, -20, px + 12, -8);
      ctx.quadraticCurveTo(px + 14, 0, px + 12, 8);
      ctx.quadraticCurveTo(px + 8, 20, px - 5, 18);
      ctx.quadraticCurveTo(px + 2, 0, px - 5, -18);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, 0, -20, 0, 20, [[0, '#4e7d9e'], [0.35, '#36577a'], [0.75, '#2d2c57'], [1, '#1b1838']]);
      ctx.fill();
      ctx.strokeStyle = '#0a0c1c';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      curve(ctx, px - 1, -15, px + 7, -12, px + 9, -5, 'rgba(178,230,255,0.35)', 1.1);
    }

    // exposed pulsing core
    const corePulse = 0.8 + 0.2 * Math.sin(ph * 2);
    glow(ctx, -8, 0, 34, 'rgba(150,255,100,' + (0.35 * corePulse) + ')', 'rgba(150,255,100,0)');
    circ(ctx, -8, 0, 14.5, '#1a1830', '#07040c', 2.0);
    circ(ctx, -8, 0, 11.6, rg(ctx, -12, -4, 1, -8, 0, 12, [[0, '#f2ffc0'], [0.35, '#c3f86a'], [0.75, '#67bd3f'], [1, '#2d661f']]), '#31451a', 1.2);
    circ(ctx, -11.5, -3.5, 2.8, 'rgba(255,255,235,0.65)');
    curve(ctx, -19, 3, -8, 10, 2, 4, 'rgba(25,52,20,0.5)', 1.1);

    // head
    ctx.save();
    ctx.translate(40, 0);
    ctx.beginPath();
    ctx.moveTo(-8, -13);
    ctx.quadraticCurveTo(8, -16, 20, -9);
    ctx.quadraticCurveTo(26, -3, 25, 0);
    ctx.quadraticCurveTo(26, 3, 20, 9);
    ctx.quadraticCurveTo(8, 16, -8, 13);
    ctx.quadraticCurveTo(0, 0, -8, -13);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -16, 0, 16, [[0, '#9a65b3'], [0.45, '#62398b'], [1, '#2b1a4c']]);
    ctx.fill();
    ctx.strokeStyle = '#07040c';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      // brow horns
      ctx.beginPath();
      ctx.moveTo(-3, s * 10);
      ctx.quadraticCurveTo(-15, s * 16, -17, s * 24);
      ctx.strokeStyle = '#08040c';
      ctx.lineWidth = 6.4;
      ctx.stroke();
      ctx.strokeStyle = '#dcc39a';
      ctx.lineWidth = 3.6;
      ctx.stroke();
      // eye cluster
      const eyes = [[6, s * 6.5], [11, s * 4.2], [9.5, s * 9.5]];
      for (let k = 0; k < eyes.length; k++) {
        glow(ctx, eyes[k][0], eyes[k][1], 4.6, 'rgba(101,230,255,0.75)', 'rgba(101,230,255,0)');
        circ(ctx, eyes[k][0], eyes[k][1], 1.7, '#a8f4ff', '#0b3f55', 0.7);
        circ(ctx, eyes[k][0] + 0.4, eyes[k][1] - 0.3, 0.5, '#ffffff');
      }
      // great mandibles
      const open = 5 + Math.sin(ph * 2) * 2.4;
      ctx.beginPath();
      ctx.moveTo(20, s * 7);
      ctx.quadraticCurveTo(33, s * (9 + open * 0.4), 43, s * (13 + open));
      ctx.strokeStyle = '#07040c';
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.strokeStyle = '#e2c79c';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = '#fff0cc';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
    glow(ctx, 28, 0, 11, 'rgba(255,110,180,' + (0.42 + 0.18 * Math.sin(ph * 2)) + ')', 'rgba(255,110,180,0)');
    ctx.restore();

    ctx.restore();
  }

  // ---------------------------------------------------------------- make every enemy sheet
  // Rift predators. Local +X points along the lane. Mirror the limb rigs
  // across the spine, with opposite footfalls but synchronized wingbeats.
  function predator(shape, runner, hide, edge, flare) {
    return function (ctx, cell, f, frames) {
      const phase = TAU * f / frames;
      const beat = Math.sin(phase);
      const bat = shape === 'bat', ray = shape === 'ray';
      const hook = shape === 'hook', air = bat || ray;
      const ink = '#090814', bone = '#ffe6b9', horn = '#ad836d';
      const p = (points, fill, w = 0) => fillPoly(ctx, points, fill, w ? ink : null, w);
      const stroke = (a,b,c,d,color,w) => line(ctx,a,b,c,d,color,w);
      const both = draw => {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(1,side);
          draw(side);
          ctx.restore();
        }
      };
      // Tapered armor with a lit ridge and an undercut along the trailing edge.
      function plate(x,y,len,width,skew,light) {
        const tip = x-len, back = y+skew;
        p([[x,y],[x-len*.32,y-width],[tip,back],[x-len*.44,y+width]],hide,1.4);
        p([[x,y],[x-len*.32,y-width],[tip,back],[x-len*.4,y]],light);
        p([[x,y],[x-len*.4,y],[tip,back],[x-len*.44,y+width]],'rgba(11,6,25,.32)');
      }
      ctx.save();
      ctx.translate(cell/2,cell/2);
      ctx.lineJoin = 'round';
      ctx.rotate(beat * (air ? .022 : .05));
      if (hook && !runner) ctx.scale(1.08,1.22);
      if (runner) ctx.scale(1.06,.86);
      // Flexible caudal vertebrae.
      for (let i=5; i>=0; i--) {
        const y = Math.sin(phase-i*.55)*i*(ray ? 1.45 : .85);
        const x = -7-i*(ray ? 5 : 3.6);
        plate(x,y,i===5 ? 10 : 7,5-i*.68,0,i===5 ? bone : edge);
        stroke(x-3,y,x-1,y,flare,1.4);
      }
      both(side => {
        if (air) {
          ctx.save();
          ctx.scale(1,(bat ? .74 : .85) + beat*(bat ? .25 : .14));
          const sweep = Math.cos(phase)*4;
          const tip = (bat ? 0 : -19)+sweep;
          const elbow = bat ? 15 : 9;
          const fan = lg(ctx,0,5,0,42,[[0,ink],[.45,hide],[.86,edge],[1,ink]]);
          if (bat) {
            ctx.beginPath();
            ctx.moveTo(9,4);
            ctx.lineTo(elbow,22);
            ctx.lineTo(tip,43);
            ctx.quadraticCurveTo(-3,32,-17+sweep,36);
            ctx.quadraticCurveTo(-13,24,-25+sweep,24);
            ctx.quadraticCurveTo(-13,16,-22,12);
            ctx.lineTo(-6,4);
            ctx.closePath();
            ctx.fillStyle=fan; ctx.fill(); ctx.strokeStyle=ink; ctx.lineWidth=1.6; ctx.stroke();
            for (const [x,y] of [[tip,43],[-17+sweep,36],[-25+sweep,24],[-22,12]]) {
              stroke(13,21,x,y,ink,2.3);
              stroke(12,21,x,y,edge,.85);
            }
            p([[10,18],[21,14],[14,24]],bone,1);
          } else {
            p([[14,3],[9,19],[tip,44],[-13+sweep,26],[-28,31],[-15,15],[-32,16],[-9,3]],fan,1.6);
            for (let i=0;i<3;i++) {
              plate(8-i*5,16-i*4,26,4,22-i*5,edge);
              p([[4-i*5,18-i*4],[-11-i*5,30-i*9],[-i*5,18-i*4]],flare);
            }
          }
          p([[4,5],[13,4],[elbow+2,22],[tip,43],[elbow-5,21]],hide,1.3);
          p([[13,5],[elbow+2,22],[tip,43],[elbow-1,21]],bone);
          stroke(10,8,elbow-2,20,flare,2);
          ctx.restore();
        } else {
          for (const front of [false,true]) {
            const t=phase+(side>0 ? Math.PI : 0)+(front ? 0 : Math.PI*.85);
            const swing=Math.sin(t)*(runner ? 10 : 6);
            const lift=Math.max(0,Math.cos(t));
            const hip=front ? 8 : -10;
            const knee=hip+(front ? -7 : 5)+swing*.45;
            const foot=hip+(front ? 6 : -8)+swing;
            const h=19-5*lift;
            stroke(hip,4,knee,14,ink,9);
            stroke(knee,14,foot,h,ink,8);
            stroke(knee,14,foot,h,hide,6);
            stroke(knee,13,foot,h-1,edge,1.6);
            plate(knee+5,13,12,4,4,edge);
            for (const offset of [-2,1]) {
              p([[foot-2,h+offset],[foot+6,h+offset+1],[foot,h+offset+3]],bone,1);
            }
            if (hook && front) {
              ctx.save(); ctx.translate(foot,h); ctx.rotate(.22*Math.sin(t));
              p([[-5,2],[0,8],[10,8],[17,-6],[7,1],[2,-3]],horn,1.5);
              p([[0,8],[10,8],[17,-6],[8,5]],bone);
              ctx.restore();
            }
          }
        }
      });
      ell(ctx,0,0,19,9,ink);
      both(side => {
        for (let i=0;i<4;i++) {
          const x = 8-i*5;
          const span = (hook ? 18 : ray ? 14 : 12)-i*1.7;
          p([[x,3],[x-8,span-1],[x-2,7]],flare);
          plate(x+3,5,13,4,span-4,side<0 ? edge : hide);
          stroke(x,4,x-7,span-2,edge,1);
        }
      });
      for (let i=3;i>=0;i--) {
        const x=10-i*5;
        plate(x,0,12,7-i*.7,0,edge);
        p([[x-1,0],[x-6,-2],[x-9,0],[x-6,2]],ink);
        stroke(x-6,0,x-3,0,flare,runner ? 2.6 : 1.5);
      }
      // Split jaw and backward horns frame a narrow skull.
      if (!air) {
        // Exposed teeth on the hounds, split tusks on the armored strain.
        both(() => {
          if (hook) {
            p([[14,4],[20,12],[32,6],[24,7],[22,3]],horn,1.3);
            p([[20,12],[32,6],[23,9]],bone);
            plate(18,7,19,5,10,edge);
          } else {
            p([[11,5],[18,10],[28,6+beat*1.3],[32,2],[21,3]],ink,1);
            for (let i=0;i<3;i++) {
              const x=19+i*4;
              p([[x,5],[x+3,5],[x+2,10-i]],bone);
            }
            p([[13,7],[1,14],[6,5],[11,2]],hide,1);
            p([[10,7],[1,14],[7,6]],edge);
          }
        });
        p([[8,-5],[15,-7],[22,-4],[29,-3],[29,3],[22,4],[15,7],[8,5]],hide,1);
        both(() => {
          glow(ctx,17,5,8,flare,'rgba(0,0,0,0)');
          p([[10,6],[19,2],[23,3],[17,6]],ink);
          stroke(15,5,20,3,flare,2);
          stroke(17,4,19,3,'#fffada',1);
          p([[7,2],[10,6],[21,1]],runner ? flare : bone);
        });
        plate(23,0,16,3,0,runner ? flare : edge);
        if (hook) {
          p([[22,-4],[35,0],[22,4],[18,0]],bone,1);
          p([[22,-2],[32,0],[22,0]],horn);
        } else {
          p([[22,-2],[29,-3],[32,0],[29,3],[22,2]],edge,1);
          p([[28,-2],[32,0],[28,2]],ink);
        }
        ctx.restore();
        return;
      }
      const nose = ray ? 33 : 27;
      const gape = 6+beat*1.3;
      p([[9,-7],[nose,-3],[nose,3],[9,7]],ink,1);
      both(() => {
        p([[10,5],[19,5],[nose+4,gape-1],[nose-4,1],[nose-3,4]],bone,1);
        p([[17,6],[bat ? -1 : 2,bat ? 19 : 12],[9,3]],horn,1.2);
        p([[17,6],[bat ? -1 : 2,bat ? 19 : 12],[11,6]],bone);
        p([[8,1],[12,8],[22,6],[nose,1]],hide,1);
        glow(ctx,19,4,7,flare,'rgba(0,0,0,0)');
        p([[13,6],[17,2],[23,2],[19,5]],flare);
        stroke(17,4,20,3,'#fffddc',1.3);
      });
      p([[6,0],[11,-6],[21,-2],[nose,0],[21,2],[11,6]],runner ? flare : horn,1);
      p([[6,0],[11,-6],[21,-2],[nose,0],[14,-1]],bone);
      p([[9,0],[13,-2],[19,0],[13,2]],ink);
      ctx.restore();
    };
  }

  const predators = {
    dreadwing: predator('bat', false, '#72203b', '#e74a54', '#ff932e'),
    wraith: predator('ray', false, '#20465e', '#4d9bac', '#5affea'),
    mauler: predator('hound', false, '#633048', '#be5563', '#ff392a'),
    reaver: predator('hook', false, '#433358', '#9972ac', '#c1ff39'),
    hellhound: predator('hound', true, '#87312a', '#f5793a', '#ffdc43'),
    razor: predator('hook', true, '#3d365f', '#9164db', '#ff437a'),
  };




  const CREATURES = [
    { name: "dreadwing", cell: 96, frames: 10, draw: predators.dreadwing },
    { name: "wraith", cell: 96, frames: 10, draw: predators.wraith },
    { name: "mauler", cell: 76, frames: 10, draw: predators.mauler },
    { name: "reaver", cell: 88, frames: 10, draw: predators.reaver },
    { name: "hellhound", cell: 80, frames: 10, draw: predators.hellhound },
    { name: "razor", cell: 96, frames: 10, draw: predators.razor },
    { name: 'crawler', cell: 64, frames: 10, draw: drawCrawler },
    { name: 'brute', cell: 92, frames: 10, draw: drawBrute },
    { name: 'vesper', cell: 76, frames: 10, draw: drawVesper },
    { name: 'behemoth', cell: 188, frames: 10, draw: drawBehemoth },
    { name: 'leviathan', cell: 208, frames: 10, draw: drawLeviathan },
  ];

  const Art = {
    sheets: {},
    towers: {},
    background: null,
    core: null,
    portal: null,
    portrait: null,
    ready: false,
    util: {
      mk: mk,
      rr: rr,
      rrectPath: rrectPath,
      polyPath: polyPath,
      fillPoly: fillPoly,
      ell: ell,
      circ: circ,
      line: line,
      curve: curve,
      lg: lg,
      rg: rg,
      glow: glow,
      hash: hash,
      vnoise: vnoise,
      fbm: fbm,
      clamp: clamp,
      smooth01: smooth01,
      TAU: TAU,
      SS: SS,
    },
  };

  Art.generateCore = function () {
    for (let i = 0; i < CREATURES.length; i++) {
      const c = CREATURES[i];
      this.sheets[c.name] = makeSheet(c.cell, c.frames, c.draw);
    }
  };

  // ---------------------------------------------------------------- Creative PNG sheets
  // The six rift predators ship as hand-painted 10-frame PNG strips in
  // Creative/. They replace the procedural look-alikes when present (and load
  // asynchronously before the first frame). If a file is unavailable the
  // procedural sheet remains, so the game still works without the folder.
  const CREATIVE_FILES = ['dreadwing', 'wraith', 'mauler', 'reaver', 'hellhound', 'razor'];

  function loadSheetImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Could not load ' + src)); };
      img.src = src;
    });
  }

  Art.loadCreativeSheets = async function () {
    let loaded = 0;
    for (let i = 0; i < CREATIVE_FILES.length; i++) {
      const name = CREATIVE_FILES[i];
      try {
        const img = await loadSheetImage('Creative/' + name + '.png');
        const cell = img.height / 2;
        const frames = Math.round(img.width / img.height);
        if (frames < 1) continue;
        const sheet = { canvas: img, cell: cell, frames: frames };
        sheet.frozen = tintCanvas(img, 'rgba(86,166,255,0.48)', 'rgba(200,240,255,0.12)');
        sheet.white = tintCanvas(img, 'rgba(255,255,255,0.82)');
        this.sheets[name] = sheet;
        loaded++;
      } catch (err) {
        // Keep the procedural fallback sheet; the game remains fully playable.
        if (window.console && console.warn) console.warn('STARFALL: ' + err.message + ' — using procedural fallback.');
      }
    }
    this.creativeLoaded = loaded;
    return loaded;
  };

  Art.generateBossSheets = function () {
    const defs = window.SF_CONFIG.ENEMIES;
    const ids = Object.keys(defs);
    for (let i = 0; i < ids.length; i++) {
      const def = defs[ids[i]];
      if (!def.sheetBase || this.sheets[def.id]) continue;
      const base = this.sheets[def.sheetBase];
      if (!base) continue;
      const targetCell = def.cell;
      const srcFrame = base.cell * 2;
      const dstFrame = targetCell * 2;
      const frames = base.frames;
      const cv = document.createElement('canvas');
      cv.width = dstFrame * frames;
      cv.height = dstFrame;
      const cx = cv.getContext('2d');
      cx.imageSmoothingEnabled = false;
      for (let f = 0; f < frames; f++) {
        cx.drawImage(base.canvas, f * srcFrame, 0, srcFrame, srcFrame, f * dstFrame, 0, dstFrame, dstFrame);
      }
      const frozen = tintCanvas(cv, 'rgba(86,166,255,0.48)', 'rgba(200,240,255,0.12)');
      const white = tintCanvas(cv, 'rgba(255,255,255,0.82)');
      this.sheets[def.id] = { canvas: cv, frozen: frozen, white: white, cell: targetCell, frames: frames };
    }
  };

  // Expose factories for world.js
  Art._makeStill = makeStill;
  Art._makeSheet = makeSheet;
  Art._tintCanvas = tintCanvas;
  Art._creatureDrawers = {
    ...predators,
    crawler: drawCrawler,
    brute: drawBrute,
    vesper: drawVesper,
    behemoth: drawBehemoth,
    leviathan: drawLeviathan,
  };

  window.Art = Art;
})();
