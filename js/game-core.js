/* STARFALL // OUTPOST KESTREL — simulation core
 * Owns state, path model, combat, waves, towers, superweapons and all math.
 * UI and rendering are layered on in game-ui.js and game-render.js.
 */
(function () {
  'use strict';
  const C = window.SF_CONFIG;
  const Art = window.Art;
  const G = window.G = window.G || {};
  const W = C.MAP_W;
  const H = C.MAP_H;
  const TAU = Math.PI * 2;

  G.C = C;
  G.Art = Art;
  G.W = W;
  G.H = H;
  G.audio = new window.AudioEngine();
  G.selectedDifficulty = 'veteran';
  G.selectedStageId = C.DEFAULT_STAGE;

  // ------------------------------------------------------------------ math helpers
  const clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const rand = function (a, b) { return a + Math.random() * (b - a); };
  const randInt = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
  const pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  function pickWeighted(sources) {
    let total = 0;
    for (let i = 0; i < sources.length; i++) total += sources[i].weight || 1;
    let roll = Math.random() * Math.max(0.0001, total);
    for (let i = 0; i < sources.length; i++) {
      roll -= sources[i].weight || 1;
      if (roll <= 0) return sources[i];
    }
    return sources[sources.length - 1];
  }
  const dist2 = function (x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };
  function angleDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }
  function normalizeAngle(a) {
    a %= TAU;
    if (a > Math.PI) a -= TAU;
    if (a < -Math.PI) a += TAU;
    return a;
  }
  function turnToward(cur, target, maxStep) {
    const d = angleDiff(cur, target);
    if (Math.abs(d) <= maxStep) return normalizeAngle(target);
    return normalizeAngle(cur + Math.sign(d) * maxStep);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtCountdown(sec) {
    sec = Math.max(0, Math.ceil(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  G.clamp = clamp;
  G.lerp = lerp;
  G.rand = rand;
  G.randInt = randInt;
  G.angleDiff = angleDiff;
  G.normalizeAngle = normalizeAngle;
  G.turnToward = turnToward;
  G.pad2 = pad2;
  G.fmtTime = fmtTime;
  G.fmtCountdown = fmtCountdown;

  // ------------------------------------------------------------------ path model (Catmull-Rom, same as world.js)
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

  G.routeSamples = stage => catmull(stage.path, 24);
  const PATH_START = 84;
  let stagePathDense = [];
  let stagePathCum = [0];
  let stagePathTotal = 0;

  G.setStage = function (stageId) {
    const stage = C.STAGES[stageId] || C.STAGES[C.DEFAULT_STAGE];
    G.stage = stage;
    G.stageId = stage.id;
    const raw = G.routeSamples(stage);
    const out = [];
    let prev = null;
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 0.01) continue;
      out.push([p[0], p[1]]);
      prev = p;
    }
    stagePathDense = out;
    stagePathCum = [0];
    for (let i = 1; i < out.length; i++) {
      stagePathCum[i] = stagePathCum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    }
    stagePathTotal = stagePathCum[stagePathCum.length - 1];
    G.pathSamples = stagePathDense;
    G.pathTotal = stagePathTotal;
    G.pathLength = stagePathTotal;
    return stage;
  };

  function pathPointRaw(dist) {
    dist = clamp(dist, 0, stagePathTotal);
    let lo = 0;
    let hi = stagePathCum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (stagePathCum[mid] <= dist) lo = mid;
      else hi = mid;
    }
    const a = stagePathDense[lo];
    const b = stagePathDense[Math.min(stagePathDense.length - 1, lo + 1)];
    const t = clamp((dist - stagePathCum[lo]) / Math.max(0.000001, stagePathCum[lo + 1] - stagePathCum[lo]), 0, 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function pathPoint(dist) {
    dist = clamp(dist, 0, stagePathTotal);
    let lo = 0;
    let hi = stagePathCum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (stagePathCum[mid] <= dist) lo = mid;
      else hi = mid;
    }
    const a = stagePathDense[lo];
    const b = stagePathDense[Math.min(stagePathDense.length - 1, lo + 1)];
    const t = clamp((dist - stagePathCum[lo]) / Math.max(0.000001, stagePathCum[lo + 1] - stagePathCum[lo]), 0, 1);
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const p0 = pathPointRaw(Math.max(0, dist - 4));
    const p1 = pathPointRaw(Math.min(stagePathTotal, dist + 4));
    return { x: x, y: y, angle: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) };
  }
  G.pathPoint = pathPoint;
  G.PATH_START = PATH_START;
  G.getWave = function (waveNumber) { return C.getWaveFor(G.stage, waveNumber); };
  G.waveCount = function () { return G.stage.waves.length; };

  G.angleTowardPath = function (padIndex) {
    const pad = G.stage.pads[padIndex];
    const px = pad.x;
    const py = pad.y - 6;
    let best = 1e9;
    let bx = 0, by = 0;
    for (let i = 0; i < stagePathDense.length; i += 2) {
      const d = dist2(px, py, stagePathDense[i][0], stagePathDense[i][1]);
      if (d < best) { best = d; bx = stagePathDense[i][0]; by = stagePathDense[i][1]; }
    }
    return Math.atan2(by - py, bx - px);
  };

  G.padAt = function (x, y) {
    let best = -1;
    let bestD = 50 * 50;
    const pads = G.stage.pads;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      const d = dist2(x, y, p.x, p.y);
      if (d <= bestD) { bestD = d; best = i; }
    }
    return best;
  };

  G.setStage(G.selectedStageId);

  // ------------------------------------------------------------------ state
  function baseState(phase) {
    return {
      phase: phase || 'title',
      paused: false,
      speed: 1,
      difficulty: G.selectedDifficulty,
      stageId: G.selectedStageId,
      time: 0,
      credits: 0,
      coreHp: 0,
      coreMax: 0,
      waveIndex: 1,
      endless: false,
      waveDef: null,
      waveTime: 0,
      prepTimer: 0,
      prepMax: 0,
      spawnQueue: [],
      waveTotalEver: 0,
      bossAnnounced: false,
      towers: [],
      titleTowers: [],
      enemies: [],
      projectiles: [],
      particles: [],
      texts: [],
      fx: [],
      decals: [],
      tracers: [],
      scheduled: [],
      cooldowns: { orbital: 0, nova: 0, cryo: 0 },
      cooldownMax: {
        orbital: C.SUPERS.orbital.cooldown,
        nova: C.SUPERS.nova.cooldown,
        cryo: C.SUPERS.cryo.cooldown,
      },
      padTower: new Array(G.stage.pads.length).fill(null),
      selectedTowerId: null,
      selectedPad: null,
      buildType: null,
      targeting: null,
      hoverPad: null,
      preview: null,
      mouse: { x: 545, y: 418, inside: false },
      stats: { kills: 0, creditsEarned: 0, damage: 0, towersBuilt: 0, upgrades: 0, supersUsed: 0, leaks: 0, wavesCleared: 0, timePlayed: 0 },
      killsByType: {},
      shake: 0,
      flashAlpha: 0,
      flashColor: '#ffffff',
      coreFlash: 0,
      nextTowerId: 1,
      nextEnemyId: 1,
      nextProjectileId: 1,
      ambientTimer: 0.15,
      ending: false,
    };
  }
  G.baseState = baseState;

  function makeDemoTowers(s) {
    let layout = null;
    if (G.stage.id === 'kestrel') {
      layout = [
        [0, 'prism', 2, 0.12], [1, 'hammer', 2, -0.1], [3, 'cryo', 1, 0.22], [4, 'vulcan', 2, 0.0],
        [5, 'prism', 1, 0.1], [6, 'vulcan', 2, -0.1], [8, 'hammer', 2, 0.12], [9, 'cryo', 2, 0.1],
        [10, 'hammer', 1, 0.0], [11, 'vulcan', 2, 0.1], [12, 'vulcan', 1, -0.1], [13, 'cryo', 1, 0.1],
      ];
    } else {
      const types = ['hammer', 'vulcan', 'cryo', 'prism', 'vulcan', 'prism', 'cryo', 'hammer', 'prism', 'vulcan', 'cryo', 'hammer', 'vulcan', 'prism'];
      layout = [];
      for (let i = 0; i < G.stage.pads.length; i++) {
        layout.push([i, types[i % types.length], i % 3 === 0 ? 2 : 1, (i % 5 - 2) * 0.04]);
      }
    }
    for (let i = 0; i < layout.length; i++) {
      const it = layout[i];
      const pad = G.stage.pads[it[0]];
      if (!pad) continue;
      const home = G.angleTowardPath(it[0]) + it[3];
      s.titleTowers.push({
        id: -(i + 1), type: it[1], level: it[2], padIndex: it[0],
        x: pad.x, y: pad.y, pivotX: pad.x, pivotY: pad.y - 6,
        angle: home, homeAngle: home, cool: 99, recoil: 0, flash: 0, invested: 0,
      });
    }
  }

  function createTitleState() {
    const s = baseState('title');
    makeDemoTowers(s);
    const theme = Art.themes && Art.themes[G.stage.themeId];
    const sources = theme && theme.ambient ? theme.ambient : [{ x: 24, y: 505, palette: 'purple', weight: 1 }];
    for (let i = 0; i < 20; i++) {
      const src = pickWeighted(sources);
      s.particles.push(makeEmber(src.x + rand(-14, 22), src.y + rand(-26, 26), src.palette, rand(0, 3)));
    }
    return s;
  }

  G.state = createTitleState();

  // ------------------------------------------------------------------ audio helpers
  G.panForX = function (x) {
    return clamp(((x / W) * 2 - 1) * 0.55, -0.75, 0.75);
  };
  G.sfx = function (name, x, opts) {
    if (x == null) return;
    if (!opts) opts = {};
    if (opts.pan == null) opts.pan = G.panForX(x);
    G.audio.play(name, opts);
  };

  // ------------------------------------------------------------------ wave helpers
  function waveTotal(waveDef) {
    let n = 0;
    for (let i = 0; i < waveDef.groups.length; i++) n += waveDef.groups[i].count;
    return n;
  }
  function waveHasBoss(waveDef) {
    for (let i = 0; i < waveDef.groups.length; i++) {
      if (C.ENEMIES[waveDef.groups[i].type].boss) return true;
    }
    return false;
  }
  function waveCompCounts(waveDef) {
    const counts = {};
    for (let i = 0; i < waveDef.groups.length; i++) {
      const grp = waveDef.groups[i];
      counts[grp.type] = (counts[grp.type] || 0) + grp.count;
    }
    return counts;
  }
  G.waveTotal = waveTotal;
  G.waveHasBoss = waveHasBoss;
  G.waveCompCounts = waveCompCounts;

  function buildQueue(waveDef, waveNum) {
    const diff = C.DIFFICULTY[G.state.difficulty];
    const bal = G.stage.balance || {};
    const hpMul = C.hpScaleForWave(waveNum) * diff.hp * (bal.hp || 1);
    const speedMul = diff.speed * (bal.speed || 1);
    const q = [];
    for (let i = 0; i < waveDef.groups.length; i++) {
      const grp = waveDef.groups[i];
      for (let k = 0; k < grp.count; k++) {
        q.push({ time: grp.delay + k * grp.interval, type: grp.type, hpMul: hpMul, speedMul: speedMul });
      }
    }
    q.sort(function (a, b) { return a.time - b.time; });
    return q;
  }

  G.currentHpMul = function () {
    const s = G.state;
    const diff = C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran;
    const bal = G.stage.balance || {};
    return C.hpScaleForWave(s.waveIndex) * diff.hp * (bal.hp || 1);
  };

  // ------------------------------------------------------------------ lifecycle
  G.enterTitle = function (stageId) {
    if (stageId && C.STAGES[stageId]) G.selectedStageId = stageId;
    if (G.selectedStageId && C.STAGES[G.selectedStageId]) G.setStage(G.selectedStageId);
    else G.setStage(C.DEFAULT_STAGE);
    G.state = createTitleState();
    G.audio.setIntensity(0);
    G.audio.setDucked(false);
    if (G.onEnterTitle) G.onEnterTitle();
  };

  G.setTitleStage = function (stageId) {
    if (!C.STAGES[stageId] || G.state.phase !== 'title') return;
    G.selectedStageId = stageId;
    G.setStage(stageId);
    G.state = createTitleState();
    if (G.audio.ctx) G.audio.play('select');
    if (G.onTitleStageChanged) G.onTitleStageChanged();
  };

  G.startSession = function (diffId, stageId) {
    if (diffId) G.selectedDifficulty = diffId;
    if (stageId && C.STAGES[stageId]) G.selectedStageId = stageId;
    if (!G.stage || G.stage.id !== G.selectedStageId) G.setStage(G.selectedStageId);
    const diff = C.DIFFICULTY[G.selectedDifficulty] || C.DIFFICULTY.veteran;
    const stage = G.stage;
    const bal = stage.balance || {};
    G.audio.init();
    G.audio.setDucked(false);
    G.audio.setIntensity(0);
    G.audio.startMusic();
    const s = baseState('prep');
    s.stageId = stage.id;
    s.difficulty = diff.id;
    s.credits = diff.credits + (bal.credits || 0);
    s.coreHp = Math.max(1, diff.core + (bal.core || 0));
    s.coreMax = s.coreHp;
    s.waveIndex = 1;
    s.waveDef = G.getWave(1);
    s.prepMax = Math.max(6, diff.prep + (bal.prep || 0));
    s.prepTimer = s.prepMax;
    G.state = s;
    if (G.onSessionStart) G.onSessionStart();
  };

  G.restartSession = function () {
    G.audio.setDucked(false);
    G.startSession(G.state.difficulty, G.state.stageId || G.selectedStageId);
  };

  G.quitToTitle = function () {
    G.audio.setDucked(false);
    G.enterTitle(G.state.stageId || G.selectedStageId);
  };

  G.toggleSpeed = function () {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    s.speed = s.speed === 1 ? 2 : 1;
    if (G.audio.ctx) G.audio.play('ui');
    if (G.syncControls) G.syncControls();
  };

  G.togglePause = function (force) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    const want = force == null ? !s.paused : !!force;
    if (want === s.paused) return;
    s.paused = want;
    G.audio.setDucked(want);
    if (want) {
      if (G.audio.ctx) G.audio.play('ui');
      if (G.onPauseShown) G.onPauseShown();
    } else {
      if (G.audio.ctx) G.audio.play('ui');
      if (G.onPauseHidden) G.onPauseHidden();
    }
    if (G.syncControls) G.syncControls();
  };

  G.toggleMute = function () {
    G.audio.init();
    G.audio.toggleMute();
    if (G.syncControls) G.syncControls();
  };

  G.setDifficulty = function (id) {
    if (!C.DIFFICULTY[id]) return;
    G.selectedDifficulty = id;
    if (G.state.phase === 'title') G.state.difficulty = id;
    if (G.audio.ctx) G.audio.play('ui');
    if (G.syncTitle) G.syncTitle();
  };

  G.showEnd = function (victory) {
    const s = G.state;
    if (s.ending) return;
    s.ending = true;
    s.phase = victory ? 'victory' : 'defeat';
    s.paused = false;
    s.targeting = null;
    s.buildType = null;
    s.selectedTowerId = null;
    s.selectedPad = null;
    s.speed = 1;
    G.audio.setIntensity(0);
    G.audio.setDucked(true);
    G.audio.play(victory ? 'victory' : 'defeat');
    if (G.onGameEnd) G.onGameEnd(victory);
  };

  G.continueEndless = function () {
    const s = G.state;
    if (s.phase !== 'victory' || s.endless) return;
    s.endless = true;
    s.waveIndex = G.stage.waves.length + 1;
    s.waveDef = G.getWave(s.waveIndex);
    s.phase = 'prep';
    s.ending = false;
    s.prepMax = Math.max(6, C.DIFFICULTY[s.difficulty].prep + ((G.stage.balance && G.stage.balance.prep) || 0));
    s.prepTimer = s.prepMax;
    s.waveTime = 0;
    s.spawnQueue = [];
    s.waveTotalEver = 0;
    s.enemies = [];
    s.projectiles = [];
    s.tracers = [];
    s.targeting = null;
    s.buildType = null;
    s.ending = false;
    G.audio.setDucked(false);
    G.audio.setIntensity(0);
    if (G.onContinueEndless) G.onContinueEndless();
  };

  // ------------------------------------------------------------------ selection & construction
  G.selectTower = function (id) {
    const s = G.state;
    const t = s.towers.find(function (x) { return x.id === id; });
    if (!t) return;
    s.selectedTowerId = id;
    s.selectedPad = null;
    s.buildType = null;
    s.targeting = null;
    G.afterSelection();
  };

  G.selectPad = function (padIdx) {
    const s = G.state;
    s.selectedTowerId = null;
    s.selectedPad = padIdx;
    s.buildType = null;
    s.targeting = null;
    G.afterSelection();
  };

  G.deselect = function () {
    const s = G.state;
    s.selectedTowerId = null;
    s.selectedPad = null;
    G.afterSelection();
  };

  G.afterSelection = function () {
    if (G.refreshDossier) G.refreshDossier();
    if (G.refreshPointerHint) G.refreshPointerHint();
    if (G.updateCardStates) G.updateCardStates();
    if (G.syncCursor) G.syncCursor();
  };

  G.selectBuild = function (type) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    if (s.paused) return;
    if (!C.TOWERS[type]) return;
    s.targeting = null;
    s.selectedTowerId = null;
    s.selectedPad = null;
    s.buildType = s.buildType === type ? null : type;
    if (G.audio.ctx) G.audio.play(s.buildType ? 'select' : 'ui');
    G.afterSelection();
  };

  G.escapeAction = function () {
    const s = G.state;
    if (s.targeting) {
      s.targeting = null;
      if (G.audio.ctx) G.audio.play('ui');
      G.afterSelection();
      return 'cancel';
    }
    if (s.buildType) {
      s.buildType = null;
      if (G.audio.ctx) G.audio.play('ui');
      G.afterSelection();
      return 'cancel';
    }
    if (s.selectedTowerId != null || s.selectedPad != null) {
      s.selectedTowerId = null;
      s.selectedPad = null;
      if (G.audio.ctx) G.audio.play('ui');
      G.afterSelection();
      return 'deselect';
    }
    return 'none';
  };

  G.handleMapClick = function (x, y, shift) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    if (s.paused) return;
    if (s.targeting) {
      if (s.phase === 'wave') {
        G.executeSuperAt(x, y);
      } else {
        G.audio.play('error');
      }
      return;
    }
    const padIdx = G.padAt(x, y);
    if (s.buildType) {
      if (padIdx >= 0) {
        if (s.padTower[padIdx]) {
          G.selectTower(s.padTower[padIdx].id);
          G.audio.play('error');
        } else {
          G.attemptBuild(padIdx, shift);
        }
      } else {
        G.audio.play('error');
      }
      return;
    }
    if (padIdx >= 0) {
      const t = s.padTower[padIdx];
      if (t) {
        G.selectTower(t.id);
        if (G.audio.ctx) G.audio.play('select');
      } else {
        G.selectPad(padIdx);
        if (G.audio.ctx) G.audio.play('select');
      }
    } else if (s.selectedTowerId != null || s.selectedPad != null) {
      G.deselect();
    }
  };

  G.attemptBuild = function (padIdx, keepMode) {
    const s = G.state;
    const type = s.buildType;
    if (!type) return false;
    if (s.padTower[padIdx]) { G.audio.play('error'); return false; }
    const tdef = C.TOWERS[type];
    const lvl = tdef.levels[0];
    if (s.credits < lvl.cost) {
      G.audio.play('error');
      if (G.feed) G.feed('Insufficient credits — ' + tdef.name + ' needs ' + lvl.cost + ' CR.', 'warn', 'RIG');
      return false;
    }
    const pad = G.stage.pads[padIdx];
    s.credits -= lvl.cost;
    s.stats.towersBuilt++;
    const tower = {
      id: s.nextTowerId++,
      type: type,
      level: 0,
      padIndex: padIdx,
      x: pad.x, y: pad.y,
      pivotX: pad.x, pivotY: pad.y - 6,
      angle: G.angleTowardPath(padIdx),
      homeAngle: G.angleTowardPath(padIdx),
      cool: 0.25,
      targetId: null,
      ramp: 0,
      laserRays: [],
      invested: lvl.cost,
      flash: 0,
      recoil: 0,
      sparkT: 0,
      soundT: 0,
      kills: 0,
    };
    s.towers.push(tower);
    s.padTower[padIdx] = tower;
    if (!keepMode) s.buildType = null;
    s.selectedTowerId = tower.id;
    s.selectedPad = null;
    s.targeting = null;
    const accent = tdef.accent;
    s.fx.push({ type: 'build', x: pad.x, y: pad.y, color: accent, life: 0.65, maxLife: 0.65 });
    G.emitSparks(pad.x, pad.y - 4, 14, ['255,205,120', '255,240,210', '150,230,255'], 40, 190, { life: 0.5, size: 1.5, grav: 90 });
    G.emitSmoke(pad.x, pad.y - 2, 5, { rgb: '125,138,148', speed: 36, size: 5, life: 0.7 });
    G.audio.play('build', { pan: G.panForX(pad.x) });
    if (G.feed) G.feed(tdef.name + ' Mk I deployed on pad ' + pad2(padIdx + 1) + '.', 'good', 'RIG');
    G.afterSelection();
    return true;
  };

  G.upgradeSelected = function () {
    const s = G.state;
    if (s.selectedTowerId == null) return false;
    const t = s.towers.find(function (x) { return x.id === s.selectedTowerId; });
    if (!t) return false;
    const tdef = C.TOWERS[t.type];
    if (t.level >= 2) {
      G.audio.play('error');
      return false;
    }
    const next = tdef.levels[t.level + 1];
    if (s.credits < next.upgradeCost) {
      G.audio.play('error');
      if (G.feed) G.feed('Insufficient credits — ' + next.name + ' needs ' + next.upgradeCost + ' CR.', 'warn', 'RIG');
      return false;
    }
    s.credits -= next.upgradeCost;
    t.invested += next.upgradeCost;
    t.level++;
    t.ramp = 0;
    t.flash = 0.2;
    s.stats.upgrades++;
    const accent = tdef.accent;
    s.fx.push({ type: 'build', x: t.x, y: t.y, color: accent, life: 0.7, maxLife: 0.7 });
    G.emitSparks(t.x, t.y - 10, 20, ['255,205,120', '255,240,210', '150,230,255'], 50, 230, { life: 0.55, size: 1.6, grav: 80 });
    G.emitSmoke(t.x, t.y - 4, 5, { rgb: '140,150,160', speed: 30, size: 5, life: 0.65 });
    G.audio.play('upgrade', { pan: G.panForX(t.x) });
    if (G.feed) G.feed(tdef.name + ' upgraded to ' + next.name + '.', 'good', 'RIG');
    G.afterSelection();
    return true;
  };

  G.sellSelected = function () {
    const s = G.state;
    if (s.selectedTowerId == null) return false;
    const idx = s.towers.findIndex(function (x) { return x.id === s.selectedTowerId; });
    if (idx < 0) return false;
    const t = s.towers[idx];
    const tdef = C.TOWERS[t.type];
    const refund = Math.floor(t.invested * C.SELL_REFUND);
    s.credits += refund;
    s.towers.splice(idx, 1);
    s.padTower[t.padIndex] = null;
    s.selectedTowerId = null;
    s.selectedPad = t.padIndex;
    G.emitSparks(t.x, t.y - 6, 12, ['180,195,205', '255,205,120'], 30, 160, { life: 0.5, size: 1.5, grav: 120 });
    G.emitSmoke(t.x, t.y, 6, { rgb: '115,125,135', speed: 35, size: 7, life: 0.8 });
    G.audio.play('sell', { pan: G.panForX(t.x) });
    if (G.feed) G.feed(tdef.name + ' salvaged for +' + refund + ' CR.', 'info', 'RIG');
    G.afterSelection();
    return true;
  };

  // ------------------------------------------------------------------ superweapons
  G.armSuper = function (type) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    if (s.paused) return;
    const def = C.SUPERS[type];
    if (!def) return;
    if (s.phase !== 'wave') {
      G.audio.play('error');
      if (G.feed) G.feed('Orbital Command: standby until hostiles enter the sector.', 'warn', 'ORBITAL');
      return;
    }
    if (s.cooldowns[type] > 0) {
      G.audio.play('error');
      return;
    }
    if (s.targeting && s.targeting.type === type) {
      s.targeting = null;
      if (G.audio.ctx) G.audio.play('ui');
      G.afterSelection();
      return;
    }
    s.targeting = { type: type, radius: def.radius };
    s.buildType = null;
    s.selectedTowerId = null;
    s.selectedPad = null;
    if (G.audio.ctx) G.audio.play('select');
    G.afterSelection();
  };

  G.executeSuperAt = function (x, y) {
    const s = G.state;
    const t = s.targeting;
    if (!t || s.phase !== 'wave') return;
    const type = t.type;
    const def = C.SUPERS[type];
    const sx = clamp(x, 26, W - 26);
    const sy = clamp(y, 26, H - 26);
    const wave = s.waveIndex;
    s.targeting = null;
    s.cooldowns[type] = def.cooldown;
    s.stats.supersUsed++;
    if (type === 'orbital') {
      const charge = 0.9;
      s.fx.push({ type: 'orbitalCharge', x: sx, y: sy, radius: def.radius, life: charge, maxLife: charge });
      G.audio.play('orbitalCharge', { pan: G.panForX(sx) });
      if (G.feed) G.feed('ODIN LANCE — firing solution locked.', 'super', 'ORBITAL');
      G.schedule(charge, function () { G.doOrbitalImpact(sx, sy, wave); });
    } else if (type === 'nova') {
      const bombs = [];
      for (let i = 0; i < def.bombs; i++) {
        let bx = sx;
        let by = sy;
        if (i > 0) {
          const a = Math.random() * TAU;
          const r = Math.sqrt(Math.random()) * def.radius * 0.8;
          bx = clamp(sx + Math.cos(a) * r, 24, W - 24);
          by = clamp(sy + Math.sin(a) * r, 24, H - 24);
        }
        bombs.push({ x: bx, y: by, t: 0.85 + i * 0.2 + Math.random() * 0.05 });
      }
      const totalLife = 0.85 + (def.bombs - 1) * 0.2 + 1.05;
      s.fx.push({ type: 'novaWarning', x: sx, y: sy, radius: def.radius, bombs: bombs, life: totalLife, maxLife: totalLife });
      G.audio.play('novaBeacon', { pan: G.panForX(sx) });
      if (G.feed) G.feed('NOVA BARRAGE — eight warheads inbound.', 'super', 'ORBITAL');
      for (let i = 0; i < bombs.length; i++) {
        (function (b) {
          G.schedule(Math.max(0.05, b.t - 0.38), function () {
            s.fx.push({ type: 'bombFall', x: b.x, y: b.y, radius: def.bombRadius, life: 0.38, maxLife: 0.38 });
            G.sfx('bombDrop', b.x);
          });
          G.schedule(b.t, function () { G.doBombImpact(b.x, b.y, wave); });
        })(bombs[i]);
      }
    } else if (type === 'cryo') {
      const charge = 0.5;
      s.fx.push({ type: 'cryoCharge', x: sx, y: sy, radius: def.radius, life: charge, maxLife: charge });
      G.audio.play('cryoPulse', { pan: G.panForX(sx), vol: 0.65 });
      if (G.feed) G.feed('ABSOLUTE ZERO — cryo warhead away.', 'super', 'ORBITAL');
      G.schedule(charge, function () { G.doCryoBurst(sx, sy, wave); });
    }
    G.afterSelection();
  };

  G.doOrbitalImpact = function (x, y, wave) {
    const s = G.state;
    const def = C.SUPERS.orbital;
    const radius = def.radius;
    const dmg = def.damageBase + def.damagePerWave * wave;
    const before = s.stats.kills;
    const list = s.enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= radius + e.def.radius * 0.35) {
        const fall = 1 - 0.25 * Math.min(1, d / radius);
        G.damageEnemy(e, dmg * fall, 'orbital');
      }
    }
    const killed = s.stats.kills - before;
    s.fx.push({ type: 'orbitalBeam', x: x, y: y, radius: radius, life: 0.86, maxLife: 0.86 });
    s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.22, r1: radius * 1.35, color: '#bff4ff', width: 5.5, life: 0.58, maxLife: 0.58 });
    s.fx.push({ type: 'glow', x: x, y: y, r: radius * 0.95, color: '#bff4ff', life: 0.38, maxLife: 0.38 });
    G.schedule(0.13, function () { s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.32, r1: radius * 1.95, color: '#65e6ff', width: 2.6, life: 0.7, maxLife: 0.7 }); });
    G.schedule(0.27, function () { s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.4, r1: radius * 2.4, color: '#ffd27a', width: 1.7, life: 0.75, maxLife: 0.75 }); });
    G.emitSparks(x, y, 58, ['190,246,255', '255,255,255', '255,220,140', '120,200,255'], 100, 640, { life: 0.72, size: 1.9, grav: 130 });
    G.emitFire(x, y, 20, { speed: 260, size: 16, life: 0.72, spread: 0.85 });
    G.emitSmoke(x, y, 15, { rgb: '72,82,92', speed: 120, size: 15, life: 1.7, spread: 1.4 });
    G.emitDebris(x, y, 18, ['60,66,72', '35,40,46', '92,82,72'], 130, 430, { size: 3.0, life: 1.1 });
    G.addDecal({ type: 'scorch', x: x, y: y, r: radius * 0.95, life: 38, maxLife: 38, alpha: 0.88 });
    G.addDecal({ type: 'orbitalMark', x: x, y: y, r: radius * 0.55, life: 16, maxLife: 16, alpha: 0.5 });
    s.shake = Math.max(s.shake, 20);
    s.flashAlpha = Math.max(s.flashAlpha, 0.58);
    s.flashColor = '#c8f7ff';
    G.audio.play('orbitalImpact', { pan: G.panForX(x), vol: 1 });
    if (G.feed) G.feed(killed > 0 ? 'ODIN LANCE — ' + killed + ' hostile' + (killed > 1 ? 's' : '') + ' obliterated.' : 'ODIN LANCE — no hostiles in the kill zone.', killed > 0 ? 'super' : 'info', 'ORBITAL');
  };

  G.doBombImpact = function (x, y, wave) {
    const s = G.state;
    const def = C.SUPERS.nova;
    const radius = def.bombRadius;
    const dmg = def.damageBase + def.damagePerWave * wave;
    const list = s.enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      if (d <= radius + e.def.radius * 0.35) {
        const fall = 1 - 0.3 * Math.min(1, d / radius);
        G.damageEnemy(e, dmg * fall * G.armorFactor(e, 0.35), 'nova');
      }
    }
    s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.2, r1: radius * 1.25, color: '#ffd27a', width: 3.2, life: 0.36, maxLife: 0.36 });
    s.fx.push({ type: 'glow', x: x, y: y, r: radius * 1.12, color: '#ffbb66', life: 0.28, maxLife: 0.28 });
    G.emitSparks(x, y, 17, ['255,210,120', '255,150,60', '255,240,200'], 80, 430, { life: 0.5, size: 1.7, grav: 140 });
    G.emitFire(x, y, 10, { speed: 150, size: 10, life: 0.46, spread: 1.1 });
    G.emitSmoke(x, y, 8, { rgb: '86,84,82', speed: 55, size: 11, life: 1.15, spread: 1.25 });
    G.emitDebris(x, y, 8, ['55,50,46', '82,72,62', '30,30,32'], 80, 340, { size: 2.4, life: 0.8 });
    G.addDecal({ type: 'scorch', x: x, y: y, r: radius * 0.8, life: 24, maxLife: 24, alpha: 0.6 });
    s.shake = Math.max(s.shake, 6);
    G.audio.play('bombExplode', { pan: G.panForX(x) });
  };

  G.doCryoBurst = function (x, y, wave) {
    const s = G.state;
    const def = C.SUPERS.cryo;
    const radius = def.radius;
    const dmg = def.damageBase + def.damagePerWave * wave;
    const list = s.enemies.slice();
    let hit = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.def.radius * 0.35) {
        hit++;
        G.applyFreeze(e, def.freeze);
        G.damageEnemy(e, dmg * G.armorFactor(e, 0.25), 'cryoSuper');
      }
    }
    s.fx.push({ type: 'cryoBurst', x: x, y: y, radius: radius, life: 0.85, maxLife: 0.85 });
    s.fx.push({ type: 'glow', x: x, y: y, r: radius * 0.55, color: '#dffaff', life: 0.36, maxLife: 0.36 });
    G.emitIce(x, y, 64, ['190,240,255', '255,255,255', '120,200,255'], 100, 550, { size: 2.7, life: 1.15 });
    G.emitSmoke(x, y, 11, { rgb: '150,210,240', speed: 80, size: 13, life: 1.25, spread: 1.4 });
    G.addDecal({ type: 'frost', x: x, y: y, r: radius * 0.92, life: 17, maxLife: 17, alpha: 0.46 });
    s.shake = Math.max(s.shake, 10);
    s.flashAlpha = Math.max(s.flashAlpha, 0.34);
    s.flashColor = '#bdefff';
    G.audio.play('cryoStorm', { pan: G.panForX(x), vol: 1 });
    if (G.feed) G.feed(hit > 0 ? 'ABSOLUTE ZERO — ' + hit + ' hostile' + (hit > 1 ? 's' : '') + ' frozen solid.' : 'ABSOLUTE ZERO — blast zone clear.', hit > 0 ? 'super' : 'info', 'ORBITAL');
  };

  G.schedule = function (delay, fn) {
    G.state.scheduled.push({ time: G.state.time + Math.max(0, delay), fn: fn, done: false });
  };

  function runScheduled() {
    const s = G.state;
    let guard = 0;
    while (guard++ < 256) {
      let next = null;
      for (let i = 0; i < s.scheduled.length; i++) {
        const a = s.scheduled[i];
        if (!a.done && a.time <= s.time + 0.000001) {
          if (!next || a.time < next.time) next = a;
        }
      }
      if (!next) break;
      next.done = true;
      try { next.fn(); } catch (err) { /* keep simulation alive */ console.error(err); }
      if (s.phase === 'victory' || s.phase === 'defeat') break;
    }
    s.scheduled = s.scheduled.filter(function (a) { return !a.done; });
  }

  function updateCooldowns(dt) {
    const s = G.state;
    const ids = C.SUPER_ORDER;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (s.cooldowns[id] > 0) {
        const prev = s.cooldowns[id];
        s.cooldowns[id] = Math.max(0, prev - dt);
        if (prev > 0 && s.cooldowns[id] <= 0 && s.phase === 'wave') {
          G.audio.play('ready', { vol: 0.7 });
          if (G.feed) G.feed(C.SUPERS[id].name + ' is ready.', 'super', 'ORBITAL');
        }
      }
    }
  }

  // ------------------------------------------------------------------ enemy creation & movement
  G.enemyLift = function (e) {
    if (e.kind !== 'air') return 0;
    const t = G.state.time;
    const base = e.type === 'leviathan' ? 12 : 7;
    const bob = Math.sin(t * (e.type === 'leviathan' ? 3.3 : 4.7) + e.bob) * (e.type === 'leviathan' ? 3.2 : 2.1);
    return base + bob;
  };

  G.aimPoint = function (e) {
    return { x: e.x, y: e.y - G.enemyLift(e) };
  };

  G.muzzlePoint = function (t) {
    const art = Art.towers[t.type][t.level];
    const m = art.muzzle || 46;
    const kick = (t.recoil || 0) * (t.type === 'hammer' ? 2.2 : 1.2);
    return { x: t.pivotX + Math.cos(t.angle) * (m - kick), y: t.pivotY + Math.sin(t.angle) * (m - kick) };
  };

  // Match the ortho projection and barrel spacing of the Solar Reef meshes.
  G.ports = function(t) {
    const rack=t.type==='hammer', l=t.level, st=C.TOWERS[t.type].levels[l];
    const count=rack?st.tubes:st.barrels, n=count/2;
    const a=t.angle, cs=Math.cos(a), sn=Math.sin(a), pitch=rack?.31:.035;
    const ports=[];
    for(let i=0;i<count;i++){
      const side=i<n?-1:1, j=i%n-l/2;
      const spacing=[13,11.8,10.8][l];
      const lateral=rack?j*spacing:side*(9+3.4*l)+j*6.3;
      const height=rack?side*spacing*.48:0;
      const reach=(rack?21.8:42.4)-4*(t.recoil||0);
      const forward=reach*Math.cos(pitch)-height*Math.sin(pitch);
      const up=(rack?22:15)+reach*Math.sin(pitch)+height*Math.cos(pitch);
      if(G.reef.active) ports.push({x:t.x+1.1875*(cs*forward-sn*lateral),y:t.y-3+1.1875*(.791*(sn*forward+cs*lateral)-.611*up)});
      else {
        const m=G.muzzlePoint(t),off=(i-(count-1)/2)*5;
        ports.push({x:m.x-sn*off,y:m.y+cs*off});
      }
    }
    return ports;
  };

  G.placeEnemy = function (e) {
    const p = pathPoint(e.distance);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    e.x = p.x + nx * e.lane;
    e.y = p.y + ny * e.lane;
    e.angle = p.angle;
  };

  G.spawnEnemy = function (typeId, opts) {
    const s = G.state;
    opts = opts || {};
    const def = C.ENEMIES[typeId];
    const diff = C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran;
    const bal = G.stage.balance || {};
    const hpMul = opts.hpMul != null ? opts.hpMul : C.hpScaleForWave(s.waveIndex) * diff.hp * (bal.hp || 1);
    const rewardMul = C.rewardScaleForWave(s.waveIndex) * (bal.reward || 1);
    const hp = Math.max(1, Math.round(def.hp * hpMul));
    const e = {
      id: s.nextEnemyId++,
      type: typeId,
      def: def,
      kind: def.kind,
      boss: !!def.boss,
      hp: hp,
      maxHp: hp,
      distance: opts.distance != null ? opts.distance : PATH_START + (Math.random() * 6),
      lane: 0,
      speed: def.speed * (opts.speedMul != null ? opts.speedMul : diff.speed * (bal.speed || 1)) * (0.94 + Math.random() * 0.12),
      animTime: Math.random() * 2.5,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      freezeTimer: 0,
      frozenFrame: 0,
      dead: false,
      reward: Math.max(1, Math.round(def.reward * rewardMul * (opts.isAdd ? C.ADD_REWARD_FRACTION : 1))),
      isAdd: !!opts.isAdd,
      bob: Math.random() * TAU,
      spawnT: s.time,
      phaseT: def.phaseEvery ? rand(0, def.phaseEvery * 0.75) : 0,
      phasing: false,
      enraged: false,
    };
    if (opts.lane != null) {
      e.lane = opts.lane;
    } else if (def.kind === 'air') {
      if (def.boss) e.lane = rand(-9, 9);
      else e.lane = (Math.random() < 0.5 ? -1 : 1) * rand(7, 31);
    } else if (def.boss) {
      e.lane = rand(-3, 3);
    } else if (def.radius > 18) {
      e.lane = (Math.random() < 0.5 ? -1 : 1) * rand(4, 16);
    } else {
      e.lane = (Math.random() < 0.5 ? -1 : 1) * rand(4, 21);
    }
    G.placeEnemy(e);
    s.enemies.push(e);
    if (def.boss && !opts.isAdd) {
      s.bossAnnounced = true;
      G.audio.setIntensity(2);
      G.audio.play('bossRoar', { pan: G.panForX(e.x), vol: 0.95 });
      s.shake = Math.max(s.shake, 5);
      if (G.feed) G.feed('APEX ORGANISM DETECTED — ' + def.name.toUpperCase(), 'bad', 'ALERT');
      if (G.banner) G.banner(def.name.toUpperCase(), 'APEX ORGANISM // PRIORITY TARGET', 'red');
    }
    return e;
  };

  function enemyById(id) {
    if (id == null) return null;
    const list = G.state.enemies;
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  G.applySlow = function (e, amount, duration) {
    if (e.dead) return;
    const a = amount * (e.boss ? 0.6 : 1) * (1 - (e.def.slowResist || 0));
    const f = 1 - a;
    if (e.slowTimer <= 0 || f < e.slowFactor) e.slowFactor = f;
    const d = duration * (e.boss ? 0.75 : 1);
    if (d > e.slowTimer) e.slowTimer = d;
  };

  G.applyFreeze = function (e, duration) {
    if (e.dead) return;
    if (e.def.freezeResist) return;
    const d = duration * (e.boss ? 0.45 : 1);
    if (d > e.freezeTimer) {
      if (e.freezeTimer <= 0) {
        e.frozenFrame = Math.floor(e.animTime * e.def.animFps) % 10;
        G.emitIce(e.x, e.y - G.enemyLift(e) - 2, 4, ['190,240,255', '255,255,255'], 20, 80, { size: 2.2, life: 0.55 });
      }
      e.freezeTimer = d;
    }
  };

  G.leakEnemy = function (e) {
    const s = G.state;
    if (e.dead) return;
    e.dead = true;
    s.coreHp = Math.max(0, s.coreHp - e.def.coreDamage);
    s.stats.leaks++;
    s.coreFlash = 1;
    s.shake = Math.max(s.shake, 9);
    s.flashAlpha = Math.max(s.flashAlpha, 0.22);
    s.flashColor = '#ff5b5b';
    const core = G.stage.core;
    const ix = core.x + rand(-20, 20);
    const iy = core.y + rand(-24, 14);
    s.fx.push({ type: 'glow', x: ix, y: iy, r: 44, color: '#ff7a5c', life: 0.32, maxLife: 0.32 });
    s.fx.push({ type: 'ring', x: ix, y: iy, r0: 8, r1: 58, color: '#ff8b6a', width: 3, life: 0.35, maxLife: 0.35 });
    G.emitSparks(ix, iy, 12, ['255,170,110', '255,110,80', '255,230,190'], 60, 280, { life: 0.45, size: 1.6, grav: 160 });
    G.emitSmoke(ix, iy, 5, { rgb: '90,80,82', speed: 40, size: 8, life: 0.9 });
    G.addText(ix, iy - 28, '-' + e.def.coreDamage + ' CORE', '#ff6b5e', 14, 1.2, -24);
    G.audio.play('coreHit', { pan: G.panForX(ix) });
    if (G.feed) G.feed(e.def.name + ' breached the core! -' + e.def.coreDamage + ' integrity.', 'bad', 'BREACH');
    if (s.coreHp <= 0) G.showEnd(false);
  };

  function updateEnemies(dt) {
    const s = G.state;
    const list = s.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) { e.slowTimer = 0; e.slowFactor = 1; }
      }
      if (e.freezeTimer > 0) {
        e.freezeTimer -= dt;
        if (e.freezeTimer <= 0) e.freezeTimer = 0;
        e.phasing = false;
        continue;
      }
      const def = e.def;
      let sp = e.speed * (e.slowTimer > 0 ? e.slowFactor : 1);
      if (def.enrageAt) {
        e.enraged = e.hp / e.maxHp <= def.enrageAt;
        if (e.enraged) sp *= def.enrageSpeed || 1;
      } else {
        e.enraged = false;
      }
      if (def.phaseEvery) {
        e.phaseT += dt;
        if (e.phaseT >= def.phaseEvery + def.phaseDur) e.phaseT = 0;
        e.phasing = e.phaseT >= def.phaseEvery;
        if (e.phasing) sp *= def.phaseSpeed || 1;
      } else {
        e.phasing = false;
      }
      e.distance += sp * dt;
      e.animTime += dt * (e.slowTimer > 0 ? 0.62 : 1) * (e.phasing ? 1.25 : 1);
      if (e.distance >= G.pathTotal) {
        e.distance = G.pathTotal;
        G.placeEnemy(e);
        G.leakEnemy(e);
        if (s.phase === 'defeat' || s.ending) return true;
        continue;
      }
      G.placeEnemy(e);
    }
    return false;
  }

  // ------------------------------------------------------------------ damage & death
  G.armorFactor = function (e, pen) {
    const armor = e.def.armor * (1 - (pen || 0));
    return 100 / (100 + armor * 12);
  };

  const ICHOR = {
    dreadwing: ['255,92,56', '142,54,84', '69,24,51', '33,14,37'],
    wraith: ['74,255,231', '142,54,84', '69,24,51', '33,14,37'],
    mauler: ['255,61,45', '142,54,84', '69,24,51', '33,14,37'],
    reaver: ['183,255,54', '142,54,84', '69,24,51', '33,14,37'],
    hellhound: ['255,170,30', '142,54,84', '69,24,51', '33,14,37'],
    razor: ['255,60,125', '142,54,84', '69,24,51', '33,14,37'],
    dreadmatriarch: ['255,92,56', '255,190,80', '142,54,84', '33,14,37'],
    bonetyrant: ['183,255,54', '255,107,214', '142,54,84', '33,14,37'],
    crawler: ['255,107,214', '179,68,255', '93,29,142', '42,16,70'],
    brute: ['216,255,125', '182,242,90', '255,107,214', '84,120,38'],
    vesper: ['255,122,200', '180,107,255', '101,230,255', '78,38,138'],
    behemoth: ['200,255,120', '255,79,163', '255,155,61', '86,44,104'],
    leviathan: ['127,245,255', '182,242,90', '255,107,214', '70,46,150'],
  };

  function bossAftershock(x, y, radius, delay, colors) {
    G.schedule(delay, function () {
      const s = G.state;
      if (s.phase === 'victory' || s.phase === 'defeat') return;
      s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.25, r1: radius * 1.2, color: '#ffcf9a', width: 3.2, life: 0.42, maxLife: 0.42 });
      s.fx.push({ type: 'glow', x: x, y: y, r: radius * 1.15, color: '#ffd09a', life: 0.3, maxLife: 0.3 });
      G.emitSparks(x, y, 18, ['255,210,130', '255,140,70', '255,245,215'], 80, 420, { life: 0.55, size: 1.8, grav: 140 });
      G.emitFire(x, y, 10, { speed: 150, size: 11, life: 0.5, spread: 1.1 });
      G.emitSmoke(x, y, 8, { rgb: '78,74,74', speed: 55, size: 12, life: 1.2, spread: 1.3 });
      G.emitIchor(x, y, 8, colors, { speed: 60, size: 2.4, life: 0.6 });
      s.shake = Math.max(s.shake, 8);
      G.audio.play('explosion', { big: true, pan: G.panForX(x), vol: 0.82 });
    });
  }

  G.damageEnemy = function (e, amount, source) {
    const s = G.state;
    if (!e || e.dead || !(amount > 0)) return 0;
    if (e.phasing) amount *= (e.def.phaseDamageMult || 1);
    e.hp -= amount;
    s.stats.damage += amount;
    // Continuous beams should not paint the target solid white every frame.
    if (source !== 'prism') e.hitFlash = 0.07;
    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      G.onEnemyKilled(e, source);
    }
    return amount;
  };

  G.onEnemyKilled = function (e, source) {
    const s = G.state;
    const def = e.def;
    s.stats.kills++;
    s.credits += e.reward;
    s.stats.creditsEarned += e.reward;
    s.killsByType[e.type] = (s.killsByType[e.type] || 0) + 1;
    const lift = G.enemyLift(e);
    G.addText(e.x, e.y - lift - (e.boss ? 44 : 14), '+' + e.reward, '#ffd27a', e.boss ? 15 : 11, e.boss ? 1.6 : 0.85, -26);
    const colors = ICHOR[e.type] || ICHOR.crawler;
    G.emitIchor(e.x, e.y - lift, e.boss ? 30 : (e.type === 'brute' ? 15 : 9), colors, { speed: e.boss ? 90 : 45, size: e.boss ? 3.1 : (e.type === 'brute' ? 2.5 : 2.1), life: e.boss ? 1.0 : 0.65 });
    if (e.kind === 'air') {
      G.emitSparks(e.x, e.y - lift, 4, ['255,180,235', '190,150,255', '160,240,255'], 30, 130, { life: 0.4, size: 1.3, grav: 60 });
    }
    G.addDecal({ type: 'splat', x: e.x, y: e.y + (e.kind === 'air' ? 8 : 3), r: e.boss ? 46 : 10 + def.radius * 0.4, life: e.boss ? 32 : 16, maxLife: e.boss ? 32 : 16, color: colors[1] || colors[0] });
    if (e.boss) {
      G.audio.play('bossDeath', { pan: G.panForX(e.x), vol: 1 });
      s.shake = Math.max(s.shake, 17);
      s.flashAlpha = Math.max(s.flashAlpha, 0.26);
      s.flashColor = '#ffe4c4';
      // immediate blast + rolling explosions
      s.fx.push({ type: 'ring', x: e.x, y: e.y, r0: 14, r1: 150, color: '#ffd09a', width: 5, life: 0.5, maxLife: 0.5 });
      s.fx.push({ type: 'glow', x: e.x, y: e.y, r: 130, color: '#ffbf80', life: 0.45, maxLife: 0.45 });
      G.emitSparks(e.x, e.y, 42, ['255,210,130', '255,140,70', '255,245,215', '185,246,255'], 80, 520, { life: 0.8, size: 2, grav: 140 });
      G.emitFire(e.x, e.y, 20, { speed: 190, size: 16, life: 0.7, spread: 1.2 });
      G.emitSmoke(e.x, e.y, 16, { rgb: '80,76,78', speed: 70, size: 16, life: 1.7, spread: 1.5 });
      G.emitDebris(e.x, e.y, 14, ['55,50,46', '85,74,60', '35,30,36'], 100, 380, { size: 3.2, life: 1.1 });
      bossAftershock(e.x - 22, e.y + 8, 44, 0.22, colors);
      bossAftershock(e.x + 26, e.y - 10, 40, 0.42, colors);
      bossAftershock(e.x + 4, e.y + 16, 48, 0.65, colors);
      const addType = def.addType;
      const count = def.addCount;
      const hpMul = G.currentHpMul();
      const addDef = C.ENEMIES[addType];
      for (let i = 0; i < count; i++) {
        const laneMag = addDef.kind === 'air' ? rand(12, 30) : rand(6, 20);
        G.spawnEnemy(addType, {
          distance: Math.max(PATH_START, e.distance - 8 - i * 5),
          lane: (i % 2 === 0 ? -1 : 1) * laneMag,
          hpMul: hpMul,
          isAdd: true,
        });
      }
      s.waveTotalEver += count;
      G.audio.play('broodBurst', { pan: G.panForX(e.x) });
      if (G.feed) G.feed(def.name + ' destroyed! +' + e.reward + ' CR. Brood rupture: ' + count + ' ' + addDef.name + (count > 1 ? 's' : '') + ' emerging!', 'good', 'KILL');
      if (G.banner) G.banner(def.name.toUpperCase() + ' SLAIN', 'BROOD RUPTURE // ' + count + ' ' + addDef.short + (count > 1 ? 'S' : '') + ' EMERGING', 'amber');
    } else {
      G.audio.play(e.kind === 'air' ? 'deathAir' : 'death', { pan: G.panForX(e.x), vol: 0.85 });
      if (e.kind !== 'air') {
        G.emitSmoke(e.x, e.y + 2, 2, { rgb: '72,64,76', speed: 18, size: 5, life: 0.6 });
      }
      if (def.deathAdds && def.deathAddCount) {
        const addDef = C.ENEMIES[def.deathAdds];
        const hpMul = G.currentHpMul();
        const n = def.deathAddCount;
        for (let i = 0; i < n; i++) {
          G.spawnEnemy(def.deathAdds, {
            distance: Math.max(PATH_START, e.distance - 2 - i * 4),
            lane: (i % 2 === 0 ? -1 : 1) * rand(6, 15),
            hpMul: hpMul,
            isAdd: true,
          });
        }
        s.waveTotalEver += n;
        G.emitSparks(e.x, e.y, 5, colors, 30, 130, { life: 0.35, size: 1.3, grav: 100 });
        G.audio.play('broodBurst', { pan: G.panForX(e.x), vol: 0.5 });
      }
    }
  };

  // ------------------------------------------------------------------ particles, texts, decals, fx
  function makeEmber(x, y, palette, life) {
    if (palette === 'orange' || palette === 'ember') {
      return {
        type: 'ember', x: x, y: y, vx: rand(-8, 8), vy: rand(-24, -9), life: life || rand(2.4, 5.2), maxLife: 5.2,
        size: rand(1.2, 2.6), rgb: pick(['255,160,70', '255,205,120', '255,120,50', '255,90,50']), wiggle: rand(0, TAU), drag: 0.992, grav: -6,
      };
    }
    if (palette === 'frost' || palette === 'snow') {
      return {
        type: 'ember', x: x, y: y, vx: rand(-16, -4), vy: rand(9, 26), life: life || rand(2.4, 5.2), maxLife: 5.2,
        size: rand(1.0, 2.2), rgb: pick(['208,242,255', '158,222,255', '255,255,255', '120,198,255']), wiggle: rand(0, TAU), drag: 0.998, grav: 4,
      };
    }
    if (palette === 'cyan') {
      return {
        type: 'ember', x: x, y: y, vx: rand(-10, 10), vy: rand(-26, -10), life: life || rand(2.2, 4.8), maxLife: 4.8,
        size: rand(1.1, 2.3), rgb: pick(['130,232,255', '200,248,255', '86,182,255']), wiggle: rand(0, TAU), drag: 0.992, grav: -6,
      };
    }
    return {
      type: 'ember', x: x, y: y, vx: rand(-10, 12), vy: rand(-32, -12), life: life || rand(2.2, 4.6), maxLife: 4.6,
      size: rand(1.2, 2.5), rgb: pick(['214,110,255', '255,110,200', '160,100,255']), wiggle: rand(0, TAU), drag: 0.992, grav: -8,
    };
  }

  G.pushParticle = function (p) {
    const s = G.state;
    if (s.particles.length >= 1150) return;
    s.particles.push(p);
  };

  G.emitSparks = function (x, y, count, colors, speedMin, speedMax, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(speedMin, speedMax);
      const life = (opts.life || 0.42) * rand(0.65, 1.2);
      G.state.particles.push({
        type: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life, maxLife: life, size: (opts.size || 1.3) * rand(0.7, 1.3), rgb: pick(colors),
        drag: 0.9, grav: opts.grav == null ? 110 : opts.grav,
      });
    }
  };

  G.emitFire = function (x, y, count, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(0, opts.speed || 120) * rand(0.3, 1);
      const life = (opts.life || 0.45) * rand(0.65, 1.15);
      G.state.particles.push({
        type: 'fire', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: life, maxLife: life, size: (opts.size || 8) * rand(0.6, 1.25),
        rgb: pick(['255,150,55', '255,196,90', '255,232,180', '255,110,40']), drag: 0.91, grav: -20,
      });
    }
  };

  G.emitSmoke = function (x, y, count, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(0, opts.speed || 40);
      const life = (opts.life || 1.0) * rand(0.7, 1.2);
      G.state.particles.push({
        type: 'smoke', x: x + rand(-2, 2), y: y + rand(-2, 2), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 8,
        life: life, maxLife: life, size: (opts.size || 7) * rand(0.65, 1.25), rgb: opts.rgb || '110,118,125',
        drag: 0.96, grav: -5, alphaBase: opts.alpha == null ? 0.34 : opts.alpha, grow: 1.2 + Math.random() * 0.9,
      });
    }
  };

  G.emitDebris = function (x, y, count, colors, speedMin, speedMax, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(speedMin, speedMax);
      const life = (opts.life || 0.9) * rand(0.6, 1.2);
      G.state.particles.push({
        type: 'debris', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: life, maxLife: life, size: (opts.size || 2.4) * rand(0.65, 1.35), rgb: pick(colors),
        drag: 0.985, grav: 320, rot: Math.random() * TAU, vr: rand(-10, 10),
      });
    }
  };

  G.emitIchor = function (x, y, count, colors, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(opts.speed || 50, (opts.speed || 50) * 2.5 + 40);
      const life = (opts.life || 0.55) * rand(0.55, 1.2);
      G.state.particles.push({
        type: 'ichor', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 34,
        life: life, maxLife: life, size: (opts.size || 2.2) * rand(0.6, 1.35), rgb: pick(colors),
        drag: 0.985, grav: 260,
      });
    }
  };

  G.emitIce = function (x, y, count, colors, speedMin, speedMax, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      if (G.state.particles.length >= 1150) return;
      const a = Math.random() * TAU;
      const sp = rand(speedMin, speedMax);
      const life = (opts.life || 0.85) * rand(0.65, 1.15);
      G.state.particles.push({
        type: 'ice', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life, maxLife: life,
        size: (opts.size || 2.4) * rand(0.65, 1.3), rgb: pick(colors), drag: 0.955, grav: 26,
        rot: Math.random() * TAU, vr: rand(-8, 8),
      });
    }
  };

  G.addText = function (x, y, text, color, size, life, vy) {
    const s = G.state;
    if (s.texts.length >= 70) s.texts.shift();
    s.texts.push({ x: x, y: y, text: text, color: color || '#ffd27a', size: size || 11, life: life || 0.9, maxLife: life || 0.9, vy: vy == null ? -24 : vy });
  };

  G.addDecal = function (d) {
    const s = G.state;
    if (s.decals.length >= 95) s.decals.shift();
    s.decals.push(d);
  };

  G.addTracer = function (x1, y1, x2, y2, life, width, rgb) {
    const s = G.state;
    if (s.tracers.length >= 260) s.tracers.shift();
    s.tracers.push({ x1: x1, y1: y1, x2: x2, y2: y2, life: life, maxLife: life, width: width || 1.2, rgb: rgb || '255,225,150' });
  };

  G.spawnExplosion = function (x, y, radius, opts) {
    opts = opts || {};
    const s = G.state;
    const strength = opts.strength || 1;
    s.fx.push({ type: 'ring', x: x, y: y, r0: radius * 0.18, r1: radius * 1.18, color: opts.ringColor || '#ffd18a', width: 3.2 * strength, life: 0.34, maxLife: 0.34 });
    s.fx.push({ type: 'glow', x: x, y: y, r: radius * 1.15, color: '#ffc27a', life: 0.25, maxLife: 0.25 });
    G.emitSparks(x, y, Math.round(11 * strength), ['255,210,120', '255,150,60', '255,240,200'], 70, 360, { life: 0.55, size: 1.6 });
    G.emitFire(x, y, Math.round(7 * strength), { speed: 120 * strength, size: 8 * strength, life: 0.46 });
    G.emitSmoke(x, y, Math.round(5 * strength), { rgb: '92,90,88', speed: 44, size: 9 * strength, life: 1.05 });
    G.emitDebris(x, y, Math.round(4 * strength), ['56,52,48', '80,70,60', '30,30,32'], 70, 280, { size: 2.2, life: 0.8 });
    G.addDecal({ type: 'scorch', x: x, y: y, r: radius * 0.72, life: 22, maxLife: 22, alpha: 0.55 });
    s.shake = Math.max(s.shake, 3.4 * strength);
    if (opts.sound !== null) G.audio.play(opts.sound || 'explosion', { pan: G.panForX(x), vol: 0.8 });
  };

  function updateParticles(dt) {
    const s = G.state;
    const list = s.particles;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      const d = Math.pow(p.drag == null ? 0.98 : p.drag, dt * 60);
      p.vx *= d;
      p.vy = p.vy * d + (p.grav || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot != null) p.rot += (p.vr || 0) * dt;
      list[w++] = p;
    }
    list.length = w;
  }

  function updateTexts(dt) {
    const s = G.state;
    const list = s.texts;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      t.life -= dt;
      if (t.life <= 0) continue;
      t.y += t.vy * dt;
      list[w++] = t;
    }
    list.length = w;
  }

  function updateFx(dt) {
    const s = G.state;
    const list = s.fx;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      f.life -= dt;
      if (f.life <= 0) continue;
      list[w++] = f;
    }
    list.length = w;
  }

  function updateDecals(dt) {
    const s = G.state;
    const list = s.decals;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      d.life -= dt;
      if (d.life <= 0) continue;
      list[w++] = d;
    }
    list.length = w;
  }

  function updateTracers(dt) {
    const s = G.state;
    const list = s.tracers;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      t.life -= dt;
      if (t.life <= 0) continue;
      list[w++] = t;
    }
    list.length = w;
  }

  function cleanupDead() {
    const s = G.state;
    s.enemies = s.enemies.filter(function (e) { return !e.dead; });
    s.projectiles = s.projectiles.filter(function (p) { return !p.dead; });
    if (s.targeting) {
      // no cleanup needed
    }
  }

  // ------------------------------------------------------------------ ambient life
  const FALLBACK_AMBIENT = [{ x: 24, y: 505, palette: 'purple', weight: 1 }];
  function updateAmbient(dt) {
    const s = G.state;
    const theme = Art.themes && Art.themes[G.stage.themeId];
    const sources = (theme && theme.ambient && theme.ambient.length) ? theme.ambient : FALLBACK_AMBIENT;
    s.ambientTimer -= dt;
    let guard = 0;
    while (s.ambientTimer <= 0 && guard++ < 4) {
      s.ambientTimer += rand(0.1, 0.22);
      const src = pickWeighted(sources);
      if (s.particles.length < 1150) {
        s.particles.push(makeEmber(src.x + rand(-12, 22), src.y + rand(-24, 24), src.palette, rand(2.2, 4.8)));
      }
    }
  }

  // ------------------------------------------------------------------ towers: targeting and firing
  function inRange(tower, e, range) {
    const dx = e.x - tower.pivotX;
    const dy = e.y - tower.pivotY;
    const rr = range + e.def.radius * 0.35;
    return dx * dx + dy * dy <= rr * rr;
  }

  function findTarget(tower, mode, range) {
    const list = G.state.enemies;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead || !inRange(tower, e, range)) continue;
      let score;
      if (mode === 'air') score = (e.kind === 'air' ? 100000 : 0) + e.distance;
      else if (mode === 'strong') score = e.hp + e.def.armor * 5;
      else score = e.distance;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function aimTower(tower, target, dt) {
    const speed = tower.type === 'vulcan' ? 12.5 : tower.type === 'hammer' ? 6.6 : tower.type === 'prism' ? 8.5 : 5.5;
    const ap = G.aimPoint(target);
    const desired = Math.atan2(ap.y - tower.pivotY, ap.x - tower.pivotX);
    tower.angle = turnToward(tower.angle, desired, speed * dt);
    return Math.abs(angleDiff(tower.angle, desired));
  }

  function idleSweep(tower, dt) {
    const d = angleDiff(tower.angle, tower.homeAngle);
    if (Math.abs(d) > 0.002) {
      tower.angle = normalizeAngle(tower.angle + clamp(d, -1.5 * dt, 1.5 * dt));
    }
  }

  G.towerStats = function (t) {
    return C.TOWERS[t.type].levels[t.level];
  };

  G.towerLevelName = function (t) {
    return C.TOWERS[t.type].levels[t.level].name;
  };

  G.updateTowers = function (dt) {
    const s = G.state;
    const list = s.towers;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt);
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 9);
      if (t.cool > 0) t.cool = Math.max(0, t.cool - dt);
      if (t.type === 'prism') updatePrismTower(t, dt);
      else updateOtherTower(t, dt);
    }
  };

  function updateOtherTower(tower, dt) {
    const s = G.state;
    const st = G.towerStats(tower);
    const mode = tower.type === 'hammer' ? 'air' : 'first';
    let target = null;
    if (tower.type === 'hammer' && tower.targetId != null) {
      const cur = enemyById(tower.targetId);
      if (cur && !cur.dead && cur.kind === 'air' && inRange(tower, cur, st.range)) target = cur;
    }
    if (!target) target = findTarget(tower, mode, st.range);
    tower.targetId = target ? target.id : null;
    if (!target) {
      idleSweep(tower, dt);
      return;
    }
    const err = aimTower(tower, target, dt);
    if (err > 0.28) return;
    if (tower.cool > 0) return;
    if (tower.type === 'vulcan') fireVulcan(tower, st, target);
    else if (tower.type === 'hammer') fireHammer(tower, st, target);
    else if (tower.type === 'cryo') fireCryo(tower, st, target);
  }

  function fireVulcan(tower, st, target) {
    const s = G.state;
    tower.cool = 1 / st.rate;
    tower.recoil = 1;
    tower.flash = 0.06;
    const mp = G.muzzlePoint(tower);
    const ap = G.aimPoint(target);
    const sx = ap.x + rand(-5, 5);
    const sy = ap.y + rand(-5, 5);
    if (!G.reef.active) {
      G.addTracer(mp.x, mp.y, sx, sy, 0.055, rand(1.0, 1.7), '255,225,150');
    } else {
    const ports=G.ports(tower), width=rand(1,1.7);
    ports.forEach((port,i)=>{
      const spread=(i-(ports.length-1)/2)*2.3;
      G.addTracer(port.x,port.y,sx-Math.sin(tower.angle)*spread,sy+Math.cos(tower.angle)*spread,.059,width*.78,'255,202,107');
      s.tracers[s.tracers.length-1].barrel=i;
    });
    }
    G.emitSparks(mp.x, mp.y, 2, ['255,230,160', '255,190,100', '255,250,225'], 80, 210, { life: 0.13, size: 1.3, grav: 30 });
    // ejected brass
    if (s.particles.length < 1000) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const px = -Math.sin(tower.angle);
      const py = Math.cos(tower.angle);
      s.particles.push({
        type: 'casing', x: tower.pivotX + Math.cos(tower.angle) * 2 + px * 8 * side, y: tower.pivotY + Math.sin(tower.angle) * 2 + py * 8 * side,
        vx: px * rand(40, 75) * side - Math.cos(tower.angle) * 20, vy: py * rand(40, 75) * side - Math.sin(tower.angle) * 20 - 34,
        life: 0.55, maxLife: 0.55, size: 1.6, rgb: '224,168,68', drag: 0.985, grav: 520, rot: Math.random() * TAU, vr: rand(-18, 18),
      });
    }
    const dmg = st.dmg * G.armorFactor(target, 0);
    G.damageEnemy(target, dmg, 'vulcan');
    G.audio.play('vulcan', { pan: G.panForX(tower.x), vol: 0.85 });
  }

  function fireHammer(tower, st, target) {
    const s = G.state;
    tower.cool = 1 / st.rate;
    tower.recoil = 1;
    tower.flash = 0.14;
    const mp = G.muzzlePoint(tower);
    s.projectiles.push({
      id: s.nextProjectileId++, kind: 'rocket', x: mp.x, y: mp.y,
      vx: Math.cos(tower.angle) * 170, vy: Math.sin(tower.angle) * 170,
      angle: tower.angle, speed: 120, maxSpeed: 430, turnRate: 5.4,
      targetId: target.id, life: 3.6, dead: false, smokeT: 0, retargetT: 0.2,
      stats: { dmg: st.dmg, splash: st.splash, airMult: st.airMult, groundMult: st.groundMult },
      ownerId: tower.id, level: tower.level,
      ...(G.reef.active ? {ports:G.ports(tower), launchX:mp.x, launchY:mp.y, trails:Array.from({length:st.tubes},()=>[])} : {}),
    });
    G.emitSmoke(mp.x, mp.y, 3, { rgb: '122,130,138', speed: 28, size: 4, life: 0.5 });
    G.emitSparks(mp.x, mp.y, 4, ['255,190,100', '255,230,180'], 60, 230, { life: 0.28, size: 1.4, grav: 50 });
    G.audio.play('hammerLaunch', { pan: G.panForX(tower.x), vol: 0.9 });
  }

  function fireCryo(tower, st, target) {
    const s = G.state;
    const cx = tower.pivotX;
    const cy = tower.pivotY;
    let hit = 0;
    const list = s.enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      const rr = st.range + e.def.radius * 0.35;
      if (dx * dx + dy * dy <= rr * rr) {
        hit++;
        G.applySlow(e, st.slow, st.slowDuration);
        if (st.freeze > 0) G.applyFreeze(e, st.freeze);
        G.damageEnemy(e, st.dmg * G.armorFactor(e, 0.1), 'cryo');
      }
    }
    if (hit === 0) {
      tower.cool = 0.18;
      return;
    }
    tower.cool = 1 / st.rate;
    tower.flash = 0.16;
    s.fx.push({ type: 'cryoPulse', x: cx, y: cy, radius: st.range, color: '#9ad8ff', life: 0.46, maxLife: 0.46 });
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU;
      const rr = st.range * rand(0.35, 0.95);
      G.emitIce(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1, ['190,240,255', '255,255,255', '130,205,255'], 8, 26, { size: 2.2, life: 0.6 });
    }
    G.audio.play('cryoPulse', { pan: G.panForX(tower.x), vol: 0.8 });
  }

  function updatePrismTower(tower, dt) {
    const s = G.state;
    const st = G.towerStats(tower);
    let target = enemyById(tower.targetId);
    if (!target || target.dead || !inRange(tower, target, st.range)) {
      target = findTarget(tower, 'strong', st.range);
      if (!target) {
        tower.targetId = null;
        tower.ramp = 0;
        tower.laserRays.length = 0;
        idleSweep(tower, dt);
        return;
      }
      if (target.id !== tower.targetId) {
        tower.targetId = target.id;
        tower.ramp = 0;
        tower.laserRays.length = 0;
      }
    }
    const err = aimTower(tower, target, dt);
    if (err > 0.26) {
      tower.laserRays.length = 0;
      tower.ramp = Math.max(0, tower.ramp - dt * 1.6);
      return;
    }
    tower.ramp += dt;
    const ramp = Math.min(st.rampMax, 1 + (st.rampMax - 1) * Math.min(1, tower.ramp / 2.6));
    const baseDmg = st.dps * ramp * dt;
    const ap = G.aimPoint(target);
    const mp = G.muzzlePoint(tower);
    const rays = [{ x1: mp.x, y1: mp.y, x2: ap.x, y2: ap.y, w: 1.0, primary: true }];
    G.damageEnemy(target, baseDmg * G.armorFactor(target, st.armorPen), 'prism');
    const chains = st.chains;
    if (chains > 0) {
      let from = ap;
      const used = { };
      used[target.id] = true;
      for (let c = 0; c < chains; c++) {
        let best = null;
        let bestD = 132 * 132;
        const list = s.enemies;
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.dead || used[e.id]) continue;
          const d = dist2(from.x, from.y - 6, e.x, e.y - G.enemyLift(e));
          if (d < bestD) { bestD = d; best = e; }
        }
        if (!best) break;
        used[best.id] = true;
        const bp = G.aimPoint(best);
        const strength = Math.pow(st.chainFactor, c + 1);
        rays.push({ x1: from.x, y1: from.y, x2: bp.x, y2: bp.y, w: strength, primary: false });
        G.damageEnemy(best, baseDmg * strength * G.armorFactor(best, st.armorPen), 'prism');
        from = bp;
      }
    }
    tower.laserRays = rays;
    tower.flash = 0.05;
    tower.sparkT -= dt;
    if (tower.sparkT <= 0) {
      tower.sparkT = 0.065;
      G.emitSparks(ap.x, ap.y, 1, ['160,240,255', '255,255,255', '255,190,110'], 30, 150, { life: 0.25, size: 1.1, grav: 20 });
    }
    if (s.time - tower.soundT > 0.22) {
      tower.soundT = s.time;
      G.audio.play('laser', { pan: G.panForX(tower.x), vol: 0.8 });
    }
  }

  // ------------------------------------------------------------------ projectiles
  function updateProjectiles(dt) {
    const s = G.state;
    const list = s.projectiles;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.dead) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.dead = true;
        G.emitSmoke(p.x, p.y, 2, { rgb: '110,112,116', speed: 12, size: 4, life: 0.5 });
        continue;
      }
      let target = enemyById(p.targetId);
      if ((!target || target.dead) && p.life > 0.3) {
        p.retargetT -= dt;
        if (p.retargetT <= 0) {
          p.retargetT = 0.16;
          let best = null;
          let bestD = 250 * 250;
          const enemies = s.enemies;
          for (let k = 0; k < enemies.length; k++) {
            const e = enemies[k];
            if (e.dead) continue;
            const d = dist2(p.x, p.y, e.x, e.y);
            if (d < bestD) { bestD = d; best = e; }
          }
          if (best) p.targetId = best.id;
          target = best;
        }
      }
      if (target && !target.dead) {
        const ap = G.aimPoint(target);
        const desired = Math.atan2(ap.y - p.y, ap.x - p.x);
        p.angle = turnToward(p.angle, desired, p.turnRate * dt);
        p.speed = Math.min(p.maxSpeed, p.speed + 620 * dt);
      } else {
        p.speed = Math.min(p.maxSpeed, p.speed + 260 * dt);
      }
      p.vx = Math.cos(p.angle) * p.speed;
      p.vy = Math.sin(p.angle) * p.speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -60 || p.x > W + 60 || p.y < -60 || p.y > H + 60) {
        p.dead = true;
        continue;
      }
      if (target && !target.dead) {
        const ap = G.aimPoint(target);
        const hitR = Math.max(10, target.def.radius * 0.55 + 10);
        if (dist2(p.x, p.y, ap.x, ap.y) <= hitR * hitR) {
          detonateRocket(p);
          continue;
        }
      }
      // One homing solution and damage event. Each missile fans out, then
      // closes on the same point, including after a target change.
      if (p.ports && G.reef.active) {
      const age=3.6-p.life, blend=Math.min(1,age/.18);
      const aim=target&&!target.dead?G.aimPoint(target):null;
      const close=aim?clamp((Math.hypot(aim.x-p.x,aim.y-p.y)-18)/60,0,1):1;
      p.ports.forEach((port,k)=>{
        const lane=k% (p.ports.length/2), row=k<p.ports.length/2?-1:1;
        const offset=(lane-(p.ports.length/2-1)/2)*17+row*4;
        const depth=row*9;
        const dx=(port.x-p.launchX)*(1-blend)+blend*(Math.cos(p.angle)*depth-Math.sin(p.angle)*offset);
        const dy=(port.y-p.launchY)*(1-blend)+blend*(Math.sin(p.angle)*depth+Math.cos(p.angle)*offset);
        const line=p.trails[k];
        line.push({x:p.x+dx*close,y:p.y+dy*close});
        if(line.length>8)line.shift();
      });
      }
      p.smokeT -= dt;
      if (p.smokeT <= 0) {
        p.smokeT = 0.032;
        const tx = p.x - Math.cos(p.angle) * 9;
        const ty = p.y - Math.sin(p.angle) * 9;
        G.emitSmoke(tx, ty, 1, { rgb: '124,129,136', speed: 10, size: 3, life: 0.55, alpha: 0.28 });
        G.emitFire(tx, ty, 1, { speed: 12, size: 3.4, life: 0.24 });
        if (Math.random() < 0.25) G.emitSparks(tx, ty, 1, ['255,190,100'], 8, 40, { life: 0.22, size: 1.1, grav: 30 });
      }
    }
  }

  function detonateRocket(p) {
    const s = G.state;
    if (p.dead) return;
    p.dead = true;
    const st = p.stats;
    const radius = st.splash;
    const x = p.x;
    const y = p.y;
    const list = s.enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      const rr = radius + e.def.radius * 0.45;
      if (d <= rr) {
        const fall = 1 - 0.3 * Math.min(1, d / Math.max(1, radius));
        const mult = e.kind === 'air' ? st.airMult : st.groundMult;
        const dmg = st.dmg * mult * fall * G.armorFactor(e, 0.15);
        G.damageEnemy(e, dmg, 'rocket');
      }
    }
    G.spawnExplosion(x, y, radius, { strength: 0.8, sound: 'rocketHit', pan: G.panForX(x) });
  }

  // ------------------------------------------------------------------ wave flow
  G.startWave = function (auto) {
    const s = G.state;
    if (s.phase !== 'prep') return;
    const diff = C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran;
    s.phase = 'wave';
    s.waveTime = 0;
    s.waveDef = G.getWave(s.waveIndex);
    s.spawnQueue = buildQueue(s.waveDef, s.waveIndex);
    s.waveTotalEver = waveTotal(s.waveDef);
    s.bossAnnounced = false;
    s.targeting = null;
    s.buildType = s.buildType;
    s.ending = false;
    G.audio.play('waveHorn', { vol: 0.85 });
    G.audio.setIntensity(1);
    const total = waveTotal(s.waveDef);
    const boss = waveHasBoss(s.waveDef);
    if (G.banner) {
      G.banner('WAVE ' + pad2(s.waveIndex) + ' — INBOUND', total + ' HOSTILES' + (boss ? ' // APEX ORGANISM PRESENT' : '') + ' // ' + diff.label + ' PROTOCOL', boss ? 'red' : 'amber');
    }
    if (G.feed) G.feed('Wave ' + pad2(s.waveIndex) + ' inbound — ' + total + ' hostiles' + (boss ? ', apex organism detected!' : '.'), boss ? 'bad' : 'warn', 'ALERT');
    if (G.onWaveStarted) G.onWaveStarted();
  };

  G.launchNow = function () {
    const s = G.state;
    if (s.phase !== 'prep' || s.paused) return;
    const bonus = Math.ceil(s.prepTimer * C.EARLY_BONUS_RATE);
    if (bonus > 0) {
      s.credits += bonus;
      s.stats.creditsEarned += bonus;
      if (G.feed) G.feed('Early launch bonus +' + bonus + ' CR.', 'good', 'INTEL');
      G.audio.play('ui');
    }
    G.startWave(false);
  };

  G.completeWave = function () {
    const s = G.state;
    if (s.phase !== 'wave') return;
    const w = s.waveIndex;
    const bonus = C.waveBonusFor(w) + ((G.stage.balance && G.stage.balance.waveBonus) || 0);
    s.stats.wavesCleared++;
    s.credits += bonus;
    s.stats.creditsEarned += bonus;
    s.targeting = null;
    s.projectiles = [];
    s.tracers = [];
    G.audio.setIntensity(0);
    G.audio.play('waveClear', { vol: 0.9 });
    if (G.feed) G.feed('Wave ' + pad2(w) + ' cleared. Requisition bonus +' + bonus + ' CR.', 'good', 'INTEL');
    if (!s.endless && w >= G.stage.waves.length) {
      G.showEnd(true);
      return;
    }
    const diff = C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran;
    s.waveIndex = w + 1;
    s.phase = 'prep';
    s.waveDef = G.getWave(s.waveIndex);
    s.prepMax = Math.max(6, diff.prep + ((G.stage.balance && G.stage.balance.prep) || 0));
    s.prepTimer = s.prepMax;
    s.waveTime = 0;
    s.spawnQueue = [];
    s.waveTotalEver = 0;
    s.bossAnnounced = false;
    s.ending = false;
    if (G.banner) {
      G.banner('WAVE ' + pad2(w) + ' CLEARED', '+' + bonus + ' CR BONUS  //  NEXT WAVE IN ' + s.prepMax + 's', 'green');
    }
    if (G.onWaveStarted) G.onWaveStarted();
  };

  // ------------------------------------------------------------------ main step
  G.update = function (dt) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    s.time += dt;
    s.stats.timePlayed += dt;
    runScheduled();
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    updateCooldowns(dt);
    if (s.phase === 'prep') {
      s.prepTimer -= dt;
      if (s.prepTimer <= 0) {
        s.prepTimer = 0;
        G.startWave(true);
      }
    }
    if (s.phase === 'wave') {
      s.waveTime += dt;
      while (s.spawnQueue.length && s.spawnQueue[0].time <= s.waveTime + 0.000001) {
        const sp = s.spawnQueue.shift();
        G.spawnEnemy(sp.type, { hpMul: sp.hpMul, speedMul: sp.speedMul });
      }
    }
    const ended = updateEnemies(dt);
    if (ended) return;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    G.updateTowers(dt);
    updateProjectiles(dt);
    updateFx(dt);
    updateParticles(dt);
    updateTexts(dt);
    updateDecals(dt);
    updateTracers(dt);
    cleanupDead();
    updateAmbient(dt);
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    s.shake = Math.max(0, s.shake - dt * 36);
    if (s.shake < 0.05) s.shake = 0;
    s.flashAlpha = Math.max(0, s.flashAlpha - dt * 2.3);
    s.coreFlash = Math.max(0, s.coreFlash - dt * 2.6);
    if (s.phase === 'wave' && s.spawnQueue.length === 0 && s.enemies.length === 0) {
      G.completeWave();
    }
  };

  G.updateTitle = function (dt) {
    const s = G.state;
    s.time += dt;
    updateParticles(dt);
    updateFx(dt);
    updateDecals(dt);
    updateTexts(dt);
    updateTracers(dt);
    updateAmbient(dt);
  };

  G.updateParticles = updateParticles;
  G.updateFx = updateFx;
})();
