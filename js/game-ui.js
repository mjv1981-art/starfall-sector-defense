/* STARFALL // OUTPOST KESTREL — interface layer
 * DOM construction, HUD, dossier, pointer/keyboard input and overlay flow.
 */
(function () {
  'use strict';
  const C = window.SF_CONFIG;
  const Art = window.Art;
  const G = window.G;
  const $ = function (id) { return document.getElementById(id); };

  const dom = G.dom = {
    app: $('app'),
    mapWrap: $('map-wrap'),
    canvas: $('game'),
    brandSub: $('brand-sub'),
    coreRes: $('core-res'),
    waveLabel: $('wave-label'),
    waveStatus: $('wave-status'),
    waveProgress: $('wave-progress'),
    waveSub: $('wave-sub'),
    phaseBar: $('phase-bar'),
    hudCredits: $('hud-credits'),
    hudCore: $('hud-core'),
    hudCoreMax: $('hud-core-max'),
    coreFill: $('core-fill'),
    coreBar: $('core-bar'),
    btnSpeed: $('btn-speed'),
    speedLabel: $('speed-label'),
    btnPause: $('btn-pause'),
    btnAudio: $('btn-audio'),
    btnFullscreen: $('btn-fullscreen'),
    bossBar: $('boss-bar'),
    bossName: $('boss-name'),
    bossHp: $('boss-hp'),
    bossFill: $('boss-fill'),
    cursorHint: $('cursor-hint'),
    banner: $('banner'),
    feed: $('feed'),
    dossier: $('dossier'),
    buildGrid: $('build-grid'),
    superGrid: $('super-grid'),
    waveTag: $('wave-tag'),
    waveComp: $('wave-comp'),
    waveTimerLabel: $('wave-timer-label'),
    waveTimer: $('wave-timer'),
    launchBtn: $('launch-btn'),
    launchLabel: $('launch-label'),
    launchBonus: $('launch-bonus'),
    titleOverlay: $('title-overlay'),
    titleKicker: $('title-kicker'),
    titleSubText: $('title-sub-text'),
    titleCopy: $('title-copy'),
    titleFsBtn: $('title-fs-btn'),
    titleFsLabel: $('title-fs-label'),
    fsSupportNote: $('fs-support-note'),
    rotateGate: $('rotate-gate'),
    gateFsBtn: $('gate-fs-btn'),
    gateFsLabel: $('gate-fs-label'),
    rotateHint: $('rotate-hint'),
    stageRow: $('stage-row'),
    stageThreat: $('stage-threat'),
    stageMeta: $('stage-meta'),
    deployLabel: $('deploy-label'),
    deployNote: $('deploy-note'),
    difficultyRow: $('difficulty-row'),
    deployBtn: $('deploy-btn'),
    pauseOverlay: $('pause-overlay'),
    pauseStats: $('pause-stats'),
    resumeBtn: $('resume-btn'),
    pauseRestartBtn: $('pause-restart-btn'),
    pauseTitleBtn: $('pause-title-btn'),
    endOverlay: $('end-overlay'),
    endModal: $('end-modal'),
    endKicker: $('end-kicker'),
    endTitle: $('end-title'),
    endCopy: $('end-copy'),
    endStats: $('end-stats'),
    endAgainBtn: $('end-again-btn'),
    endEndlessBtn: $('end-endless-btn'),
    endTitleBtn: $('end-title-btn'),
  };

  const TOWER_ROLE_SHORT = {
    vulcan: 'Anti-swarm autocannon',
    hammer: 'Anti-air homing rockets',
    prism: 'Ramp-up armor piercer',
    cryo: 'Area slow & freeze',
  };
  const SUPER_SUB = {
    orbital: 'ORBITAL LANCE',
    nova: 'CLUSTER BARRAGE',
    cryo: 'CRYO WARHEAD',
  };
  const DIFF_ORDER = ['enlisted', 'veteran', 'commander'];
  const ENEMY_PLURAL = {
    dreadwing: 'dreadwings', wraith: 'wraiths', mauler: 'maulers',
    reaver: 'reavers', hellhound: 'hellhounds', razor: 'razor runners',
    crawler: 'rippers', brute: 'brutes', vesper: 'wasps', behemoth: 'behemoth', leviathan: 'leviathan',
    dreadmatriarch: 'dreadwing matriarchs', bonetyrant: 'bone tyrants',
  };

  // ------------------------------------------------------------------ fullscreen & orientation lock
  let orientationPaused = false;

  function isMobileDevice() {
    const ua = navigator.userAgent || '';
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Silk|Kindle/i.test(ua)) return true;
    const touch = (navigator.maxTouchPoints || 0) > 1 || 'ontouchstart' in window;
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return touch && coarse;
  }

  function isMobilePortrait() {
    return isMobileDevice() && window.innerHeight > window.innerWidth;
  }

  function supportsGameFullscreen() {
    const el = document.documentElement;
    return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled || el.requestFullscreen || el.webkitRequestFullscreen);
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function tryLockLandscape() {
    if (!isMobileDevice()) return;
    const orientation = window.screen && window.screen.orientation;
    if (!orientation || typeof orientation.lock !== 'function') return;
    try {
      const p = orientation.lock('landscape');
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (err) {}
  }

  function unlockOrientation() {
    const orientation = window.screen && window.screen.orientation;
    if (!orientation || typeof orientation.unlock !== 'function') return;
    try { orientation.unlock(); } catch (err) {}
  }

  function requestGameFullscreen() {
    if (fullscreenElement()) return;
    if (!supportsGameFullscreen()) return;
    const el = document.documentElement;
    const request = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!request) return;
    try {
      const p = request.call(el);
      if (p && typeof p.then === 'function') {
        p.then(function () {
          tryLockLandscape();
          syncFullscreenControls();
          updateOrientationGate();
        }).catch(function () {
          syncFullscreenControls();
          updateOrientationGate();
        });
      } else {
        tryLockLandscape();
        syncFullscreenControls();
        updateOrientationGate();
      }
    } catch (err) {}
  }

  function exitGameFullscreen() {
    if (!fullscreenElement()) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (!exit) return;
    try {
      const p = exit.call(document);
      if (p && typeof p.then === 'function') {
        p.then(function () {
          syncFullscreenControls();
          updateOrientationGate();
        }).catch(function () {});
      }
    } catch (err) {}
  }

  function toggleGameFullscreen() {
    if (fullscreenElement()) exitGameFullscreen();
    else requestGameFullscreen();
  }

  function tryGateFullscreen() {
    requestGameFullscreen();
    // Orientation lock can only resolve once fullscreen has actually engaged.
    window.setTimeout(tryLockLandscape, 350);
    window.setTimeout(tryLockLandscape, 900);
  }

  function syncFullscreenControls() {
    const supported = supportsGameFullscreen();
    const active = !!fullscreenElement();
    const mobile = isMobileDevice();
    if (dom.btnFullscreen) {
      dom.btnFullscreen.classList.toggle('hidden', !supported);
      dom.btnFullscreen.classList.toggle('is-fullscreen', active);
      dom.btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnFullscreen.setAttribute('title', active ? 'Exit fullscreen' : 'Fullscreen');
      dom.btnFullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    }
    if (dom.titleFsBtn) {
      dom.titleFsBtn.classList.toggle('hidden', !supported);
      dom.titleFsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.titleFsBtn.setAttribute('title', active ? 'Exit fullscreen' : 'Enter fullscreen (recommended)');
      if (dom.titleFsLabel) dom.titleFsLabel.textContent = active ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN';
    }
    if (dom.gateFsBtn) {
      dom.gateFsBtn.classList.toggle('hidden', !supported);
      if (dom.gateFsLabel) dom.gateFsLabel.textContent = active ? 'TRY AUTO-ROTATE' : 'ENTER FULLSCREEN';
    }
    if (dom.fsSupportNote) {
      if (!supported) {
        dom.fsSupportNote.classList.remove('hidden');
        dom.fsSupportNote.textContent = mobile
          ? 'FULLSCREEN API UNAVAILABLE — ROTATE, THEN ADD TO HOME SCREEN FOR A FULL-SCREEN WEB APP'
          : 'FULLSCREEN API UNAVAILABLE — USE YOUR BROWSER FULLSCREEN COMMAND (F11)';
      } else {
        dom.fsSupportNote.classList.add('hidden');
      }
    }
    if (dom.rotateHint) {
      if (!supported) {
        dom.rotateHint.textContent = 'Fullscreen is unavailable in this browser — rotate manually, then add this page to your Home Screen for a full-screen web app.';
      } else {
        dom.rotateHint.textContent = 'Portrait play is locked. Your run is paused while the device is turned.';
      }
    }
  }

  function updateOrientationGate() {
    const blocked = isMobilePortrait();
    if (dom.rotateGate) {
      dom.rotateGate.classList.toggle('hidden', !blocked);
      dom.rotateGate.setAttribute('aria-hidden', blocked ? 'false' : 'true');
    }
    document.documentElement.classList.toggle('portrait-locked', blocked);
    if (blocked) {
      if (G.state && (G.state.phase === 'prep' || G.state.phase === 'wave') && !G.state.paused) {
        G.togglePause(true);
        orientationPaused = true;
      }
    } else if (orientationPaused) {
      orientationPaused = false;
      if (G.state && (G.state.phase === 'prep' || G.state.phase === 'wave') && G.state.paused) {
        G.togglePause(false);
      }
    }
  }

  function handleFullscreenChange() {
    syncFullscreenControls();
    if (fullscreenElement()) {
      if (isMobileDevice()) tryLockLandscape();
    } else {
      unlockOrientation();
    }
    if (G.fitStage) window.setTimeout(G.fitStage, 80);
    window.setTimeout(updateOrientationGate, 80);
  }

  G.isMobileDevice = isMobileDevice;
  G.isMobilePortrait = isMobilePortrait;
  G.requestGameFullscreen = requestGameFullscreen;
  G.toggleGameFullscreen = toggleGameFullscreen;
  G.updateOrientationGate = updateOrientationGate;

  // ------------------------------------------------------------------ inline superweapon icons
  const SUPER_ICONS = {
    orbital: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="17" y="4.5" width="14" height="7" rx="1.8" fill="currentColor" fill-opacity=".22"/>' +
      '<path d="M17 8h-7M31 8h7M12 5.6v4.8M36 5.6v4.8M15 3.6l-3-1.7M33 3.6l3-1.7"/>' +
      '<path d="M21.5 12l2.5 12 2.5-12" fill="currentColor" fill-opacity=".2"/>' +
      '<path d="M24 24v14" stroke-width="3.4" opacity=".34"/><path d="M24 27l1 10" stroke="#ffffff" stroke-width="1.2"/>' +
      '<path d="M15 37l9-5 9 5-9 5-9-5z"/><path d="M24 34v8M20 39h8" opacity=".65"/>' +
      '<path d="M8 37h3M37 37h3M24 44v2" opacity=".5"/></svg>',
    nova: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M14 4l5 7M24 2v7M34 4l-5 7" opacity=".55"/>' +
      '<path d="M13.5 13l3.5 5-3.5 5-3.5-5z" fill="currentColor" fill-opacity=".25"/>' +
      '<path d="M24 10l4.5 6.5-4.5 6.5-4.5-6.5z" fill="currentColor" fill-opacity=".3"/>' +
      '<path d="M34.5 13l3.5 5-3.5 5-3.5-5z" fill="currentColor" fill-opacity=".25"/>' +
      '<path d="M24 27l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="currentColor" fill-opacity=".28"/>' +
      '<path d="M11 31l2.5 2.5M36 31l-2.5 2.5M15 40h3M30 40h3" opacity=".6"/></svg>',
    cryo: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M24 4v40M6.5 14l35 20M41.5 14l-35 20"/>' +
      '<path d="M18 8.5l6 4 6-4M18 39.5l6-4 6 4M4.5 20.5l5.2-1-2-5M43.5 20.5l-5.2-1 2-5M4.5 29.5l5.2 1-2 5M43.5 29.5l-5.2 1 2 5"/>' +
      '<circle cx="24" cy="24" r="5.4" fill="currentColor" fill-opacity=".25"/>' +
      '<circle cx="24" cy="24" r="1.8" fill="currentColor"/></svg>',
  };

  // ------------------------------------------------------------------ tiny DOM helpers
  function setText(el, text) {
    if (!el) return;
    if (el._sfText !== text) {
      el._sfText = text;
      el.textContent = text;
    }
  }
  function setClass(el, cls) {
    if (!el) return;
    if (el._sfClass !== cls) {
      el._sfClass = cls;
      el.className = cls;
    }
  }
  function setHTML(el, html) {
    if (!el) return;
    if (el._sfHTML !== html) {
      el._sfHTML = html;
      el.innerHTML = html;
    }
  }
  function blur(e) {
    const el = e && (e.currentTarget || e.target);
    if (el && el.blur) el.blur();
  }
  function setOverlay(el, visible) {
    el.classList.toggle('hidden', !visible);
  }

  // ------------------------------------------------------------------ canvas art helpers
  function paintTowerComposite(canvas, type, level, angle) {
    const arts = Art.towers[type] && Art.towers[type][level];
    if (!arts) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const s = size / 128;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.scale(s, s);
    if (G.reef.active) {
      G.reef.tower(ctx,type,level,0,64,76);
      ctx.restore();
      return;
    }
    ctx.drawImage(arts.base.canvas, 0, 0, 256, 256, 0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 62);
    ctx.rotate(angle == null ? -0.38 : angle);
    ctx.drawImage(arts.turret.canvas, 0, 0, 256, 256, -64, -64, 128, 128);
    ctx.restore();
    ctx.restore();
  }

  function paintPortrait(canvas) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    if (Art.portrait) ctx.drawImage(Art.portrait.canvas, 0, 0, 256, 256, 0, 0, size, size);
  }

  function paintPadArt(canvas) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(cx - size * 0.15, cy - size * 0.18, 2, cx, cy, size * 0.46);
    g.addColorStop(0, '#4f6674');
    g.addColorStop(0.55, '#263843');
    g.addColorStop(1, '#0c151c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,8,11,0.9)';
    ctx.lineWidth = size * 0.022;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,179,71,0.55)';
    ctx.lineWidth = size * 0.022;
    ctx.setLineDash([size * 0.045, size * 0.036]);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(101,230,255,0.55)';
    ctx.lineWidth = size * 0.018;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.2, a - 0.32, a + 0.32);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(5,12,17,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(101,230,255,0.78)';
    ctx.lineWidth = size * 0.018;
    ctx.strokeRect(cx - size * 0.055, cy - size * 0.055, size * 0.11, size * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.05, cy);
    ctx.lineTo(cx + size * 0.05, cy);
    ctx.moveTo(cx, cy - size * 0.05);
    ctx.lineTo(cx, cy + size * 0.05);
    ctx.stroke();
  }

  function paintEnemyIcon(canvas, type) {
    const sheet = Art.sheets[type];
    const def = C.ENEMIES[type];
    if (!sheet || !def) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const fw = sheet.cell * 2;
    const crop = def.boss ? fw * 0.08 : fw * 0.02;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(sheet.canvas, crop, crop, fw - crop * 2, fw - crop * 2, 0, 0, size, size);
  }

  // ------------------------------------------------------------------ static card construction
  function buildDifficultyCards() {
    let html = '';
    for (let i = 0; i < DIFF_ORDER.length; i++) {
      const id = DIFF_ORDER[i];
      const d = C.DIFFICULTY[id];
      html += '<button type="button" class="diff-card" data-diff="' + id + '">' +
        '<span class="diff-name">' + d.label + '<em>' + d.credits + ' CR</em></span>' +
        '<span class="diff-tag">' + d.tagline + '</span>' +
        '<span class="diff-blurb">' + (G.reef.active ? d.blurb.replace('xenoforms','machines').replace('the brood','the fleet') : d.blurb) + '</span>' +
        '</button>';
    }
    dom.difficultyRow.innerHTML = html;
    dom.diffButtons = Array.prototype.slice.call(dom.difficultyRow.querySelectorAll('.diff-card'));
  }

  function buildBuildCards() {
    let html = '';
    for (let i = 0; i < C.TOWER_ORDER.length; i++) {
      const id = C.TOWER_ORDER[i];
      const t = C.TOWERS[id];
      html += '<button type="button" class="build-card" data-build="' + id + '" title="' + t.name + ' — ' + t.role + '">' +
        '<canvas class="card-art" width="128" height="128" aria-hidden="true"></canvas>' +
        '<div class="card-info">' +
        '<div class="card-top"><b>' + t.short + '</b><span class="hotkey">' + t.hotkey + '</span></div>' +
        '<div class="card-role">' + TOWER_ROLE_SHORT[id] + '</div>' +
        '<div class="card-cost">' + t.levels[0].cost + '<span class="card-marks">3 MARKS</span></div>' +
        '</div></button>';
    }
    dom.buildGrid.innerHTML = html;
    dom.buildButtons = Array.prototype.slice.call(dom.buildGrid.querySelectorAll('.build-card'));
    dom.buildEls = {};
    for (let i = 0; i < dom.buildButtons.length; i++) {
      const btn = dom.buildButtons[i];
      const type = btn.getAttribute('data-build');
      dom.buildEls[type] = btn;
      const cv = btn.querySelector('canvas');
      paintTowerComposite(cv, type, 2, -0.36);
      btn.addEventListener('mouseenter', function () {
        if (G.state.phase !== 'prep' && G.state.phase !== 'wave') return;
        if (performance.now() < (G._previewGuardUntil || 0)) return;
        G.state.preview = { kind: 'build', type: type };
        refreshDossier();
      });
      btn.addEventListener('mouseleave', function () {
        if (G.state.preview && G.state.preview.kind === 'build' && G.state.preview.type === type) {
          G.state.preview = null;
          refreshDossier();
        }
      });
    }
  }

  function buildSuperCards() {
    let html = '';
    for (let i = 0; i < C.SUPER_ORDER.length; i++) {
      const id = C.SUPER_ORDER[i];
      const d = C.SUPERS[id];
      html += '<button type="button" class="super-card ' + id + '" data-super="' + id + '" title="' + d.name + ' — ' + d.cooldown + 's cooldown">' +
        '<span class="super-key">' + d.hotkey + '</span>' +
        '<span class="super-icon" aria-hidden="true">' + SUPER_ICONS[id] + '</span>' +
        '<span class="super-name">' + d.short + '</span>' +
        '<span class="super-sub">' + SUPER_SUB[id] + '</span>' +
        '<span class="super-veil"></span>' +
        '<span class="super-cdtext"></span>' +
        '</button>';
    }
    dom.superGrid.innerHTML = html;
    dom.superButtons = Array.prototype.slice.call(dom.superGrid.querySelectorAll('.super-card'));
    dom.superEls = {};
    for (let i = 0; i < dom.superButtons.length; i++) {
      const btn = dom.superButtons[i];
      const type = btn.getAttribute('data-super');
      dom.superEls[type] = { btn: btn, veil: btn.querySelector('.super-veil'), text: btn.querySelector('.super-cdtext') };
      btn.addEventListener('mouseenter', function () {
        if (G.state.phase !== 'prep' && G.state.phase !== 'wave') return;
        if (performance.now() < (G._previewGuardUntil || 0)) return;
        G.state.preview = { kind: 'super', type: type };
        refreshDossier();
      });
      btn.addEventListener('mouseleave', function () {
        if (G.state.preview && G.state.preview.kind === 'super' && G.state.preview.type === type) {
          G.state.preview = null;
          refreshDossier();
        }
      });
    }
  }

  // ------------------------------------------------------------------ stage selector / title sync
  const STAGE_DEPLOY = { kestrel: 'KESTREL', emberfall: 'EMBERFALL', sable: 'SABLE' };

  function paintStageThumb(canvas, stageId) {
    const world = Art.stages && Art.stages[stageId];
    if (!world || !world.background) return;
    const img = world.background;
    const ctx = canvas.getContext('2d');
    const ratio = canvas.width / canvas.height;
    let sw = img.width;
    let sh = sw / ratio;
    if (sh > img.height) { sh = img.height; sw = sh * ratio; }
    const sx = (img.width - sw) / 2;
    const sy = (img.height - sh) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  }

  function buildStageCards() {
    let html = '';
    for (let i = 0; i < C.STAGE_ORDER.length; i++) {
      const id = C.STAGE_ORDER[i];
      const st = C.STAGES[id];
      const zone = G.reef.active && G.reef.zones[id];
      html += '<button type="button" class="stage-card" data-stage="' + id + '" title="' + (zone ? zone[1] : st.blurb) + '">' +
        '<canvas class="stage-thumb" width="400" height="188" aria-hidden="true"></canvas>' +
        '<span class="stage-top"><em>' + st.code + '</em><span>' + st.waves.length + ' WAVES</span></span>' +
        '<span class="stage-info"><b>' + st.name + '</b><small>' + (zone ? zone[0] : st.biome) + ' // ' + st.sector + '</small></span>' +
        '</button>';
    }
    dom.stageRow.innerHTML = html;
    if (dom.stageMeta) setText(dom.stageMeta, C.STAGE_ORDER.length + ' ZONES ONLINE');
    dom.stageButtons = Array.prototype.slice.call(dom.stageRow.querySelectorAll('.stage-card'));
    for (let i = 0; i < dom.stageButtons.length; i++) {
      paintStageThumb(dom.stageButtons[i].querySelector('canvas'), dom.stageButtons[i].getAttribute('data-stage'));
    }
  }

  G.syncTitle = function () {
    if (dom.diffButtons) {
      for (let i = 0; i < dom.diffButtons.length; i++) {
        dom.diffButtons[i].classList.toggle('selected', dom.diffButtons[i].getAttribute('data-diff') === G.selectedDifficulty);
      }
    }
    if (dom.stageButtons) {
      for (let i = 0; i < dom.stageButtons.length; i++) {
        dom.stageButtons[i].classList.toggle('selected', dom.stageButtons[i].getAttribute('data-stage') === G.selectedStageId);
      }
    }
    const stage = C.STAGES[G.selectedStageId] || C.STAGES[C.DEFAULT_STAGE];
    if (dom.titleKicker) dom.titleKicker.innerHTML = '<i></i>' + stage.corp + ' <span>//</span> ' + stage.sector + ' <span>//</span> LAST STAND PROTOCOL';
    setText(dom.titleSubText, stage.titleSub);
    const zone = G.reef.active && G.reef.zones[stage.id];
    setText(dom.titleCopy, zone ? zone[1] : stage.blurb);
    document.querySelector('.deploy-sub').textContent = zone ? 'Start the defense. The fleet is approaching.' : 'Click to engage. The swarm is already moving.';
    if (dom.brandSub) dom.brandSub.innerHTML = stage.titleSub + ' <span>•</span> ' + stage.sector;
    document.title = 'STARFALL // ' + stage.name;
    if (dom.canvas) dom.canvas.setAttribute('aria-label', stage.name + ' battlefield');
    if (dom.coreRes) dom.coreRes.setAttribute('title', 'Command core integrity. If this reaches zero, ' + stage.titleSub + ' is lost.');
    setText(dom.deployLabel, 'DEPLOY TO ' + (STAGE_DEPLOY[stage.id] || stage.name.toUpperCase()));
    if (dom.deployNote) dom.deployNote.innerHTML = stage.sector + ' <span>·</span> ' + stage.corp + ' <span>·</span> 18:42 LOCAL';
    if (dom.stageThreat) dom.stageThreat.innerHTML = '<b>THREAT</b><span>' + (zone ? zone[2] : stage.threat) + '</span>';
  };

  G.onTitleStageChanged = function () {
    G.state.preview = null;
    G.syncTitle();
    G.refreshWavePanel();
    refreshDossier();
    G.refreshPointerHint();
    G.updateCardStates();
    G.syncControls();
  };

  // ------------------------------------------------------------------ feed & banners
  G.feed = function (text, tone, tag) {
    if (!dom.feed) return;
    text = G.reef.message(text);
    const item = document.createElement('div');
    item.className = 'feed-item ' + (tone || 'info');
    const tags = { info: 'COMMS', good: 'INTEL', warn: 'ALERT', bad: 'ALERT', super: 'ORBITAL' };
    item.innerHTML = '<span class="f-tag">' + (tag || tags[tone] || 'COMMS') + '</span><span>' + text + '</span>';
    dom.feed.appendChild(item);
    while (dom.feed.children.length > 4) dom.feed.removeChild(dom.feed.firstChild);
    window.setTimeout(function () {
      item.classList.add('out');
      window.setTimeout(function () {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 380);
    }, 6500);
  };

  let bannerTimer = null;
  G.banner = function (title, sub, tone, duration) {
    if (!dom.banner) return;
    title = G.reef.message(title); sub = G.reef.message(sub);
    dom.banner.innerHTML = '<div class="b-title">' + title + '</div>' + (sub ? '<div class="b-sub">' + sub + '</div>' : '');
    dom.banner.style.animationDuration = (duration || 2600) + 'ms';
    dom.banner.className = 'banner';
    void dom.banner.offsetWidth;
    dom.banner.className = 'banner show ' + (tone || 'cyan');
    if (bannerTimer) window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(function () {
      dom.banner.classList.remove('show');
    }, (duration || 2600) + 60);
  };

  // ------------------------------------------------------------------ pointer hint
  G.refreshPointerHint = function () {
    const s = G.state;
    let html = '';
    let tone = '';
    let show = false;
    if (s.phase === 'prep' || s.phase === 'wave') {
      if (s.targeting) {
        const d = C.SUPERS[s.targeting.type];
        html = '<b>' + d.name + '</b> — click a target area to fire &nbsp;·&nbsp; radius ' + d.radius + ' &nbsp;·&nbsp; <kbd>RMB</kbd> cancel';
        tone = 'amber';
        show = true;
      } else if (s.buildType) {
        const t = C.TOWERS[s.buildType];
        const cost = t.levels[0].cost;
        if (s.hoverPad != null) {
          if (s.padTower[s.hoverPad]) {
            html = 'PAD OCCUPIED — choose a glowing emplacement &nbsp;·&nbsp; <kbd>RMB</kbd> cancel';
            tone = 'red';
          } else if (s.credits < cost) {
            html = 'INSUFFICIENT CREDITS — ' + t.short + ' needs ' + cost + ' CR &nbsp;·&nbsp; <kbd>RMB</kbd> cancel';
            tone = 'red';
          } else {
            html = '<b>' + t.name + ' — ' + cost + ' CR</b> &nbsp;·&nbsp; click to deploy &nbsp;·&nbsp; <kbd>SHIFT</kbd> keep blueprint &nbsp;·&nbsp; <kbd>RMB</kbd> cancel';
            tone = '';
          }
          show = true;
        } else {
          html = '<b>DEPLOY ' + t.short + '</b> — click a glowing turret pad &nbsp;·&nbsp; <kbd>RMB</kbd> cancel';
          tone = '';
          show = true;
        }
      }
    }
    if (show) {
      dom.cursorHint.innerHTML = html;
      dom.cursorHint.className = 'cursor-hint' + (tone ? ' ' + tone : '');
    } else {
      dom.cursorHint.className = 'cursor-hint hidden';
    }
    dom.mapWrap.classList.toggle('has-hint', show);
  };

  G.syncCursor = function () {
    const s = G.state;
    dom.canvas.style.cursor = (s.targeting || s.buildType) && (s.phase === 'prep' || s.phase === 'wave') ? 'crosshair' : 'default';
  };

  // ------------------------------------------------------------------ dossier helpers
  function statHTML(cells) {
    let out = '<div class="stat-grid">';
    for (let i = 0; i < cells.length; i++) {
      out += '<div class="stat"><span>' + cells[i][0] + '</span><b' + (cells[i][2] ? ' class="' + cells[i][2] + '"' : '') + '>' + cells[i][1] + '</b></div>';
    }
    return out + '</div>';
  }

  function towerStatCells(type, st) {
    if (type === 'vulcan') {
      return [['DPS', Math.round(st.dmg * st.rate)], ['RANGE', st.range], ['FIRE RATE', st.rate + '/s'], ['BARRELS', st.barrels, 'amber']];
    }
    if (type === 'hammer') {
      return [['DAMAGE', st.dmg], ['AIR MULT', '×' + st.airMult.toFixed(2), 'amber'], ['RANGE', st.range], ['TUBES', st.tubes, 'amber']];
    }
    if (type === 'prism') {
      return [['DPS RAMP', st.dps + '→' + Math.round(st.dps * st.rampMax), 'cyan'], ['RANGE', st.range], ['ARMOR PEN', Math.round(st.armorPen * 100) + '%'], ['CHAINS', st.chains, 'cyan']];
    }
    return [['DAMAGE', st.dmg], ['SLOW', Math.round(st.slow * 100) + '%', 'cyan'], ['RANGE', st.range], ['FREEZE', st.freeze > 0 ? st.freeze + 's' : '—']];
  }

  function towerMarkTag(type, st) {
    if (type === 'vulcan') return st.barrels + ' BARRELS';
    if (type === 'hammer') return st.tubes + ' TUBES';
    if (type === 'prism') return st.chains > 0 ? st.chains + ' CHAIN' + (st.chains > 1 ? 'S' : '') : 'FOCUSED BEAM';
    return st.freeze > 0 ? 'DEEP FREEZE' : 'CRYO PULSE';
  }

  function towerNextText(type, cur, next) {
    if (type === 'vulcan') {
      return 'DPS ' + Math.round(cur.dmg * cur.rate) + ' → ' + Math.round(next.dmg * next.rate) + ' · RANGE ' + cur.range + ' → ' + next.range + ' · BARRELS ' + cur.barrels + ' → ' + next.barrels;
    }
    if (type === 'hammer') {
      return 'AIR ×' + cur.airMult.toFixed(2) + ' → ×' + next.airMult.toFixed(2) + ' · RANGE ' + cur.range + ' → ' + next.range + ' · SPLASH ' + cur.splash + ' → ' + next.splash + ' · TUBES ' + cur.tubes + ' → ' + next.tubes;
    }
    if (type === 'prism') {
      return 'DPS ' + cur.dps + '→' + Math.round(cur.dps * cur.rampMax) + ' becomes ' + next.dps + '→' + Math.round(next.dps * next.rampMax) + ' · RANGE ' + cur.range + ' → ' + next.range + ' · CHAINS ' + cur.chains + ' → ' + next.chains;
    }
    return 'DAMAGE ' + cur.dmg + ' → ' + next.dmg + ' · SLOW ' + Math.round(cur.slow * 100) + '% → ' + Math.round(next.slow * 100) + '% · RANGE ' + cur.range + ' → ' + next.range + (next.freeze > 0 && cur.freeze <= 0 ? ' · ADDS FREEZE' : '');
  }

  function upgradePathText(type) {
    const lv = C.TOWERS[type].levels;
    if (type === 'vulcan') return 'Mk II: 4 barrels · 104 DPS &nbsp;→&nbsp; Mk III: 6 barrels · 176 DPS';
    if (type === 'hammer') return 'Mk II: 4 tubes · air ×2.35 &nbsp;→&nbsp; Mk III: 6 tubes · air ×2.60';
    if (type === 'prism') return 'Mk II: twin rails · 1 chain &nbsp;→&nbsp; Mk III: triple rails · 2 chains';
    return 'Mk II: 45% slow · wider pulse &nbsp;→&nbsp; Mk III: 55% slow · brief freeze';
  }

  function compThreatText(counts) {
    const parts = [];
    const order = C.ENEMY_ORDER;
    for (let i = 0; i < order.length; i++) {
      const t = order[i];
      if (counts[t]) parts.push(counts[t] + ' ' + (G.reef.active ? G.reef.machines[t][0] + (counts[t]===1?'':'s') : ENEMY_PLURAL[t]));
    }
    return parts.join(' · ');
  }

  function advisorAdvice(waveDef, waveNum) {
    const s = G.state;
    const stage = G.stage;
    const counts = G.waveCompCounts(waveDef);
    const total = Math.max(1, G.waveTotal(waveDef));
    const air = (counts.dreadwing || 0) + (counts.dreadmatriarch || 0) + (counts.wraith || 0) + (counts.vesper || 0) + (counts.leviathan || 0);
    const swarm = (counts.crawler || 0) + (counts.mauler || 0) + (counts.hellhound || 0) + (counts.razor || 0);
    const armored = (counts.reaver || 0) + (counts.brute || 0) + (counts.behemoth || 0) + (counts.bonetyrant || 0);
    const bossIds = ['dreadmatriarch', 'bonetyrant', 'leviathan', 'behemoth'].filter(function (id) { return (counts[id] || 0) > 0; });
    const boss = bossIds.length > 0;
    const hasHammer = s.towers.some(function (t) { return t.type === 'hammer'; });
    const hasPrism = s.towers.some(function (t) { return t.type === 'prism'; });
    const hasCryo = s.towers.some(function (t) { return t.type === 'cryo'; });
    const hasVulcan = s.towers.some(function (t) { return t.type === 'vulcan'; });
    const airPct = air / total;
    const swarmPct = swarm / total;
    const armorPct = armored / total;
    const canBuild = s.credits >= 70;
    const isPrep = s.phase === 'prep';
    let main = 'Sector Command is on the line. The next wave is already on the scope.';
    let tip = 'Stagger your turrets where the lane bends. Overlapping fields of fire beat one perfect gun.';

    if (G.reef.active) {
      if (boss) {
        main = bossIds.map(id=>G.reef.machines[id][0]).join(' + ') + ' inbound. The machines will deploy reinforcements when destroyed.';
        tip = air ? 'Place a Hammer Battery near a bend to cover the air approach. Keep a reserve for the escorts.' : 'Let Prism lock onto the armor and save a pulse for the smaller machines.';
      } else if (airPct>=.34) {
        main = 'Aircraft approaching the reef. Cover the causeway with overlapping fire.';
        tip = counts.wraith ? 'Phase Jets take half damage while translucent. Catch them on the next bend.' : 'Hammer batteries deal extra damage to aircraft.';
      } else if (counts.mauler) {
        main = 'Ember Hounds are crossing the channel. Their heat shields resist Cryo.';
        tip = 'These machines cannot freeze. Concentrate fire near the first bend.';
      } else if (armorPct>=.34) {
        main = 'Heavy walkers are moving onto the bridge.';
        tip = 'Use Prism against armor. Split Walkers release a pair of Razor Jets.';
      } else {
        main = 'Fast machines on the causeway. Protect the solar core.';
        tip = 'Put Cryo near the bend and cover its range with Vulcan fire.';
      }
    } else if (boss) {
      const first = bossIds[0];
      if (first === 'dreadmatriarch') {
        main = 'Dreadwing Matriarch signature inbound — an armored apex flyer that births three Dreadwings when it falls.';
        tip = hasHammer ? 'Keep Hammer batteries on the pack. Prism Lance ramps hard on the Matriarch; save a superweapon for the Dreadwing brood it releases.' : 'No Hammer Battery online. Deploy one (key 2) now: rockets deal huge bonus damage to the Matriarch and her Dreadwing brood.';
      } else if (first === 'bonetyrant') {
        main = 'Bone Tyrant signature inbound — a bone-plated apex crawler that shatters into five Razor Runners when destroyed.';
        tip = hasPrism ? 'Lock the Prism Lance onto the Tyrant and hold a NOVA or ODIN for the Razor Runner burst that follows.' : 'Prism Lance (key 3) ignores half its armor. Keep Vulcans and Cryo ready for the fast Razor Runners it releases.';
      } else if (first === 'leviathan') {
        main = 'Brood Leviathan signature inbound. That flyer is a flying fortress — Hammer batteries are mandatory.';
        tip = 'Rockets first: Hammer batteries deal massive air damage. Prism Lance ramps hard on the boss while Vulcans clear its escort.';
      } else {
        main = 'Hive Behemoth signature inbound. It is slow, armored, and births a Ripper brood when it dies. Save a superweapon for the kill.';
        tip = 'Prism Lance ignores half its armor. Crater it with ODIN or ABSOLUTE ZERO, then sweep the Ripper brood that bursts out.';
      }
      if (bossIds.length > 1) main += ' Multiple apex signatures are on the same scope.';
    } else if (airPct >= 0.34) {
      main = 'Wings on the scope. This wave leans heavily on flying predators — ground-only firepower will not cut it.';
      const wraiths = (counts.wraith || 0) > 0;
      const dreads = (counts.dreadwing || 0) > 0;
      if (hasHammer) {
        tip = 'Hammer batteries are online: set them near a bend and let the homing warheads work.';
        if (wraiths) tip += ' Rift Wraiths phase out and take half damage while translucent — keep beams on them.';
        else if (dreads) tip += ' Dreadwings have armored wings; Prism Lance cuts through them.';
      } else {
        tip = 'No Hammer Battery online. Deploy one (key 2) before the flyers arrive — rockets deal ×2+ damage to air.';
        if (wraiths) tip += ' Rift Wraiths are fast and phase out; Prism Lance ignores half their armor.';
      }
    } else if (swarmPct >= 0.55) {
      const heat = (counts.mauler || 0) / total >= 0.3;
      const fast = ((counts.hellhound || 0) + (counts.razor || 0)) / total >= 0.3;
      main = 'A ground swarm is coming. Fast, fragile, and numerous — this is a job for volume of fire and area control.';
      if (heat) {
        tip = 'Ash Maulers are heat-hardened: they cannot be frozen and shrug off half of any slow. Lean on Vulcans, Hammer splash and Prism fire.';
      } else if (fast) {
        tip = hasCryo ? 'Hellhounds enrage when wounded and Razor Runners are fast. Cryo buys time, but Vulcan volume and NOVA BARRAGE are the real answer.' : 'Hellhounds enrage when wounded and Razor Runners are fast. A Cryo Emitter at the choke point plus a Vulcan line keeps them in the kill zone.';
      } else if (!hasCryo) {
        tip = 'A Cryo Emitter at the choke point slows the whole column. Pair it with a Vulcan line (key 1) to shred the pack.';
      } else {
        tip = 'Keep the Cryo pulse covering the lane while Vulcans and Prism chains clean up. NOVA BARRAGE turns this wave into a stain.';
      }
    } else if (armorPct >= 0.34) {
      main = 'Heavy carapace inbound. Armored beasts shrug off small arms — bring beams and warheads.';
      const reavers = (counts.reaver || 0) > 0;
      if (!hasPrism) tip = 'Prism Lance (key 3) ignores 50% armor and ramps up the longer it stays locked. Add a Cryo Emitter to hold them in the beam.';
      else tip = 'Let the Prism Lance lock onto the biggest target first, then back it up with Hammer splash. Armor melts under sustained beams.';
      if (reavers) tip += ' Bone Reavers split into two Razor Runners when destroyed.';
    } else if (isPrep && s.stats.towersBuilt === 0) {
      main = 'Grid is quiet. Too quiet. Get hardware on those emplacements before the first beast crawls out of the rift.';
      tip = 'Arm a Vulcan Turret (key 1) and click a glowing pad. Two turrets cover the first lane better than one expensive upgrade.';
    } else if (canBuild && s.credits >= 170) {
      main = 'Requisition is healthy. The cheapest DPS is usually the upgrade you have not bought yet.';
      tip = 'Select a turret and press U. Mark II and III add barrels, tubes, rails and coolant tanks — upgrades are more credit-efficient than another bare turret.';
    } else if (!hasVulcan && !hasPrism && !hasCryo && !hasHammer) {
      main = 'Sector Command is waiting on you, Commander.';
      tip = 'Build with 1—4. Upgrade with U. Call in superweapons with Q, W and E once a wave is active.';
    } else if (!isPrep) {
      main = 'The line is engaged. Watch the boss bar, keep your cooldowns turning, and do not let leaks reach the core.';
      tip = 'Superweapons only fire during a wave. ODIN deletes a cluster; NOVA shreds swarms and wings; ABSOLUTE ZERO freezes everything in a wide radius.';
    }
    return {
      main: main,
      threat: 'Wave ' + G.pad2(waveNum) + ' — ' + compThreatText(counts) + '.',
      tip: tip,
    };
  }

  function dossierShell(art, eyebrow, title, subtitle, tags, body, footer) {
    return '<div class="dossier-top">' +
      '<div class="dossier-art">' + art + '</div>' +
      '<div class="dossier-heading"><span class="eyebrow">' + eyebrow + '</span><h2>' + title + '</h2><p>' + subtitle + '</p><div class="dossier-tags">' + tags + '</div></div>' +
      '</div>' +
      '<p class="dossier-copy">' + body.copy + '</p>' +
      (body.stats || '') +
      (body.next || '') +
      (body.hint || '') +
      (footer || '');
  }

  function towerDossierHTML(tower, mode) {
    const tdef = C.TOWERS[tower.type];
    const st = tdef.levels[tower.level];
    const next = tower.level < 2 ? tdef.levels[tower.level + 1] : null;
    const art = '<canvas id="dossier-art" width="188" height="188" aria-hidden="true"></canvas>';
    const tags = '<span class="tag amber">MK ' + st.mark + '</span><span class="tag cyan">' + towerMarkTag(tower.type, st) + '</span><span class="tag">' + tdef.target.toUpperCase() + '</span>';
    const eyebrow = (mode === 'preview' ? 'DEFENSE GRID // PLATFORM' : 'TURRET ONLINE // PAD ' + G.pad2(tower.padIndex + 1));
    let nextHTML;
    if (next) {
      nextHTML = '<div class="next-line"><b>NEXT — ' + next.name + ':</b> ' + towerNextText(tower.type, st, next) + '</div>';
    } else {
      nextHTML = '<div class="next-line max"><b>MAXIMUM MARK</b> — this platform is fully refitted. All barrels, tubes, rails and coolant tanks are installed.</div>';
    }
    let actions;
    if (next) {
      const refund = Math.floor(tower.invested * C.SELL_REFUND);
      actions = '<div class="dossier-actions">' +
        '<button type="button" class="btn btn-amber" data-action="upgrade" data-cost="' + next.upgradeCost + '" title="Install ' + next.name + ' (U)">UPGRADE — ' + next.upgradeCost + ' CR</button>' +
        '<button type="button" class="btn btn-ghost sell" data-action="sell" title="Salvage this turret (X)">SALVAGE +' + refund + ' CR</button>' +
        '</div>';
    } else {
      const refund = Math.floor(tower.invested * C.SELL_REFUND);
      actions = '<div class="dossier-actions">' +
        '<button type="button" class="btn" disabled>MAX MARK</button>' +
        '<button type="button" class="btn btn-ghost sell" data-action="sell" title="Salvage this turret (X)">SALVAGE +' + refund + ' CR</button>' +
        '</div>';
    }
    const hint = mode === 'preview'
      ? '<div class="dossier-hint cyan">Press <b>' + tdef.hotkey + '</b> or click the card to arm the blueprint, then pick a glowing pad.</div>'
      : '';
    return dossierShell(art, eyebrow, st.name, tdef.role, tags, {
      copy: tdef.desc,
      stats: statHTML(towerStatCells(tower.type, st)),
      next: nextHTML,
      hint: hint,
    }, actions);
  }

  function buildDossierHTML(type, armed) {
    const tdef = C.TOWERS[type];
    const st = tdef.levels[0];
    const art = '<canvas id="dossier-art" width="188" height="188" aria-hidden="true"></canvas>';
    const tags = '<span class="tag amber">' + st.cost + ' CR</span><span class="tag">3 MARKS</span><span class="tag cyan">' + tdef.hotkey + '</span>';
    const eyebrow = armed ? 'DEFENSE GRID // DEPLOYMENT ARMED' : 'DEFENSE GRID // BLUEPRINT';
    const hint = armed
      ? '<div class="dossier-hint"><b>Click a glowing emplacement pad to deploy.</b> Hold <kbd>SHIFT</kbd> to keep the blueprint armed after placing. <kbd>RMB</kbd> cancels.</div>'
      : '<div class="dossier-hint cyan">Press <b>' + tdef.hotkey + '</b> or click the card to arm the blueprint. Three upgrade marks per platform.</div>';
    return dossierShell(art, eyebrow, tdef.name, tdef.role, tags, {
      copy: tdef.desc,
      stats: statHTML(towerStatCells(type, st)),
      next: '<div class="next-line"><b>UPGRADE PATH:</b> ' + upgradePathText(type) + '</div>',
      hint: hint,
    });
  }

  function padDossierHTML(padIdx) {
    const art = '<canvas id="dossier-art" width="188" height="188" aria-hidden="true"></canvas>';
    const tags = '<span class="tag cyan">CLEAR</span><span class="tag">GRID ' + G.pad2(padIdx + 1) + '</span>';
    const hint = '<div class="dossier-hint"><b>Choose a blueprint:</b> press <kbd>1</kbd>–<kbd>4</kbd> or click a Defense Grid card, then click any glowing pad.</div>';
    return dossierShell(art, 'EMPLACEMENT // PAD ' + G.pad2(padIdx + 1), 'OPEN TURRET PAD', G.stage.titleSub + ' defense grid', tags, {
      copy: 'This emplacement is wired and waiting. Arm a blueprint from the Defense Grid and click the pad to deploy. Turrets can be upgraded twice and salvaged at any time.',
      hint: hint,
    });
  }

  function superDossierHTML(type, targeting) {
    const def = C.SUPERS[type];
    const s = G.state;
    const art = '<div class="super-portrait" style="--sc:' + def.color + '">' + SUPER_ICONS[type] + '</div>';
    const tags = '<span class="tag violet">CD ' + def.cooldown + 's</span><span class="tag cyan">RADIUS ' + def.radius + '</span><span class="tag amber">' + def.hotkey + '</span>';
    let cells;
    let effect;
    if (type === 'orbital') {
      cells = [['DAMAGE', def.damageBase + '+' + def.damagePerWave + '/WAVE'], ['BLAST RADIUS', def.radius], ['COOLDOWN', def.cooldown + 's'], ['ARMOR', 'IGNORED', 'amber']];
      effect = '<b>KINETIC LANCE:</b> calls a precision strike from orbit. Massive raw damage in the target circle; scorches the ground.';
    } else if (type === 'nova') {
      cells = [['DMG / BOMB', def.damageBase + '+' + def.damagePerWave + '/WAVE'], ['WARHEADS', def.bombs, 'amber'], ['BLAST RADIUS', def.bombRadius], ['COOLDOWN', def.cooldown + 's']];
      effect = '<b>CLUSTER BARRAGE:</b> ' + def.bombs + ' warheads scatter across the zone over two seconds. Overlapping blasts shred swarms, wings and bosses alike.';
    } else {
      cells = [['FREEZE', def.freeze + 's', 'cyan'], ['BOSS FREEZE', (def.freeze * def.bossFreezeMult).toFixed(1) + 's'], ['BLAST RADIUS', def.radius], ['COOLDOWN', def.cooldown + 's']];
      effect = '<b>CRYO WARHEAD:</b> freezes everything in a wide blast and deals heavy cold damage. Bosses resist over half the freeze duration, but still stop dead.';
    }
    let hint;
    if (targeting) {
      hint = '<div class="dossier-hint"><b>Click anywhere in the sector to fire.</b> The cooldown starts as soon as you commit. <kbd>RMB</kbd> / <kbd>ESC</kbd> cancels.</div>';
    } else if (s.cooldowns[type] > 0) {
      hint = '<div class="dossier-hint cyan"><b>Recharging.</b> Watch the Orbital Command card for the live countdown. Damage scales with the current wave number.</div>';
    } else if (s.phase !== 'wave') {
      hint = '<div class="dossier-hint cyan"><b>Standby.</b> Superweapons can only be fired while a wave is active. It will be ready when the horn sounds.</div>';
    } else {
      hint = '<div class="dossier-hint cyan"><b>Ready.</b> Press <kbd>' + def.hotkey + '</kbd> or click the Orbital Command card, then designate a target.</div>';
    }
    return dossierShell(art, 'ORBITAL COMMAND // ' + (targeting ? 'TARGETING' : 'SUPERWEAPON'), def.name, 'Strategic strike asset', tags, {
      copy: def.desc,
      stats: statHTML(cells),
      next: '<div class="next-line">' + effect + '</div>',
      hint: hint,
    });
  }

  function advisorDossierHTML() {
    const s = G.state;
    const waveNum = s.waveIndex || 1;
    const waveDef = s.waveDef || G.getWave(waveNum);
    const advice = advisorAdvice(waveDef, waveNum);
    const towerCount = s.towers.length;
    const usedPads = s.towers.length;
    const art = '<canvas id="dossier-art" width="188" height="188" aria-hidden="true"></canvas>';
    const tags = '<span class="tag cyan">' + (towerCount ? towerCount + ' TURRET' + (towerCount > 1 ? 'S' : '') + ' ONLINE' : 'GRID STANDBY') + '</span><span class="tag">PADS ' + usedPads + '/' + G.stage.pads.length + '</span>';
    const keys = '<div class="advisor-keys"><span><b>1—4</b> arm turret</span><span><b>Q/W/E</b> superweapons</span><span><b>U</b> upgrade</span><span><b>X</b> salvage</span></div>';
    const notes = '<div class="advisor-notes">' +
      '<div class="note"><b>Threat</b><span>' + advice.threat + '</span></div>' +
      '<div class="note tip"><b>Tip</b><span>' + advice.tip + '</span></div>' +
      '</div>';
    return dossierShell(art, 'TACTICAL ADVISOR // LIVE', 'SGT. VEGA', 'Tactical Command', tags, {
      copy: advice.main,
      hint: notes,
    }, keys);
  }

  // ------------------------------------------------------------------ dossier refresh
  function refreshDossier() {
    const s = G.state;
    let ctx = null;
    if (s.preview) {
      ctx = { kind: s.preview.kind, type: s.preview.type };
    } else if (s.selectedTowerId != null) {
      const t = s.towers.find(function (x) { return x.id === s.selectedTowerId; });
      ctx = t ? { kind: 'tower', tower: t } : { kind: 'advisor' };
    } else if (s.buildType) {
      ctx = { kind: 'buildMode', type: s.buildType };
    } else if (s.targeting) {
      ctx = { kind: 'superMode', type: s.targeting.type };
    } else if (s.selectedPad != null) {
      ctx = { kind: 'pad', pad: s.selectedPad };
    } else {
      ctx = { kind: 'advisor' };
    }
    let html = '';
    if (ctx.kind === 'advisor') html = advisorDossierHTML();
    else if (ctx.kind === 'tower') html = towerDossierHTML(ctx.tower, 'online');
    else if (ctx.kind === 'build') html = buildDossierHTML(ctx.type, false);
    else if (ctx.kind === 'buildMode') html = buildDossierHTML(ctx.type, true);
    else if (ctx.kind === 'super' || ctx.kind === 'superMode') html = superDossierHTML(ctx.type, ctx.kind === 'superMode');
    else if (ctx.kind === 'pad') html = padDossierHTML(ctx.pad);
    dom.dossier.innerHTML = html;
    const cv = document.getElementById('dossier-art');
    if (cv) {
      if (ctx.kind === 'advisor') {
        paintPortrait(cv);
      } else if (ctx.kind === 'tower') {
        paintTowerComposite(cv, ctx.tower.type, ctx.tower.level, ctx.tower.angle);
      } else if (ctx.kind === 'build' || ctx.kind === 'buildMode') {
        paintTowerComposite(cv, ctx.type, 0, -0.38);
      } else {
        paintPadArt(cv);
      }
    }
    G._dossierCtx = ctx;
    syncDossierAffordability();
  }
  G.refreshDossier = refreshDossier;

  function syncDossierAffordability() {
    const s = G.state;
    const btns = dom.dossier.querySelectorAll('button[data-cost]');
    for (let i = 0; i < btns.length; i++) {
      const cost = parseInt(btns[i].getAttribute('data-cost'), 10) || 0;
      btns[i].disabled = s.credits < cost;
    }
  }

  // ------------------------------------------------------------------ wave intel panel
  G.refreshWavePanel = function () {
    const s = G.state;
    const stage = G.stage;
    const waveCount = stage.waves.length;
    const waveNum = s.waveIndex || 1;
    const def = s.waveDef || G.getWave(waveNum);
    const endlessTag = s.endless && waveNum > waveCount;
    setText(dom.waveTag, G.pad2(waveNum) + ' / ' + (endlessTag ? '∞' : G.pad2(waveCount)));
    const comp = C.waveComposition(def);
    let html = '';
    for (let i = 0; i < comp.length; i++) {
      const t = comp[i].type;
      const edef = C.ENEMIES[t];
      html += '<span class="comp-chip' + (edef.boss ? ' boss' : '') + '">' +
        '<canvas width="48" height="48" data-enemy="' + t + '" aria-hidden="true"></canvas><span>×' + comp[i].count + '</span></span>';
    }
    dom.waveComp.innerHTML = html;
    const canvases = dom.waveComp.querySelectorAll('canvas');
    for (let i = 0; i < canvases.length; i++) paintEnemyIcon(canvases[i], canvases[i].getAttribute('data-enemy'));
  };

  // ------------------------------------------------------------------ controls & HUD
  G.syncControls = function () {
    const s = G.state;
    dom.btnSpeed.classList.toggle('active', s.speed === 2);
    dom.speedLabel.textContent = s.speed === 2 ? '2×' : '1×';
    dom.btnPause.classList.toggle('paused', s.paused);
    dom.btnPause.title = s.paused ? 'Resume (Space)' : 'Pause (Space)';
    dom.btnAudio.classList.toggle('muted', G.audio.muted);
    dom.btnAudio.title = G.audio.muted ? 'Unmute audio (M)' : 'Mute audio (M)';
  };

  G.updateCardStates = function () {
    const s = G.state;
    const active = s.phase === 'prep' || s.phase === 'wave';
    for (let i = 0; i < dom.buildButtons.length; i++) {
      const btn = dom.buildButtons[i];
      const type = btn.getAttribute('data-build');
      const cost = C.TOWERS[type].levels[0].cost;
      btn.classList.toggle('selected', s.buildType === type);
      btn.classList.toggle('cant-afford', s.credits < cost);
      btn.disabled = !active;
    }
  };

  function updateSuperCards() {
    const s = G.state;
    for (let i = 0; i < C.SUPER_ORDER.length; i++) {
      const id = C.SUPER_ORDER[i];
      const els = dom.superEls[id];
      if (!els) continue;
      const cd = s.cooldowns[id];
      const max = s.cooldownMax[id] || C.SUPERS[id].cooldown;
      let st = 'standby';
      let label = 'STANDBY';
      if (s.targeting && s.targeting.type === id) { st = 'armed'; label = 'LOCKED'; }
      else if (cd > 0) { st = 'cooling'; label = Math.ceil(cd) + 's'; }
      else if (s.phase === 'wave' && !s.paused) { st = 'ready'; label = 'READY'; }
      else if (s.phase === 'victory' || s.phase === 'defeat') { st = 'cooling'; label = '—'; }
      const cls = 'super-card ' + id + ' ' + st;
      if (els.btn._sfClass !== cls) {
        els.btn._sfClass = cls;
        els.btn.className = cls;
        els.btn.setAttribute('aria-disabled', st === 'ready' || st === 'armed' ? 'false' : 'true');
      }
      const pct = cd > 0 ? (cd / max) * 100 : 0;
      const pctStr = pct.toFixed(1) + '%';
      if (els.veil._sfH !== pctStr) { els.veil._sfH = pctStr; els.veil.style.height = pctStr; }
      setText(els.text, label);
    }
  }

  function primaryBoss() {
    const list = G.state.enemies;
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.boss && !e.dead) {
        if (!best || e.hp > best.hp) best = e;
      }
    }
    return best;
  }

  G.updateHUD = function () {
    const s = G.state;
    const titleMode = s.phase === 'title';
    const diff = C.DIFFICULTY[titleMode ? G.selectedDifficulty : s.difficulty] || C.DIFFICULTY.veteran;
    const waveCount = G.stage.waves.length;
    const waveLabelText = titleMode ? 'WAVE 01 / ' + G.pad2(waveCount) : ('WAVE ' + G.pad2(s.waveIndex) + ' / ' + ((s.endless && s.waveIndex > waveCount) ? '∞' : G.pad2(waveCount)));
    setText(dom.waveLabel, waveLabelText);

    if (titleMode) {
      setText(dom.hudCredits, String(diff.credits));
      setText(dom.hudCore, String(diff.core));
      setText(dom.hudCoreMax, '/ ' + diff.core);
      dom.coreFill.style.width = '100%';
      setClass(dom.coreBar, 'core-bar');
      setClass(dom.waveStatus, 'phase-status');
      setText(dom.waveStatus, 'STANDBY');
      setText(dom.waveSub, 'Awaiting deployment order.');
      dom.waveProgress.style.width = '0%';
      setClass(dom.phaseBar, 'phase-bar amber');
    } else {
      setText(dom.hudCredits, String(Math.floor(s.credits)));
      setText(dom.hudCore, String(Math.max(0, Math.ceil(s.coreHp))));
      setText(dom.hudCoreMax, '/ ' + s.coreMax);
      const corePct = s.coreMax > 0 ? Math.max(0, Math.min(1, s.coreHp / s.coreMax)) : 0;
      dom.coreFill.style.width = (corePct * 100).toFixed(1) + '%';
      setClass(dom.coreBar, 'core-bar' + (corePct <= 0.25 ? ' critical' : corePct <= 0.5 ? ' low' : ''));

      if (s.phase === 'prep') {
        const total = G.waveTotal(s.waveDef || G.getWave(s.waveIndex));
        const boss = G.waveHasBoss(s.waveDef || G.getWave(s.waveIndex));
        setClass(dom.waveStatus, 'phase-status');
        setText(dom.waveStatus, 'DEFENSE WINDOW');
        setText(dom.waveSub, 'Wave ' + G.pad2(s.waveIndex) + ' inbound in ' + G.fmtCountdown(s.prepTimer) + ' — ' + total + ' hostiles' + (boss ? (G.reef.active ? ' // APEX MACHINE' : ' // APEX ORGANISM') : ''));
        const pct = s.prepMax > 0 ? (1 - s.prepTimer / s.prepMax) * 100 : 0;
        dom.waveProgress.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
        setClass(dom.phaseBar, 'phase-bar amber');
      } else if (s.phase === 'wave') {
        const boss = primaryBoss();
        const remaining = s.enemies.length + s.spawnQueue.length;
        setClass(dom.waveStatus, 'phase-status ' + (boss ? 'danger' : 'engaged'));
        setText(dom.waveStatus, boss ? 'APEX ENGAGED' : 'WAVE ENGAGED');
        setText(dom.waveSub, remaining + ' hostile' + (remaining === 1 ? '' : 's') + ' remaining' + (boss ? ' // ' + G.reef.name(boss.def).toUpperCase() + ' ON THE FIELD' : ''));
        const totalEver = Math.max(1, s.waveTotalEver || 1);
        const pct = (1 - remaining / totalEver) * 100;
        dom.waveProgress.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
        setClass(dom.phaseBar, 'phase-bar' + (boss ? ' red' : ''));
      } else if (s.phase === 'victory') {
        setClass(dom.waveStatus, 'phase-status secured');
        setText(dom.waveStatus, 'OUTPOST SECURED');
        setText(dom.waveSub, 'All ' + waveCount + ' waves repelled. ' + G.stage.titleSub + ' holds.');
        dom.waveProgress.style.width = '100%';
        setClass(dom.phaseBar, 'phase-bar green');
      } else {
        setClass(dom.waveStatus, 'phase-status danger');
        setText(dom.waveStatus, 'CORE LOST');
        setText(dom.waveSub, s.endless ? 'The endless line has broken.' : G.stage.titleSub + ' has fallen. Signal lost.');
        setClass(dom.phaseBar, 'phase-bar red');
      }
    }

    // boss bar
    const boss = (!titleMode && (s.phase === 'wave' || s.phase === 'defeat')) ? primaryBoss() : null;
    setOverlay(dom.bossBar, !!boss);
    if (boss) {
      setText(dom.bossName, G.reef.name(boss.def).toUpperCase());
      const pct = Math.max(0, boss.hp / boss.maxHp) * 100;
      dom.bossFill.style.width = pct.toFixed(1) + '%';
      setText(dom.bossHp, Math.ceil(pct) + '%');
    }

    // wave intel timer & launch button
    let tLabel = 'NEXT WAVE';
    let tValue = '--:--';
    let tClass = 'wave-timer-val';
    let lLabel = 'AWAITING DEPLOY';
    let lBonus = '';
    let lDisabled = true;
    if (s.phase === 'prep') {
      tLabel = 'NEXT WAVE';
      tValue = G.fmtCountdown(s.prepTimer);
      const bonus = Math.max(0, Math.ceil(s.prepTimer * C.EARLY_BONUS_RATE));
      lLabel = 'LAUNCH NOW';
      lBonus = bonus > 0 ? '+' + bonus + ' CR' : 'AUTO';
      lDisabled = false;
    } else if (s.phase === 'wave') {
      const remaining = s.enemies.length + s.spawnQueue.length;
      const b = primaryBoss();
      tLabel = remaining === 1 ? 'HOSTILE LEFT' : 'HOSTILES LEFT';
      tValue = String(remaining);
      tClass = 'wave-timer-val ' + (b ? 'danger' : 'engaged');
      lLabel = 'WAVE ENGAGED';
      lDisabled = true;
    } else if (s.phase === 'victory' || s.phase === 'defeat') {
      tLabel = 'MISSION OVER';
      tValue = '--:--';
      lLabel = s.phase === 'victory' ? 'SECTOR SECURED' : 'SIGNAL LOST';
      lDisabled = true;
    }
    setText(dom.waveTimerLabel, tLabel);
    setText(dom.waveTimer, tValue);
    if (dom.waveTimer._sfHClass !== tClass) { dom.waveTimer._sfHClass = tClass; dom.waveTimer.className = tClass; }
    setText(dom.launchLabel, lLabel);
    if (lBonus) {
      dom.launchBonus.classList.remove('hidden');
      setText(dom.launchBonus, lBonus);
    } else {
      dom.launchBonus.classList.add('hidden');
    }
    dom.launchBtn.disabled = lDisabled;

    updateSuperCards();
    G.updateCardStates();
    // affordability of dossier buttons
    if (G._dossierCtx) syncDossierAffordability();
  };

  // ------------------------------------------------------------------ pause / end overlays
  G.onPauseShown = function () {
    const s = G.state;
    const waveCount = G.stage.waves.length;
    dom.pauseStats.innerHTML =
      '<div class="pause-stat"><span>WAVE</span><b>' + G.pad2(s.waveIndex) + ' / ' + (s.endless && s.waveIndex > waveCount ? '∞' : G.pad2(waveCount)) + '</b></div>' +
      '<div class="pause-stat"><span>HOSTILES KILLED</span><b>' + s.stats.kills + '</b></div>' +
      '<div class="pause-stat"><span>SESSION TIME</span><b>' + G.fmtTime(s.stats.timePlayed) + '</b></div>';
    setOverlay(dom.pauseOverlay, true);
    G.syncControls();
  };
  G.onPauseHidden = function () {
    setOverlay(dom.pauseOverlay, false);
    G.syncControls();
  };

  G.onGameEnd = function (victory) {
    const s = G.state;
    const stage = G.stage;
    const waveCount = stage.waves.length;
    const endlessDefeat = !victory && s.endless;
    dom.endModal.classList.remove('victory', 'defeat');
    dom.endModal.classList.add(victory ? 'victory' : 'defeat');
    if (victory) {
      dom.endKicker.textContent = 'CAMPAIGN COMPLETE // ' + stage.titleSub + ' SECURED';
      dom.endTitle.textContent = 'SECTOR SECURED';
      dom.endCopy.textContent = G.reef.active ? 'The machines have fallen silent. The solar core is secure.' : 'The brood is broken and ' + stage.titleSub + ' still stands. ' + waveCount + ' waves crashed against your grid — and the sector knows your name. The rift is quiet… for now.';
    } else if (endlessDefeat) {
      dom.endKicker.textContent = 'ENDLESS PROTOCOL // SIGNAL LOST';
      dom.endTitle.textContent = 'THE LINE BREAKS';
      dom.endCopy.textContent = stage.titleSub + ' held for ' + Math.max(0, s.stats.wavesCleared - waveCount) + ' waves beyond the campaign before the core went dark. The swarm remembers. So does the fleet.';
    } else {
      dom.endKicker.textContent = 'SIGNAL LOST // OUTPOST OVERRUN';
      dom.endTitle.textContent = 'OUTPOST LOST';
      dom.endCopy.textContent = 'The command core is dark and the swarm pours through ' + stage.titleSub + '. Regroup, Commander. The sector needs a second line.';
    }
    dom.endStats.innerHTML =
      '<div class="end-stat gold"><span>WAVES CLEARED</span><b>' + s.stats.wavesCleared + '</b></div>' +
      '<div class="end-stat cyan"><span>HOSTILES KILLED</span><b>' + s.stats.kills + '</b></div>' +
      '<div class="end-stat gold"><span>CREDITS EARNED</span><b>' + s.stats.creditsEarned + '</b></div>' +
      '<div class="end-stat"><span>SESSION TIME</span><b>' + G.fmtTime(s.stats.timePlayed) + '</b></div>' +
      '<div class="end-stat ' + (victory ? 'green' : '') + '"><span>CORE INTEGRITY</span><b>' + Math.max(0, Math.ceil(s.coreHp)) + ' / ' + s.coreMax + '</b></div>' +
      '<div class="end-stat"><span>TURRETS BUILT</span><b>' + s.stats.towersBuilt + '</b></div>' +
      '<div class="end-stat cyan"><span>SUPERWEAPONS USED</span><b>' + s.stats.supersUsed + '</b></div>' +
      '<div class="end-stat"><span>DIFFICULTY</span><b>' + (C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran).label + '</b></div>';
    setOverlay(dom.endEndlessBtn, victory && !s.endless);
    setOverlay(dom.pauseOverlay, false);
    setOverlay(dom.endOverlay, true);
    G.refreshWavePanel();
    G.syncControls();
    G.refreshPointerHint();
    G.syncCursor();
  };

  G.onContinueEndless = function () {
    G._previewGuardUntil = performance.now() + 320;
    G.state.preview = null;
    setOverlay(dom.endOverlay, false);
    G.banner('ENDLESS PROTOCOL', 'CAMPAIGN COMPLETE // WAVE ' + G.pad2(G.state.waveIndex) + ' INBOUND', 'amber');
    G.feed('Endless protocol engaged. Requisition and reinforcements continue; the swarm will not stop.', 'warn', 'COMMAND');
    G.refreshWavePanel();
    refreshDossier();
    G.refreshPointerHint();
    G.updateCardStates();
    G.syncControls();
    G.syncCursor();
  };

  G.onWaveStarted = function () {
    G.refreshWavePanel();
    refreshDossier();
    G.refreshPointerHint();
    G.updateCardStates();
    G.syncControls();
    G.syncCursor();
  };

  // ------------------------------------------------------------------ session flow hooks
  G.onSessionStart = function () {
    G._previewGuardUntil = performance.now() + 320;
    G.state.preview = null;
    dom.app.classList.remove('title-mode');
    setOverlay(dom.titleOverlay, false);
    setOverlay(dom.pauseOverlay, false);
    setOverlay(dom.endOverlay, false);
    dom.feed.innerHTML = '';
    const s = G.state;
    const diff = C.DIFFICULTY[s.difficulty] || C.DIFFICULTY.veteran;
    const stage = G.stage;
    G.syncTitle();
    G.feed('Command link established. ' + diff.label + ' protocol engaged — ' + s.credits + ' CR, core ' + s.coreMax + '.', 'info', 'COMMAND');
    G.feed('Wave 01 inbound in ' + s.prepMax + ' seconds. Arm a blueprint and fortify the grid.', 'warn', 'ALERT');
    G.banner('DEFENSE GRID ONLINE', 'FORTIFY ' + stage.titleSub + ' — WAVE 01 INBOUND', 'cyan');
    G.refreshWavePanel();
    refreshDossier();
    G.refreshPointerHint();
    G.updateCardStates();
    G.syncControls();
    G.syncCursor();
  };

  G.onEnterTitle = function () {
    dom.app.classList.add('title-mode');
    setOverlay(dom.titleOverlay, true);
    setOverlay(dom.pauseOverlay, false);
    setOverlay(dom.endOverlay, false);
    dom.feed.innerHTML = '';
    dom.banner.className = 'banner';
    dom.bossBar.classList.add('hidden');
    setOverlay(dom.cursorHint, false);
    dom.mapWrap.classList.remove('has-hint');
    G.syncTitle();
    G.refreshWavePanel();
    refreshDossier();
    G.refreshPointerHint();
    G.updateCardStates();
    G.syncControls();
    G.syncCursor();
  };

  // ------------------------------------------------------------------ input handlers
  function canvasPoint(e) {
    const r = dom.canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (dom.canvas.width / r.width);
    const y = (e.clientY - r.top) * (dom.canvas.height / r.height);
    return { x: x, y: y };
  }

  function onCanvasMove(e) {
    const s = G.state;
    const p = canvasPoint(e);
    s.mouse.x = p.x;
    s.mouse.y = p.y;
    s.mouse.inside = true;
    const rawPad = G.padAt(p.x, p.y);
    const pad = rawPad >= 0 ? rawPad : null;
    if (pad !== s.hoverPad) {
      s.hoverPad = pad;
      G.refreshPointerHint();
    }
  }

  function onCanvasLeave() {
    const s = G.state;
    s.mouse.inside = false;
    if (s.hoverPad != null) {
      s.hoverPad = null;
      G.refreshPointerHint();
    }
  }

  function onCanvasClick(e) {
    const s = G.state;
    if (s.phase !== 'prep' && s.phase !== 'wave') return;
    if (s.paused) return;
    const p = canvasPoint(e);
    s.mouse.x = p.x;
    s.mouse.y = p.y;
    G.handleMapClick(p.x, p.y, e.shiftKey);
    e.preventDefault();
  }

  function onKeyDown(e) {
    if (e.target.closest?.('.style-choice') && (e.key===' ' || e.key==='Enter')) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isMobilePortrait()) return;
    const s = G.state;
    const key = e.key;
    const low = key.toLowerCase();
    if (s.phase === 'title') {
      if (key === 'Enter') {
        e.preventDefault();
        G.startSession(G.selectedDifficulty);
        requestGameFullscreen();
      } else if (low === 'm') {
        G.toggleMute();
      }
      return;
    }
    if (s.phase === 'victory' || s.phase === 'defeat') {
      if (key === 'Enter') {
        e.preventDefault();
        if (s.phase === 'defeat' || !s.endless) G.restartSession();
      } else if (key === 'Escape') {
        e.preventDefault();
        G.quitToTitle();
      }
      return;
    }
    if (s.paused) {
      if (key === ' ' || low === 'p' || key === 'Escape') {
        e.preventDefault();
        G.togglePause(false);
      }
      return;
    }
    let handled = true;
    switch (low) {
      case 'escape': {
        e.preventDefault();
        const r = G.escapeAction();
        if (r === 'none') G.togglePause(true);
        break;
      }
      case ' ':
      case 'spacebar':
        e.preventDefault();
        G.togglePause(true);
        break;
      case 'p':
        G.togglePause(true);
        break;
      case 'f':
        G.toggleSpeed();
        break;
      case 'm':
        G.toggleMute();
        break;
      case '1': case '2': case '3': case '4': {
        const idx = parseInt(low, 10) - 1;
        if (C.TOWER_ORDER[idx]) G.selectBuild(C.TOWER_ORDER[idx]);
        break;
      }
      case 'q': G.armSuper('orbital'); break;
      case 'w': G.armSuper('nova'); break;
      case 'e': G.armSuper('cryo'); break;
      case 'u': G.upgradeSelected(); break;
      case 'x': case 'delete': G.sellSelected(); break;
      case 'enter':
        if (s.phase === 'prep') {
          e.preventDefault();
          G.launchNow();
        } else {
          handled = false;
        }
        break;
      default:
        handled = false;
    }
    if (handled && document.activeElement && document.activeElement.blur) {
      if (document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
    }
  }

  // ------------------------------------------------------------------ init
  G.initUI = function () {
    const pauseCopy = dom.pauseOverlay.querySelector('.modal-copy');
    const tech = document.querySelector('.title-tech');
    const classicCopy = pauseCopy.textContent, classicTech = tech.innerHTML;
    G.reef.install(function () {
      pauseCopy.textContent = G.reef.active ? 'The fleet is holding position. Resume when ready.' : classicCopy;
      tech.innerHTML = G.reef.active ? 'SOLAR REEF <span>//</span> OCEAN DEFENSE NETWORK' : classicTech;
      document.querySelector('.boss-tag').textContent=G.reef.active ? 'APEX MACHINE' : 'APEX ORGANISM';
      buildDifficultyCards();
      buildStageCards();
      for (const btn of dom.buildButtons) paintTowerComposite(btn.querySelector('canvas'),btn.dataset.build,2,-.36);
      G.syncTitle();
      G.refreshWavePanel();
      refreshDossier();
      G.updateCardStates();
    });
    buildDifficultyCards();
    buildStageCards();
    buildBuildCards();
    buildSuperCards();
    G.syncTitle();
    syncFullscreenControls();
    updateOrientationGate();

    dom.stageRow.addEventListener('click', function (e) {
      const btn = e.target.closest('.stage-card');
      if (!btn) return;
      G.setTitleStage(btn.getAttribute('data-stage'));
      blur(e);
    });
    dom.difficultyRow.addEventListener('click', function (e) {
      const btn = e.target.closest('.diff-card');
      if (!btn) return;
      G.setDifficulty(btn.getAttribute('data-diff'));
      blur(e);
    });
    dom.deployBtn.addEventListener('click', function (e) {
      e.preventDefault();
      G.startSession(G.selectedDifficulty);
      requestGameFullscreen();
      blur(e);
    });
    dom.buildGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('.build-card');
      if (!btn) return;
      G.selectBuild(btn.getAttribute('data-build'));
      blur(e);
    });
    dom.superGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('.super-card');
      if (!btn) return;
      G.armSuper(btn.getAttribute('data-super'));
      blur(e);
    });
    dom.dossier.addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      const action = btn.getAttribute('data-action');
      if (action === 'upgrade') G.upgradeSelected();
      else if (action === 'sell') G.sellSelected();
      blur(e);
    });
    dom.launchBtn.addEventListener('click', function (e) {
      if (dom.launchBtn.disabled) return;
      G.launchNow();
      blur(e);
    });
    dom.btnSpeed.addEventListener('click', function (e) { G.toggleSpeed(); blur(e); });
    dom.btnPause.addEventListener('click', function (e) { G.togglePause(); blur(e); });
    dom.btnAudio.addEventListener('click', function (e) { G.toggleMute(); blur(e); });
    if (dom.btnFullscreen) dom.btnFullscreen.addEventListener('click', function (e) { toggleGameFullscreen(); blur(e); });
    if (dom.titleFsBtn) dom.titleFsBtn.addEventListener('click', function (e) { toggleGameFullscreen(); blur(e); });
    if (dom.gateFsBtn) dom.gateFsBtn.addEventListener('click', function (e) { tryGateFullscreen(); blur(e); });
    dom.resumeBtn.addEventListener('click', function (e) { G.togglePause(false); blur(e); });
    dom.pauseRestartBtn.addEventListener('click', function (e) { G.restartSession(); blur(e); });
    dom.pauseTitleBtn.addEventListener('click', function (e) { G.quitToTitle(); blur(e); });
    dom.endAgainBtn.addEventListener('click', function (e) { G.restartSession(); blur(e); });
    dom.endEndlessBtn.addEventListener('click', function (e) { G.continueEndless(); blur(e); });
    dom.endTitleBtn.addEventListener('click', function (e) { G.quitToTitle(); blur(e); });

    dom.canvas.addEventListener('mousemove', onCanvasMove);
    dom.canvas.addEventListener('mouseleave', onCanvasLeave);
    dom.canvas.addEventListener('click', onCanvasClick);
    dom.canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      const s = G.state;
      if (s.phase === 'prep' || s.phase === 'wave') {
        if (!s.paused) G.escapeAction();
      }
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', function () {
      const s = G.state;
      if ((s.phase === 'prep' || s.phase === 'wave') && !s.paused) G.togglePause(true);
    });
  };

  // Fullscreen, orientation and responsive-viewport housekeeping.
  syncFullscreenControls();
  updateOrientationGate();
  window.addEventListener('resize', updateOrientationGate);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(updateOrientationGate, 60);
    window.setTimeout(updateOrientationGate, 320);
  });
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
  if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
    window.screen.orientation.addEventListener('change', function () {
      updateOrientationGate();
      window.setTimeout(updateOrientationGate, 120);
    });
  }
  window.addEventListener('load', function () {
    syncFullscreenControls();
    updateOrientationGate();
  });
})();
