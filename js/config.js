/* STARFALL // OUTPOST KESTREL — game data & balance tables
 * Everything the simulation needs lives here: towers, enemies, superweapons,
 * three deployment zones, 18-wave campaigns, difficulty and endless scaling.
 */
(function () {
  'use strict';

  const MAP_W = 1090;
  const MAP_H = 836;
  const PATH_HALF_WIDTH = 44;

  const PALETTE = {
    bg: '#05090d',
    panel: '#0d151d',
    panelLight: '#16232e',
    line: '#2c4252',
    teal: '#65e6ff',
    tealDeep: '#1e9fb8',
    amber: '#ffb347',
    amberHot: '#ffd27a',
    orange: '#ff7a2f',
    red: '#ff4b4b',
    acid: '#b6f25a',
    magenta: '#ff4fa3',
    violet: '#9b6dff',
    text: '#e8f1f6',
    muted: '#8ea3b2',
    dim: '#526878',
  };

  // ------------------------------------------------------------------ towers
  const TOWERS = {
    vulcan: {
      id: 'vulcan',
      name: 'Vulcan Turret',
      short: 'VULCAN',
      hotkey: '1',
      role: 'Ground + Air · Anti-swarm',
      desc: 'Twin-linked autocannons. Each mark adds barrels and turns the turret into a wall of lead.',
      target: 'Lead target',
      accent: '#ffb347',
      levels: [
        { mark: 'I', name: 'Vulcan Mk I', cost: 70, upgradeCost: 0, dmg: 7, rate: 8, range: 160, barrels: 2 },
        { mark: 'II', name: 'Vulcan Mk II', cost: 0, upgradeCost: 90, dmg: 9, rate: 11.5, range: 174, barrels: 4 },
        { mark: 'III', name: 'Vulcan Mk III', cost: 0, upgradeCost: 170, dmg: 11, rate: 16, range: 188, barrels: 6 },
      ],
    },
    hammer: {
      id: 'hammer',
      name: 'Hammer Battery',
      short: 'HAMMER',
      hotkey: '2',
      role: 'Ground + Air · Anti-air rockets',
      desc: 'Homing warheads in armored launch tubes. Air targets take massive bonus damage; ground targets less.',
      target: 'Air targets first',
      accent: '#ff8b4a',
      levels: [
        { mark: 'I', name: 'Hammer Mk I', cost: 110, upgradeCost: 0, dmg: 58, rate: 0.70, range: 235, tubes: 2, airMult: 2.2, groundMult: 0.8, splash: 52 },
        { mark: 'II', name: 'Hammer Mk II', cost: 0, upgradeCost: 130, dmg: 82, rate: 0.85, range: 255, tubes: 4, airMult: 2.35, groundMult: 0.85, splash: 60 },
        { mark: 'III', name: 'Hammer Mk III', cost: 0, upgradeCost: 230, dmg: 112, rate: 1.0, range: 278, tubes: 6, airMult: 2.6, groundMult: 0.9, splash: 70 },
      ],
    },
    prism: {
      id: 'prism',
      name: 'Prism Lance',
      short: 'PRISM',
      hotkey: '3',
      role: 'Ground + Air · Armor breaker',
      desc: 'A sustained laser that ramps damage while locked. Its beam pierces armor, and higher marks chain to nearby targets.',
      target: 'Strongest target',
      accent: '#65e6ff',
      levels: [
        { mark: 'I', name: 'Prism Mk I', cost: 130, upgradeCost: 0, dps: 30, rampMax: 2.2, rampTime: 2.6, range: 155, chains: 0, chainFactor: 0.55, armorPen: 0.5 },
        { mark: 'II', name: 'Prism Mk II', cost: 0, upgradeCost: 160, dps: 46, rampMax: 2.2, rampTime: 2.6, range: 172, chains: 1, chainFactor: 0.55, armorPen: 0.5 },
        { mark: 'III', name: 'Prism Mk III', cost: 0, upgradeCost: 260, dps: 68, rampMax: 2.4, rampTime: 2.6, range: 190, chains: 2, chainFactor: 0.55, armorPen: 0.5 },
      ],
    },
    cryo: {
      id: 'cryo',
      name: 'Cryo Emitter',
      short: 'CRYO',
      hotkey: '4',
      role: 'Ground + Air · Area control',
      desc: 'Pulses supercooled coolant in a circle. Everything caught is damaged and slowed; Mk III briefly freezes.',
      target: 'Area pulse',
      accent: '#9ad8ff',
      levels: [
        { mark: 'I', name: 'Cryo Mk I', cost: 90, upgradeCost: 0, dmg: 12, rate: 0.56, range: 112, slow: 0.35, slowDuration: 2.2, freeze: 0 },
        { mark: 'II', name: 'Cryo Mk II', cost: 0, upgradeCost: 100, dmg: 17, rate: 0.59, range: 126, slow: 0.45, slowDuration: 2.5, freeze: 0 },
        { mark: 'III', name: 'Cryo Mk III', cost: 0, upgradeCost: 170, dmg: 25, rate: 0.63, range: 142, slow: 0.55, slowDuration: 2.8, freeze: 0.35 },
      ],
    },
  };

  const TOWER_ORDER = ['vulcan', 'hammer', 'prism', 'cryo'];
  const SELL_REFUND = 0.7;

  // ------------------------------------------------------------------ enemies
  // New rift predators use the Creative PNG sprite sheets at runtime and fall
  // back to procedurally generated look-alikes if the Creative folder is absent.
  const ENEMIES = {
    dreadwing: {
      id: 'dreadwing', name: 'Dreadwing', short: 'DREADWING', kind: 'air', hp: 96, speed: 87, armor: 3,
      reward: 5, coreDamage: 6, radius: 20, cell: 96, animFps: 12, barOffset: 44,
      note: 'Armored flyer. Hammer rockets tear through its wings.',
    },
    wraith: {
      id: 'wraith', name: 'Rift Wraith', short: 'WRAITH', kind: 'air', hp: 58, speed: 103, armor: 1,
      reward: 4, coreDamage: 5, radius: 18, cell: 96, animFps: 10, barOffset: 44,
      phaseEvery: 5.6, phaseDur: 1.15, phaseSpeed: 1.35, phaseDamageMult: 0.5,
      note: 'Phases out every few seconds: faster and takes half damage while translucent.',
    },
    mauler: {
      id: 'mauler', name: 'Ash Mauler', short: 'MAULER', kind: 'ground', hp: 78, speed: 71, armor: 3,
      reward: 4, coreDamage: 4, radius: 20, cell: 76, animFps: 13, barOffset: 36,
      freezeResist: true, slowResist: 0.5,
      note: 'Heat-hardened crawler. Cannot be frozen and shrugs off half of any slow.',
    },
    reaver: {
      id: 'reaver', name: 'Bone Reaver', short: 'REAVER', kind: 'ground', hp: 150, speed: 49, armor: 5,
      reward: 7, coreDamage: 8, radius: 23, cell: 88, animFps: 10, barOffset: 40,
      deathAdds: 'razor', deathAddCount: 2,
      note: 'Bone-plated crawler. Crumbles into two Razor Runners when destroyed.',
    },
    hellhound: {
      id: 'hellhound', name: 'Hellhound', short: 'HELLHOUND', kind: 'ground', hp: 46, speed: 96, armor: 1,
      reward: 3, coreDamage: 4, radius: 17, cell: 80, animFps: 19, barOffset: 36,
      slowResist: 0.25, enrageAt: 0.4, enrageSpeed: 1.35,
      note: 'Cinder runner. Enrages below 40% health and sprints 35% faster.',
    },
    razor: {
      id: 'razor', name: 'Razor Runner', short: 'RAZOR', kind: 'ground', hp: 32, speed: 104, armor: 0,
      reward: 3, coreDamage: 3, radius: 16, cell: 96, animFps: 21, barOffset: 42,
      slowResist: 0.25,
      note: 'Fast, fragile pack runner. Slows are less effective against it.',
    },
    crawler: {
      id: 'crawler', name: 'Ripper Crawler', short: 'RIPPER', kind: 'ground', hp: 42, speed: 74, armor: 0,
      reward: 3, coreDamage: 3, radius: 15, cell: 64, animFps: 12, barOffset: 31,
    },
    brute: {
      id: 'brute', name: 'Chitin Brute', short: 'BRUTE', kind: 'ground', hp: 135, speed: 46, armor: 4,
      reward: 6, coreDamage: 7, radius: 23, cell: 92, animFps: 8, barOffset: 44,
    },
    vesper: {
      id: 'vesper', name: 'Vesper Wasp', short: 'VESPER', kind: 'air', hp: 70, speed: 92, armor: 1,
      reward: 4, coreDamage: 5, radius: 18, cell: 76, animFps: 15, barOffset: 34,
    },
    behemoth: {
      id: 'behemoth', name: 'Hive Behemoth', short: 'BEHEMOTH', kind: 'ground', hp: 1700, speed: 30, armor: 10,
      reward: 84, coreDamage: 24, radius: 44, cell: 188, animFps: 7, barOffset: 90,
      boss: true, addType: 'crawler', addCount: 5,
    },
    dreadmatriarch: {
      id: 'dreadmatriarch', name: 'Dreadwing Matriarch', short: 'MATRIARCH', kind: 'air', hp: 1120, speed: 42, armor: 7,
      reward: 92, coreDamage: 22, radius: 46, cell: 173, animFps: 12, barOffset: 78,
      boss: true, addType: 'dreadwing', addCount: 3, sheetBase: 'dreadwing',
      note: 'Apex flyer. Bursts into three Dreadwings when destroyed.',
    },
    leviathan: {
      id: 'leviathan', name: 'Brood Leviathan', short: 'LEVIATHAN', kind: 'air', hp: 1200, speed: 40, armor: 7,
      reward: 98, coreDamage: 22, radius: 48, cell: 208, animFps: 8, barOffset: 100,
      boss: true, addType: 'vesper', addCount: 5,
    },
    bonetyrant: {
      id: 'bonetyrant', name: 'Bone Tyrant', short: 'TYRANT', kind: 'ground', hp: 1520, speed: 30, armor: 9,
      reward: 100, coreDamage: 24, radius: 46, cell: 172, animFps: 10, barOffset: 78,
      boss: true, addType: 'razor', addCount: 5, sheetBase: 'reaver',
      note: 'Apex crawler. Shatters into a Razor Runner pack when destroyed.',
    },
  };

  const ENEMY_ORDER = ['crawler', 'mauler', 'hellhound', 'razor', 'vesper', 'wraith', 'brute', 'reaver', 'dreadwing', 'behemoth', 'bonetyrant', 'dreadmatriarch', 'leviathan'];

  function g(type, count, interval, delay) {
    return { type: type, count: count, interval: interval || 1, delay: delay || 0 };
  }

  // ------------------------------------------------------------------ campaign waves
  // Outpost Kestrel — all-round vanguard (classic roster + rift predators).
  const WAVES_KESTREL = [
    { groups: [g('crawler', 8, 0.95, 0)] },
    { groups: [g('mauler', 10, 0.8, 0), g('dreadwing', 4, 1.2, 6)] },
    { groups: [g('hellhound', 6, 0.8, 0), g('reaver', 4, 1.6, 3)] },
    { groups: [g('wraith', 8, 0.9, 0), g('mauler', 8, 0.7, 5)] },
    { groups: [g('razor', 12, 0.5, 0), g('reaver', 5, 1.4, 3), g('dreadwing', 6, 1.0, 8)] },
    { groups: [g('behemoth', 1, 1, 0), g('hellhound', 8, 0.7, 3), g('vesper', 4, 1.1, 7)] },
    { groups: [g('crawler', 24, 0.32, 0), g('brute', 3, 1.5, 4)] },
    { groups: [g('dreadwing', 10, 0.8, 0), g('reaver', 6, 1.3, 3), g('mauler', 8, 0.6, 8)] },
    { groups: [g('razor', 14, 0.45, 0), g('reaver', 7, 1.2, 2), g('vesper', 6, 0.8, 7)] },
    { groups: [g('wraith', 14, 0.6, 0), g('brute', 8, 1.2, 4), g('hellhound', 8, 0.5, 6)] },
    { groups: [g('mauler', 20, 0.35, 0), g('reaver', 8, 1.0, 3), g('dreadwing', 8, 0.7, 8)] },
    { groups: [g('leviathan', 1, 1, 0), g('vesper', 8, 0.8, 2), g('crawler', 10, 0.6, 6)] },
    { groups: [g('brute', 10, 0.9, 0), g('razor', 16, 0.4, 4), g('wraith', 8, 0.7, 8)] },
    { groups: [g('dreadwing', 16, 0.55, 0), g('reaver', 8, 1.1, 3), g('hellhound', 10, 0.5, 6)] },
    { groups: [g('mauler', 26, 0.3, 0), g('reaver', 10, 0.9, 3), g('vesper', 10, 0.65, 8)] },
    { groups: [g('wraith', 14, 0.5, 0), g('brute', 12, 0.9, 2), g('razor', 12, 0.45, 6)] },
    { groups: [g('behemoth', 1, 1, 0), g('leviathan', 1, 1, 4), g('hellhound', 14, 0.5, 6), g('dreadwing', 8, 0.7, 10)] },
    { groups: [g('behemoth', 1, 1, 0), g('leviathan', 1, 1, 6), g('mauler', 20, 0.35, 2), g('reaver', 12, 0.8, 8), g('vesper', 12, 0.55, 12)] },
  ];

  // Emberfall Foundry — fire-adapted swarm and armored wings.
  const WAVES_EMBERFALL = [
    { groups: [g('mauler', 8, 0.9, 0)] },
    { groups: [g('hellhound', 8, 0.75, 0), g('razor', 6, 0.6, 5)] },
    { groups: [g('razor', 10, 0.5, 0), g('mauler', 6, 0.8, 3)] },
    { groups: [g('dreadwing', 8, 0.9, 0), g('hellhound', 6, 0.7, 4)] },
    { groups: [g('hellhound', 10, 0.5, 0), g('mauler', 8, 0.7, 2), g('dreadwing', 4, 1.0, 6)] },
    { groups: [g('behemoth', 1, 1, 0), g('hellhound', 8, 0.6, 2), g('razor', 8, 0.4, 6)] },
    { groups: [g('razor', 24, 0.3, 0), g('mauler', 6, 0.8, 4)] },
    { groups: [g('dreadwing', 10, 0.8, 0), g('brute', 6, 1.4, 3), g('hellhound', 8, 0.6, 8)] },
    { groups: [g('mauler', 12, 0.5, 0), g('razor', 16, 0.4, 2), g('vesper', 6, 0.8, 7)] },
    { groups: [g('dreadwing', 14, 0.6, 0), g('hellhound', 10, 0.5, 4), g('mauler', 6, 0.7, 6)] },
    { groups: [g('brute', 8, 1.0, 0), g('razor', 18, 0.35, 3), g('vesper', 8, 0.7, 8)] },
    { groups: [g('dreadmatriarch', 1, 1, 0), g('dreadwing', 6, 1.0, 2), g('razor', 12, 0.45, 6)] },
    { groups: [g('mauler', 16, 0.4, 0), g('hellhound', 12, 0.5, 3), g('vesper', 8, 0.7, 8)] },
    { groups: [g('dreadwing', 14, 0.55, 0), g('brute', 8, 1.0, 3), g('razor', 14, 0.4, 6)] },
    { groups: [g('razor', 28, 0.28, 0), g('mauler', 12, 0.5, 3), g('hellhound', 12, 0.45, 6)] },
    { groups: [g('dreadwing', 14, 0.55, 0), g('brute', 10, 0.9, 2), g('hellhound', 12, 0.5, 6), g('mauler', 8, 0.6, 10)] },
    { groups: [g('behemoth', 1, 1, 0), g('dreadmatriarch', 1, 1, 4), g('hellhound', 14, 0.45, 6), g('razor', 18, 0.35, 10)] },
    { groups: [g('behemoth', 1, 1, 0), g('dreadmatriarch', 1, 1, 6), g('mauler', 16, 0.35, 2), g('razor', 24, 0.3, 8), g('dreadwing', 10, 0.6, 12)] },
  ];

  // Sable Reach — phase wraiths, bone reavers and the frozen brood.
  const WAVES_SABLE = [
    { groups: [g('crawler', 8, 0.95, 0)] },
    { groups: [g('wraith', 8, 0.9, 0), g('razor', 6, 0.6, 5)] },
    { groups: [g('reaver', 4, 1.6, 0), g('crawler', 8, 0.7, 3)] },
    { groups: [g('vesper', 8, 0.9, 0), g('wraith', 6, 0.8, 5)] },
    { groups: [g('reaver', 5, 1.3, 0), g('razor', 12, 0.5, 3), g('wraith', 6, 1.0, 8)] },
    { groups: [g('bonetyrant', 1, 1, 0), g('crawler', 8, 0.7, 3), g('wraith', 4, 1.0, 7)] },
    { groups: [g('razor', 24, 0.32, 0), g('crawler', 8, 0.6, 4)] },
    { groups: [g('wraith', 10, 0.8, 0), g('reaver', 6, 1.3, 3), g('crawler', 8, 0.6, 8)] },
    { groups: [g('brute', 7, 1.2, 0), g('razor', 14, 0.45, 2), g('vesper', 6, 0.8, 7)] },
    { groups: [g('wraith', 14, 0.6, 0), g('vesper', 8, 0.8, 4), g('razor', 12, 0.45, 8)] },
    { groups: [g('reaver', 8, 1.0, 0), g('crawler', 16, 0.4, 3), g('wraith', 8, 0.7, 8)] },
    { groups: [g('leviathan', 1, 1, 0), g('vesper', 8, 0.8, 2), g('reaver', 6, 1.1, 6)] },
    { groups: [g('reaver', 10, 0.9, 0), g('razor', 18, 0.4, 4), g('wraith', 8, 0.7, 9)] },
    { groups: [g('wraith', 16, 0.55, 0), g('brute', 8, 1.1, 3), g('razor', 12, 0.45, 6)] },
    { groups: [g('reaver', 10, 0.9, 0), g('crawler', 24, 0.3, 2), g('wraith', 10, 0.65, 8)] },
    { groups: [g('vesper', 14, 0.5, 0), g('reaver', 10, 0.9, 2), g('wraith', 10, 0.6, 6)] },
    { groups: [g('bonetyrant', 1, 1, 0), g('leviathan', 1, 1, 4), g('reaver', 10, 0.8, 6), g('wraith', 8, 0.7, 10)] },
    { groups: [g('bonetyrant', 1, 1, 0), g('leviathan', 1, 1, 6), g('reaver', 12, 0.75, 2), g('wraith', 12, 0.5, 8), g('razor', 18, 0.35, 12)] },
  ];

  // ------------------------------------------------------------------ deployment zones
  const KESTREL_PATH = [
    [-70, 505],
    [128, 505],
    [238, 420],
    [238, 262],
    [342, 158],
    [548, 158],
    [642, 252],
    [642, 388],
    [738, 478],
    [850, 478],
    [906, 566],
    [880, 686],
  ];

  const KESTREL_PADS = [
    { x: 118, y: 390 },  // spawn bend, north side
    { x: 110, y: 266 },  // west of the first straight
    { x: 94, y: 632 },   // south-west lane shoulder
    { x: 228, y: 608 },  // south of the first bend
    { x: 367, y: 328 },  // inside the first loop
    { x: 500, y: 272 },  // below the top lane
    { x: 538, y: 385 },  // central elbow
    { x: 642, y: 590 },  // south of the mid bend
    { x: 795, y: 585 },  // below the east lane, covering the core approach
    { x: 900, y: 350 },  // east of the mid bend
    { x: 770, y: 300 },  // outer east elbow
    { x: 1032, y: 684 }, // east core approach
    { x: 320, y: 62 },   // north of the top lane
    { x: 456, y: 60 },   // north of the top lane
  ];

  const EMBERFALL_PATH = [
    [-60, 170],
    [190, 170],
    [310, 285],
    [310, 490],
    [175, 595],
    [175, 705],
    [350, 738],
    [530, 665],
    [570, 510],
    [690, 405],
    [825, 405],
    [890, 470],
    [898, 545],
  ];

  const EMBERFALL_PADS = [
    { x: 150, y: 70 },   // north of the entry lane
    { x: 305, y: 99 },   // first diagonal
    { x: 130, y: 277 },  // left of the first bend
    { x: 435, y: 330 },  // inner quarry, upper
    { x: 445, y: 500 },  // inner quarry, lower
    { x: 615, y: 300 },  // forge floor, upper
    { x: 735, y: 280 },  // east forge floor
    { x: 850, y: 285 },  // east approach
    { x: 947, y: 351 },  // right flank
    { x: 80, y: 530 },   // west slag bank
    { x: 62, y: 690 },   // south-west corner
    { x: 423, y: 608 },  // south furnace floor
    { x: 752, y: 566 },  // core shoulder
    { x: 585, y: 745 },  // south catwalk
  ];

  const SABLE_PATH = KESTREL_PATH.map(function (p) { return [MAP_W - p[0], p[1]]; });
  const SABLE_PADS = KESTREL_PADS.map(function (p) { return { x: MAP_W - p.x, y: p.y }; });

  function endlessWave(pools, n) {
    const groups = [];
    const over = Math.max(0, n - 19);
    const swarmType = pools.swarm[n % pools.swarm.length];
    const heavyType = pools.heavy[n % pools.heavy.length];
    const airType = pools.air[n % pools.air.length];
    groups.push(g(swarmType, Math.min(20 + Math.floor(over * 1.8), 46), 0.3, 0));
    groups.push(g(heavyType, Math.min(10 + Math.floor(over * 1.0), 22), 0.8, 3));
    groups.push(g(airType, Math.min(12 + Math.floor(over * 1.25), 32), 0.48, 6));
    if (n % 4 === 0) groups.push(g(pools.bosses[0], 1 + Math.floor(over / 14), 2, 2));
    if (n % 5 === 0) groups.push(g(pools.bosses[1] || pools.bosses[0], 1 + Math.floor(over / 16), 2, 8));
    if (n % 3 === 0) groups.push(g(pools.swarm[(n + 1) % pools.swarm.length], Math.min(10 + Math.floor(over), 26), 0.4, 10));
    return { groups: groups, endless: true };
  }

  const STAGES = {
    kestrel: {
      id: 'kestrel',
      order: 1,
      code: 'ZONE 01',
      name: 'Kestrel Outpost',
      titleSub: 'OUTPOST KESTREL',
      origin: 'KESTREL OUTPOST',
      corp: 'KESTREL DEFENSE INITIATIVE',
      sector: 'SECTOR 7G',
      biome: 'ASH MOON',
      blurb: 'A xeno brood is tearing through the rift on Kestrel\'s ash moon. Fortify the defense grid and burn the swarm back into the dark.',
      threat: 'All-round vanguard: crawlers, fire runners, armored wings and two apex organisms.',
      themeId: 'kestrel',
      path: KESTREL_PATH,
      pads: KESTREL_PADS,
      core: { x: 880, y: 704 },
      spawn: { x: 24, y: 505 },
      waves: WAVES_KESTREL,
      roster: ['crawler', 'mauler', 'hellhound', 'razor', 'vesper', 'wraith', 'brute', 'reaver', 'dreadwing', 'behemoth', 'leviathan'],
      bosses: ['behemoth', 'leviathan'],
      endlessPools: {
        swarm: ['crawler', 'mauler', 'hellhound', 'razor'],
        heavy: ['reaver', 'brute'],
        air: ['vesper', 'wraith', 'dreadwing'],
        bosses: ['behemoth', 'leviathan'],
      },
      balance: { hp: 1, speed: 1, reward: 1, credits: 0, core: 0, prep: 0, waveBonus: 0 },
    },
    emberfall: {
      id: 'emberfall',
      order: 2,
      code: 'ZONE 02',
      name: 'Emberfall Foundry',
      titleSub: 'EMBERFALL FOUNDRY',
      origin: 'EMBERFALL FOUNDRY',
      corp: 'HELIOS FORGE WORKS',
      sector: 'SECTOR 12F',
      biome: 'MAGMA FORGE',
      blurb: 'A slag-fed forge world that never stopped burning. The brood nests in its magma channels, and its beasts have learned to shrug off the cold.',
      threat: 'Heat-hardened Ash Maulers, enraged Hellhounds, Razor swarms and armored Dreadwings — led by the Dreadwing Matriarch.',
      themeId: 'emberfall',
      path: EMBERFALL_PATH,
      pads: EMBERFALL_PADS,
      core: { x: 900, y: 565 },
      spawn: { x: 24, y: 170 },
      waves: WAVES_EMBERFALL,
      roster: ['mauler', 'hellhound', 'razor', 'dreadwing', 'brute', 'vesper', 'behemoth', 'dreadmatriarch'],
      bosses: ['behemoth', 'dreadmatriarch'],
      endlessPools: {
        swarm: ['hellhound', 'mauler', 'razor', 'razor'],
        heavy: ['brute', 'mauler'],
        air: ['dreadwing', 'vesper', 'dreadwing'],
        bosses: ['behemoth', 'dreadmatriarch'],
      },
      balance: { hp: 1.2, speed: 1.03, reward: 1, credits: 0, core: 0, prep: 0, waveBonus: 0 },
    },
    sable: {
      id: 'sable',
      order: 3,
      code: 'ZONE 03',
      name: 'Sable Reach',
      titleSub: 'SABLE REACH',
      origin: 'SABLE REACH',
      corp: 'SABLE RELAY CORPS',
      sector: 'SECTOR 4K',
      biome: 'FROZEN RELIC',
      blurb: 'A frozen research relay at the edge of the rift. Phase-walking wraiths and bone-plated reavers stalk the ice, and something enormous is moving beneath it.',
      threat: 'Phase-shifting Rift Wraiths, splitting Bone Reavers and air-heavy packs — led by the Bone Tyrant and Brood Leviathan.',
      themeId: 'sable',
      path: SABLE_PATH,
      pads: SABLE_PADS,
      core: { x: MAP_W - 880, y: 704 },
      spawn: { x: MAP_W - 24, y: 505 },
      waves: WAVES_SABLE,
      roster: ['crawler', 'wraith', 'reaver', 'razor', 'vesper', 'brute', 'bonetyrant', 'leviathan'],
      bosses: ['bonetyrant', 'leviathan'],
      endlessPools: {
        swarm: ['crawler', 'razor', 'reaver'],
        heavy: ['reaver', 'brute'],
        air: ['wraith', 'vesper', 'wraith'],
        bosses: ['bonetyrant', 'leviathan'],
      },
      balance: { hp: 1.1, speed: 1.02, reward: 1, credits: 0, core: 0, prep: 0, waveBonus: 0 },
    },
  };

  const STAGE_ORDER = ['kestrel', 'emberfall', 'sable'];

  const DIFFICULTY = {
    enlisted: {
      id: 'enlisted', label: 'ENLISTED', tagline: 'Forgiving frontier',
      blurb: 'More credits, a tougher core, and softer xenoforms. The right place to learn the grid.',
      credits: 400, core: 120, hp: 0.88, speed: 0.95, prep: 28,
    },
    veteran: {
      id: 'veteran', label: 'VETERAN', tagline: 'The intended fight',
      blurb: 'A balanced last stand. Spend well, upgrade early, and keep your rockets ready for the brood.',
      credits: 350, core: 100, hp: 1.0, speed: 1.0, prep: 22,
    },
    commander: {
      id: 'commander', label: 'COMMANDER', tagline: 'No margin for error',
      blurb: 'Faster, meaner xenoforms and a fragile core. Every leak hurts.',
      credits: 340, core: 80, hp: 1.16, speed: 1.06, prep: 16,
    },
  };

  const SUPERS = {
    orbital: {
      id: 'orbital', name: 'ODIN Orbital Lance', short: 'ODIN', hotkey: 'Q', cooldown: 70, radius: 140, color: '#7ce9ff',
      desc: 'Designate a ground zero. The ODIN fires a kinetic lance from orbit: huge damage in a 140 radius.',
      damageBase: 700, damagePerWave: 12,
    },
    nova: {
      id: 'nova', name: 'Nova Barrage', short: 'NOVA', hotkey: 'W', cooldown: 54, radius: 120, color: '#ffb347',
      desc: 'Call eight cluster bombs onto a target area over two seconds. Shreds swarms and staggers bosses.',
      bombs: 8, bombRadius: 54, damageBase: 175, damagePerWave: 4,
    },
    cryo: {
      id: 'cryo', name: 'Absolute Zero', short: 'ZERO', hotkey: 'E', cooldown: 78, radius: 190, color: '#9ad8ff',
      desc: 'Detonate a cryo warhead. Everything in the blast is frozen solid for several seconds and takes heavy damage.',
      freeze: 3.2, bossFreezeMult: 0.45, damageBase: 185, damagePerWave: 3,
    },
  };

  const SUPER_ORDER = ['orbital', 'nova', 'cryo'];
  const EARLY_BONUS_RATE = 1.1;
  const ADD_REWARD_FRACTION = 0.35;

  function hpScaleForWave(waveNumber) {
    return 1 + 0.155 * (waveNumber - 1);
  }

  function rewardScaleForWave(waveNumber) {
    return 1 + 0.02 * (waveNumber - 1);
  }

  function waveBonusFor(waveNumber) {
    return 18 + waveNumber * 2;
  }

  function getWaveFor(stage, waveNumber) {
    const campaignLength = stage.waves.length;
    if (waveNumber <= campaignLength) return stage.waves[waveNumber - 1];
    return endlessWave(stage.endlessPools, waveNumber);
  }

  function waveComposition(waveDef) {
    const counts = {};
    const order = [];
    for (let i = 0; i < waveDef.groups.length; i++) {
      const grp = waveDef.groups[i];
      if (!counts[grp.type]) {
        counts[grp.type] = 0;
        order.push(grp.type);
      }
      counts[grp.type] += grp.count;
    }
    return order.map(function (type) { return { type: type, count: counts[type] }; });
  }

  const kestrel = STAGES.kestrel;

  window.SF_CONFIG = {
    MAP_W: MAP_W,
    MAP_H: MAP_H,
    PATH_HALF_WIDTH: PATH_HALF_WIDTH,
    PALETTE: PALETTE,
    TOWERS: TOWERS,
    TOWER_ORDER: TOWER_ORDER,
    SELL_REFUND: SELL_REFUND,
    ENEMIES: ENEMIES,
    ENEMY_ORDER: ENEMY_ORDER,
    STAGES: STAGES,
    STAGE_ORDER: STAGE_ORDER,
    DEFAULT_STAGE: 'kestrel',
    CAMPAIGN_WAVES: 18,
    DIFFICULTY: DIFFICULTY,
    SUPERS: SUPERS,
    SUPER_ORDER: SUPER_ORDER,
    EARLY_BONUS_RATE: EARLY_BONUS_RATE,
    ADD_REWARD_FRACTION: ADD_REWARD_FRACTION,
    hpScaleForWave: hpScaleForWave,
    rewardScaleForWave: rewardScaleForWave,
    waveBonusFor: waveBonusFor,
    getWaveFor: getWaveFor,
    waveComposition: waveComposition,
    // Legacy aliases for the first zone. New code uses the active stage.
    PATH: kestrel.path,
    PADS: kestrel.pads,
    CORE: kestrel.core,
    SPAWN: kestrel.spawn,
    WAVES: kestrel.waves,
  };
})();
