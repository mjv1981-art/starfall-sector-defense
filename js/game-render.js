/* STARFALL // OUTPOST KESTREL — renderer & frame loop
 * Canvas 2D painter for the battlefield, sprites, weapons, superweapons and FX.
 */
(function () {
  'use strict';
  const C = window.SF_CONFIG;
  const Art = window.Art;
  const G = window.G;
  const W = G.W;
  const H = G.H;
  const TAU = Math.PI * 2;
  const ctx = G.dom.canvas.getContext('2d');

  const clamp = G.clamp;
  const lerp = G.lerp;

  // ------------------------------------------------------------------ colour helpers
  function parseHex(hex) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function colorA(hex, a) {
    if (!hex) return 'rgba(255,255,255,' + a + ')';
    if (hex.indexOf('rgb') === 0) {
      if (hex.indexOf('rgba') === 0) return hex;
      return hex.replace('rgb(', 'rgba(').replace(')', ',' + a + ')');
    }
    const c = parseHex(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function rgbA(rgb, a) {
    return 'rgba(' + rgb + ',' + a + ')';
  }
  function easeOutCubic(t) {
    const p = 1 - t;
    return 1 - p * p * p;
  }
  function fillCircle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function fillEllipse(x, y, rx, ry, fill, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function lineTo(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ------------------------------------------------------------------ boot & scaling
  function fitStage() {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const scale = Math.min(vw / 1440, vh / 900);
    G.stageScale = scale;
    G.dom.app = G.dom.app || document.getElementById('app');
    G.dom.app.style.transform = 'scale(' + scale + ')';
  }
  G.fitStage = fitStage;

  // ------------------------------------------------------------------ world ambience
  function drawPortalGlow() {
    if (G.reef.active) {
      const {x,y}=G.stage.spawn;
      ctx.save();
      ctx.translate(x,y);
      if (G.stage.id==='sable') ctx.rotate(Math.PI);
      ctx.strokeStyle='#ff8752';
      ctx.lineWidth=4;
      for(let i=0;i<3;i++) {
        ctx.globalAlpha=.62+.36*Math.sin(G.state.time*4-i);
        ctx.beginPath();ctx.moveTo(i*11-12,-14);ctx.lineTo(i*11-5,0);ctx.lineTo(i*11-12,14);ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const s = G.state;
    const t = s.time;
    const theme = (Art.themes && Art.themes[G.stage.themeId]) || {};
    const P = theme.portal || {};
    const pA = P.a || '255,110,220';
    const pB = P.b || '130,60,255';
    const rA = P.ringA || '255,120,225';
    const rB = P.ringB || '150,110,255';
    const x = G.stage.spawn.x - 1;
    const y = G.stage.spawn.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.7 + 0.3 * Math.sin(t * 2.1);
    const g = ctx.createRadialGradient(x, y, 2, x, y, 64);
    g.addColorStop(0, 'rgba(' + pA + ',' + (0.25 * pulse) + ')');
    g.addColorStop(0.45, 'rgba(' + pB + ',' + (0.15 * pulse) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 64, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(x - 2, y);
      ctx.scale(0.6, 1);
      ctx.rotate(t * (i === 0 ? 0.55 : -0.4) + i);
      ctx.strokeStyle = i === 0 ? 'rgba(' + rA + ',' + (0.34 + 0.14 * Math.sin(t * 3)) + ')' : 'rgba(' + rB + ',' + (0.3 + 0.12 * Math.cos(t * 2.4)) + ')';
      ctx.lineWidth = 1.8;
      ctx.setLineDash(i === 0 ? [7, 11] : [4, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, i === 0 ? 28 : 38, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCoreAura() {
    const s = G.state;
    const t = s.time;
    const theme = (Art.themes && Art.themes[G.stage.themeId]) || {};
    const aura = G.reef.active ? "97,242,255" : theme.coreAura || '120,235,255';
    const cx = G.stage.core.x;
    const cy = G.stage.core.y - 14;
    const ratio = s.coreMax > 0 ? Math.max(0, Math.min(1, s.coreHp / s.coreMax)) : 1;
    const critical = ratio < 0.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(t * (critical ? 5 : 1.6));
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (i === 0 ? 0.22 : -0.16) + i * 1.3);
      ctx.strokeStyle = critical ? 'rgba(255,90,80,' + (0.1 + 0.16 * pulse) + ')' : 'rgba(' + aura + ',' + (0.09 + 0.09 * pulse) + ')';
      ctx.lineWidth = i === 0 ? 2.0 : 1.2;
      ctx.setLineDash(i === 0 ? [18, 14] : [6, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, i === 0 ? 63 : 69, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (s.coreFlash > 0) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 100);
      g.addColorStop(0, 'rgba(255,150,120,' + (0.48 * s.coreFlash) + ')');
      g.addColorStop(0.5, 'rgba(255,90,70,' + (0.22 * s.coreFlash) + ')');
      g.addColorStop(1, 'rgba(255,60,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 100, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ decals
  function drawDecals() {
    const s = G.state;
    const list = s.decals;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      const ratio = Math.max(0, d.life / d.maxLife);
      const age = d.maxLife - d.life;
      const alpha = (d.alpha == null ? 0.6 : d.alpha) * Math.min(1, age / 0.12 + 0.2) * (ratio < 0.25 ? ratio / 0.25 : 1);
      if (alpha <= 0.005) continue;
      if (d.type === 'scorch') {
        ctx.save();
        ctx.translate(d.x, d.y);
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, d.r);
        g.addColorStop(0, 'rgba(4,4,5,' + (0.92 * alpha) + ')');
        g.addColorStop(0.5, 'rgba(14,10,8,' + (0.56 * alpha) + ')');
        g.addColorStop(1, 'rgba(20,14,10,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r, d.r * 0.78, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,130,60,' + (0.14 * alpha) + ')';
        ctx.beginPath();
        ctx.ellipse(-d.r * 0.12, -d.r * 0.08, d.r * 0.28, d.r * 0.16, -0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (d.type === 'splat') {
        ctx.save();
        ctx.translate(d.x, d.y);
        const col = d.color || '150,70,200';
        fillEllipse(0, 0, d.r, d.r * 0.5, rgbA(col, 0.42 * alpha));
        fillEllipse(d.r * 0.42, d.r * 0.16, d.r * 0.42, d.r * 0.25, rgbA(col, 0.32 * alpha), 0.3);
        fillEllipse(-d.r * 0.46, -d.r * 0.1, d.r * 0.34, d.r * 0.2, rgbA(col, 0.3 * alpha), -0.35);
        fillCircle(d.r * 0.72, -d.r * 0.24, d.r * 0.12, rgbA(col, 0.34 * alpha));
        fillCircle(-d.r * 0.8, d.r * 0.22, d.r * 0.1, rgbA(col, 0.3 * alpha));
        ctx.restore();
      } else if (d.type === 'frost') {
        ctx.save();
        ctx.translate(d.x, d.y);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, d.r);
        g.addColorStop(0, 'rgba(200,242,255,' + (0.46 * alpha) + ')');
        g.addColorStop(0.6, 'rgba(120,196,240,' + (0.26 * alpha) + ')');
        g.addColorStop(1, 'rgba(80,150,220,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r, d.r * 0.5, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,248,255,' + (0.34 * alpha) + ')';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU + 0.2;
          const len = d.r * (k % 2 === 0 ? 0.84 : 0.58);
          lineTo(0, 0, Math.cos(a) * len, Math.sin(a) * len * 0.5);
        }
        ctx.restore();
      } else if (d.type === 'orbitalMark') {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(150,240,255,' + (0.5 * alpha) + ')';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r, d.r * 0.78, 0, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([6, 9]);
        ctx.strokeStyle = 'rgba(255,210,130,' + (0.34 * alpha) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r * 0.62, d.r * 0.48, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ------------------------------------------------------------------ ground overlays (pads, ranges, ghost)
  function drawRangeCircle(cx, cy, r, color, fillAlpha, lineAlpha) {
    if (r <= 0) return;
    const g = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
    g.addColorStop(0, colorA(color, (fillAlpha || 0.1) * 0.55));
    g.addColorStop(0.75, colorA(color, fillAlpha || 0.1));
    g.addColorStop(1, colorA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = colorA(color, lineAlpha || 0.6);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -G.state.time * 18;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = colorA(color, (lineAlpha || 0.6) * 0.5);
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5, a - 0.09, a + 0.09);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPadGlow(pad, color, alpha) {
    const t = G.state.time;
    const pulse = 0.7 + 0.3 * Math.sin(t * 2.6 + pad.x * 0.03);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(pad.x, pad.y, 8, pad.x, pad.y, 68);
    g.addColorStop(0, colorA(color, 0.2 * alpha * pulse));
    g.addColorStop(0.55, colorA(color, 0.1 * alpha * pulse));
    g.addColorStop(1, colorA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, 68, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = colorA(color, 0.62 * alpha);
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -t * 16;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, 33.5, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionRings(pad, color, alpha) {
    const t = G.state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(pad.x, pad.y);
    ctx.strokeStyle = colorA(color, 0.85 * alpha);
    ctx.lineWidth = 2.4;
    ctx.setLineDash([16, 11]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    ctx.arc(0, 0, 48.5, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = colorA(color, 0.45 * alpha);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + t * 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, 53, a - 0.16, a + 0.16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGroundOverlays() {
    const s = G.state;
    const active = s.phase === 'prep' || s.phase === 'wave';
    if (!active) return;
    const affordable = s.buildType ? s.credits >= C.TOWERS[s.buildType].levels[0].cost : true;
    // all empty pads glow while a blueprint is armed
    if (s.buildType) {
      const col = affordable ? '#65e6ff' : '#ff6b5a';
      for (let i = 0; i < G.stage.pads.length; i++) {
        if (!s.padTower[i]) drawPadGlow(G.stage.pads[i], col, affordable ? 0.9 : 0.55);
      }
    }
    // hovered pad
    if (s.hoverPad != null && G.stage.pads[s.hoverPad]) {
      const pad = G.stage.pads[s.hoverPad];
      if (s.buildType) {
        const cost = C.TOWERS[s.buildType].levels[0].cost;
        const occupied = !!s.padTower[s.hoverPad];
        const col = occupied || s.credits < cost ? '#ff6b5a' : '#ffb347';
        drawPadGlow(pad, col, 1.25);
        drawSelectionRings(pad, col, 1.0);
      } else if (s.selectedTowerId == null && s.selectedPad == null && !s.targeting) {
        drawPadGlow(pad, '#65e6ff', 0.45);
      }
    }
    // selected tower / pad
    if (s.selectedTowerId != null) {
      const t = s.towers.find(function (x) { return x.id === s.selectedTowerId; });
      if (t) {
        drawSelectionRings({ x: t.x, y: t.y }, C.TOWERS[t.type].accent, 1.0);
        const st = G.towerStats(t);
        drawRangeCircle(t.pivotX, t.pivotY, st.range, C.TOWERS[t.type].accent, 0.11, 0.65);
      }
    } else if (s.selectedPad != null) {
      const pad = G.stage.pads[s.selectedPad];
      drawPadGlow(pad, '#65e6ff', 1.0);
      drawSelectionRings(pad, '#65e6ff', 0.9);
    }
    // build ghost range
    if (s.buildType && s.hoverPad != null && !s.padTower[s.hoverPad]) {
      const cost = C.TOWERS[s.buildType].levels[0].cost;
      const pad = G.stage.pads[s.hoverPad];
      const ok = s.credits >= cost;
      drawRangeCircle(pad.x, pad.y - 6, C.TOWERS[s.buildType].levels[0].range, ok ? '#65e6ff' : '#ff6b5a', 0.13, 0.8);
    }
    // superweapon targeting footprint
    if (s.targeting && s.mouse.inside) {
      const def = C.SUPERS[s.targeting.type];
      drawRangeCircle(s.mouse.x, s.mouse.y, def.radius, def.color, 0.15, 0.85);
    }
  }

  function drawBuildGhost() {
    const s = G.state;
    if (!s.buildType || s.hoverPad == null) return;
    if (s.padTower[s.hoverPad]) return;
    const pad = G.stage.pads[s.hoverPad];
    const ok = s.credits >= C.TOWERS[s.buildType].levels[0].cost;
    const ghost = {
      x: pad.x, y: pad.y, pivotX: pad.x, pivotY: pad.y - 6,
      type: s.buildType, level: 0, angle: G.angleTowardPath(s.hoverPad), recoil: 0, flash: 0, cool: 99,
    };
    drawTowerEntity(ghost, ghost.angle, ok ? 0.62 : 0.34);
    if (!ok) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,107,90,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pad.x - 13, pad.y - 13);
      ctx.lineTo(pad.x + 13, pad.y + 13);
      ctx.moveTo(pad.x + 13, pad.y - 13);
      ctx.lineTo(pad.x - 13, pad.y + 13);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ towers
  function drawTowerEntity(t, angleOverride, alphaMul) {
    const art = Art.towers[t.type] && Art.towers[t.type][t.level];
    if (!art) return;
    const angle = angleOverride == null ? t.angle : angleOverride;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (alphaMul != null) ctx.globalAlpha = alphaMul;
    if (G.reef.active) {
      G.reef.tower(ctx,t.type,t.level,angle,t.x,t.y,t.recoil);
    } else {
      ctx.drawImage(art.base.canvas, 0, 0, 256, 256, t.x - 64, t.y - 68, 128, 128);
      ctx.save();
      ctx.translate(t.pivotX, t.pivotY);
      ctx.rotate(angle);
      const kick = (t.recoil || 0) * (t.type === 'hammer' ? 2.2 : (t.type === 'vulcan' ? 1.3 : 0.9));
      ctx.translate(-kick, 0);
      ctx.drawImage(art.turret.canvas, 0, 0, 256, 256, -64, -64, 128, 128);
      ctx.restore();
    }
    ctx.restore();

    // muzzle / emitter flashes
    if (t.flash > 0) {
      if(G.reef.active && (t.type==='vulcan'||t.type==='hammer')){
        ctx.save();ctx.globalCompositeOperation='lighter';
        for(const m of G.ports(t)){
          const f=t.flash/(t.type==='hammer'?.14:.06);
          Art.util.glow(ctx,m.x,m.y,3+7*f,'rgba(255,194,70,.9)','rgba(255,94,0,0)');
          fillCircle(m.x,m.y,1.8*f,'#fff9cb');
        }
        ctx.restore();return;
      }
      const mp = G.muzzlePoint(t);
      const ratio = t.type === 'vulcan' ? t.flash / 0.06 : t.type === 'hammer' ? t.flash / 0.14 : t.type === 'cryo' ? t.flash / 0.16 : t.flash / 0.05;
      const f = Math.max(0, Math.min(1, ratio));
      const color = t.type === 'vulcan' ? '#ffcf7a' : t.type === 'hammer' ? '#ffad5a' : t.type === 'cryo' ? '#aeefff' : '#8fefff';
      const rad = t.type === 'vulcan' ? 13 : t.type === 'hammer' ? 19 : t.type === 'cryo' ? 17 : 12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alphaMul == null ? 1 : alphaMul;
      const g = ctx.createRadialGradient(mp.x, mp.y, 0, mp.x, mp.y, rad);
      g.addColorStop(0, colorA('#ffffff', 0.92 * f));
      g.addColorStop(0.35, colorA(color, 0.7 * f));
      g.addColorStop(1, colorA(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, rad, 0, TAU);
      ctx.fill();
      if (t.type === 'vulcan' || t.type === 'hammer') {
        ctx.translate(mp.x, mp.y);
        ctx.rotate(angle);
        ctx.fillStyle = colorA('#fff5d6', 0.9 * f);
        const len = t.type === 'hammer' ? 22 : 14;
        ctx.beginPath();
        ctx.moveTo(3, 0);
        ctx.lineTo(len, -4.2);
        ctx.lineTo(len * 0.62, 0);
        ctx.lineTo(len, 4.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ enemies
  function drawEnemy(e) {
    const s = G.state;
    const sheet = Art.sheets[e.type];
    if (!sheet) return;
    const lift = G.enemyLift(e);
    const frozen = e.freezeTimer > 0;
    const frame = frozen ? e.frozenFrame : Math.floor(e.animTime * e.def.animFps) % sheet.frames;
    // grounding / altitude shadow
    ctx.save();
    if (e.kind === 'air') {
      const big = e.boss;
      fillEllipse(e.x + (big ? 8 : 5), e.y + (big ? 27 : 14), e.def.radius * (big ? 1.0 : 0.86), e.def.radius * (big ? 0.38 : 0.3), 'rgba(0,0,0,' + (big ? 0.34 : 0.3) + ')');
    } else {
      fillEllipse(e.x + 3, e.y + e.def.radius * 0.46, e.def.radius * 1.05, e.def.radius * 0.42, 'rgba(0,0,0,0.4)');
    }
    ctx.restore();
    // gentle frost ring for slowed ground units
    if (!frozen && e.slowTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(130,215,255,0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + (e.kind === 'air' ? 14 : e.def.radius * 0.45), e.def.radius * 1.15, e.def.radius * 0.45, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (frozen) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fillCircle(e.x, e.y - lift, e.def.radius * (e.boss ? 1.25 : 1.5), 'rgba(100,190,255,0.1)');
      ctx.restore();
    }
    if (e.phasing) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pr = e.def.radius * 1.9;
      const pg = ctx.createRadialGradient(e.x, e.y - lift, 1, e.x, e.y - lift, pr);
      pg.addColorStop(0, 'rgba(112,245,255,0.34)');
      pg.addColorStop(0.55, 'rgba(60,150,255,0.14)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(e.x, e.y - lift, pr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (e.enraged) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const er = e.def.radius * 2.0;
      const eg = ctx.createRadialGradient(e.x, e.y - lift, 1, e.x, e.y - lift, er);
      eg.addColorStop(0, 'rgba(255,152,52,0.4)');
      eg.addColorStop(0.5, 'rgba(255,80,26,0.18)');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(e.x, e.y - lift, er, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const bank = e.kind === 'air' ? Math.sin(s.time * 3.1 + e.bob) * 0.08 : 0;
    ctx.save();
    ctx.translate(e.x, e.y - lift);
    ctx.rotate(e.angle + bank);
    if (e.phasing) ctx.globalAlpha = 0.62;
    ctx.imageSmoothingEnabled = G.reef.active;
    const fw = sheet.cell * 2;
    ctx.drawImage(frozen ? sheet.frozen : sheet.canvas, frame * fw, 0, fw, fw, -sheet.cell / 2, -sheet.cell / 2, sheet.cell, sheet.cell);
    if (e.hitFlash > 0) {
      ctx.globalAlpha = Math.min(0.78, (e.hitFlash / 0.07) * 0.78);
      ctx.drawImage(sheet.white, frame * fw, 0, fw, fw, -sheet.cell / 2, -sheet.cell / 2, sheet.cell, sheet.cell);
    }
    ctx.restore();
  }

  function drawHealthBars() {
    const s = G.state;
    const list = s.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const boss = e.boss;
      if (!boss && e.hp >= e.maxHp - 0.01) continue;
      const lift = G.enemyLift(e);
      const w = boss ? 114 : Math.max(24, e.def.radius * 2.1);
      const h = boss ? 6 : 4;
      const x = e.x - w / 2;
      const y = e.y - lift - e.def.barOffset;
      const frac = Math.max(0, Math.min(1, e.hp / e.maxHp));
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,11,0.82)';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x - 1, y - 1, w + 2, 1);
      let fill;
      if (e.freezeTimer > 0) fill = '#8bdcff';
      else if (boss) fill = '#ff5c8f';
      else fill = frac > 0.55 ? '#ffb347' : (frac > 0.28 ? '#ff8b4a' : '#ff5b5b');
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, Math.max(1, w * frac), h);
      if (boss) {
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(x, y, Math.max(1, w * frac), 1);
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ beams, tracers, rockets
  function drawBeams() {
    const s = G.state;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const towers = s.towers;
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      if (t.type !== 'prism' || !t.laserRays || t.laserRays.length === 0) continue;
      const flicker = 0.88 + 0.12 * Math.sin(s.time * 52 + i * 2.3);
      for (let r = 0; r < t.laserRays.length; r++) {
        const ray = t.laserRays[r];
        const w = ray.w == null ? 1 : ray.w;
        const primary = ray.primary;
        // soft outer bloom
        ctx.strokeStyle = colorA(primary ? '#1b91b8' : '#1b6f9a', (primary ? 0.24 : 0.16) * w);
        ctx.lineWidth = (primary ? 9.5 : 5.5) * flicker + (primary ? t.level * 0.8 : 0);
        lineTo(ray.x1, ray.y1, ray.x2, ray.y2);
        // beam
        ctx.strokeStyle = colorA(primary ? '#65e6ff' : '#55b9e8', (primary ? 0.92 : 0.58) * w);
        ctx.lineWidth = (primary ? 3.6 : 2.0) * flicker + (primary ? t.level * 0.4 : 0);
        lineTo(ray.x1, ray.y1, ray.x2, ray.y2);
        // white-hot core
        ctx.strokeStyle = colorA('#ffffff', (primary ? 0.92 : 0.5) * w);
        ctx.lineWidth = primary ? 1.3 + t.level * 0.2 : 0.9;
        lineTo(ray.x1, ray.y1, ray.x2, ray.y2);
        // impact spark bloom
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.2;
        lineTo(ray.x1, ray.y1, ray.x1 + Math.cos(Math.atan2(ray.y2 - ray.y1, ray.x2 - ray.x1)) * 12, ray.y1 + Math.sin(Math.atan2(ray.y2 - ray.y1, ray.x2 - ray.x1)) * 12);
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(ray.x2, ray.y2, 0, ray.x2, ray.y2, primary ? 15 : 9);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.85 * w) + ')');
        g.addColorStop(0.35, 'rgba(140,238,255,' + (0.55 * w) + ')');
        g.addColorStop(1, 'rgba(101,230,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ray.x2, ray.y2, primary ? 15 : 9, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTracers() {
    const s = G.state;
    const list = s.tracers;
    if (list.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const ratio = Math.max(0, t.life / t.maxLife);
      if(!G.reef.active && t.barrel>0) continue;
      if(G.reef.active && t.barrel!=null){
        const u=Math.min(1,(1-ratio)*1.32+(t.barrel%3)*.066);
        const dx=t.x2-t.x1,dy=t.y2-t.y1;
        ctx.lineWidth=t.width;ctx.strokeStyle=rgbA(t.rgb,.82*ratio+.15);
        lineTo(t.x1+dx*Math.max(0,u-.43),t.y1+dy*Math.max(0,u-.43),t.x1+dx*u,t.y1+dy*u);
        fillCircle(t.x1+dx*u,t.y1+dy*u,1.55,'#fff5b2');continue;
      }
      ctx.strokeStyle = rgbA(t.rgb, 0.88 * ratio);
      ctx.lineWidth = t.width * (0.5 + 0.5 * ratio);
      lineTo(t.x1, t.y1, t.x2, t.y2);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * ratio) + ')';
      ctx.lineWidth = Math.max(0.6, t.width * 0.35);
      lineTo(t.x1, t.y1, t.x2, t.y2);
    }
    ctx.restore();
  }

  function drawProjectiles() {
    const s = G.state;
    const list = s.projectiles;
    if (list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.dead) continue;
      const salvo=G.reef.active && p.ports;
      for(let k=0;k<(salvo?salvo.length:1);k++){
      const trail=salvo?p.trails[k]:[],tip=salvo?(trail.at(-1)||p.ports[k]):p;
      const x=tip.x,y=tip.y,prev=trail.at(-2);
      const a=prev?Math.atan2(y-prev.y,x-prev.x):p.angle;
      ctx.save();
      for(let j=1;j<trail.length;j++){
        ctx.lineWidth=1.7;ctx.strokeStyle='rgba(255,201,128,'+(.72*j/trail.length)+')';
        lineTo(trail[j-1].x,trail[j-1].y,trail[j].x,trail[j].y);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);if(salvo)ctx.scale(.69,.69);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(-11, 0, 0, -11, 0, 14);
      g.addColorStop(0, 'rgba(255,228,160,0.9)');
      g.addColorStop(0.4, 'rgba(255,150,64,0.55)');
      g.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-11, 0, 14, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#a8bbc8';
      ctx.strokeStyle = '#04080b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-7, -3); ctx.lineTo(-11.5, -6); ctx.lineTo(-9, -1.4); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, 3); ctx.lineTo(-11.5, 6); ctx.lineTo(-9, 1.4); ctx.closePath();
      ctx.fill(); ctx.stroke();
      roundRectPath(-9, -3.1, 15, 6.2, 2.8);
      ctx.fillStyle = '#364754';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8a3c';
      ctx.beginPath();
      ctx.moveTo(5.6, -3.0); ctx.lineTo(12.5, 0); ctx.lineTo(5.6, 3.0); ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230,245,255,0.5)';
      ctx.lineWidth = 0.8;
      lineTo(-5, -1.7, 4, -1.7);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-6.5, -3.4, 2.0, 6.8);
      ctx.fillStyle = '#d0dde6';
      ctx.fillRect(2.5, -2.1, 1.6, 4.2);
      ctx.restore();
      }
    }
  }

  // ------------------------------------------------------------------ particles & FX
  function drawParticlesNormal() {
    const s = G.state;
    const list = s.particles;
    if (list.length === 0) return;
    ctx.save();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const ratio = Math.max(0, p.life / p.maxLife);
      if (p.type === 'smoke') {
        const grow = 1 + (1 - ratio) * (p.grow || 1);
        ctx.fillStyle = rgbA(p.rgb, (p.alphaBase == null ? 0.34 : p.alphaBase) * Math.pow(ratio, 0.85));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * grow, 0, TAU);
        ctx.fill();
      } else if (p.type === 'debris') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = rgbA(p.rgb, Math.min(1, ratio * 2.2));
        ctx.fillRect(-p.size / 2, -p.size * 0.36, p.size, p.size * 0.72);
        ctx.restore();
      } else if (p.type === 'ichor') {
        ctx.fillStyle = rgbA(p.rgb, Math.min(1, ratio * 1.7));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.55 + 0.45 * ratio), 0, TAU);
        ctx.fill();
      } else if (p.type === 'casing') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.globalAlpha = Math.min(1, ratio * 2.5);
        ctx.fillStyle = 'rgb(' + p.rgb + ')';
        ctx.fillRect(-p.size, -p.size * 0.38, p.size * 2, p.size * 0.76);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawParticlesGlow() {
    const s = G.state;
    const list = s.particles;
    if (list.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const ratio = Math.max(0, p.life / p.maxLife);
      if (p.type === 'spark') {
        const len = 0.02 + 0.018 * ratio;
        ctx.strokeStyle = rgbA(p.rgb, ratio);
        ctx.lineWidth = p.size * (0.55 + 0.45 * ratio);
        lineTo(p.x, p.y, p.x - p.vx * len, p.y - p.vy * len);
      } else if (p.type === 'fire') {
        const r = p.size * (0.55 + 0.45 * ratio);
        ctx.fillStyle = rgbA(p.rgb, 0.42 * ratio);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,244,208,' + (0.48 * ratio) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.42, 0, TAU);
        ctx.fill();
      } else if (p.type === 'ember') {
        const wx = p.x + Math.sin(s.time * 1.8 + p.wiggle) * 4.5 * (0.4 + 0.6 * ratio);
        ctx.fillStyle = rgbA(p.rgb, 0.13 * ratio);
        ctx.beginPath();
        ctx.arc(wx, p.y, p.size * 2.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgbA(p.rgb, 0.82 * ratio);
        ctx.beginPath();
        ctx.arc(wx, p.y, p.size * 0.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.45 * ratio) + ')';
        ctx.beginPath();
        ctx.arc(wx, p.y, p.size * 0.32, 0, TAU);
        ctx.fill();
      } else if (p.type === 'ice') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const sz = p.size * (0.5 + 0.5 * ratio);
        ctx.fillStyle = rgbA(p.rgb, Math.min(1, ratio * 1.4));
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.35);
        ctx.lineTo(sz * 0.62, 0);
        ctx.lineTo(0, sz * 1.35);
        ctx.lineTo(-sz * 0.62, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawFxRing(f, p) {
    const ease = easeOutCubic(Math.min(1, p));
    const r = lerp(f.r0, f.r1, ease);
    const alpha = Math.pow(1 - p, 1.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = colorA(f.color || '#fff', alpha);
    ctx.lineWidth = (f.width || 3) * (0.4 + 0.6 * (1 - p));
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(0.5, r), 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = colorA('#ffffff', alpha * 0.4);
    ctx.lineWidth = Math.max(0.7, (f.width || 3) * 0.25);
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(0.5, r), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawFxGlow(f, p) {
    const alpha = (1 - p) * 0.75;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1 - p * 0.25));
    g.addColorStop(0, colorA(f.color || '#ffd08a', alpha));
    g.addColorStop(0.5, colorA(f.color || '#ffd08a', alpha * 0.45));
    g.addColorStop(1, colorA(f.color || '#ffd08a', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * (1 - p * 0.25), 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFxRingAndTicks(f, p, color, ringStart, ringEnd, ticks) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const alpha = 1 - p;
    const r = lerp(ringStart, ringEnd, easeOutCubic(p));
    ctx.strokeStyle = colorA(color, 0.85 * alpha);
    ctx.lineWidth = 3.2 * (0.5 + 0.5 * (1 - p));
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(1, r), 0, TAU);
    ctx.stroke();
    if (ticks) {
      ctx.strokeStyle = colorA('#e9fbff', 0.55 * alpha);
      ctx.lineWidth = 1.7;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + p * 0.8;
        const r1 = r * (i % 2 === 0 ? 1.06 : 0.93);
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(a) * r * 0.86, f.y + Math.sin(a) * r * 0.86);
        ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawFxBuild(f, p) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const alpha = 1 - p;
    const col = f.color || '#65e6ff';
    const r = lerp(10, 58, easeOutCubic(p));
    ctx.strokeStyle = colorA(col, 0.95 * alpha);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = colorA('#ffffff', 0.5 * alpha);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(2, 26 - 20 * p), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = colorA(col, 0.14 * alpha);
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFxCryoPulse(f, p) {
    const r = lerp(f.radius * 0.14, f.radius, easeOutCubic(p));
    const alpha = (1 - p) * 0.82;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(f.x, f.y, r * 0.35, f.x, f.y, r);
    g.addColorStop(0, 'rgba(130,220,255,0)');
    g.addColorStop(0.7, 'rgba(150,225,255,' + (0.16 * alpha) + ')');
    g.addColorStop(1, 'rgba(200,245,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = colorA(f.color || '#9ad8ff', alpha);
    ctx.lineWidth = 3.2 * (0.5 + 0.5 * (1 - p));
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * alpha) + ')';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(1, r - 8), 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,248,255,' + (0.45 * alpha) + ')';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + stateTime() * 0.4;
      ctx.beginPath();
      ctx.moveTo(f.x + Math.cos(a) * r * 0.86, f.y + Math.sin(a) * r * 0.86);
      ctx.lineTo(f.x + Math.cos(a) * r * 1.02, f.y + Math.sin(a) * r * 1.02);
      ctx.stroke();
    }
    ctx.restore();
  }

  function stateTime() { return G.state.time; }

  function drawFxOrbitalCharge(f, p) {
    const t = G.state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(f.x, f.y);
    const pulse = 0.7 + 0.3 * Math.sin(t * 16);
    // filled lock circle
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, f.radius);
    g.addColorStop(0, 'rgba(140,236,255,' + (0.05 + 0.08 * p) + ')');
    g.addColorStop(0.8, 'rgba(101,230,255,' + (0.04 + 0.05 * p) + ')');
    g.addColorStop(1, 'rgba(101,230,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.fill();
    // target circle
    ctx.strokeStyle = 'rgba(124,233,255,' + (0.62 + 0.25 * p) + ')';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -t * 42;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // contracting lock ring
    const lock = lerp(f.radius * 1.02, f.radius * 0.2, easeOutCubic(p));
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.45 * p) + ')';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, lock, 0, TAU);
    ctx.stroke();
    // rotating brackets
    ctx.rotate(t * 1.2);
    ctx.strokeStyle = 'rgba(190,248,255,' + (0.75 * pulse) + ')';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      ctx.beginPath();
      ctx.arc(0, 0, f.radius + 8, a - 0.22, a + 0.22);
      ctx.stroke();
    }
    ctx.rotate(-t * 1.2);
    // crosshair
    ctx.strokeStyle = 'rgba(190,248,255,0.56)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      const r0 = f.radius * 0.9;
      const r1 = f.radius + 22;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * p) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2 + 2.5 * p, 0, TAU);
    ctx.fill();
    // beam gathering column
    ctx.fillStyle = 'rgba(170,245,255,' + (0.06 + 0.12 * p) + ')';
    ctx.fillRect(-4 - 5 * p, -f.radius - 260, 8 + 10 * p, f.radius + 260);
    ctx.restore();
  }

  function drawFxOrbitalBeam(f, p) {
    const t = G.state.time;
    const fade = f.life > f.maxLife * 0.5 ? 1 : f.life / (f.maxLife * 0.5);
    const flicker = 0.86 + 0.14 * Math.sin(t * 70 + p * 18);
    const topX = f.x - 165;
    const topY = -36;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(80,190,255,' + (0.22 * fade * flicker) + ')';
    ctx.lineWidth = 58;
    lineTo(topX, topY, f.x, f.y);
    ctx.strokeStyle = 'rgba(140,235,255,' + (0.36 * fade * flicker) + ')';
    ctx.lineWidth = 30;
    lineTo(topX, topY, f.x, f.y);
    ctx.strokeStyle = 'rgba(225,252,255,' + (0.72 * fade) + ')';
    ctx.lineWidth = 14;
    lineTo(topX, topY, f.x, f.y);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.96 * fade) + ')';
    ctx.lineWidth = 6 * flicker;
    lineTo(topX, topY, f.x, f.y);
    // a second thinner lance for energy density
    ctx.strokeStyle = 'rgba(190,245,255,' + (0.5 * fade) + ')';
    ctx.lineWidth = 2.2;
    lineTo(topX + 150, topY, f.x + 8, f.y - 8);
    // impact bloom
    ctx.translate(f.x, f.y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, f.radius * 1.25);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.95 * fade) + ')');
    g.addColorStop(0.16, 'rgba(180,246,255,' + (0.8 * fade) + ')');
    g.addColorStop(0.48, 'rgba(80,200,255,' + (0.3 * fade) + ')');
    g.addColorStop(1, 'rgba(60,150,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius * 1.25, 0, TAU);
    ctx.fill();
    // radial flare
    ctx.rotate(p * 1.4);
    const spikes = 10;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * TAU;
      const len = (i % 2 === 0 ? 1.0 : 0.62) * f.radius * (0.9 + 0.1 * flicker);
      ctx.fillStyle = 'rgba(255,246,210,' + ((i % 2 === 0 ? 0.32 : 0.2) * fade) + ')';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.045) * f.radius * 0.18, Math.sin(a - 0.045) * f.radius * 0.18);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.lineTo(Math.cos(a + 0.045) * f.radius * 0.18, Math.sin(a + 0.045) * f.radius * 0.18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFxNovaWarning(f, p) {
    const elapsed = f.maxLife - f.life;
    const t = G.state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(f.x, f.y);
    const g = ctx.createRadialGradient(0, 0, f.radius * 0.2, 0, 0, f.radius);
    g.addColorStop(0, 'rgba(255,179,71,0.03)');
    g.addColorStop(0.8, 'rgba(255,160,60,0.06)');
    g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -t * 20;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // bomb target markers
    for (let i = 0; i < f.bombs.length; i++) {
      const b = f.bombs[i];
      const remain = b.t - elapsed;
      if (remain < -0.25) continue;
      const near = remain < 0.5;
      const alpha = near ? 0.9 : 0.4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,214,140,' + alpha + ')';
      ctx.lineWidth = near ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, near ? 15 : 11, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.x - 5, b.y);
      ctx.lineTo(b.x + 5, b.y);
      ctx.moveTo(b.x, b.y - 5);
      ctx.lineTo(b.x, b.y + 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFxBombFall(f, p) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ringA = 0.25 + 0.4 * p;
    ctx.strokeStyle = 'rgba(255,180,90,' + ringA + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius * (0.45 + 0.4 * p), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,160,70,' + (0.12 + 0.14 * p) + ')';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius * (0.45 + 0.4 * p), 0, TAU);
    ctx.fill();
    // incoming warhead streak
    const drop = 210 * (1 - p);
    const hx = f.x + drop * 0.16;
    const hy = f.y - 18 - drop;
    const tailLen = 46 + 70 * (1 - p);
    const grad = ctx.createLinearGradient(hx, hy, hx - drop / Math.max(0.2, drop) * tailLen * 0.16, hy - tailLen);
    grad.addColorStop(0, 'rgba(255,240,200,0.9)');
    grad.addColorStop(0.35, 'rgba(255,150,60,0.55)');
    grad.addColorStop(1, 'rgba(255,100,40,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - tailLen * 0.16, hy - tailLen);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,225,160,0.95)';
    ctx.beginPath();
    ctx.arc(hx, hy, 3.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFxCryoCharge(f, p) {
    const t = G.state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(f.x, f.y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, f.radius);
    g.addColorStop(0, 'rgba(150,230,255,' + (0.05 + 0.08 * p) + ')');
    g.addColorStop(0.75, 'rgba(140,220,255,0.05)');
    g.addColorStop(1, 'rgba(140,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(154,216,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 8]);
    ctx.lineDashOffset = t * 26;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    const lock = lerp(f.radius, f.radius * 0.2, easeOutCubic(p));
    ctx.strokeStyle = 'rgba(235,252,255,' + (0.4 + 0.5 * p) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, lock, 0, TAU);
    ctx.stroke();
    ctx.rotate(t * 0.8);
    ctx.strokeStyle = 'rgba(190,240,255,0.72)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.stroke();
      // little snowflake barbs
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 12 + Math.cos(a + 1.2) * 3, Math.sin(a) * 12 + Math.sin(a + 1.2) * 3);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 12 + Math.cos(a - 1.2) * 3, Math.sin(a) * 12 + Math.sin(a - 1.2) * 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFxCryoBurst(f, p) {
    const t = G.state.time;
    const alpha = (1 - p);
    const r = lerp(f.radius * 0.12, f.radius, easeOutCubic(p));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(f.x, f.y);
    const g = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    g.addColorStop(0, 'rgba(220,250,255,' + (0.35 * alpha) + ')');
    g.addColorStop(0.55, 'rgba(130,215,255,' + (0.2 * alpha) + ')');
    g.addColorStop(1, 'rgba(110,190,245,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    for (let ring = 0; ring < 2; ring++) {
      const rr = r * (ring === 0 ? 1.0 : 0.72);
      ctx.strokeStyle = colorA(ring === 0 ? '#dff7ff' : '#8bd8ff', (ring === 0 ? 0.92 : 0.6) * alpha);
      ctx.lineWidth = (ring === 0 ? 4.4 : 2.4) * (0.5 + 0.5 * (1 - p));
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, rr), 0, TAU);
      ctx.stroke();
    }
    // six-armed crystal burst
    ctx.rotate(t * 0.9 + p * 0.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const len = r * (0.98 + 0.06 * Math.sin(t * 12 + i));
      ctx.strokeStyle = 'rgba(235,253,255,' + (0.75 * alpha) + ')';
      ctx.lineWidth = 2.6 * (0.5 + 0.5 * (1 - p));
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
      for (let s = -1; s <= 1; s += 2) {
        const bx = Math.cos(a) * len * 0.62;
        const by = Math.sin(a) * len * 0.62;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a + s * 1.1) * r * 0.12, by + Math.sin(a + s * 1.1) * r * 0.12);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - s * 1.1) * r * 0.12, by + Math.sin(a - s * 1.1) * r * 0.12);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawFx() {
    const s = G.state;
    const list = s.fx;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      let p = 1 - f.life / f.maxLife;
      p = Math.max(0, Math.min(1, p));
      switch (f.type) {
        case 'ring': drawFxRing(f, p); break;
        case 'glow': drawFxGlow(f, p); break;
        case 'build': drawFxBuild(f, p); break;
        case 'cryoPulse': drawFxCryoPulse(f, p); break;
        case 'orbitalCharge': drawFxOrbitalCharge(f, p); break;
        case 'orbitalBeam': drawFxOrbitalBeam(f, p); break;
        case 'novaWarning': drawFxNovaWarning(f, p); break;
        case 'bombFall': drawFxBombFall(f, p); break;
        case 'cryoCharge': drawFxCryoCharge(f, p); break;
        case 'cryoBurst': drawFxCryoBurst(f, p); break;
        default: break;
      }
    }
  }

  // ------------------------------------------------------------------ floating text, reticle, screen FX
  function drawTexts() {
    const s = G.state;
    const list = s.texts;
    if (list.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const ratio = Math.max(0, t.life / t.maxLife);
      const alpha = ratio < 0.35 ? ratio / 0.35 : 1;
      ctx.font = '700 ' + t.size + 'px "Cascadia Mono", Consolas, "Courier New", monospace';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2,5,8,' + (0.8 * alpha) + ')';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = colorA(t.color, alpha);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }

  function drawReticle(x, y, color, radius) {
    const t = G.state.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.strokeStyle = colorA(color, 0.9);
    ctx.lineWidth = 2.0;
    // corner brackets
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      const cx = Math.cos(a) * 28;
      const cy = Math.sin(a) * 28;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(-8, -2);
      ctx.quadraticCurveTo(-8, -8, -2, -8);
      ctx.lineTo(8, -8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = colorA('#ffffff', 0.72);
    ctx.lineWidth = 1.1;
    lineTo(-45, 0, -17, 0);
    lineTo(45, 0, 17, 0);
    lineTo(0, -45, 0, -17);
    lineTo(0, 45, 0, 17);
    fillCircle(0, 0, 2.2, colorA('#ffffff', 0.85));
    ctx.rotate(t * 0.9);
    ctx.strokeStyle = colorA(color, 0.65);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawTargetingOverlay() {
    const s = G.state;
    if (!s.targeting || !s.mouse.inside) return;
    const def = C.SUPERS[s.targeting.type];
    drawReticle(s.mouse.x, s.mouse.y, def.color, def.radius);
  }

  function drawScreenEffects() {
    const s = G.state;
    if (s.flashAlpha > 0.004) {
      ctx.save();
      ctx.fillStyle = colorA(s.flashColor || '#ffffff', Math.min(0.75, s.flashAlpha));
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (s.phase === 'prep' || s.phase === 'wave') {
      const ratio = s.coreMax > 0 ? s.coreHp / s.coreMax : 1;
      if (ratio <= 0.3) {
        const p = 0.5 + 0.5 * Math.sin(s.time * 4.2);
        const alpha = (0.14 + 0.16 * p) * (1 - ratio / 0.3 + 0.25);
        ctx.save();
        const g = ctx.createRadialGradient(W / 2, H / 2, 280, W / 2, H / 2, 680);
        g.addColorStop(0, 'rgba(255,40,40,0)');
        g.addColorStop(0.72, 'rgba(255,40,40,' + (alpha * 0.6) + ')');
        g.addColorStop(1, 'rgba(255,20,20,' + alpha + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
  }

  // ------------------------------------------------------------------ scene renderers
  function drawTitleScene() {
    const s = G.state;
    const world = (Art.stages && Art.stages[G.stage.id]) || { background: Art.background, core: Art.core };
    const core = G.stage.core;
    ctx.drawImage(world.background, 0, 0);
    drawPortalGlow();
    drawParticlesNormal();
    drawParticlesGlow();
    const list = [];
    for (let i = 0; i < s.titleTowers.length; i++) {
      const t = s.titleTowers[i];
      list.push({ y: t.y, kind: 'tower', ref: t });
    }
    list.push({ y: core.y + 44, kind: 'core' });
    list.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.kind === 'tower') {
        const t = item.ref;
        const angle = t.angle + Math.sin(s.time * 0.35 + t.id * 1.9) * 0.08;
        drawTowerEntity(t, angle);
      } else {
        ctx.imageSmoothingEnabled = G.reef.active;
        ctx.drawImage(world.core.canvas, 0, 0, 480, 480, core.x - 120, core.y - 120, 240, 240);
      }
    }
    drawCoreAura();
  }

  function drawActiveScene() {
    const s = G.state;
    const world = (Art.stages && Art.stages[G.stage.id]) || { background: Art.background, core: Art.core };
    const core = G.stage.core;
    ctx.drawImage(world.background, 0, 0);
    const shx = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;
    const shy = s.shake > 0 ? (Math.random() - 0.5) * s.shake : 0;
    ctx.save();
    ctx.translate(shx, shy);

    drawPortalGlow();
    if (!G.reef.active) drawDecals();
    drawGroundOverlays();
    drawBuildGhost();

    // depth-sorted ground layer
    const list = [];
    for (let i = 0; i < s.towers.length; i++) list.push({ y: s.towers[i].y, kind: 'tower', ref: s.towers[i] });
    for (let i = 0; i < s.enemies.length; i++) {
      if (s.enemies[i].kind === 'ground') list.push({ y: s.enemies[i].y, kind: 'enemy', ref: s.enemies[i] });
    }
    list.push({ y: core.y + 44, kind: 'core' });
    list.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.kind === 'tower') drawTowerEntity(item.ref);
      else if (item.kind === 'enemy') drawEnemy(item.ref);
      else {
        ctx.imageSmoothingEnabled = G.reef.active;
        ctx.drawImage(world.core.canvas, 0, 0, 480, 480, core.x - 120, core.y - 120, 240, 240);
      }
    }
    drawCoreAura();

    // flyers above ground
    const flyers = [];
    for (let i = 0; i < s.enemies.length; i++) {
      if (s.enemies[i].kind === 'air') flyers.push(s.enemies[i]);
    }
    flyers.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < flyers.length; i++) drawEnemy(flyers[i]);

    drawBeams();
    drawTracers();
    drawProjectiles();
    drawParticlesNormal();
    drawParticlesGlow();
    drawFx();
    drawHealthBars();
    drawTexts();
    if (s.targeting) {
      // ground footprint reticle (range circle itself lives in overlays)
      drawTargetingOverlay();
    }
    ctx.restore();
    drawScreenEffects();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.setLineDash([]);
    ctx.clearRect(0, 0, W, H);
    if (G.state.phase === 'title') drawTitleScene();
    else drawActiveScene();
  }

  // ------------------------------------------------------------------ frame loop & boot
  function frame(now) {
    window.requestAnimationFrame(frame);
    const raw = Math.min(0.05, Math.max(0, (now - G.lastFrame) / 1000));
    G.lastFrame = now;
    const s = G.state;
    if (s.phase === 'title') {
      G.updateTitle(raw);
    } else if (!s.paused && (s.phase === 'prep' || s.phase === 'wave')) {
      let remaining = raw * s.speed;
      let guard = 0;
      while (remaining > 0.00001 && guard++ < 12) {
        const dt = Math.min(remaining, 1 / 60);
        G.update(dt);
        remaining -= dt;
        if (G.state.phase === 'victory' || G.state.phase === 'defeat') break;
      }
    }
    G.updateHUD(now);
    render();
  }

  G.boot = async function () {
    fitStage();
    window.addEventListener('resize', fitStage);
    G.dom.app = document.getElementById('app');
    G.booted = false;
    G.bootStarted = true;
    Art.generateCore();
    Art.generateTowers();
    Art.generatePortrait();
    await Art.loadCreativeSheets();
    Art.generateBossSheets();
    Art.generateWorlds();
    G.initUI();
    G.enterTitle();
    window.__STARFALL__ = G;
    G.lastFrame = performance.now();
    G.booted = true;
    window.requestAnimationFrame(frame);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', G.boot);
  } else {
    G.boot();
  }
})();
