/* STARFALL // OUTPOST KESTREL — procedural turret & advisor art
 * Loaded after art.js. Paints every turret mark (I-III) with its own hardware:
 * Vulcan gains 2 -> 4 -> 6 barrels, Hammer 2 -> 4 -> 6 tubes, Prism gains
 * emitter rails, Cryo gains coolant tanks.
 */
(function () {
  'use strict';
  const Art = window.Art;
  const U = Art.util;
  const rr = U.rr, rrectPath = U.rrectPath, fillPoly = U.fillPoly, ell = U.ell, circ = U.circ;
  const line = U.line, curve = U.curve, lg = U.lg, rg = U.rg, glow = U.glow, TAU = U.TAU;

  const TOWER_CELL = 128;
  const TOWER_MUZZLE = {
    vulcan: [52, 53, 56],
    hammer: [49, 51, 54],
    prism: [53, 54, 57],
    cryo: [42, 46, 50],
  };

  function hexA(hex, alpha) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function lit(ctx, x, y, color, r) {
    glow(ctx, x, y, r * 2.6, hexA(color, 0.55), hexA(color, 0));
    circ(ctx, x, y, r * 0.62, '#f5fdff', color, 0.8);
  }

  // ---------------------------------------------------------------- small prop painters
  function drawCrate(ctx, x, y, w, h, bodyA, bodyB, trim) {
    ell(ctx, x + w / 2 + 2, y + h + 1, w * 0.55, 4, 'rgba(0,0,0,0.38)');
    rr(ctx, x, y, w, h, 2.4, '#04080b');
    rr(ctx, x + 1, y + 1, w - 2, h - 2, 1.8, lg(ctx, 0, y, 0, y + h, [[0, bodyA], [0.55, bodyB], [1, '#0a1117']]), '#17222a', 0.9);
    line(ctx, x + 3, y + 3.2, x + w - 3, y + 3.2, 'rgba(255,255,255,0.2)', 0.8);
    line(ctx, x + 3, y + h - 3.4, x + w - 3, y + h - 3.4, 'rgba(0,0,0,0.4)', 1.0);
    rr(ctx, x + w * 0.25, y + h * 0.38, w * 0.5, h * 0.26, 1.0, trim, 'rgba(0,0,0,0.35)', 0.6);
    const dots = [[x + 3, y + 3], [x + w - 3, y + 3], [x + 3, y + h - 3], [x + w - 3, y + h - 3]];
    for (let i = 0; i < dots.length; i++) circ(ctx, dots[i][0], dots[i][1], 0.8, '#aab9c3', '#0b1116', 0.4);
  }

  function drawCoolantTank(ctx, x, y, r) {
    ell(ctx, x + 2, y + 3, r + 1, r, 'rgba(0,0,0,0.4)');
    circ(ctx, x, y + 1.5, r + 1, '#04080c');
    circ(ctx, x, y, r, '#050a0f', '#03060a', 1.4);
    circ(ctx, x, y - 0.6, r - 1.5, rg(ctx, x - r * 0.32, y - r * 0.4, 0.5, x, y - 0.6, r, [[0, '#f4fdff'], [0.32, '#aadcf7'], [0.68, '#4a82ad'], [1, '#18354f']]), '#0b1c2c', 1.0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y - 0.6, r - 2.1, 0, TAU);
    ctx.clip();
    line(ctx, x - r, y - 2.2, x + r, y - 2.2, 'rgba(18,45,70,0.58)', 1.3);
    line(ctx, x - r, y + 2.6, x + r, y + 2.6, 'rgba(18,45,70,0.5)', 1.1);
    ctx.restore();
    circ(ctx, x - r * 0.34, y - r * 0.36, r * 0.2, 'rgba(255,255,255,0.6)');
    curve(ctx, x - r * 0.4, y + r * 0.35, x, y + r * 0.7, x + r * 0.45, y + r * 0.25, 'rgba(180,235,255,0.3)', 1.0);
  }

  function drawBulletBelt(ctx, x0, y0, cx, cy, x1, y1, warm) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.strokeStyle = '#0b0805';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = warm ? '#d59a45' : '#b9894a';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
      circ(ctx, px, py, 1.2, '#ffe2a0', '#5d3e16', 0.45);
    }
  }

  function drawAmmoBelt(ctx, x0, y0, x1, y1, warm) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 - 3, y0 + 7, (x0 + x1) / 2 - 4, y1 + 4, x1, y1);
    ctx.strokeStyle = '#090705';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = warm ? '#d79c47' : '#b08142';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      const px = x0 + (x1 - x0) * t - 2 + 2 * Math.sin(t * Math.PI);
      const py = y0 + (y1 - y0) * t + 3.2 * Math.sin(t * Math.PI);
      circ(ctx, px, py, 1.05, '#ffe2a0', '#5d3e16', 0.4);
    }
  }

  // ---------------------------------------------------------------- base pads
  function drawBaseExtras(ctx, type, mark) {
    if (type === 'vulcan') {
      drawBulletBelt(ctx, 38, 90, 52, 98, 63, 73, mark > 0);
      drawCrate(ctx, 19, 84, 23, 18, '#637a51', '#354430', '#e1a03b');
      drawBulletBelt(ctx, 86, 91, 78, 97, 66, 74, false);
      if (mark >= 1) drawCrate(ctx, 86, 86, 22, 16, '#637a51', '#354430', '#e1a03b');
      if (mark >= 2) {
        circ(ctx, 101, 49, 9.5, '#04080b');
        circ(ctx, 101, 49, 8.2, rg(ctx, 97, 44, 1, 101, 49, 9, [[0, '#d7b46d'], [0.45, '#8d6b39'], [0.8, '#49331d'], [1, '#1a120b']]), '#271a0e', 1.2);
        circ(ctx, 101, 49, 3.2, '#14100b', '#c39a55', 0.9);
        ctx.beginPath();
        ctx.arc(101, 49, 5.8, 0.4, 2.7);
        ctx.strokeStyle = 'rgba(255,230,180,0.35)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      if (mark >= 1) {
        for (let i = 0; i < 4; i++) rr(ctx, 49 + i * 4.6, 93 - (i % 2) * 2.2, 4.4, 2.0, 0.8, '#d4a650', '#3e2a10', 0.5);
      }
    } else if (type === 'hammer') {
      drawCrate(ctx, 19, 85, 24, 18, '#74502f', '#41291a', '#ff8a3c');
      for (let i = 0; i < 2; i++) {
        rr(ctx, 23 + i * 7.4, 95, 4.6, 8, 1.4, '#b8552d', '#2c120a', 0.7);
        fillPoly(ctx, [[22.6 + i * 7.4, 95], [25.3 + i * 7.4, 90.6], [28 + i * 7.4, 95]], '#f0d6ad', '#2c120a', 0.6);
        rr(ctx, 23.4 + i * 7.4, 88.7, 3.8, 2.2, 0.6, '#ffb347');
      }
      if (mark >= 1) drawCrate(ctx, 85, 85, 23, 17, '#74502f', '#41291a', '#ff8a3c');
      if (mark >= 2) {
        rr(ctx, 24, 43, 23, 16, 2.0, '#04080b');
        rr(ctx, 25, 44, 21, 14, 1.6, lg(ctx, 0, 44, 0, 58, [[0, '#5c6d7a'], [0.6, '#2a3742'], [1, '#101920']]), '#0a1015', 1.0);
        for (let i = 0; i < 3; i++) {
          rr(ctx, 28 + i * 6, 46, 4.2, 10, 1.6, lg(ctx, 0, 46, 0, 56, [[0, '#ffcf9a'], [0.4, '#d06a3a'], [1, '#622915']]), '#200c06', 0.8);
          ell(ctx, 30.1 + i * 6, 47.2, 1.25, 1.7, '#ffd27a', '#4c1b07', 0.4);
        }
      }
    } else if (type === 'prism') {
      let posts;
      if (mark === 0) posts = [[35, 46], [93, 46]];
      else if (mark === 1) posts = [[35, 46], [93, 46], [24, 67]];
      else posts = [[35, 46], [93, 46], [24, 67], [104, 67]];
      for (let i = 0; i < posts.length; i++) {
        const p = posts[i];
        curve(ctx, p[0], p[1], (p[0] + 64) / 2 + (p[1] < 60 ? 0 : -2), (p[1] + 68) / 2 + 10, 64 + (p[0] < 64 ? -14 : 14), 68, '#061016', 3.2);
        curve(ctx, p[0], p[1], (p[0] + 64) / 2 + (p[1] < 60 ? 0 : -2), (p[1] + 68) / 2 + 10, 64 + (p[0] < 64 ? -14 : 14), 68, 'rgba(101,230,255,0.65)', 1.0);
      }
      for (let i = 0; i < posts.length; i++) {
        const p = posts[i];
        const r = 3.5 + mark * 0.3;
        ell(ctx, p[0] + 1.5, p[1] + 3, 6, 5, 'rgba(0,0,0,0.4)');
        rr(ctx, p[0] - 4.6, p[1] - 8.5, 9.2, 14.5, 3.2, '#04090d');
        rr(ctx, p[0] - 3.6, p[1] - 7.6, 7.2, 12.6, 2.6, lg(ctx, 0, p[1] - 8, 0, p[1] + 6, [[0, '#a9c7d3'], [0.35, '#557585'], [0.75, '#253c4a'], [1, '#0e1b24']]), '#071117', 0.9);
        glow(ctx, p[0], p[1] - 2.6, r * 2.4, 'rgba(101,230,255,0.55)', 'rgba(101,230,255,0)');
        rr(ctx, p[0] - 1.8, p[1] - 5.8, 3.6, 6.4, 1.5, '#b8f6ff', '#0e4f65', 0.7);
        circ(ctx, p[0], p[1] - 8.0, 2.5, '#dfeef3', '#0d1b22', 0.8);
        circ(ctx, p[0] - 0.7, p[1] - 8.6, 0.8, '#ffffff');
      }
    } else if (type === 'cryo') {
      drawCoolantTank(ctx, 28, 90, 9.2 + mark * 0.4);
      drawCoolantTank(ctx, 100, 90, 9.2 + mark * 0.4);
      if (mark >= 2) drawCoolantTank(ctx, 98, 45, 7.2);
      if (mark >= 1) drawCoolantTank(ctx, 30, 45, 6.6);
      ell(ctx, 28, 98, 17, 5, 'rgba(170,224,255,0.3)');
      ell(ctx, 100, 98, 17, 5, 'rgba(170,224,255,0.3)');
      for (let i = 0; i < 4; i++) {
        const a = i * 1.4 + mark;
        line(ctx, 64 + Math.cos(a) * 33, 68 + Math.sin(a) * 33, 64 + Math.cos(a) * 37, 68 + Math.sin(a) * 37, 'rgba(195,235,255,0.45)', 1.0);
      }
    }
  }

  function drawTowerBase(ctx, cell, type, mark, accent) {
    const cx = 64;
    const cy = 68;
    ell(ctx, 67, 82, 43, 39, 'rgba(0,0,0,0.52)');
    circ(ctx, cx, cy + 9, 38.5, '#05090d', '#030609', 2.2);
    ctx.beginPath();
    ctx.arc(cx, cy + 9, 36.2, 0.2, Math.PI - 0.2);
    ctx.strokeStyle = 'rgba(142,180,202,0.18)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + i * 0.405;
      circ(ctx, cx + Math.cos(a) * 34.2, cy + 9 + Math.sin(a) * 34.2, 1.5, '#0b1117', '#2d3d48', 0.5);
    }
    circ(ctx, cx, cy, 38, rg(ctx, cx - 11, cy - 13, 3, cx, cy, 40, [[0, '#637784'], [0.32, '#3d4e5a'], [0.7, '#222f39'], [1, '#0e161d']]), '#04080b', 2.6);
    ctx.beginPath();
    ctx.arc(cx, cy, 33.8, Math.PI * 0.78, Math.PI * 1.84);
    ctx.strokeStyle = 'rgba(196,225,240,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.8;
    ctx.setLineDash([4.6, 4.2]);
    ctx.beginPath();
    ctx.arc(cx, cy, 33.2, -2.62, -0.62);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.31;
      line(ctx, cx + Math.cos(a) * 23.5, cy + Math.sin(a) * 23.5, cx + Math.cos(a) * 32.2, cy + Math.sin(a) * 32.2, 'rgba(0,0,0,0.38)', 1.0);
      line(ctx, cx + Math.cos(a) * 23.5 + 0.9, cy + Math.sin(a) * 23.5 + 0.9, cx + Math.cos(a) * 32.2 + 0.9, cy + Math.sin(a) * 32.2 + 0.9, 'rgba(170,205,225,0.1)', 0.8);
    }
    circ(ctx, cx, cy, 23, rg(ctx, cx - 5, cy - 7, 1, cx, cy, 24, [[0, '#3e515e'], [0.6, '#23323d'], [1, '#101920']]), '#05090c', 1.6);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.31;
      circ(ctx, cx + Math.cos(a) * 35.3, cy + Math.sin(a) * 35.3, 1.65, '#0b1218', '#5e7482', 0.55);
      circ(ctx, cx + Math.cos(a) * 35.3 - 0.45, cy + Math.sin(a) * 35.3 - 0.45, 0.6, 'rgba(225,240,250,0.5)');
    }
    drawBaseExtras(ctx, type, mark);
    circ(ctx, cx, cy, 18, '#05090d', '#030609', 1.8);
    circ(ctx, cx, cy, 15.2, rg(ctx, cx - 4, cy - 5, 1, cx, cy, 16, [[0, '#536a79'], [0.45, '#2a3c48'], [1, '#0c151c']]), '#04080c', 1.0);
    circ(ctx, cx, cy, 11, '#091016', '#1a2a35', 0.9);
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 13.2, a - 0.3, a + 0.3);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      lit(ctx, cx + Math.cos(a) * 13.2, cy + Math.sin(a) * 13.2, accent, 2.8);
    }
  }

  function turretMount(ctx, accent) {
    ell(ctx, 66, 71, 27, 22, 'rgba(0,0,0,0.32)');
    circ(ctx, 64, 64, 16, '#05090d', '#030609', 1.7);
    circ(ctx, 64, 64, 13.4, rg(ctx, 58, 57, 1, 64, 64, 15, [[0, '#5a7080'], [0.45, '#2c3e4b'], [1, '#0d161d']]), '#04080c', 1.0);
    circ(ctx, 64, 64, 9.2, '#081016', '#1e2e3a', 0.9);
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(64, 64, 11.6, a - 0.32, a + 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBarrel(ctx, x0, x1, y, th) {
    rr(ctx, x0, y - th / 2 - 0.9, x1 - x0 + 2, th + 1.8, th / 2 + 0.6, '#04080b');
    rr(ctx, x0, y - th / 2, x1 - x0, th, th * 0.4, lg(ctx, 0, y - th / 2, 0, y + th / 2, [[0, '#b4c7d3'], [0.28, '#eef7fb'], [0.52, '#7c95a5'], [0.82, '#2e4250'], [1, '#101a22']]), '#0a1218', 0.8);
    for (let gx = x0 + 7; gx < x1 - 8; gx += 7.5) line(ctx, gx, y - th * 0.3, gx, y + th * 0.3, 'rgba(6,11,15,0.34)', 0.8);
    rr(ctx, x1 - 5, y - th / 2 - 1.2, 7.4, th + 2.4, 1.7, '#04080b');
    rr(ctx, x1 - 4.2, y - th / 2 - 0.4, 5.8, th + 0.8, 1.3, lg(ctx, 0, y - th / 2, 0, y + th / 2, [[0, '#879eac'], [0.4, '#42596a'], [1, '#0d171e']]), '#03070a', 0.7);
    ell(ctx, x1 - 1.7, y, 1.3, th * 0.29, '#020507');
    line(ctx, x0 + 2, y - th * 0.24, x1 - 6, y - th * 0.24, 'rgba(255,255,255,0.32)', 0.65);
    rr(ctx, x1 - 14, y - th / 2 - 2.0, 2.4, 1.8, 0.6, '#7c94a3', '#04080b', 0.5);
  }

  function drawShroud(ctx, x, y, w, h, slots, warmth) {
    rr(ctx, x, y, w, h, 2.5, lg(ctx, 0, y, 0, y + h, [[0, '#6c8291'], [0.25, '#3b4f5f'], [0.7, '#1a2833'], [1, '#0a1219']]), '#04080b', 1.4);
    line(ctx, x + 2, y + 1.7, x + w - 2, y + 1.7, 'rgba(230,245,255,0.3)', 0.9);
    for (let i = 0; i < slots; i++) {
      const sx = x + 3.2 + i * ((w - 6.4) / Math.max(1, slots - 1));
      rr(ctx, sx - 1.1, y + h * 0.3, 2.2, h * 0.4, 1.0, warmth ? 'rgba(255,146,60,0.55)' : 'rgba(2,5,8,0.82)');
    }
  }

  function drawArmorHousing(ctx, x, y, w, h, accent, heavy) {
    rr(ctx, x - 1.2, y - 1.2, w + 2.4, h + 2.4, 4.0, '#04080b');
    rr(ctx, x, y, w, h, 3.2, lg(ctx, 0, y, 0, y + h, heavy
      ? [[0, '#93aab9'], [0.26, '#5d7686'], [0.58, '#334c5d'], [0.86, '#162631'], [1, '#0b151c']]
      : [[0, '#8199a8'], [0.28, '#587181'], [0.6, '#2f4656'], [1, '#12202a']]), '#05090d', 1.4);
    rr(ctx, x + 2.2, y + 1.5, w - 4.4, 2.0, 1.0, 'rgba(235,247,255,0.28)');
    rr(ctx, x + 3.4, y + 4.6, w - 6.8, h - 9.2, 2.0, 'rgba(5,11,16,0.3)', 'rgba(4,8,12,0.6)', 0.8);
    rr(ctx, x + 3.4, y + 4.6, w - 6.8, 2.2, 1.0, hexA(accent, 0.8));
    line(ctx, x + w * 0.55, y + 7.5, x + w * 0.55, y + h - 5.2, 'rgba(0,0,0,0.4)', 0.9);
    line(ctx, x + w * 0.34, y + 9.2, x + w * 0.34, y + h - 7, 'rgba(0,0,0,0.3)', 0.8);
    for (let i = 0; i < 3; i++) rr(ctx, x + 5.2, y + h * 0.42 + i * (h * 0.14), w * 0.24, 1.8, 0.9, 'rgba(2,5,8,0.72)');
    const rv = [[x + 3.2, y + 3.0], [x + w - 3.2, y + 3.0], [x + 3.2, y + h - 3.0], [x + w - 3.2, y + h - 3.0]];
    for (let i = 0; i < rv.length; i++) circ(ctx, rv[i][0], rv[i][1], 1.0, '#c2d5e0', '#0d171e', 0.5);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.64, y + h * 0.62);
    ctx.lineTo(x + w * 0.74, y + h * 0.5);
    ctx.lineTo(x + w * 0.64, y + h * 0.38);
    ctx.strokeStyle = hexA(accent, 0.85);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // ---------------------------------------------------------------- Vulcan turret (2 / 4 / 6 barrels)
  function drawVulcanTurret(ctx, cell, mark) {
    const accent = '#ffb347';
    turretMount(ctx, accent);
    ctx.save();
    ctx.translate(64, 64);
    const hh = mark === 0 ? 22 : (mark === 1 ? 28 : 33);
    const hx = mark === 0 ? -17 : (mark === 1 ? -18 : -19);
    const hw = mark === 0 ? 27 : (mark === 1 ? 28 : 31);

    if (mark === 0) {
      rr(ctx, -29, -8.5, 13.5, 17, 2.2, '#04080b');
      rr(ctx, -28, -7.5, 11.5, 15, 1.8, lg(ctx, 0, -8, 0, 8, [[0, '#788c6a'], [0.5, '#465b3b'], [1, '#1d2a1b']]), '#0b1210', 1.0);
      rr(ctx, -26.2, -5.4, 6.2, 2.6, 1.0, '#e1a03b');
      drawAmmoBelt(ctx, -16.5, 5.4, -4, 3.0, false);
    } else if (mark === 1) {
      rr(ctx, -31, -10, 15, 20, 2.6, '#04080b');
      rr(ctx, -30, -9, 13, 18, 2.2, lg(ctx, 0, -10, 0, 10, [[0, '#7b9070'], [0.5, '#475c3c'], [1, '#1c291a']]), '#0b1210', 1.0);
      rr(ctx, -27.5, -6.5, 7.4, 3.0, 1.1, '#e1a03b');
      drawAmmoBelt(ctx, -17, 5.0, -3, 3.6, false);
      drawAmmoBelt(ctx, -17, -5.0, -3, -3.6, false);
    } else {
      circ(ctx, -22, 0, 12.4, '#04080b');
      circ(ctx, -22, 0, 10.8, rg(ctx, -26, -5, 1, -22, 0, 11, [[0, '#8da07b'], [0.35, '#52663f'], [0.72, '#2c3b26'], [1, '#121b11']]), '#0a1110', 1.2);
      ctx.beginPath();
      ctx.arc(-22, 0, 7.8, 0.4, 2.5);
      ctx.strokeStyle = 'rgba(230,245,200,0.32)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-22, 0, 7.8, 3.5, 5.7);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      circ(ctx, -22, 0, 3.3, '#0d1310', '#d2a84f', 1.0);
      rr(ctx, -13.4, -4.4, 6, 8.8, 1.5, '#caa04b', '#2e200d', 0.8);
      drawAmmoBelt(ctx, -13.8, -4.8, -1, -7.4, false);
      drawAmmoBelt(ctx, -13.8, 4.8, -1, 7.4, false);
    }

    drawArmorHousing(ctx, hx, -hh / 2, hw, hh, accent, mark === 2);
    if (mark === 2) {
      for (let i = 0; i < 3; i++) rr(ctx, 2.5, -hh / 2 + 5.4 + i * 7.2, 5.4, 3.4, 1.2, 'rgba(255,120,40,0.6)', '#3a1607', 0.6);
      lit(ctx, 7.4, -hh / 2 + 3.6, '#ffd27a', 2.2);
    } else {
      for (let i = 0; i < 2; i++) rr(ctx, 3.0, -hh / 2 + 6.0 + i * 5.0, 5.0, 2.2, 1.0, 'rgba(2,5,8,0.7)');
    }

    if (mark === 0) {
      drawBarrel(ctx, 5, 46, -5.0, 4.8);
      drawBarrel(ctx, 5, 46, 5.0, 4.8);
      drawShroud(ctx, 8, -11.2, 15, 22.4, 5, false);
      rr(ctx, 4, -3.2, 6, 6.4, 1.6, '#2a3c48', '#04080b', 0.7);
    } else if (mark === 1) {
      const ys = [-10.3, -3.6, 3.6, 10.3];
      for (let i = 0; i < ys.length; i++) drawBarrel(ctx, 8, 47, ys[i], 4.0);
      drawShroud(ctx, 10, -13.2, 16, 11.0, 4, false);
      drawShroud(ctx, 10, 2.2, 16, 11.0, 4, false);
      rr(ctx, 6, -2.1, 8.0, 4.2, 1.4, '#314652', '#04080b', 0.6);
    } else {
      const ys = [-12.0, -7.2, -2.4, 2.4, 7.2, 12.0];
      for (let i = 0; i < ys.length; i++) drawBarrel(ctx, 6, 49, ys[i], 3.4);
      const bands = [18, 30, 41];
      for (let b = 0; b < bands.length; b++) {
        rr(ctx, bands[b], -14.6, 4.6, 29.2, 2.0, '#04080b');
        rr(ctx, bands[b] + 0.7, -13.8, 3.2, 27.6, 1.4, lg(ctx, 0, -14, 0, 14, [[0, '#8ea4b2'], [0.35, '#536a7a'], [0.7, '#253947'], [1, '#0d171e']]), '#05090d', 0.7);
        circ(ctx, bands[b] + 2.3, -12.2, 1.0, '#f5c16a', '#5f3d10', 0.4);
        circ(ctx, bands[b] + 2.3, 12.2, 1.0, '#f5c16a', '#5f3d10', 0.4);
      }
      rr(ctx, 45.2, -14.2, 5.4, 28.4, 2.0, '#04080b');
      rr(ctx, 45.8, -13.4, 4.0, 26.8, 1.5, '#405564', '#05090d', 0.7);
      lit(ctx, 7.0, 12.0, '#ffb347', 1.8);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- Hammer battery (2 / 4 / 6 tubes)
  function drawRocketTube(ctx, x0, x1, y, th, accentGlow) {
    rr(ctx, x0 - 1.1, y - th / 2 - 1.2, x1 - x0 + 2.2, th + 2.4, th * 0.42, '#04080b');
    rr(ctx, x0, y - th / 2, x1 - x0, th, th * 0.36, lg(ctx, 0, y - th / 2, 0, y + th / 2, [[0, '#9aa7b1'], [0.3, '#dce6eb'], [0.58, '#687885'], [0.84, '#2b3b47'], [1, '#101a22']]), '#081015', 0.9);
    ctx.save();
    rrectPath(ctx, x1 - 16, y - th / 2 + 0.6, 8.4, th - 1.2, 1.3);
    ctx.clip();
    ctx.fillStyle = '#0b0f12';
    ctx.fillRect(x1 - 17, y - th / 2, 10, th);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(x1 - 15 + i * 3.2, y);
      ctx.rotate(-0.6);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-1.4, -th, 2.2, th * 2);
      ctx.restore();
    }
    ctx.restore();
    rr(ctx, x1 - 5.6, y - th / 2 - 0.9, 7.6, th + 1.8, 1.9, '#04080b');
    rr(ctx, x1 - 4.8, y - th / 2 - 0.2, 6.1, th + 0.4, 1.4, lg(ctx, 0, y - th / 2, 0, y + th / 2, [[0, '#8d9ca7'], [0.45, '#455562'], [1, '#111b23']]), '#05090d', 0.7);
    ell(ctx, x1 - 1.5, y, 2.15, th * 0.3, '#05090c', '#1e2a33', 0.7);
    ell(ctx, x1 - 1.5, y, 1.25, th * 0.17, accentGlow ? '#ffb066' : '#3a1d12');
    if (accentGlow) glow(ctx, x1 - 1.5, y, th * 0.8, 'rgba(255,140,60,0.34)', 'rgba(255,140,60,0)');
    line(ctx, x0 + 2.4, y - th * 0.25, x1 - 17, y - th * 0.25, 'rgba(255,255,255,0.32)', 0.7);
  }

  function drawHammerTurret(ctx, cell, mark) {
    const accent = '#ff8a3c';
    turretMount(ctx, accent);
    ctx.save();
    ctx.translate(64, 64);
    const tubeYs = mark === 0 ? [-6.8, 6.8] : (mark === 1 ? [-12.4, -4.1, 4.1, 12.4] : [-14.8, -8.9, -3.0, 2.9, 8.8, 14.7]);
    const tubeTh = mark === 0 ? 9.0 : (mark === 1 ? 7.2 : 5.7);
    const podX0 = mark === 0 ? 4 : (mark === 1 ? 2 : 1.5);
    const podX1 = mark === 0 ? 43 : (mark === 1 ? 46 : 48);
    const podHalf = mark === 0 ? 14.6 : (mark === 1 ? 18.8 : 20.6);

    if (mark === 0) {
      rr(ctx, -27, -9, 12, 18, 2.2, '#04080b');
      rr(ctx, -26, -8, 10, 16, 1.8, lg(ctx, 0, -8, 0, 8, [[0, '#7d6a58'], [0.5, '#4b3a2b'], [1, '#1e1610']]), '#0b0806', 1.0);
      rr(ctx, -24.6, -5.6, 7.0, 2.3, 1.0, '#ff8a3c');
      line(ctx, -24.6, 3.2, -17.4, 3.2, 'rgba(0,0,0,0.45)', 1.0);
      line(ctx, -24.6, 5.4, -17.4, 5.4, 'rgba(0,0,0,0.45)', 1.0);
    } else if (mark === 1) {
      rr(ctx, -30, -13, 15, 26, 2.8, '#04080b');
      rr(ctx, -29, -12, 13, 24, 2.4, lg(ctx, 0, -13, 0, 13, [[0, '#7d6a58'], [0.5, '#4b3a2b'], [1, '#1e1610']]), '#0b0806', 1.0);
      rr(ctx, -27, -8.6, 9.0, 2.6, 1.0, '#ff8a3c');
      rr(ctx, -27, 5.6, 9.0, 2.6, 1.0, '#ff8a3c');
      circ(ctx, -23, -12.4, 3.6, '#0b0907', '#060403', 1.0);
      circ(ctx, -23, 12.4, 3.6, '#0b0907', '#060403', 1.0);
      circ(ctx, -23, -12.4, 2.2, '#a67c48', '#2c1d0e', 0.6);
      circ(ctx, -23, 12.4, 2.2, '#a67c48', '#2c1d0e', 0.6);
    } else {
      rr(ctx, -32, -16, 17, 32, 3.0, '#04080b');
      rr(ctx, -31, -15, 15, 30, 2.6, lg(ctx, 0, -16, 0, 16, [[0, '#7d6a58'], [0.5, '#4b3a2b'], [1, '#1e1610']]), '#0b0806', 1.0);
      rr(ctx, -29, -10.2, 11, 2.8, 1.1, '#ff8a3c');
      rr(ctx, -29, 7.2, 11, 2.8, 1.1, '#ff8a3c');
      for (let i = 0; i < 4; i++) rr(ctx, -17.6, -11.4 + i * 6.2, 3.8, 3.4, 1.2, '#d2a359', '#36240e', 0.6);
      circ(ctx, -10.5, 0, 6.0, '#04080b');
      circ(ctx, -10.5, 0, 4.6, rg(ctx, -12, -2, 0.5, -10.5, 0, 5, [[0, '#d5fbff'], [0.45, '#4ba9be'], [1, '#123644']]), '#071a22', 0.9);
      lit(ctx, -10.5, 0, '#65e6ff', 2.2);
    }

    rr(ctx, podX0 - 4, -podHalf - 1.2, podX1 - podX0 + 3, podHalf * 2 + 2.4, 5.0, '#04080b');
    rr(ctx, podX0 - 3.2, -podHalf - 0.4, podX1 - podX0 + 1.4, podHalf * 2 + 0.8, 4.2, lg(ctx, 0, -podHalf, 0, podHalf, [[0, '#5a6c7a'], [0.35, '#344652'], [0.75, '#1a2832'], [1, '#0a1218']]), '#04080b', 1.2);
    for (let i = 0; i < tubeYs.length; i++) drawRocketTube(ctx, podX0, podX1, tubeYs[i], tubeTh, mark === 2);

    const clamps = mark === 0 ? [15, 30] : (mark === 1 ? [17, 32, 40] : [14, 26, 37]);
    for (let c = 0; c < clamps.length; c++) {
      rr(ctx, clamps[c], -podHalf - 2.2, 3.8, podHalf * 2 + 4.4, 1.4, '#04080b');
      rr(ctx, clamps[c] + 0.5, -podHalf - 1.5, 2.8, podHalf * 2 + 3.0, 1.0, '#627887', '#04080b', 0.6);
      for (let i = 0; i < 2; i++) circ(ctx, clamps[c] + 1.9, (i === 0 ? -1 : 1) * (podHalf - 1.0), 1.0, '#ffb347', '#5f3a12', 0.4);
    }

    if (mark === 0) drawArmorHousing(ctx, -18, -13, 23, 26, accent, false);
    else if (mark === 1) drawArmorHousing(ctx, -20, -17, 26, 34, accent, false);
    else {
      drawArmorHousing(ctx, -20, -19.5, 25, 39, accent, true);
      rr(ctx, 1, -3.2, 8, 6.4, 1.8, '#20313d', '#04080b', 0.8);
      lit(ctx, 6.0, 0, '#ffb347', 1.9);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- Prism laser (1 / 2 / 3 rails)
  function drawPrismRail(ctx, x0, x1, y, th, accent) {
    rr(ctx, x0 - 2, y - th / 2 - 1.2, x1 - x0 + 5, th + 2.4, 2.4, '#04080b');
    rr(ctx, x0, y - th / 2, x1 - x0, th, th * 0.35, lg(ctx, 0, y - th / 2, 0, y + th / 2, [[0, '#c4d6df'], [0.28, '#7e97a8'], [0.6, '#3d5668'], [1, '#12222e']]), '#071117', 0.9);
    rr(ctx, x0 + 3, y - 1.5, x1 - x0 - 8, 3.0, 1.5, lg(ctx, x0, 0, x1, 0, [[0, 'rgba(40,160,200,0.5)'], [0.5, '#aef4ff'], [1, '#65e6ff']]), '#0e3a4c', 0.6);
    const rings = x0 + 6.5;
    for (let r = 0; r < 3; r++) {
      const rx = rings + r * ((x1 - rings - 5) / 2);
      rr(ctx, rx - 2.1, y - th / 2 - 2.0, 4.2, th + 4.0, 1.6, '#04080b');
      rr(ctx, rx - 1.4, y - th / 2 - 1.2, 2.8, th + 2.4, 1.1, '#5e7788', '#071117', 0.6);
      line(ctx, rx, y - th / 2 - 0.8, rx, y + th / 2 + 0.8, hexA(accent, 0.8), 0.9);
    }
    glow(ctx, x1 + 1.2, y, 8, 'rgba(101,230,255,0.55)', 'rgba(101,230,255,0)');
    ell(ctx, x1 + 0.8, y, 3.0, th * 0.58, '#071117');
    ell(ctx, x1 + 0.8, y, 2.2, th * 0.45, rg(ctx, x1, y - 2, 0.3, x1 + 0.8, y, th, [[0, '#ffffff'], [0.4, '#a8f4ff'], [1, '#2591ba']]), '#0e4357', 0.6);
    line(ctx, x0 + 2, y - th * 0.28, x1 - 5, y - th * 0.28, 'rgba(255,255,255,0.32)', 0.65);
  }

  function drawPrismTurret(ctx, cell, mark) {
    const accent = '#65e6ff';
    turretMount(ctx, accent);
    ctx.save();
    ctx.translate(64, 64);
    const hh = mark === 0 ? 19 : (mark === 1 ? 25 : 31);
    const hw = mark === 0 ? 27 : (mark === 1 ? 28 : 30);
    const railYs = mark === 0 ? [0] : (mark === 1 ? [-7.4, 7.4] : [-10.8, 0, 10.8]);
    const railX0 = 6;
    const railX1 = mark === 0 ? 50 : (mark === 1 ? 52 : 53);
    const railTh = mark === 0 ? 8.0 : (mark === 1 ? 6.6 : 6.4);
    const capYs = mark === 0 ? [-5.2, 5.2] : (mark === 1 ? [-8.0, 0, 8.0] : [-10.0, -3.3, 3.4, 10.1]);

    for (let i = 0; i < capYs.length; i++) {
      const cyy = capYs[i];
      rr(ctx, -31, cyy - 4.4, 21, 8.8, 3.6, '#04080b');
      rr(ctx, -30, cyy - 3.5, 19, 7.0, 3.0, lg(ctx, 0, cyy - 3.5, 0, cyy + 3.5, [[0, '#a4c4d0'], [0.35, '#4f7082'], [0.75, '#223c4c'], [1, '#0b1a23']]), '#071117', 0.9);
      rr(ctx, -26.2, cyy - 1.5, 10.4, 3.0, 1.3, 'rgba(101,230,255,0.9)', '#0c3f52', 0.6);
      rr(ctx, -12.6, cyy - 4.0, 3.2, 8.0, 1.3, '#8da3af', '#071117', 0.7);
      glow(ctx, -21, cyy, 6.0, 'rgba(101,230,255,0.3)', 'rgba(101,230,255,0)');
    }
    for (let i = 0; i < capYs.length; i++) {
      curve(ctx, -11.4, capYs[i], -6, capYs[i] * 0.5, -4, 0, '#061016', 2.8);
      curve(ctx, -11.4, capYs[i], -6, capYs[i] * 0.5, -4, 0, 'rgba(101,230,255,0.6)', 0.9);
    }

    drawArmorHousing(ctx, -17, -hh / 2, hw, hh, accent, mark === 2);
    const coreR = mark === 0 ? 4.8 : (mark === 1 ? 5.6 : 6.5);
    glow(ctx, -2, 0, coreR * 3.2, 'rgba(101,230,255,0.5)', 'rgba(101,230,255,0)');
    circ(ctx, -2, 0, coreR, '#051019', accent, 1.3);
    circ(ctx, -2, 0, coreR - 1.8, rg(ctx, -3, -1, 0.3, -2, 0, coreR, [[0, '#ffffff'], [0.45, '#a9f5ff'], [1, '#2185ad']]), '#0e4357', 0.6);
    if (mark === 2) {
      for (let i = 0; i < 3; i++) rr(ctx, 6.5, -hh / 2 + 4.0 + i * (hh - 8) / 3, 3.4, 2.2, 1.0, 'rgba(101,230,255,0.7)');
    }
    for (let i = 0; i < railYs.length; i++) drawPrismRail(ctx, railX0, railX1, railYs[i], railTh, accent);
    if (mark === 1) {
      rr(ctx, 7.4, -3.4, 9.0, 6.8, 2.2, '#04080b');
      rr(ctx, 8.2, -2.6, 7.4, 5.2, 1.8, lg(ctx, 0, -3, 0, 3, [[0, '#9dc4d4'], [0.5, '#496b7f'], [1, '#152c3c']]), '#071117', 0.8);
      glow(ctx, 12, 0, 7, 'rgba(101,230,255,0.4)', 'rgba(101,230,255,0)');
    } else if (mark === 2) {
      rr(ctx, 6.5, -7, 8.5, 14, 2.6, '#04080b');
      rr(ctx, 7.2, -6.2, 7.2, 12.4, 2.2, lg(ctx, 0, -7, 0, 7, [[0, '#9dc4d4'], [0.5, '#496b7f'], [1, '#152c3c']]), '#071117', 0.8);
      for (let i = 0; i < 2; i++) {
        glow(ctx, 11 + i * 8, -6.9, 5, 'rgba(101,230,255,0.35)', 'rgba(101,230,255,0)');
        rr(ctx, 10 + i * 8, -7.6, 2.6, 15.2, 1.2, '#5c7d90', '#071117', 0.6);
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- Cryo emitter (1 / 2 / 3 tanks)
  function glowyMuzzle(ctx, x, y, h, strength) {
    glow(ctx, x, y, h * 1.05, 'rgba(147,225,255,' + (0.45 * strength) + ')', 'rgba(147,225,255,0)');
    ell(ctx, x, y, 3.8, h / 2 + 0.8, '#04090e');
    ell(ctx, x, y, 2.9, h / 2 - 1.4, rg(ctx, x, y, 0.4, x, y, h, [[0, '#f2fdff'], [0.35, '#a9e6ff'], [0.75, '#3da4db'], [1, '#123d62']]), '#0b3048', 0.8);
    ell(ctx, x - 0.4, y, 1.2, h * 0.18, 'rgba(255,255,255,0.75)');
  }

  function drawCryoNozzle(ctx, x0, x1, h0, h1, glowStrength) {
    ctx.beginPath();
    ctx.moveTo(x0, -h0 / 2);
    ctx.lineTo(x1, -h1 / 2);
    ctx.quadraticCurveTo(x1 + 4.0, 0, x1, h1 / 2);
    ctx.lineTo(x0, h0 / 2);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -h1 / 2, 0, h1 / 2, [[0, '#e0f0f9'], [0.25, '#92b9d0'], [0.58, '#456b88'], [0.85, '#1e354b'], [1, '#0b1723']]);
    ctx.fill();
    ctx.strokeStyle = '#04090e';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const t = 0.24 + i * 0.24;
      const bx = x0 + (x1 - x0) * t;
      const bh = h0 + (h1 - h0) * t;
      line(ctx, bx, -bh / 2 + 1, bx, bh / 2 - 1, 'rgba(8,22,36,0.55)', 1.6);
      line(ctx, bx + 1.3, -bh / 2 + 2, bx + 1.3, bh / 2 - 2, 'rgba(220,245,255,0.32)', 0.8);
      rr(ctx, bx + 4.4, -bh / 2 + 2.0, 3.2, bh - 4, 1.4, 'rgba(101,230,255,0.55)', '#0b3247', 0.6);
    }
    glowyMuzzle(ctx, x1 + 0.8, 0, h1, glowStrength);
  }

  function drawCryoTankRow(ctx, ys, mark, x) {
    for (let i = 0; i < ys.length; i++) {
      const y = ys[i];
      rr(ctx, x - 4.2, y - 5.6, 25, 11.2, 5.2, '#04080b');
      rr(ctx, x - 3.4, y - 4.8, 23, 9.6, 4.4, lg(ctx, 0, y - 5, 0, y + 5, [[0, '#ecfbff'], [0.28, '#a7d7f3'], [0.62, '#4b7fa8'], [0.88, '#1f3d5a'], [1, '#0c1a29']]), '#08131e', 1.0);
      rr(ctx, x - 0.4, y - 3.4, 3.0, 6.8, 1.3, 'rgba(12,39,60,0.6)');
      rr(ctx, x + 7.8, y - 3.4, 3.0, 6.8, 1.3, 'rgba(12,39,60,0.6)');
      rr(ctx, x + 4.2, y - 1.6, 6.6, 3.2, 1.4, 'rgba(101,230,255,0.85)', '#0a3248', 0.6);
      glow(ctx, x + 1, y, 5.5, 'rgba(147,225,255,0.35)', 'rgba(147,225,255,0)');
      circ(ctx, x + 17.4, y, 2.2, '#d7f5ff', '#0b2438', 0.7);
    }
  }

  function drawCryoTurret(ctx, cell, mark) {
    const accent = '#9ad8ff';
    turretMount(ctx, accent);
    ctx.save();
    ctx.translate(64, 64);
    const hh = mark === 0 ? 22 : (mark === 1 ? 28 : 34);
    const hw = mark === 0 ? 27 : (mark === 1 ? 28 : 30);
    const tankYs = mark === 0 ? [-5.8, 5.8] : (mark === 1 ? [-8.0, 8.0] : [-11.0, 0, 11.0]);
    const tankX = mark === 0 ? -27.5 : (mark === 1 ? -27.5 : -28);
    const nzX0 = mark === 0 ? 8 : 9;
    const nzX1 = mark === 0 ? 36 : (mark === 1 ? 40 : 44);
    const nzH0 = mark === 0 ? 15 : (mark === 1 ? 19 : 22);
    const nzH1 = mark === 0 ? 25 : (mark === 1 ? 31 : 36);

    drawCryoTankRow(ctx, tankYs, mark, tankX);
    if (mark === 2) {
      circ(ctx, -8, 0, 8.6, '#04080b');
      circ(ctx, -8, 0, 7.1, rg(ctx, -11, -3, 0.5, -8, 0, 8, [[0, '#ffffff'], [0.35, '#bdefff'], [0.7, '#4ca9d8'], [1, '#173e61']]), '#0a2a42', 1.0);
      glow(ctx, -8, 0, 16, 'rgba(147,225,255,0.4)', 'rgba(147,225,255,0)');
    }
    drawArmorHousing(ctx, -17, -hh / 2, hw, hh, accent, mark === 2);
    for (let i = 0; i < (mark === 0 ? 2 : 3); i++) {
      const fy = -hh / 2 + 6.4 + i * (hh - 12) / (mark === 0 ? 1.8 : 2.5);
      rr(ctx, 2.6, fy, 6.0, 2.8, 1.3, 'rgba(101,230,255,0.72)', '#0d3d54', 0.6);
    }
    if (mark === 2) rr(ctx, -14.4, -hh / 2 + 4.2, 5.0, hh - 8.4, 1.6, 'rgba(101,230,255,0.25)', 'rgba(101,230,255,0.55)', 0.7);
    for (let i = 0; i < Math.min(2, tankYs.length); i++) {
      const s = i === 0 ? -1 : 1;
      line(ctx, 3.0, s * (hh / 2 - 4.0), nzX0 + 5, s * (nzH0 / 2 - 1.5), 'rgba(8,26,40,0.7)', 2.4);
      line(ctx, 3.0, s * (hh / 2 - 4.0), nzX0 + 5, s * (nzH0 / 2 - 1.5), 'rgba(147,225,255,0.55)', 0.9);
    }
    drawCryoNozzle(ctx, nzX0, nzX1, nzH0, nzH1, mark === 2 ? 1.25 : 1.0);
    if (mark >= 1) {
      for (let sI = 0; sI < 2; sI++) {
        const s = sI === 0 ? -1 : 1;
        rr(ctx, nzX1 - 15, s * (nzH1 / 2 - 4.5) - 2.4, 7.0, 4.8, 2.0, '#071b2b', accent, 0.7);
        circ(ctx, nzX1 - 11.4, s * (nzH1 / 2 - 4.5), 0.85, '#e9fbff');
      }
    }
    if (mark === 2) {
      for (let i = 0; i < 3; i++) {
        const a = -0.55 + i * 0.55;
        const bx = nzX1 - 6 + Math.cos(a) * 2;
        const by = Math.sin(a) * (nzH1 / 2 - 2.0);
        fillPoly(ctx, [[bx - 2.2, by], [bx + 2.4, by - 2.0], [bx + 1.0, by + 1.8]], '#cdf3ff', '#1a5174', 0.5);
      }
    }
    ctx.restore();
  }

  const TOWER_DRAWERS = {
    vulcan: drawVulcanTurret,
    hammer: drawHammerTurret,
    prism: drawPrismTurret,
    cryo: drawCryoTurret,
  };

  Art.generateTowers = function () {
    const cfg = window.SF_CONFIG;
    for (let t = 0; t < cfg.TOWER_ORDER.length; t++) {
      const type = cfg.TOWER_ORDER[t];
      const accent = cfg.TOWERS[type].accent;
      this.towers[type] = [];
      for (let mark = 0; mark < 3; mark++) {
        const base = Art._makeStill(TOWER_CELL, function (ctx, cell) {
          drawTowerBase(ctx, cell, type, mark, accent);
        });
        const turret = Art._makeStill(TOWER_CELL, function (ctx, cell) {
          TOWER_DRAWERS[type](ctx, cell, mark);
        });
        this.towers[type].push({ base: base, turret: turret, cell: TOWER_CELL, muzzle: TOWER_MUZZLE[type][mark] });
      }
    }
  };

  // ---------------------------------------------------------------- Sgt. Vega advisor portrait
  function drawMarinePortrait(ctx, cell) {
    ctx.fillStyle = lg(ctx, 0, 0, 0, cell, [[0, '#0c1a25'], [0.55, '#0a141d'], [1, '#050a0f']]);
    ctx.fillRect(0, 0, cell, cell);
    glow(ctx, 64, 48, 82, 'rgba(40,108,132,0.55)', 'rgba(40,108,132,0)');
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(64, 50, 36 + i * 13, 0, TAU);
      ctx.strokeStyle = 'rgba(101,230,255,' + (0.1 - i * 0.025) + ')';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
    line(ctx, 0, 71, cell, 71, 'rgba(101,230,255,0.16)', 1.2);
    for (let y = 0; y < cell; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.11)';
      ctx.fillRect(0, y, cell, 1.4);
    }

    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      ctx.save();
      ctx.scale(s, 1);
      ctx.beginPath();
      ctx.moveTo(22, 128);
      ctx.bezierCurveTo(28, 103, 38, 94, 52, 92);
      ctx.lineTo(55, 102);
      ctx.lineTo(61, 102);
      ctx.lineTo(62, 128);
      ctx.closePath();
      ctx.fillStyle = lg(ctx, 33, 0, 78, 0, [[0, '#49727d'], [0.45, '#7caab4'], [0.75, '#30515e'], [1, '#132630']]);
      ctx.fill();
      ctx.strokeStyle = '#050c11';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      curve(ctx, 33, 121, 36, 103, 49, 96, 'rgba(230,248,250,0.5)', 1.5);
      ctx.beginPath();
      ctx.moveTo(30, 114);
      ctx.quadraticCurveTo(41, 99, 51, 98);
      ctx.strokeStyle = 'rgba(7,16,22,0.72)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      rr(ctx, 34, 110, 13, 5, 1.5, '#ffb347', '#4d2c08', 0.8);
      ctx.restore();
    }
    rr(ctx, 44, 104, 40, 24, 5, '#071016');
    rr(ctx, 47, 104, 34, 22, 4, lg(ctx, 0, 104, 0, 128, [[0, '#2d4e5c'], [0.5, '#1a303b'], [1, '#0b171e']]), '#040b10', 1.4);
    fillPoly(ctx, [[64, 107], [66.8, 114.4], [74.5, 114.4], [68.4, 119], [70.6, 126.4], [64, 122], [57.4, 126.4], [59.6, 119], [53.5, 114.4], [61.2, 114.4]], '#f0dfb8', '#171008', 1.0);
    fillPoly(ctx, [[53, 113], [57, 112], [61, 114], [58, 116]], '#ffb347');
    fillPoly(ctx, [[75, 113], [71, 112], [67, 114], [70, 116]], '#ffb347');
    rr(ctx, 49, 88, 30, 18, 6, '#060d12');
    for (let i = 0; i < 4; i++) line(ctx, 52, 93 + i * 3.2, 76, 93 + i * 3.2, '#1c2f3a', 1.6);

    ctx.beginPath();
    ctx.moveTo(39, 64);
    ctx.bezierCurveTo(37, 34, 48, 18, 64, 17);
    ctx.bezierCurveTo(81, 18, 91, 34, 89, 64);
    ctx.lineTo(86, 86);
    ctx.quadraticCurveTo(80, 99, 64, 100);
    ctx.quadraticCurveTo(48, 99, 42, 86);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 36, 20, 92, 100, [[0, '#9ac3cc'], [0.25, '#5b8896'], [0.55, '#315665'], [0.82, '#18313f'], [1, '#0a1720']]);
    ctx.fill();
    ctx.strokeStyle = '#040a0e';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    curve(ctx, 45, 50, 48, 27, 63, 21, 'rgba(230,248,250,0.6)', 2.2);
    curve(ctx, 76, 23, 86, 34, 88, 55, 'rgba(255,221,170,0.3)', 1.6);
    rr(ctx, 59, 19, 10, 24, 4, lg(ctx, 0, 19, 0, 43, [[0, '#8fb5bd'], [0.5, '#4f7582'], [1, '#223d49']]), '#071319', 1.6);
    rr(ctx, 61.8, 22, 4.4, 16, 2, 'rgba(235,250,252,0.35)');
    line(ctx, 64, 43, 64, 51, '#0a1a22', 2.0);
    for (let sI = 0; sI < 2; sI++) {
      const s = sI === 0 ? -1 : 1;
      ctx.save();
      ctx.scale(s, 1);
      rr(ctx, 33, 54, 9, 20, 3.4, '#071218');
      rr(ctx, 34, 55, 7, 18, 2.8, lg(ctx, 0, 55, 0, 73, [[0, '#6f919d'], [0.6, '#334f5b'], [1, '#142732']]), '#040b0f', 1.2);
      lit(ctx, 37.5, 59.5, '#65e6ff', 2.0);
      for (let i = 0; i < 3; i++) line(ctx, 36, 63 + i * 2.6, 40, 63 + i * 2.6, 'rgba(4,10,14,0.7)', 1.0);
      ctx.restore();
    }
    line(ctx, 86, 34, 93, 12, '#09151c', 3.0);
    line(ctx, 86, 34, 93, 12, '#7d9ba6', 1.2);
    lit(ctx, 93, 12, '#ffb347', 2.4);

    ctx.beginPath();
    ctx.moveTo(43, 49);
    ctx.quadraticCurveTo(50, 42, 64, 43);
    ctx.quadraticCurveTo(78, 42, 85, 49);
    ctx.lineTo(83, 63);
    ctx.quadraticCurveTo(74, 69, 64, 69);
    ctx.quadraticCurveTo(54, 69, 45, 63);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 45, 42, 85, 70, [[0, '#20333f'], [0.4, '#0c1822'], [1, '#050b11']]);
    ctx.fill();
    ctx.strokeStyle = '#03080c';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(46.5, 51.4);
    ctx.quadraticCurveTo(53, 46.2, 64, 46.8);
    ctx.quadraticCurveTo(75, 46.2, 81.5, 51.4);
    ctx.lineTo(80, 61.2);
    ctx.quadraticCurveTo(73, 65.6, 64, 65.6);
    ctx.quadraticCurveTo(55, 65.6, 48, 61.2);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 47, 46, 82, 67, [[0, '#ffdf8f'], [0.28, '#ffb347'], [0.65, '#c56124'], [1, '#5a220e']]);
    ctx.fill();
    ctx.strokeStyle = '#3a1a06';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    fillPoly(ctx, [[52, 50], [61, 47.6], [57, 63], [49.5, 60]], 'rgba(255,255,255,0.27)');
    fillPoly(ctx, [[67, 47.6], [71, 48], [64, 64.6], [61, 64.4]], 'rgba(255,255,255,0.14)');
    curve(ctx, 51, 52, 59, 48.6, 70, 48.6, 'rgba(255,255,255,0.55)', 1.2);
    curve(ctx, 44, 48.6, 64, 41.5, 84, 48.6, 'rgba(3,8,12,0.55)', 2.2);

    ctx.beginPath();
    ctx.moveTo(49, 68);
    ctx.quadraticCurveTo(64, 73, 79, 68);
    ctx.lineTo(77, 84);
    ctx.quadraticCurveTo(64, 93, 51, 84);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, 68, 0, 92, [[0, '#5e7f8c'], [0.45, '#2d4856'], [1, '#12262f']]);
    ctx.fill();
    ctx.strokeStyle = '#040b10';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    for (let i = 0; i < 3; i++) rr(ctx, 56.5, 76 + i * 3.6, 15, 2.0, 1.0, 'rgba(3,9,12,0.8)');
    rr(ctx, 60.5, 68.5, 7, 6, 1.6, '#0c1b23', '#03090c', 0.8);
    line(ctx, 80, 30, 84, 41, 'rgba(255,250,235,0.4)', 0.9);
    line(ctx, 48, 36, 45, 45, 'rgba(4,11,15,0.5)', 1.0);
    line(ctx, 73, 86, 79, 80, 'rgba(4,11,15,0.5)', 1.0);
    const bcol = 'rgba(101,230,255,0.65)';
    const corners = [[5, 17, 5, 5, 17, 5], [123, 17, 123, 5, 111, 5], [5, 111, 5, 123, 17, 123], [123, 111, 123, 123, 111, 123]];
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      line(ctx, c[0], c[1], c[2], c[3], bcol, 1.6, 'butt');
      line(ctx, c[2], c[3], c[4], c[5], bcol, 1.6, 'butt');
    }
  }

  Art.generatePortrait = function () {
    this.portrait = Art._makeStill(128, drawMarinePortrait);
  };
})();
