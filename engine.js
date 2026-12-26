'use strict';
window.SE = window.SE || {};

/* ============================================================================
   1. CANVAS, MOBILE-OPTIMIZED 40,000px × 1,150px 2D WORLD & PRE-ALLOCATED POOLS
   ============================================================================ */
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const mmCanvas = document.getElementById('minimapCanvas');
const mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;

const VIEW_H = 540, FLOOR_Y = 456, SKY_CEILING = -1248, GRAVITY = 1.02, CHUNK_SIZE = 1000;
let vw = window.innerWidth, vh = window.innerHeight, currentDpr = 1;
let isMobile = (window.innerWidth < 960) || window.matchMedia('(pointer: coarse)').matches;
let cachedSkyGrad = null, cachedSkyKey = '';

SE.resizeCanvas = function() {
  vw = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
  vh = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
  isMobile = (vw < 960) || window.matchMedia('(pointer: coarse)').matches;
  /* Cap DPR to 1 on mobile/4GB devices to prevent GPU fill-rate freezes */
  const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5); currentDpr = dpr;
  const nw = Math.max(1, Math.round(vw * dpr));
  const nh = Math.max(1, Math.round(vh * dpr));
  if (canvas.width !== nw || canvas.height !== nh) {
    canvas.width = nw;
    canvas.height = nh;
    cachedSkyKey = '';
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (SE.UI?.applyCustomUI) SE.UI.applyCustomUI();
};

let resizeDebounce = null;
function scheduleResize() {
  if (resizeDebounce) clearTimeout(resizeDebounce);
  resizeDebounce = setTimeout(SE.resizeCanvas, 120);
}

let saveDebounce = null;
function scheduleSave() {
  if (saveDebounce) return;
  saveDebounce = setTimeout(() => {
    saveDebounce = null;
    SE.SaveManager.save(SE.save);
  }, 600);
}

const Camera = SE.Camera = { x: 900, y: 0, zoom: 1.0 };
const STATES = SE.STATES = { IDLE:'IDLE', WALK:'WALK', JUMP:'JUMP', DASH:'DASH', ATTACK:'ATTACK', BLOCK:'BLOCK', HITSTUN:'HITSTUN', TRANSFORM:'TRANSFORM', KO:'KO' };

const keys = SE.keys = {};
const joy = SE.joy = { active: false, pointerId: null, nx: 0, ny: 0, jumpConsumed: false, inJumpZone: false, jumpHoldCd: 0 };
SE.parryBtnHeld = false;

const Game = SE.Game = {
  mode: 'LOBBY', paused: false, tick: 0, stageW: 1800, is3D: false,
  survBuffs: { atk: 0, def: 0, spd: 0, crit: 0, hp: 0, skill: 0 },
  distTraveled: 0, lastPlayerX: 0, nextMapDist: 2200, biomeIndex: 0, biomeHazardTimer: 180, biomeFlash: 0, lastSurfaceMapId: 'jungle', mapShiftCd: 0,
  mapObj: SE.MAPS[0], platforms: [], chunks: [], crateChunks: [], clouds: [],
  lobbyHero: null, lobbyPreviewTf: false,
  levelCfg: null, p1: null, enemies: [], targetBoss: null,
  round: 1, timer: 99, timerAcc: 0,
  hitstop: 0, slowMo: 0, trauma: 0, stasisTimer: 0,
  fieldFlash: 0, fieldFX: null, fieldStorms: [],
  phase: 'INTRO', phaseTimer: 56,
  wave: 1, waveState: 'ACTIVE', waveQueue: 0, waveSpawnTimer: 0, waveIntermission: 0,
  kills: 0, raidActIdx: 0, raidGold: 0, raidOrbs: 0, raidSp: 0, raidReinforced: 0,
  maxTokens: 2, tokenCooldown: 0
};

/* Pre-Allocated Object Pools (Zero Runtime GC Churn) */
const POOL_PARTICLES = Array.from({ length: 140 }, () => ({ active:false, x:0, y:0, vx:0, vy:0, life:0, maxLife:1, size:3, color:'#fff', gravity:0 }));
const POOL_TEXTS = Array.from({ length: 24 }, () => ({ active:false, x:0, y:0, vy:0, life:0, text:'', color:'#fff', size:18 }));
const POOL_PROJ = Array.from({ length: 24 }, () => ({ active:false, owner:0, x:0, y:0, vx:0, vy:0, r:10, dmg:10, color:'#38bdf8', kind:'kunai', life:0, maxLife:90, pierce:false, hitIds:null, boomerang:false, back:false, ownerRef:null }));
const POOL_ZONES = Array.from({ length: 14 }, () => ({ active:false, owner:0, x:0, y:0, r:75, dmg:10, color:'#84ff00', kind:'poison', life:0, maxLife:180, tickEvery:22, pull:0, ownerRef:null, follow:false }));
const POOL_PICKUPS = Array.from({ length: 24 }, () => ({ active:false, x:0, y:0, vy:0, kind:'hp', life:0, color:'#10b981', icon:'💚', label:'HP' }));
const POOL_GHOSTS = Array.from({ length: 16 }, () => ({ active:false, x:0, y:0, facing:1, scale:1, color:'#38bdf8', life:0, maxLife:14 }));
const POOL_ARCS = Array.from({ length: 12 }, () => ({ active:false, x1:0, y1:0, x2:0, y2:0, color:'#67e8f9', life:0 }));
const POOL_SLASHES = Array.from({ length: 28 }, () => ({ active:false, x1:0, y1:0, x2:0, y2:0, color:'#00f5ff', w:6, life:0, maxLife:18 }));
const POOL_RINGS = Array.from({ length: 12 }, () => ({ active:false, x:0, y:0, r:10, maxR:60, color:'#bae6fd', life:0, maxLife:16 }));
const ENV_PARTICLES = Array.from({ length: 22 }, () => ({ nx: Math.random(), ny: Math.random(), vx: -0.0008 - Math.random()*0.0012, vy: 0.0005 + Math.random()*0.0011, s: 1.7 + Math.random()*2.3 }));

/* Reusable scratch array to avoid .filter() allocations every frame */
const ALIVE_BUF = [];
function getAliveEnemies() {
  ALIVE_BUF.length = 0;
  for (let i = 0; i < Game.enemies.length; i++) {
    const e = Game.enemies[i];
    if (e.state !== STATES.KO) ALIVE_BUF.push(e);
  }
  return ALIVE_BUF;
}

function getNearestEnemy(x) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < Game.enemies.length; i++) {
    const e = Game.enemies[i]; if (e.state === STATES.KO) continue;
    const d = Math.abs(e.x - x);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function isSavageOffscreen(x, pad = 760) {
  return Game.mode === 'SAVAGE' && Math.abs(x - Camera.x) > pad;
}
// v9.7 Savage Mode Smoothness Gate: bot-vs-bot actions NEVER freeze or shake the player's screen!
function isPlayerInvolved(a, b) {
  if (Game.mode !== 'SAVAGE') return true;
  return (a && a.slot === 0) || (b && b.slot === 0);
}
const SAVAGE_COLLECTORS = [];
function spawnParticle(x, y, vx, vy, life, size, color, gravity = 0.22) {
  if (isSavageOffscreen(x, 720)) return;
  const lim = Game.mode === 'SAVAGE' ? Math.min(48, POOL_PARTICLES.length) : POOL_PARTICLES.length;
  for (let i = 0; i < lim; i++) {
    const p = POOL_PARTICLES[i];
    if (!p.active) { p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.maxLife = life; p.size = size; p.color = color; p.gravity = gravity; return; }
  }
}
function spawnHitSparks(x, y, color, count = 10) {
  if (isSavageOffscreen(x, 720)) return;
  const mult = Game.mode === 'SAVAGE' ? 0.45 : (isMobile ? 0.55 : 1.0);
  const n = Math.max(3, Math.round(count * mult));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 2.4 + Math.random() * 6.8;
    spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s - 1.4, 14 + Math.random() * 12, 2 + Math.random() * 2.8, color, 0.22);
  }
}
SE.spawnHitSparks = spawnHitSparks;
function spawnText(x, y, text, color = '#fff', size = 19) {
  if (isSavageOffscreen(x, 680)) return;
  const lim = Game.mode === 'SAVAGE' ? Math.min(14, POOL_TEXTS.length) : POOL_TEXTS.length;
  for (let i = 0; i < lim; i++) {
    const t = POOL_TEXTS[i];
    if (!t.active) { t.active = true; t.x = x + (Math.random() - 0.5) * 20; t.y = y; t.vy = -1.55; t.life = 34; t.text = text; t.color = color; t.size = size; return; }
  }
}
function spawnGhost(x, y, facing, scale, color) {
  if (isSavageOffscreen(x, 680)) return;
  for (let i = 0; i < POOL_GHOSTS.length; i++) {
    const g = POOL_GHOSTS[i];
    if (!g.active) { g.active = true; g.x = x; g.y = y; g.facing = facing; g.scale = scale; g.color = color; g.life = 12; g.maxLife = 12; return; }
  }
}
function spawnArc(x1, y1, x2, y2, color = '#67e8f9') {
  if (isSavageOffscreen(x1, 760) && isSavageOffscreen(x2, 760)) return;
  for (let i = 0; i < POOL_ARCS.length; i++) {
    const a = POOL_ARCS[i];
    if (!a.active) { a.active = true; a.x1 = x1; a.y1 = y1; a.x2 = x2; a.y2 = y2; a.color = color; a.life = 12; return; }
  }
}
function spawnSlashLine(x1, y1, x2, y2, color = '#00f5ff', w = 7, life = 18) {
  if (isSavageOffscreen((x1 + x2) * 0.5, 760)) return;
  const lim = Game.mode === 'SAVAGE' ? Math.min(12, POOL_SLASHES.length) : POOL_SLASHES.length;
  for (let i = 0; i < lim; i++) {
    const s = POOL_SLASHES[i];
    if (!s.active) { s.active = true; s.x1 = x1; s.y1 = y1; s.x2 = x2; s.y2 = y2; s.color = color; s.w = w; s.life = life; s.maxLife = life; return; }
  }
}
function spawnRing(x, y, maxR = 54, color = '#bae6fd', life = 15) {
  if (isSavageOffscreen(x, 720)) return;
  const lim = Game.mode === 'SAVAGE' ? Math.min(10, POOL_RINGS.length) : POOL_RINGS.length;
  for (let i = 0; i < lim; i++) {
    const r = POOL_RINGS[i];
    if (!r.active) { r.active = true; r.x = x; r.y = y; r.r = 10; r.maxR = maxR; r.color = color; r.life = life; r.maxLife = life; return; }
  }
}
function spawnProjectile(ownerRef, x, y, vx, vy, r, dmg, color, kind = 'kunai', pierce = false, boomerang = false) {
  for (let i = 0; i < POOL_PROJ.length; i++) {
    const p = POOL_PROJ[i];
    if (!p.active) {
      p.active = true; p.owner = ownerRef.slot; p.ownerRef = ownerRef;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.r = r; p.dmg = dmg; p.color = color;
      p.kind = kind; p.life = boomerang ? 105 : 100; p.maxLife = p.life; p.pierce = pierce;
      p.boomerang = boomerang; p.back = false;
      if (p.hitIds) p.hitIds.clear(); else p.hitIds = new Set();
      return;
    }
  }
}
function spawnZone(ownerRef, x, y, r, dmg, color, kind, life, tickEvery = 22, pull = 0, follow = false) {
  for (let i = 0; i < POOL_ZONES.length; i++) {
    const z = POOL_ZONES[i];
    if (!z.active) {
      z.active = true; z.owner = ownerRef.slot; z.ownerRef = ownerRef;
      z.x = x; z.y = y; z.r = r; z.dmg = dmg; z.color = color; z.kind = kind;
      z.life = life; z.maxLife = life; z.tickEvery = tickEvery; z.pull = pull; z.follow = follow; return;
    }
  }
}
function spawnPickup(x, y, kind) {
  const sd = (SE.STAT_DROPS || []).find(d => d.kind === kind);
  for (let i = 0; i < POOL_PICKUPS.length; i++) {
    const p = POOL_PICKUPS[i];
    if (!p.active) {
      p.active = true; p.x = x; p.y = y - 38; p.vy = -7.2; p.kind = kind; p.life = 720;
      p.color = sd ? sd.color : (kind === 'hp' ? '#10b981' : (kind === 'vial' ? '#fb7185' : '#c084fc'));
      p.icon = sd ? sd.icon : (kind === 'hp' ? '💚' : (kind === 'vial' ? '🩸' : '🔮'));
      p.label = sd ? sd.short : (kind === 'hp' ? 'HP' : (kind === 'vial' ? 'VIAL' : 'FORM'));
      return;
    }
  }
}
function spawnRandomStatDrop(x, y) {
  const list = SE.STAT_DROPS || [];
  if (!list.length) { spawnPickup(x, y, 'hp'); return; }
  const pick = list[Math.floor(Math.random() * list.length)];
  spawnPickup(x, y, pick.kind);
}
SE.spawnPickup = spawnPickup;
SE.spawnRandomStatDrop = spawnRandomStatDrop;
function clearPools() {
  for (let i = 0; i < POOL_PARTICLES.length; i++) POOL_PARTICLES[i].active = false;
  for (let i = 0; i < POOL_TEXTS.length; i++) POOL_TEXTS[i].active = false;
  for (let i = 0; i < POOL_PROJ.length; i++) { POOL_PROJ[i].active = false; POOL_PROJ[i].ownerRef = null; }
  for (let i = 0; i < POOL_ZONES.length; i++) { POOL_ZONES[i].active = false; POOL_ZONES[i].ownerRef = null; }
  for (let i = 0; i < POOL_PICKUPS.length; i++) POOL_PICKUPS[i].active = false;
  for (let i = 0; i < POOL_GHOSTS.length; i++) POOL_GHOSTS[i].active = false;
  for (let i = 0; i < POOL_ARCS.length; i++) POOL_ARCS[i].active = false;
  for (let i = 0; i < POOL_SLASHES.length; i++) POOL_SLASHES[i].active = false;
  for (let i = 0; i < POOL_RINGS.length; i++) POOL_RINGS[i].active = false;
  Game.fieldFlash = 0; Game.fieldFX = null; Game.fieldStorms = [];
}

/* ============================================================================
   2. 2.5x TALLER CHUNKED 2D TERRAIN + JUMP-BOOST PADS + BREAKABLE CRATES
   ============================================================================ */
function generateChunkedMap(stageW, mapObj) {
  const nChunks = Math.ceil(stageW / CHUNK_SIZE);
  const chunks = Array.from({ length: nChunks }, () => []);
  const crateChunks = Array.from({ length: nChunks }, () => []);
  const plats = [];
  const addP = (kind, x, y, w, h, phase = 0, amp = 0) => {
    const p = { kind, x, y, baseY: y, w, h, phase, amp, dy: 0, _drawTick: -1 };
    plats.push(p);
    const c0 = Math.max(0, Math.floor(x / CHUNK_SIZE));
    const c1 = Math.min(nChunks - 1, Math.floor((x + w) / CHUNK_SIZE));
    for (let c = c0; c <= c1; c++) chunks[c].push(p);
  };
  const addCrate = (x, y) => {
    const c = Math.max(0, Math.min(nChunks - 1, Math.floor(x / CHUNK_SIZE)));
    crateChunks[c].push({ x, y, w: 38, h: 38, hp: 2, alive: true });
  };

  const id = mapObj.id || mapObj.arch || 'jungle';
  const gim = mapObj.gimmick || 'wind', gcfg = MapGimmicks.cfg(gim);
  MapGimmicks.reset();
  const addPad = (bx, xOff) => {
    if (gcfg.noPad) return;
    addP('jumpPad', bx + xOff, FLOOR_Y - 14, gcfg.w, 14);
    const p = plats[plats.length - 1]; p.g = gim; MapGimmicks.register(p);
  };

  // Biome-specific obstacle families: [lowKind, midKind, highKind, skyKind, bobAmp]
  const BIOME_KIT = {
    jungle:    ['mossLog',      'treeCanopy',   'treeCanopy',   'vineBranch',  3],
    clouds:    ['cloudBank',    'cloudBank',    'cloudBank',    'cloudBank',   9],
    heaven:    ['marbleArch',   'haloDisc',     'haloDisc',     'cloudBank',   7],
    void:      ['voidShard',    'riftRing',     'voidShard',    'riftRing',   11],
    bamboo:    ['bambooBridge', 'bambooBridge', 'pagodaRoof',   'bambooBridge',4],
    ice:       ['iceShelf',     'iceShelf',     'glacierArch',  'iceShelf',    2],
    lava:      ['magmaSlab',    'magmaSlab',    'obsidianSpire','magmaSlab',   5],
    hell:      ['demonAltar',   'boneBridge',   'boneBridge',   'magmaSlab',   5],
    seasand:   ['woodDock',     'palmCanopy',   'palmCanopy',   'cloudBank',   3],
    buildings: ['rooftop',      'neonCatwalk',  'holoSign',     'neonCatwalk', 0],
    mountains: ['cliffLedge',   'toriiBeam',    'pineCanopy',   'cliffLedge',  0],
    crystal:   ['crystalCluster','prismBridge', 'crystalCluster','prismBridge',6],
    desert:    ['sandRuin',     'oasisPalm',    'sandRuin',     'cloudBank',   2],
    crypt:     ['cryptTomb',    'spectralLedge','spectralLedge','spectralLedge',6],
    space_belt:    ['neonCatwalk','neonCatwalk','holoSign','neonCatwalk',5],
    time_rift:     ['voidShard','riftRing','riftRing','voidShard',8],
    metro_city:    ['rooftop','neonCatwalk','holoSign','rooftop',0],
    navy_ocean:    ['woodDock','woodDock','woodDock','cloudBank',4],
    bio_abyss:     ['voidShard','crystalCluster','prismBridge','voidShard',7],
    mag_forge:     ['magmaSlab','neonCatwalk','obsidianSpire','magmaSlab',3],
    mirage_oasis:  ['sandRuin','oasisPalm','sandRuin','cloudBank',2],
    obsidian_forge:['magmaSlab','obsidianSpire','magmaSlab','voidShard',3],
    aether_temple: ['marbleArch','haloDisc','haloDisc','cloudBank',7],
    avalanche_peak:['iceShelf','cliffLedge','glacierArch','iceShelf',2],
    abyss_sea:     ['voidShard','crystalCluster','voidShard','prismBridge',7],
    tidal_isles:   ['woodDock','woodDock','woodDock','cloudBank',3]
  };
  const kit = BIOME_KIT[id] || BIOME_KIT.jungle;
  const [lowK, midK, hiK, skyK, amp] = kit;
  const seedBase = (mapObj.act || 1) * 7;

  for (let c = 0; c < nChunks; c++) {
    const bx = c * CHUNK_SIZE;
    const alt = (c + seedBase) % 2;

    // Clean, spacious biome-native lower & mid obstacles (no clutter!)
    if (id === 'clouds') {
      // Open-bottom Sky Clouds: wide, comfortable floating cloud banks near base so player can fight & jump freely
      addP('cloudBank', bx + 70,  FLOOR_Y - 125, 290, 32, c * 0.8, 7);
      addP('cloudBank', bx + 440, FLOOR_Y - 185, 280, 32, c * 1.5, 8);
      addP('cloudBank', bx + 740, FLOOR_Y - 115, 230, 30, c * 2.1, 7);
      addPad(bx, 540);
      addP('cloudBank', bx + 220, FLOOR_Y - 350, 260, 30, c * 1.2, 9);
      addP('cloudBank', bx + 610, FLOOR_Y - 480, 250, 30, c * 2.4, 9);
      addCrate(bx + 180, FLOOR_Y - 125);
    } else if (alt === 0) {
      addP(lowK, bx + 110, FLOOR_Y - 115, 235, 24, c * 0.7, amp * 0.4);
      addP(midK, bx + 450, FLOOR_Y - 225, 260, 26, c * 1.3, amp * 0.7);
      addP(hiK,  bx + 760, FLOOR_Y - 360, 220, 26, c * 2.0, amp);
      addP(hiK,  bx + 210, FLOOR_Y - 495, 230, 26, c * 2.6, amp);
      addCrate(bx + 540, FLOOR_Y - 225);
    } else {
      addP(lowK, bx + 160, FLOOR_Y - 135, 245, 24, c * 0.9, amp * 0.4);
      addP(midK, bx + 530, FLOOR_Y - 255, 255, 26, c * 1.6, amp * 0.7);
      addP(hiK,  bx + 190, FLOOR_Y - 385, 235, 26, c * 2.2, amp);
      addP(hiK,  bx + 630, FLOOR_Y - 520, 230, 26, c * 2.8, amp);
      addCrate(bx + 260, FLOOR_Y - 135);
    }

    // Smooth, spacious biome-native upper path through the 1.5x vertical sky (no generic stepping stones!)
    const ox = ((c * 173 + seedBase * 41) % 240);
    addP(skyK, bx + 130 + ox, FLOOR_Y - 720,  225, 26, c * 0.9, Math.max(4, amp));
    addP(skyK, bx + 540 - (ox * 0.4), FLOOR_Y - 940,  230, 26, c * 1.5, Math.max(5, amp));
    addP(skyK, bx + 200 + ox, FLOOR_Y - 1170, 225, 26, c * 2.1, Math.max(5, amp));
    addP(skyK, bx + 520 - (ox * 0.4), FLOOR_Y - 1410, 235, 26, c * 2.7, Math.max(6, amp));
  }

  const cloudCount = isMobile ? 8 : 12;
  const clouds = Array.from({ length: cloudCount }, (_, i) => ({
    x: (i / cloudCount) * (vw + 480) - 120,
    y: -460 + (i % 6) * 115 + (i * 19) % 35,
    w: 120 + (i % 3) * 60, h: 30 + (i % 2) * 14,
    speed: 0.14 + (i % 3) * 0.12, alpha: 0.10 + (i % 3) * 0.055
  }));
  return { plats, chunks, crateChunks, clouds };
}

function getPlatformsNearX(x) {
  if (!Game.chunks.length) return [];
  const ci = Math.max(0, Math.min(Game.chunks.length - 1, Math.floor(x / CHUNK_SIZE)));
  return Game.chunks[ci];
}
function getGroundBelow(x, footY) {
  const list = getPlatformsNearX(x);
  let bestY = FLOOR_Y;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.kind === 'jumpPad') continue;
    if (x >= p.x + 2 && x <= p.x + p.w - 2 && p.y >= footY - 8 && p.y < bestY) bestY = p.y;
  }
  return bestY;
}

/* ============================================================================
   3. FIGHTER FSM: BASIC, S1 FLASH, S2 SLASHES, S3 BARRAGE, FIELD TRANSFORM, MULTI-AIR JUMP
   ============================================================================ */
let NEXT_UID = 1;
function buildMoveTable(c) {
  const s = c.st, a = c.ac, r = c.rc;
  return {
    light1: { st:s,   ac:a,   rc:r,   dmg:0.95, stun:12, kb:4.5, reach:1.00, high:0.55, unbreak:false, gb:false, trail:true },
    light2: { st:s,   ac:a,   rc:r,   dmg:1.08, stun:14, kb:5.2, reach:1.06, high:0.50, unbreak:false, gb:false, trail:true },
    light3: { st:s+2, ac:a+1, rc:r+4, dmg:1.45, stun:19, kb:9.5, reach:1.22, high:0.45, unbreak:false, gb:false, trail:true },
    air:    { st:3,   ac:6,   rc:6,   dmg:1.18, stun:15, kb:7.0, reach:1.14, high:0.45, unbreak:false, gb:false, trail:true },
    skill:  { st:4,   ac:7,   rc:10,  dmg:1.75, stun:22, kb:10,  reach:1.32, high:0.48, unbreak:true,  gb:true,  trail:true }
  };
}

class Fighter {
  constructor(slot, charObj, stats, scale = 1.0, isAI = false, role = 'duelist', displayName = null) {
    this.uid = NEXT_UID++; this.slot = slot; this.char = charObj; this.stats = stats; this.scale = scale;
    this.isAI = isAI; this.role = role; this.displayName = displayName || charObj.name;
    this.moves = buildMoveTable(charObj); this.roundsWon = 0;
    this.hitTargets = new Set(); this.dashHitSet = new Set();
    this.resetRound(slot === 0 ? 640 : 1160, slot === 0 ? 1 : -1, false);
  }
  resetRound(startX, facing, keepHalfMeter) {
    const startY = getGroundBelow(startX, 0);
    this.x = startX; this.y = startY; this.prevY = startY; this.vx = 0; this.vy = 0; this.facing = facing;
    this.grounded = true; this.groundPlat = null; this.dropThrough = 0; this.airJumpCount = 0;
    this.hp = this.stats.hp; this.maxHp = this.stats.hp;
    this.shieldHp = this.stats.fx?.shieldPct ? Math.round(this.maxHp * this.stats.fx.shieldPct) : 0;
    this.shieldCd = 600; this.roseCd = 0; this.queenBuff = 0; this.queenCd = 0; this.spellBladeReady = false;
    this.parryImmuneTimer = 0; this.weakenTimer = 0; this.dashHitSet.clear();
    this._act = null; this._tfAnim = null;
    this.reviveAvailable = Boolean(this.stats.fx?.revive);
    this.meter = keepHalfMeter ? Math.min(50, this.meter * 0.5) : 0;
    this.state = STATES.IDLE; this.stateFrame = 0; this.moveKey = null;
    this.hitTargets.clear(); this.activeSkillMeta = null; this.barrageQueue = [];
    this.comboHits = 0; this.maxCombo = 0; this.comboTimer = 0; this.hitCount = 0;
    this.stunFrames = 0; this.parryStun = 0; this.invulnFrames = 0;
    this.parryWindow = 0; this.parryActiveTimer = 0; this.parryLockCd = 0;
    this.cds = { s1:0, s2:0, s3:0, dash:0 };
    this.transformed = false; this.tfTimer = 0; this.bossPhase = 1;
    this.poisonTimer = 0; this.poisonDmg = 0; this.bleedTimer = 0; this.bleedDmg = 0;
    this.chillTimer = 0; this.freezeTimer = 0; this.counterTimer = 0; this.armorBuffTimer = 0; this.stealthTimer = 0;
    this.lsBuffTimer = 0; this.regenBuffTimer = 0; this.rageBuffTimer = 0;
    this.lastCombatTick = -999; this.runFrames = 0; this.koTimer = 0;
    this.blockStreak = 0; this.buffer = []; this.trail = []; this.flashFrames = 0;
    this.aiTimer = 20; this.aiStance = 'WATCH'; this.stanceTimer = 42; this.attackCooldown = 32;
    this.flankSide = Math.random() < 0.5 ? -1 : 1;
    this.hasToken = false; this.tokenHold = 0; this.chainFX = null;
  }
  pushInput(act, tick) { this.buffer.push({ act, tick }); if (this.buffer.length > 8) this.buffer.shift(); }
  popBuffered(tick) {
    while (this.buffer.length && tick - this.buffer[0].tick > 8) this.buffer.shift();
    return this.buffer.length ? this.buffer.shift().act : null;
  }
  getHurtbox() {
    const w = 48 * this.scale, h = (this.state === STATES.BLOCK ? 102 : 122) * this.scale;
    return { x: this.x - w / 2, y: this.y - h, w, h };
  }
  getCadenceScale() {
    let sc = this.stats.spdMult;
    if (this.transformed) sc *= this.char.tfSpd;
    if (this.rageBuffTimer > 0) sc *= 1.20;
    if (this.chillTimer > 0) sc *= 0.72;
    if (this.isAI && Game.stasisTimer > 0) sc *= 0.42;
    return sc;
  }
  getMoveScale() {
    let sc = this.stats.moveSpdMult || (SE.getHeroArchetype ? SE.getHeroArchetype(this.char).moveBias : 1.0);
    if (this.transformed) sc *= 1.08;
    if (this.rageBuffTimer > 0) sc *= 1.08;
    if (this.chillTimer > 0) sc *= 0.76;
    if (this.isAI && Game.stasisTimer > 0) sc *= 0.45;
    return Math.max(0.76, Math.min(1.30, sc));
  }
  getActiveHitbox() {
    if (this.state !== STATES.ATTACK || !this.moveKey) return null;
    const m = this.moves[this.moveKey], sc = this.getCadenceScale();
    const st = Math.max(2, Math.round(m.st / sc)), ac = Math.max(3, Math.round(m.ac / sc));
    if (this.stateFrame < st || this.stateFrame >= st + ac) return null;
    let reach = this.char.reach * m.reach * this.scale;
    if (this.activeSkillMeta?.reachMult) reach *= this.activeSkillMeta.reachMult;
    if (this.transformed && this.char.id === 'jin') reach += 48;
    if (this.char.isBeastHero && this.transformed) reach *= (this.tfStage === 2 ? 1.28 : 1.48);
    else if (this.transformed) reach *= 1.12;
    const boxH = 72 * this.scale, omni = Boolean(this.activeSkillMeta?.omni);
    return {
      x: omni ? (this.x - reach * 0.85) : (this.facing === 1 ? this.x + 6 : this.x - 6 - reach),
      y: this.y - (m.high * 124 * this.scale) - boxH * 0.5,
      w: omni ? reach * 1.7 : reach, h: boxH, move: m
    };
  }
  addMeter(val) {
    if (this.transformed) return;
    let mult = 1.0 + (this.stats.fx?.energyAmp || 0);
    if (this.char.id === 'ren') mult += 0.25 * (this.stats.passiveScale || 1);
    if (this.char.id === 'umbra') mult += 0.30 * (this.stats.passiveScale || 1);
    this.meter = Math.min(100, this.meter + val * mult);
  }
}

/* ============================================================================
   4. MODE LAUNCHERS & FULLSCREEN API
   ============================================================================ */
SE.toggleFullscreen = function() {
  const doc = document, el = doc.documentElement;
  const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement;
  if (!fsEl) {
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(el)).then(() => {
        if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
        scheduleResize();
      }).catch(() => {});
    }
  } else {
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen;
    if (exit) Promise.resolve(exit.call(doc)).then(() => scheduleResize()).catch(() => {});
  }
};
['fullscreenchange','webkitfullscreenchange','mozfullscreenchange'].forEach(ev => document.addEventListener(ev, scheduleResize));

SE.rebuildLobbyHero = function() {
  const c = SE.ROSTER.find(x => x.id === SE.save.selectedId) || SE.ROSTER[0];
  const st = SE.computePlayerStats(c, SE.save);
  Game.lobbyHero = new Fighter(0, c, st, 1.16, false);
  Game.lobbyHero.x = 900; Game.lobbyHero.y = getGroundBelow(900, 0); Game.lobbyHero.facing = 1;
  Game.lobbyHero.transformed = Game.lobbyPreviewTf;
  Camera.x = 900; Camera.y = Math.min(0, Game.lobbyHero.y - FLOOR_Y) * 0.4; Camera.zoom = 1.0;
};

SE.enterLobby = function() {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  Game.mode = 'LOBBY'; Game.paused = false; Game.enemies.length = 0; Game.targetBoss = null;
  if (window.AudioEngine) window.AudioEngine.startBGM('home');
  const mapObj = SE.MAPS[Math.min(SE.MAPS.length - 1, Math.floor(SE.save.maxCleared / 10))];
  Game.mapObj = mapObj; Game.stageW = 1800; cachedSkyKey = '';
  const m = generateChunkedMap(Game.stageW, mapObj);
  Game.platforms = m.plats; Game.chunks = m.chunks; Game.crateChunks = m.crateChunks; Game.clouds = m.clouds;
  clearPools(); SE.rebuildLobbyHero();
  document.getElementById('lobbyLayer').classList.remove('hidden');
  document.getElementById('fightHud').classList.remove('active');
  document.getElementById('controlsOverlay').classList.remove('active');
  document.getElementById('modalPause').classList.remove('open');
  document.getElementById('modalResult').classList.remove('open');
  SE.UI.refreshMenus();
};

function initCombatShell(mapObj, stageW, spawnX) {
  SE.UI.closeDrawers();
  Game.mapObj = mapObj; Game.stageW = stageW; Game.paused = false; Game.stasisTimer = 0;
  Game.hitstop = 0; Game.slowMo = 0; Game.trauma = 0; cachedSkyKey = '';
  Game.enemies.length = 0;
  const m = generateChunkedMap(stageW, mapObj);
  Game.platforms = m.plats; Game.chunks = m.chunks; Game.crateChunks = m.crateChunks; Game.clouds = m.clouds;
  clearPools();
  if (window.SE && SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.reset(mapObj, stageW, FLOOR_Y);

  const pChar = SE.ROSTER.find(c => c.id === SE.save.selectedId) || SE.ROSTER[0];
  const pStats = SE.computePlayerStats(pChar, SE.save);
  Game.p1 = new Fighter(0, pChar, pStats, 1.0, false);
  Game.p1.resetRound(spawnX, 1, false);
  Camera.x = spawnX; Camera.y = 0; Camera.zoom = stageW > 5000 ? 0.86 : 0.96;

  document.getElementById('lobbyLayer').classList.add('hidden');
  document.getElementById('fightHud').classList.add('active');
  document.getElementById('controlsOverlay').classList.toggle('active', SE.save.settings.showControls);
  document.getElementById('modalResult').classList.remove('open');
  document.getElementById('modalPause').classList.remove('open');
  if (SE.MatchShop) SE.MatchShop.resetMatch();
  SE.UI.syncHeroSkillButtons();
  SE.UI.applyCustomUI();
  canvas.focus();
}

SE.startLevel = function(lv) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const cfg = SE.getLevelConfig(lv);
  Game.mode = 'CAMPAIGN'; Game.levelCfg = cfg; Game.targetBoss = null;
  if (SE.BotLearningAI) SE.BotLearningAI.startMatch(lv);
  if (window.AudioEngine) window.AudioEngine.startBGM(cfg && cfg.isBoss ? 'boss' : 'battle', cfg && cfg.mapObj && cfg.mapObj.id);
  initCombatShell(cfg.mapObj, 1800, 640);
  const eStats = {
    hp: cfg.hp, atk: cfg.atk, def: cfg.def, dr: cfg.def / (cfg.def + 120),
    spdMult: cfg.charTemplate.spd * (0.90 + Math.min(0.22, lv * 0.002)),
    critChance: Math.min(0.28, 0.06 + lv * 0.002), critMult: 1.45, awakenDur: 9.0, awakenMult: 1.25,
    lifesteal: cfg.isBoss ? 0.04 : 0, regenPct: 0, parryWindow: 9, parryHeal: 0.03, parryMult: 0.7,
    cdMult: 1.2, dashMult: 1, dashIfr: 0, jumpMult: 1, basicMult:1, s1Mult:1, s2Mult:1, s3Mult:1, tfFieldMult:0.65,
    s1CdMult:1.25, s2CdMult:1.25, s3CdMult:1.4, fx:{}
  };
  Game.enemies = [new Fighter(1, cfg.charTemplate, eStats, cfg.scale, true, cfg.isBoss ? 'boss' : 'duelist', cfg.enemyName)];
  Game.round = 1; setupCampaignRound(false);
};

function setupCampaignRound(keepMeter) {
  Game.p1.resetRound(640, 1, keepMeter);
  Game.enemies[0].resetRound(1160, -1, keepMeter);
  Camera.x = 900; Camera.y = 0; Camera.zoom = 0.96;
  Game.timer = 99; Game.timerAcc = 0; Game.phase = 'INTRO'; Game.phaseTimer = 54;
  clearPools(); SE.showBanner(`ROUND ${Game.round}`, 44); SE.SFX.gong();
  SE.UI.updateFightHUD(true);
}

SE.startPractice = function(mapIdx) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const mapObj = SE.MAPS[mapIdx ?? SE.save.gangMapIdx] || SE.MAPS[0];
  Game.mode = 'PRACTICE'; Game.levelCfg = null; Game.targetBoss = null;
  if (window.AudioEngine) window.AudioEngine.startBGM('battle', mapObj.id);
  initCombatShell(mapObj, 8000, 4000);
  const pChar = SE.ROSTER.find(c => c.id === SE.save.selectedId) || SE.ROSTER[0];
  const pStats = SE.computePlayerStats(pChar, SE.save);
  const dStats = {
    hp: Math.round(pStats.hp * 2.5), atk: Math.max(18, Math.round(pStats.atk * 0.50)), def: Math.round(pStats.def * 0.8),
    dr: (pStats.def * 0.8) / (pStats.def * 0.8 + 120), spdMult: 1.0, critChance: 0.08, critMult: 1.4,
    awakenDur: 8, awakenMult: 1.2, lifesteal: 0, regenPct: 0, parryWindow: 8, parryHeal: 0, parryMult: 0.6,
    cdMult: 1.35, dashMult: 1, dashIfr: 0, jumpMult: 1, basicMult:1, s1Mult:1, s2Mult:1, s3Mult:1, tfFieldMult:0.5,
    s1CdMult:1.35, s2CdMult:1.35, s3CdMult:1.5, fx:{}
  };
  const s1 = new Fighter(1, SE.ROSTER[0], dStats, 1.0, true, 'duelist', 'Dojo Master');
  const s2 = new Fighter(1, SE.ROSTER[2], dStats, 1.0, true, 'bruiser', 'Sparring Oni');
  s1.aiCfg = { reactMs: 260, blockProb: 0.32, dashProb: 0.25, comboProb: 0.32 };
  s2.aiCfg = { reactMs: 290, blockProb: 0.30, dashProb: 0.20, comboProb: 0.30 };
  Game.p1.resetRound(3800, 1, false); Game.p1.meter = 100;
  s1.resetRound(4200, -1, false); s2.resetRound(4440, -1, false);
  Game.enemies = [s1, s2]; Game.phase = 'FIGHT'; Game.timer = 0; Game.timerAcc = 0;
  SE.showBanner(`PRACTICE: PRESS [T] TO TEST FIELD TRANSFORM!`, 68); SE.SFX.gong();
  SE.UI.updateFightHUD(true);
};

function createGrunt(eqLv, role, spawnX, hpScale = 0.30, atkScale = 0.62, nameOverride = null) {
  const cfg = SE.getLevelConfig(Math.max(1, Math.min(100, eqLv)));
  const pool = { assassin:['akane','vex','kage'], bruiser:['goro','kurogane','jin'], ranged:['sora','raijin','carmilla'], duelist:['kuro','ren','umbra'] }[role] || ['kuro'];
  const pickId = pool[Math.floor(Math.random() * pool.length)];   /* v5.1 fix: pick once (was re-rolled per roster entry -> random crash) */
  const ch = SE.ROSTER.find(c => c.id === pickId) || SE.ROSTER[0];
  const eStats = {
    hp: Math.round(cfg.hp * hpScale), atk: Math.round(cfg.atk * atkScale), def: Math.round(cfg.def * 0.85),
    dr: (cfg.def * 0.85) / (cfg.def * 0.85 + 120), spdMult: ch.spd * (role === 'assassin' ? 1.04 : 0.92),
    critChance: 0.07, critMult: 1.4, awakenDur: 7.5, awakenMult: 1.22,
    lifesteal: 0, regenPct: 0, parryWindow: 0, parryHeal: 0, parryMult: 0.6,
    cdMult: 1.4, dashMult: 1, dashIfr: 0, jumpMult: 1, basicMult:1, s1Mult:1, s2Mult:1, s3Mult:0.8, tfFieldMult:0.5,
    s1CdMult:1.4, s2CdMult:1.4, s3CdMult:1.6, fx:{}
  };
  const lbl = nameOverride || (role === 'bruiser' ? 'Gang Enforcer' : (role === 'assassin' ? 'Shadow Rogue' : (role === 'ranged' ? 'Kunai Stalker' : 'Street Ronin')));
  const clampedX = Math.max(120, Math.min(Game.stageW - 120, spawnX));
  const f = new Fighter(1, ch, eStats, role === 'bruiser' ? 1.07 : 0.96, true, role, lbl);
  f.resetRound(clampedX, clampedX > Game.p1.x ? -1 : 1, false);
  f.aiCfg = { reactMs: Math.max(200, cfg.reactMs + 40), blockProb: cfg.blockProb * 0.58, dashProb: cfg.dashProb * 0.65, comboProb: cfg.comboProb * 0.58 };
  spawnHitSparks(f.x, f.y - 60, ch.accent, 10);
  return f;
}

function totalBuffStacks() {
  const b = Game.survBuffs || {};
  return (b.atk || 0) + (b.def || 0) + (b.spd || 0) + (b.crit || 0) + (b.hp || 0) + (b.skill || 0);
}

/* 4-Tier Logical Spherical World-Map Graph (Cosmic Apex <-> Upper Sky <-> Surface Ring <-> Underworld Ring) */
const WORLD_GRAPH = {
  // Tier 4 — Cosmic Apex (wraps UP to Infernal Core, DOWN to Heaven)
  void:      { left:'crystal',   right:'heaven',    up:'hell',      down:'heaven' },
  // Tier 3 — Upper Sky (Sky Clouds has NO solid ground!)
  heaven:    { left:'clouds',    right:'void',      up:'void',      down:'clouds' },
  clouds:    { left:'seasand',   right:'mountains', up:'heaven',    down:null },   // down = lastSurfaceMapId
  // Tier 2 — Surface World Ring (East <-> West loop; UP to Sky/Heaven/Void; DOWN via destructible Floor Rift)
  jungle:    { left:'buildings', right:'bamboo',    up:'clouds',    down:'crypt' },
  bamboo:    { left:'jungle',    right:'desert',    up:'clouds',    down:'crypt' },
  desert:    { left:'bamboo',    right:'seasand',   up:'clouds',    down:'crypt' },
  seasand:   { left:'desert',    right:'ice',       up:'clouds',    down:'lava' },
  ice:       { left:'seasand',   right:'mountains', up:'clouds',    down:'lava' },
  mountains: { left:'ice',       right:'crystal',   up:'clouds',    down:'lava' },
  crystal:   { left:'mountains', right:'buildings', up:'void',      down:'hell' },
  buildings: { left:'crystal',   right:'jungle',    up:'heaven',    down:'hell' },
  // Tier 1 — Underworld Ring (East <-> West loop; UP breaks back to Surface; DOWN wraps to Infernal/Cosmic Void!)
  lava:      { left:'crypt',     right:'hell',      up:'mountains', down:'hell' },
  hell:      { left:'lava',      right:'crypt',     up:'buildings', down:'void' },
  crypt:     { left:'hell',      right:'lava',      up:'jungle',    down:'lava' }
};
function getMapById(id) {
  return SE.MAPS.find(m => m.id === id) || SE.MAPS[0];
}
function isSameMap(a, b) {
  if (Game.mode !== 'SAVAGE') return true;
  const curId = Game.mapObj ? Game.mapObj.id : 'jungle';
  const ma = (a && a.mapId) || curId;
  const mb = (b && b.mapId) || curId;
  return ma === mb;
}
function isOnCurrentMap(f) {
  if (Game.mode !== 'SAVAGE') return true;
  if (!f) return false;
  if (f.slot === 0) return true;
  return (f.mapId || (Game.mapObj && Game.mapObj.id)) === (Game.mapObj && Game.mapObj.id);
}
function getValidTargetsFor(f) {
  if (!f) return [];
  if (Game.mode === 'SAVAGE') {
    const out = [];
    if (Game.p1 && Game.p1 !== f && Game.p1.state !== STATES.KO && isSameMap(f, Game.p1)) out.push(Game.p1);
    for (let i = 0; i < Game.enemies.length; i++) {
      const e = Game.enemies[i];
      if (e !== f && e.state !== STATES.KO && isSameMap(f, e)) out.push(e);
    }
    return out;
  }
  return f.slot === 0 ? getAliveEnemies().slice() : (Game.p1 && Game.p1.state !== STATES.KO ? [Game.p1] : []);
}
function getNearestTargetFor(f) {
  const list = getValidTargetsFor(f);
  let best = null, bestD = 1e9;
  for (let i = 0; i < list.length; i++) {
    const d = Math.hypot(list[i].x - f.x, list[i].y - f.y);
    if (d < bestD) { bestD = d; best = list[i]; }
  }
  return best;
}
function getWorldNeighbors(mapId) {
  const graph = (window.SE && SE.WORLD_GRAPH_24) || WORLD_GRAPH;
  const g = graph[mapId] || graph.jungle;
  return {
    left: g.left, right: g.right, up: g.up,
    down: mapId === 'clouds' ? (Game.lastSurfaceMapId || 'jungle') : g.down
  };
}
function spawnDownRift(mapId, px) {
  const nb = getWorldNeighbors(mapId);
  if (!nb.down || mapId === 'clouds') { Game.downRift = null; return; }
  const rx = Math.max(420, Math.min(Game.stageW - 420, (px || Game.stageW * 0.5) + (Math.random() < 0.5 ? 280 : -280)));
  Game.downRift = { x: rx, w: 128, hp: 3, maxHp: 3, open: false, openTimer: 0, target: nb.down, hitCd: 0 };
}

function shiftWorldX(dx) {
  if (Game.p1) Game.p1.x += dx;
  Camera.x += dx;
  if (Game.mode !== 'SAVAGE') {
    for (let i = 0; i < Game.enemies.length; i++) Game.enemies[i].x += dx;
  }
  if (Game.downRift) Game.downRift.x += dx;
  if (Game.fieldFX) { Game.fieldFX.x1 += dx; Game.fieldFX.x2 += dx; }
  if (Game.fieldStorms) Game.fieldStorms.forEach(st => { st.x += dx; if (st.strikes) st.strikes.forEach(k => k.x += dx); });
  for (let i = 0; i < POOL_PROJ.length; i++) if (POOL_PROJ[i].active) POOL_PROJ[i].x += dx;
  for (let i = 0; i < POOL_PICKUPS.length; i++) if (POOL_PICKUPS[i].active) POOL_PICKUPS[i].x += dx;
  for (let i = 0; i < POOL_PARTICLES.length; i++) if (POOL_PARTICLES[i].active) POOL_PARTICLES[i].x += dx;
  for (let i = 0; i < POOL_ZONES.length; i++) if (POOL_ZONES[i].active) POOL_ZONES[i].x += dx;
  for (let i = 0; i < POOL_RINGS.length; i++) if (POOL_RINGS[i].active) POOL_RINGS[i].x += dx;
  for (let i = 0; i < POOL_GHOSTS.length; i++) if (POOL_GHOSTS[i].active) POOL_GHOSTS[i].x += dx;
  for (let i = 0; i < POOL_TEXTS.length; i++) if (POOL_TEXTS[i].active) POOL_TEXTS[i].x += dx;
  for (let i = 0; i < POOL_SLASHES.length; i++) if (POOL_SLASHES[i].active) { POOL_SLASHES[i].x1 += dx; POOL_SLASHES[i].x2 += dx; }
  for (let i = 0; i < POOL_ARCS.length; i++) if (POOL_ARCS[i].active) { POOL_ARCS[i].x1 += dx; POOL_ARCS[i].x2 += dx; }
}

function getSafeSavageMapId(preferredId) {
  const sw = Game.savageWorld;
  if (!sw || !sw.destroyedMaps) return preferredId;
  if (preferredId && !sw.destroyedMaps.has(preferredId)) return preferredId;
  const nb = preferredId ? getWorldNeighbors(preferredId) : null;
  if (nb) {
    const cands = [nb.right, nb.left, nb.up, nb.down].filter(id => id && !sw.destroyedMaps.has(id));
    if (cands.length) return cands[0];
  }
  const aliveMaps = SE.MAPS.map(m => m.id).filter(id => !sw.destroyedMaps.has(id));
  return aliveMaps.length ? aliveMaps[0] : (sw.finalMapId || (SE.MAPS[0] && SE.MAPS[0].id));
}
SE.getSavageRadarInfo = function() {
  const curId = (Game.mapObj && Game.mapObj.id) || 'jungle';
  const sw = Game.savageWorld;
  const counts = Object.create(null);
  let totalAlive = 0;
  let nearestLocal = null, bestLocalDist = 1e9;
  const px = Game.p1 ? Game.p1.x : 2400;
  for (let i = 0; i < Game.enemies.length; i++) {
    const e = Game.enemies[i];
    if (e.state === STATES.KO) continue;
    totalAlive++;
    const mId = e.mapId || curId;
    counts[mId] = (counts[mId] || 0) + 1;
    if (mId === curId) {
      const d = Math.abs(e.x - px);
      if (d < bestLocalDist) { bestLocalDist = d; nearestLocal = e; }
    }
  }
  const localCount = counts[curId] || 0;
  const nb = getWorldNeighbors(curId);
  // BFS shortest path from curId to nearest map with alive bots
  let nearestRemote = null;
  if (localCount === 0 && totalAlive > 0) {
    const visited = new Set([curId]);
    const queue = [];
    const dirs = [
      { key: 'left',  label: '← LEFT',  id: nb.left },
      { key: 'right', label: '→ RIGHT', id: nb.right },
      { key: 'up',    label: '↑ UP',    id: nb.up },
      { key: 'down',  label: '↓ RIFT',  id: nb.down }
    ];
    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i];
      if (!d.id || visited.has(d.id)) continue;
      if (sw && sw.destroyedMaps && sw.destroyedMaps.has(d.id)) continue;
      visited.add(d.id);
      queue.push({ id: d.id, firstDir: d.label, steps: 1 });
    }
    while (queue.length) {
      const cur = queue.shift();
      if ((counts[cur.id] || 0) > 0) {
        let targetBot = null;
        for (let ei = 0; ei < Game.enemies.length; ei++) {
          const cand = Game.enemies[ei];
          if (cand.state !== STATES.KO && cand.mapId === cur.id) { targetBot = cand; break; }
        }
        nearestRemote = { mapId: cur.id, map: getMapById(cur.id), count: counts[cur.id], firstDir: cur.firstDir, steps: cur.steps, targetBot };
        break;
      }
      const n2 = getWorldNeighbors(cur.id);
      const nextIds = [n2.left, n2.right, n2.up, n2.down];
      for (let j = 0; j < nextIds.length; j++) {
        const nid = nextIds[j];
        if (!nid || visited.has(nid)) continue;
        if (sw && sw.destroyedMaps && sw.destroyedMaps.has(nid)) continue;
        visited.add(nid);
        queue.push({ id: nid, firstDir: cur.firstDir, steps: cur.steps + 1 });
      }
    }
  }
  return { curId, counts, totalAlive, localCount, nearestLocal, bestLocalDist, nearestRemote, nb };
};
function transitionToMap(targetId, entryMode) {
  if (Game.mode === 'SAVAGE' && Game.savageWorld && Game.savageWorld.destroyedMaps.has(targetId)) {
    const safeId = getSafeSavageMapId(targetId);
    if (!safeId || safeId === Game.mapObj.id) return;
    targetId = safeId;
  }
  if (!targetId || targetId === Game.mapObj.id) return;
  const curId = Game.mapObj.id;
  if (!['clouds','heaven','void','lava','hell','crypt'].includes(curId)) Game.lastSurfaceMapId = curId;
  const nextMap = getMapById(targetId);
  Game.mapObj = nextMap;
  Game.biomeIndex = Math.max(0, SE.MAPS.indexOf(nextMap));
  cachedSkyKey = '';
  const nm = generateChunkedMap(Game.stageW, nextMap);
  Game.platforms = nm.plats; Game.chunks = nm.chunks; Game.crateChunks = nm.crateChunks;
  if (window.SE && SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.reset(nextMap, Game.stageW, FLOOR_Y);
  if (window.AudioEngine) window.AudioEngine.setMap(nextMap.id);
  // Zero flicker / zero flash! Seamless continuous world movement.
  Game.biomeFlash = 0;
  Game.biomeHazardTimer = 140;
  Game.mapShiftCd = 24;

  const p = Game.p1;
  const worldH = FLOOR_Y - SKY_CEILING;
  if (p) {
    if (Game.mode === 'SAVAGE') {
      // Queue nearby Savage bots on the previous map to actively CHASE the player into the new map!
      Game.savagePursuers = Game.savagePursuers || [];
      const nearbyPursuers = [];
      for (let i = 0; i < Game.enemies.length; i++) {
        const e = Game.enemies[i];
        if (e.state === STATES.KO || e.mapId !== curId) continue;
        const d = Math.abs(e.x - p.x);
        if (d < 1550) nearbyPursuers.push({ bot: e, dist: d });
      }
      nearbyPursuers.sort((a, b) => a.dist - b.dist);
      const maxChase = Math.min(4, nearbyPursuers.length);
      for (let k = 0; k < maxChase; k++) {
        const b = nearbyPursuers[k].bot;
        // Avoid duplicating an existing queued pursuit for the same bot
        if (!Game.savagePursuers.some(q => q.bot === b)) {
          Game.savagePursuers.push({
            bot: b,
            targetMapId: nextMap.id,
            entryMode: entryMode || 'fromRight',
            delay: 32 + k * 24 + Math.floor(Math.random() * 18)
          });
        }
      }
      p.mapId = nextMap.id;
      // Clear previous map's projectiles/zones/pickups so they don't bleed across maps
      for (let i = 0; i < POOL_PROJ.length; i++) POOL_PROJ[i].active = false;
      for (let i = 0; i < POOL_ZONES.length; i++) POOL_ZONES[i].active = false;
      for (let i = 0; i < POOL_PICKUPS.length; i++) POOL_PICKUPS[i].active = false;
      // Spawn 3 fresh buffs/heals on the newly entered Savage map
      for (let k = 0; k < 3; k++) {
        const px = 600 + k * 1600 + Math.floor((Math.random() - 0.5) * 320);
        if (k === 1) spawnPickup(px, FLOOR_Y - 120, 'hp');
        else spawnRandomStatDrop(px, FLOOR_Y - 120);
      }
    }
    if (entryMode === 'fromRight') {
      // Walked smoothly past right border (x >= stageW): shift world origin by -stageW so screen is 100% seamless!
      shiftWorldX(-Game.stageW);
    } else if (entryMode === 'fromLeft') {
      // Walked smoothly past left border (x < 0): shift world origin by +stageW so screen is 100% seamless!
      shiftWorldX(Game.stageW);
    } else if (entryMode === 'fromBelow') {
      // Climbed/jumped smoothly past SKY_CEILING into upper realm
      const dy = worldH - 130;
      p.y += dy; Camera.y += dy;
      p.vy = Math.min(p.vy, -8); p.grounded = false;
      p.invulnFrames = Math.max(p.invulnFrames, 24);
      if (Game.mode !== 'SAVAGE') {
        for (let i = 0; i < Game.enemies.length; i++) {
          const e = Game.enemies[i]; if (e.state === STATES.KO) continue;
          e.y = nextMap.id === 'clouds' ? FLOOR_Y - 210 : FLOOR_Y - 20; e.vy = 0;
        }
      }
    } else if (entryMode === 'fromAbove') {
      // Dropped smoothly through open Sky Clouds or shattered Floor Rift into lower realm
      p.y = SKY_CEILING + 90;
      Camera.y = Math.min(0, p.y - FLOOR_Y + 40) * 0.88;
      p.vy = Math.max(p.vy, 3); p.grounded = false;
      p.invulnFrames = Math.max(p.invulnFrames, 24);
      if (Game.mode !== 'SAVAGE') {
        for (let i = 0; i < Game.enemies.length; i++) {
          const e = Game.enemies[i]; if (e.state === STATES.KO) continue;
          e.x = Math.max(180, Math.min(Game.stageW - 180, p.x + (i % 2 === 0 ? 1 : -1) * (240 + i * 65)));
          e.y = FLOOR_Y - 20; e.vy = 0;
        }
      }
    }
    Game.lastPlayerX = p.x;
    spawnDownRift(nextMap.id, p.x);
  } else {
    spawnDownRift(nextMap.id, Game.stageW * 0.5);
  }
  const dirLabel = entryMode === 'fromBelow' ? '↑'
                 : entryMode === 'fromAbove' ? '↓'
                 : (entryMode === 'fromLeft' ? '←' : '→');
  SE.showBanner(`${dirLabel} ${nextMap.icon} ${nextMap.name.toUpperCase()}`, 52);
  SE.UI.updateFightHUD(true);
}

function beginSurvivalWave(waveNum) {
  Game.wave = waveNum; Game.waveState = 'ACTIVE';
  Game.maxTokens = waveNum >= 5 ? 2 : 1;
  const totalFoes = Math.min(18, 4 + Math.floor(waveNum * 1.7));
  const immediate = Math.min(isMobile ? 3 : 4, totalFoes);
  Game.waveQueue = totalFoes - immediate; Game.waveSpawnTimer = 46; Game.enemies.length = 0;
  const stacks = totalBuffStacks();
  // Enemies & bosses now scale with BOTH wave number AND player's buff growth!
  const eqLv = Math.min(100, Math.round(1 + (waveNum - 1) * 3.0 + stacks * 0.55));
  const gHp = Math.min(1.85, 0.44 + waveNum * 0.045 + stacks * 0.025);
  const gAtk = Math.min(1.75, 0.80 + waveNum * 0.04 + stacks * 0.02);
  const roles = ['assassin','duelist','ranged','bruiser'];
  for (let i = 0; i < immediate; i++) {
    const side = i === 0 ? (Game.p1.facing || 1) : (i % 2 === 0 ? 1 : -1);
    const sx = Game.p1.x + side * (360 + Math.floor(i / 2) * 180);
    if (waveNum % 5 === 0 && i === 0) {
      const bHp = Math.min(4.8, 1.35 + waveNum * 0.14 + stacks * 0.06);
      const bAtk = Math.min(2.9, 1.08 + waveNum * 0.06 + stacks * 0.03);
      const m = createGrunt(eqLv + 5, 'bruiser', sx, bHp, bAtk, `Wave ${waveNum} Boss`);
      m.scale = 1.24; m.role = 'boss';
      Game.enemies.push(m);
    } else if (waveNum % 5 === 3 && i === 0) {
      const mHp = Math.min(2.9, 0.92 + waveNum * 0.09 + stacks * 0.04);
      const mAtk = Math.min(2.1, 0.95 + waveNum * 0.05 + stacks * 0.02);
      const m = createGrunt(eqLv + 3, 'duelist', sx, mHp, mAtk, `Wave ${waveNum} Champion`);
      m.scale = 1.14;
      Game.enemies.push(m);
    } else {
      Game.enemies.push(createGrunt(eqLv, roles[(waveNum + i) % roles.length], sx, gHp, gAtk));
    }
  }
  SE.showBanner(`WAVE ${waveNum} • ${Game.mapObj.icon} ${Game.mapObj.name.toUpperCase()}`, 56);
  SE.SFX.gong(); SE.UI.updateFightHUD(true);
}

function advanceSurvivalBiome() {
  const nb = getWorldNeighbors(Game.mapObj.id);
  transitionToMap(nb.right, 'fromRight');
}

SE.startGangSurvival = function(mapIdx) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const idx = (mapIdx !== undefined && mapIdx !== null) ? mapIdx : SE.save.gangMapIdx;
  const safeIdx = idx % SE.MAPS.length;
  const mapObj = SE.MAPS[safeIdx] || SE.MAPS[0];
  Game.mode = 'SURVIVAL'; Game.levelCfg = null; Game.targetBoss = null;
  if (window.AudioEngine) window.AudioEngine.startBGM('battle', mapObj.id);
  Game.kills = 0; Game.raidGold = 0; Game.raidOrbs = 0; Game.raidSp = 0;
  Game.survBuffs = { atk: 0, def: 0, spd: 0, crit: 0, hp: 0, skill: 0 };
  Game.distTraveled = 0; Game.nextMapDist = 2200; Game.biomeIndex = safeIdx;
  Game.biomeHazardTimer = 160; Game.biomeFlash = 0;
  initCombatShell(mapObj, 4200, 2100);
  Game.lastPlayerX = Game.p1.x;
  spawnDownRift(mapObj.id, Game.p1.x);
  Game.phase = 'FIGHT'; Game.timer = 0; Game.timerAcc = 0;
  beginSurvivalWave(1);
};

SE.startBossRaid = function(actIdx, mapIdx) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const bossLv = (actIdx + 1) * 10, cfg = SE.getLevelConfig(bossLv);
  const mapObj = mapIdx !== undefined ? SE.MAPS[mapIdx] : cfg.mapObj;
  Game.mode = 'RAID'; Game.levelCfg = cfg; Game.raidActIdx = actIdx;
  if (window.AudioEngine) window.AudioEngine.startBGM('boss', mapObj.id);
  Game.kills = 0; Game.raidReinforced = 0; Game.maxTokens = 2;
  initCombatShell(mapObj, 40000, 19800);

  const bStats = {
    hp: Math.round(cfg.hp * 1.55), atk: Math.round(cfg.atk * 1.04), def: cfg.def, dr: cfg.def / (cfg.def + 120),
    spdMult: cfg.charTemplate.spd * (0.94 + Math.min(0.2, bossLv * 0.002)),
    critChance: 0.15, critMult: 1.45, awakenDur: 9.5, awakenMult: 1.28,
    lifesteal: 0.04, regenPct: 0, parryWindow: 10, parryHeal: 0.03, parryMult: 0.75,
    cdMult: 1.15, dashMult: 1, dashIfr: 0, jumpMult: 1, basicMult:1, s1Mult:1, s2Mult:1, s3Mult:1, tfFieldMult:0.7,
    s1CdMult:1.15, s2CdMult:1.15, s3CdMult:1.3, fx:{}
  };
  const boss = new Fighter(1, cfg.charTemplate, bStats, cfg.scale * 1.08, true, 'boss', cfg.enemyName);
  boss.resetRound(20280, -1, false);
  boss.aiCfg = { reactMs: cfg.reactMs, blockProb: cfg.blockProb, dashProb: cfg.dashProb, comboProb: cfg.comboProb };
  Game.targetBoss = boss;
  Game.enemies = [
    boss,
    createGrunt(Math.max(1, bossLv - 6), 'assassin', 19380, 0.42, 0.62, 'Boss Guard'),
    createGrunt(Math.max(1, bossLv - 6), 'ranged',   20650, 0.42, 0.62, 'Boss Guard'),
    createGrunt(Math.max(1, bossLv - 6), 'bruiser',  20920, 0.45, 0.64, 'Boss Enforcer')
  ];
  Game.phase = 'FIGHT'; Game.timer = 210; Game.timerAcc = 0;
  SE.showBanner(`BOSS RAID: ${cfg.enemyName}`, 68); SE.SFX.gong(); SE.UI.updateFightHUD(true);
};

SE.usePotion = function(kind) {
  if (Game.mode === 'LOBBY' || Game.paused || !Game.p1 || Game.p1.state === STATES.KO) return;
  const p = Game.p1;
  if (SE.save.potions[kind] <= 0) return;
  if (Game.mode !== 'PRACTICE') { SE.save.potions[kind]--; scheduleSave(); }
  const amp = 1 + (p.stats.fx?.healAmp || 0);
  if (kind === 'blood') {
    const heal = Math.round(p.maxHp * 0.35 * amp);
    p.hp = Math.min(p.maxHp, p.hp + heal); p.lsBuffTimer = 480;
    SE.SFX.heal(); spawnHitSparks(p.x, p.y - 68, '#fb7185', 16); spawnText(p.x, p.y - 135, `+${heal} HP & LIFESTEAL!`, '#fb7185', 18);
  } else if (kind === 'shadow') {
    p.addMeter(60); p.regenBuffTimer = 480;
    SE.SFX.heal(); spawnHitSparks(p.x, p.y - 68, '#e879f9', 16); spawnText(p.x, p.y - 135, '+60 FORM & REGEN!', '#e879f9', 18);
  } else if (kind === 'rage') {
    p.rageBuffTimer = 480;
    SE.SFX.transform(); spawnHitSparks(p.x, p.y - 68, '#facc15', 16); spawnText(p.x, p.y - 135, 'RAGE (+30% ATK & +20% SPD)!', '#fde047', 18);
  } else if (kind === 'chrono') {
    p.cds.s1 = 0; p.cds.s2 = 0; p.cds.s3 = 0; p.cds.dash = 0;
    SE.SFX.parry(); spawnHitSparks(p.x, p.y - 68, '#38bdf8', 18); spawnText(p.x, p.y - 135, 'ALL SKILL CDs RESET!', '#67e8f9', 19);
  }
  SE.UI.updateFightHUD(true);
};

let bannerTO = null;
SE.showBanner = function(text, frames = 50) {
  const el = document.getElementById('arenaBanner'); el.textContent = text; el.classList.add('show');
  if (bannerTO) clearTimeout(bannerTO);
  bannerTO = setTimeout(() => el.classList.remove('show'), frames * 16.6);
};
const rectOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/* ============================================================================
   5. HALF-FIELD TRANSFORMATION EFFECT (ALL 12 HEROES!)
   ============================================================================ */
function triggerTransformationField(f) {
  if (f.meter < 100 || f.transformed || f.state === STATES.KO) return false;
  const c = f.char;
  f.state = STATES.TRANSFORM; f.stateFrame = 0; f.invulnFrames = 40;
  f.transformed = true; f._tfAnim = { t: 0 }; f._act = null; f.tfStage = c.isBeastHero ? 1 : 0; f.tfTimer = f.stats.awakenDur; f.meter = 100; f.vx = 0;
  if (f.slot === 0 && SE.UI && SE.UI.syncHeroSkillButtons) SE.UI.syncHeroSkillButtons();

  if (isPlayerInvolved(f)) {
    Game.fieldFlash = Game.mode === 'SAVAGE' ? 14 : 26;
    Game.hitstop = Game.mode === 'SAVAGE' ? 3 : 9;
    Game.trauma = Game.mode === 'SAVAGE' ? 0.42 : 0.85;
    SE.SFX.transform();
    if (window.AudioEngine && (f.slot === 0 || f.role === 'boss')) { try { window.AudioEngine.startTransform(c.id); } catch (e) { console.warn(e); } }
    SE.showBanner(`${c.tfName.toUpperCase()} — ${c.tfFieldName.toUpperCase()}!`, 68);
  }

  const dir = f.facing;
  const col = c.tfAccent;
  const xMin = dir === 1 ? f.x - 130 : f.x - Math.max(460, c.tfFieldRange);
  const xMax = dir === 1 ? f.x + Math.max(460, c.tfFieldRange) : f.x + 130;
  const targets = getValidTargetsFor(f);
  // Stabilize transformation field damage in Trials so transformed bursts stay fair and tactical
  const trialScale = Game.mode === 'CAMPAIGN' ? 0.42 : 1.0;
  const dmgRaw = f.stats.atk * c.tfFieldDmg * (f.stats.tfFieldMult || 1.0) * trialScale;
  const inField = targets.filter(opp => opp.state !== STATES.KO && opp.x >= xMin && opp.x <= xMax);

  Game.fieldFX = { x1: xMin, x2: xMax, color: col, kind: c.tfFieldKind, life: 42, maxLife: 42 };
  spawnHitSparks(f.x, f.y - 70, col, 28);
  spawnRing(f.x, f.y - 8, 170, col, 26);

  const pushV = (o) => SE.Sprites && SE.Sprites.pushVFX && SE.Sprites.pushVFX(o);

  if (c.id === 'kuro') {
    // DIMENSION BLINK BLITZ: Hyper-speed teleport chain slicing every target multiple times
    let lastX = f.x;
    for (let i = 0; i < Math.min(5, inField.length); i++) {
      const opp = inField[i];
      pushV({ type: 'afterimage', x: lastX, y: f.y, sc: 1.0, dir, color: col, maxLife: 24 });
      pushV({ type: 'dash_stream', x: lastX, y: f.y - 68, x2: opp.x, y2: opp.y - 68, color: col, maxLife: 22 });
      pushV({ type: 'anime_slash', x: opp.x, y: opp.y - 72, ang: 0.62, len: 185, color: col, maxLife: 26 });
      pushV({ type: 'anime_slash', x: opp.x, y: opp.y - 72, ang: -0.62, len: 185, color: '#ffffff', maxLife: 22 });
      applyDamage(f, opp, dmgRaw * 1.15, true, false, 'ECLIPSE SEVER!', { isSkill: true, trueCrit: true });
      lastX = opp.x + dir * 56;
    }
    if (inField.length) f.x = Math.max(60, Math.min(Game.stageW - 60, lastX));
    else f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 240));
    pushV({ type: 'rift', x: f.x, y: f.y - 64, r: 64, color: col, school: 'shadow', maxLife: 26 });
    f.cds.s1 = 0; f.cds.s2 = 0;

  } else if (c.id === 'akane') {
    // CRIMSON MIRROR DANCE: High-speed scarlet dash flurry + Blood Moon bleed pulse
    pushV({ type: 'nova', x: f.x + dir * 160, y: f.y - 90, r: 155, color: '#ff1e56', maxLife: 32 });
    for (let k = 0; k < 5; k++) {
      const gx = f.x + dir * (k * 75);
      pushV({ type: 'afterimage', x: gx, y: f.y, sc: 1.0, dir, color: '#ff1e56', maxLife: 20 + k * 3 });
    }
    f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 280));
    for (const opp of inField) {
      opp.bleedTimer = 300; opp.bleedDmg = Math.max(6, Math.round(f.stats.atk * 0.22));
      pushV({ type: 'anime_slash', x: opp.x, y: opp.y - 70, ang: 0.45, len: 165, color: '#ff1e56', maxLife: 24 });
      pushV({ type: 'anime_slash', x: opp.x, y: opp.y - 70, ang: -0.45, len: 165, color: '#fda4af', maxLife: 24 });
      applyDamage(f, opp, dmgRaw * 0.95, true, false, 'BLOOD MOON!', { isSkill: true, drain: 0.18 });
    }

  } else if (c.id === 'goro') {
    // VOLCANIC CATACLYSM SLAM: Earth-shattering quake crater + magma spires + sky launch
    f.vy = -12; f.grounded = false;
    pushV({ type: 'slam_crater', x: f.x + dir * 80, y: FLOOR_Y, r: 240, color: '#ff4500', maxLife: 42 });
    for (let k = -2; k <= 2; k++) {
      pushV({ type: 'spire', x: f.x + dir * 90 + k * 82, y: FLOOR_Y, h: 120 + (2 - Math.abs(k)) * 28, color: '#f97316', school: 'flame', maxLife: 34 });
    }
    spawnZone(f, f.x + dir * 90, FLOOR_Y, 210, f.stats.atk * 0.55, '#ff4500', 'shockwave', 120, 28, 0, false);
    for (const opp of inField) {
      opp.vy = -19; opp.grounded = false; opp.stunFrames = 45;
      applyDamage(f, opp, dmgRaw * 1.15, true, false, 'CATACLYSM!', { isSkill: true });
    }

  } else if (c.id === 'ren') {
    // JADE DRAGON CYCLONE: Massive pulling wind vortex damaging over time + 25% HP heal
    const vx = f.x + dir * 140;
    pushV({ type: 'vortex', x: vx, y: f.y - 90, r: 165, color: '#10ffb0', school: 'wind', maxLife: 54 });
    spawnZone(f, vx, f.y - 55, 225, f.stats.atk * 0.62, '#10ffb0', 'vortex', 210, 18, 8.5, false);
    for (const opp of inField) {
      opp.vy = -14; opp.grounded = false;
      applyDamage(f, opp, dmgRaw * 0.72, true, false, 'CYCLONE!', { isSkill: true });
    }
    if (!(Game.mode === 'SURVIVAL' && f.isAI)) {
      const h = Math.round(f.maxHp * 0.25);
      f.hp = Math.min(f.maxHp, f.hp + h);
      spawnText(f.x, f.y - 155, `+${h} HP`, '#34d399', 20);
    }

  } else if (c.id === 'kage') {
    // PLAGUE MIASMA DOMAIN: Lingering toxic poison zone ticking heavy Venom DoT
    const px = f.x + dir * 120;
    pushV({ type: 'nova', x: px, y: f.y - 50, r: 185, color: '#84ff00', maxLife: 38 });
    spawnZone(f, px, f.y - 25, 240, f.stats.atk * 0.52, '#84ff00', 'poison', 270, 16, 1.5, false);
    for (const opp of inField) {
      opp.poisonTimer = 320; opp.poisonDmg = Math.max(7, Math.round(f.stats.atk * 0.24));
      opp.chillTimer = Math.max(opp.chillTimer, 180);
      applyDamage(f, opp, dmgRaw * 0.80, true, false, 'PLAGUE DOMAIN!', { isSkill: true, burstPoison: true });
    }

  } else if (c.id === 'sora') {
    // ABSOLUTE ZERO DOMAIN: Glacial ice spire wall freezing every enemy solid
    for (let k = 0; k < 6; k++) {
      const sx = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * (65 + k * 78)));
      pushV({ type: 'spire', x: sx, y: FLOOR_Y, h: 130 + (k % 2) * 35, color: '#bae6fd', school: 'frost', maxLife: 40 });
    }
    spawnZone(f, f.x + dir * 160, f.y - 40, 245, f.stats.atk * 0.45, '#67e8f9', 'spikes', 190, 22, 0, false);
    for (const opp of inField) {
      opp.freezeTimer = 155; opp.chillTimer = 320;
      applyDamage(f, opp, dmgRaw * 0.90, true, false, 'ABSOLUTE ZERO!', { isSkill: true });
    }

  } else if (c.id === 'jin') {
    // THOUSAND SUN BARRAGE: Rapid-fire blazing golden fist shockwaves & armor shred
    for (let k = 0; k < 6; k++) {
      spawnProjectile(f, f.x + dir * (40 + k * 24), f.y - 48 - (k % 3) * 26, dir * (16 + k * 1.4), (k - 2.5) * 0.6, 22, f.stats.atk * 0.68, '#fde047', 'wave', true);
      pushV({ type: 'anime_slash', x: f.x + dir * (80 + k * 42), y: f.y - 72 + (k % 2 ? -18 : 18), ang: 0, len: 135, color: '#fbbf24', maxLife: 20 + k * 2 });
    }
    for (const opp of inField) {
      opp.vx = dir * 14; opp.stunFrames = 32;
      applyDamage(f, opp, dmgRaw * 1.05, true, false, 'SOLAR ASURA!', { isSkill: true, armorPenBonus: 0.45 });
    }

  } else if (c.id === 'vex') {
    // FERAL PREDATOR RAMPAGE: Shadow-stealth pounce rampage chaining with lifesteal
    f.stealthTimer = 180;
    let lastX = f.x;
    for (let i = 0; i < Math.min(4, inField.length); i++) {
      const opp = inField[i];
      pushV({ type: 'dash_stream', x: lastX, y: f.y - 62, x2: opp.x, y2: opp.y - 62, color: '#d946ef', maxLife: 20 });
      pushV({ type: 'slash_arc', x: opp.x, y: opp.y - 68, dir, r: 96, color: '#c084fc', school: 'shadow', maxLife: 22 });
      applyDamage(f, opp, dmgRaw * 1.08, true, false, 'PREDATOR!', { isSkill: true, drain: 0.28 });
      lastX = opp.x + dir * 48;
    }
    if (inField.length) f.x = Math.max(60, Math.min(Game.stageW - 60, lastX));
    pushV({ type: 'nova', x: f.x, y: f.y - 68, r: 125, color: '#d946ef', maxLife: 26 });

  } else if (c.id === 'raijin') {
    // HEAVENLY JUDGEMENT: 8 sweeping jagged lightning bolts striking enemies & lane
    for (let k = 0; k < 8; k++) {
      const lx = k < inField.length ? inField[k].x : Math.max(60, Math.min(Game.stageW - 60, f.x + dir * (65 + k * 66)));
      pushV({ type: 'lightning', x: lx, y: FLOOR_Y, h: 420, color: '#67e8f9', maxLife: 26 + k * 3 });
      spawnProjectile(f, lx, -60, 0, 28, 28, f.stats.atk * 0.72, '#22d3ee', 'bolt', true);
    }
    SE.SFX.lightning();
    for (const opp of inField) {
      opp.stunFrames = 65;
      applyDamage(f, opp, dmgRaw * 1.0, true, false, 'STORM GOD!', { isSkill: true });
    }

  } else if (c.id === 'carmilla') {
    // CRIMSON LOTUS WALTZ: Orbiting scarlet petal storm following Carmilla & draining HP
    pushV({ type: 'vortex', x: f.x, y: f.y - 72, r: 155, color: '#ff0055', school: 'blood', maxLife: 46 });
    pushV({ type: 'dome', x: f.x, y: f.y - 72, r: 120, color: '#f43f5e', maxLife: 38 });
    spawnZone(f, f.x, f.y - 60, 195, f.stats.atk * 0.56, '#ff0055', 'lotus', 240, 20, 0, true);
    for (const opp of inField) {
      opp.bleedTimer = 260;
      applyDamage(f, opp, dmgRaw * 0.90, true, false, 'SCARLET LOTUS!', { isSkill: true, drain: 0.35 });
    }

  } else if (c.id === 'kurogane') {
    // INFERNO ERUPTION: 7 cascading hellfire geysers + 4 falling volcanic meteors
    for (let k = 0; k < 7; k++) {
      const gx = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * (95 + k * 115)));
      spawnZone(f, gx, FLOOR_Y, 72, f.stats.atk * 1.05, '#ff4500', 'geyser', 70 + k * 10, 26, 0, false);
      pushV({ type: 'spire', x: gx, y: FLOOR_Y, h: 135, color: '#ff4500', school: 'flame', maxLife: 32 + k * 3 });
    }
    for (let m = 0; m < 4; m++) {
      const mx = m < inField.length ? inField[m].x : f.x + dir * (130 + m * 120);
      pushV({ type: 'meteor_drop', sx: mx - dir * 130, sy: FLOOR_Y - 400, x: mx, y: FLOOR_Y, r: 28, color: '#ff2a00', maxLife: 28 + m * 5 });
    }
    for (const opp of inField) {
      opp.burnTimer = 280;
      applyDamage(f, opp, dmgRaw * 1.05, true, false, 'HELLFIRE!', { isSkill: true });
    }

  } else if (c.id === 'umbra') {
    // SINGULARITY RIFT: Destructive black-hole void pulling enemies in + DoT + time stasis
    const rx = Math.max(120, Math.min(Game.stageW - 120, f.x + dir * 190));
    pushV({ type: 'rift', x: rx, y: f.y - 84, r: 108, color: '#e879f9', school: 'shadow', maxLife: 60 });
    pushV({ type: 'vortex', x: rx, y: f.y - 84, r: 175, color: '#a855f7', school: 'shadow', maxLife: 60 });
    spawnZone(f, rx, f.y - 60, 265, f.stats.atk * 0.58, '#a855f7', 'vortex', 270, 16, 10.5, false);
    if (f.slot === 0) Game.stasisTimer = 260;
    for (const opp of inField) {
      opp.chillTimer = 240;
      applyDamage(f, opp, dmgRaw * 0.85, true, false, 'SINGULARITY!', { isSkill: true });
    }
  } else {
    // 10 NEW BEAST -> HYBRID HEROES HALF-FIELD AWAKENING BURSTS
    const beastCol = c.tfAccent || '#38bdf8';
    for (let k = 0; k < 5; k++) {
      const sx = Math.max(80, Math.min(Game.stageW - 80, f.x + dir * (110 + k * 140)));
      pushV({ type: 'nova', x: sx, y: f.y - 68, r: 95, color: beastCol, maxLife: 24 + k * 4 });
      spawnSlashLine(sx - 60, f.y - 130, sx + 60, f.y - 10, beastCol, 8, 22);
    }
    if (c.id === 'kraken' || c.id === 'aurelion' || c.id === 'anubis') {
      const h = Math.round(f.maxHp * 0.16);
      f.hp = Math.min(f.maxHp, f.hp + h);
      spawnText(f.x, f.y - 140, '+' + h + ' BEAST HEAL!', beastCol, 16);
    }
    for (const opp of inField) {
      if (c.id === 'fenrir' || c.id === 'arachna') opp.chillTimer = Math.max(opp.chillTimer, 160);
      if (c.id === 'mantis' || c.id === 'arachna') { opp.poisonTimer = 200; opp.poisonDmg = Math.max(4, Math.round(f.stats.atk * 0.18)); }
      if (c.id === 'ignis' || c.id === 'kodiak') { opp.vy = -12; opp.grounded = false; }
      applyDamage(f, opp, dmgRaw * 0.90, true, false, (c.tfName || 'BEAST').toUpperCase() + '!', { isSkill: true, drain: c.tfLs || 0.10 });
    }
  }

  smashCratesInBox({ x: xMin, y: SKY_CEILING, w: xMax - xMin, h: FLOOR_Y - SKY_CEILING + 40 }, f);
  return true;
}

/* ============================================================================
   6. SKILL 1 (FLASH), SKILL 2 (SLASHES), SKILL 3 (ULT MULTI-HIT BARRAGE)
   ============================================================================ */
function scheduleBarrage(f, count, interval, rangeX, dmgPerHit, col, extra = {}) {
  for (let i = 0; i < count; i++) {
    f.barrageQueue.push({ delay: i * interval, rangeX, dmg: dmgPerHit, color: col, last: i === count - 1, extra });
  }
}

function stepBarrageQueue(f) {
  if (!f.barrageQueue.length) return;
  for (let i = f.barrageQueue.length - 1; i >= 0; i--) {
    const b = f.barrageQueue[i];
    b.delay--;
    if (b.delay <= 0) {
      f.barrageQueue.splice(i, 1);
      if (f.state === STATES.KO) continue;
      const dir = f.facing;
      const targets = getValidTargetsFor(f);
      const cx = f.x + dir * (b.rangeX * 0.35);
      const ang = (Math.random() - 0.5) * 2.4;
      const lx = cx + (Math.random() - 0.5) * b.rangeX * 0.7;
      const ly = f.y - 75 + (Math.random() - 0.5) * 90;
      spawnSlashLine(lx - Math.cos(ang) * 115, ly - Math.sin(ang) * 115, lx + Math.cos(ang) * 115, ly + Math.sin(ang) * 115, b.color, b.last ? 12 : 7, b.last ? 22 : 14);
      if (isPlayerInvolved(f)) {
        SE.SFX.slash(b.last);
        Game.trauma = Math.max(Game.trauma, b.last ? 0.48 : 0.20);
      }

      for (let j = 0; j < targets.length; j++) {
        const o = targets[j];
        if (o.state === STATES.KO) continue;
        const inRange = b.extra.omni ? Math.abs(o.x - f.x) < b.rangeX : ((o.x - f.x) * dir > -60 && Math.abs(o.x - f.x) < b.rangeX);
        if (inRange && Math.abs(o.y - f.y) < 190) {
          if (b.extra.pull) o.x += Math.sign((f.x + dir * 90) - o.x) * 26;
          if (b.extra.ultChill) o.chillTimer = Math.max(o.chillTimer, 240);
          applyDamage(f, o, b.dmg, true, false, b.last ? 'FINISHER!' : null, Object.assign({ isSkill: true }, b.extra));
        }
      }
      smashCratesInBox({ x: f.x - b.rangeX, y: f.y - 160, w: b.rangeX * 2, h: 180 }, f);
    }
  }
}


/* ============================================================================
   v9.0 WINGED BEAST 360-DEG FREE-FLIGHT & KINETIC ACTION SKILL ENGINE
   ============================================================================ */
function isFlyingBeast(f) {
  return Boolean(f && f.transformed && f.char && (f.char.id === 'ignis' || f.char.id === 'valkor' || f.char.id === 'aurelion'));
}

function resolveSkillMotion(f, slotKey, sk) {
  if (!sk) return null;
  // ONLY use explicit opt-in motion tags (never override original heroes or 75+ catalog skills!)
  if (sk.motion) return sk.motion;
  if (isFlyingBeast(f) && (slotKey === 's2' || slotKey === 's3')) return 'fly_barrage';
  return null;
}

function startKineticSkillMotion(f, slotKey, sk, col) {
  const mType = resolveSkillMotion(f, slotKey, sk);
  if (!mType) return;
  const dir = f.facing || 1;
  if (mType === 'spin_whirl') {
    f.skillMotion = { type: 'spin_whirl', timer: 84, maxTimer: 84, color: col, dmg: (f.stats.atk || 25) * ((sk.dmg || 2.2) * 0.24), hitCd: 0 };
    f.invulnFrames = Math.max(f.invulnFrames || 0, 18);
  } else if (mType === 'flip_slam') {
    f.skillMotion = { type: 'flip_slam', timer: 34, maxTimer: 34, color: col, dmg: (f.stats.atk || 25) * ((sk.dmg || 2.0) * 0.42), slammed: false };
    f.vy = -13.5; f.vx = dir * 10.5; f.grounded = false;
  } else if (mType === 'omnislash_dash') {
    f.skillMotion = { type: 'omnislash_dash', timer: 30, maxTimer: 30, color: col, dmg: (f.stats.atk || 25) * ((sk.dmg || 2.5) * 0.28), stepCd: 0, jumpsLeft: 4 };
    f.invulnFrames = Math.max(f.invulnFrames || 0, 22);
  } else if (mType === 'dash_drill') {
    f.skillMotion = { type: 'dash_drill', timer: 24, maxTimer: 24, color: col, dmg: (f.stats.atk || 25) * ((sk.dmg || 1.8) * 0.35), hitCd: 0 };
    f.vx = dir * 22.0; f.vy = f.grounded ? -2.2 : 0;
  } else if (mType === 'rising_upper') {
    f.skillMotion = { type: 'rising_upper', timer: 26, maxTimer: 26, color: col, dmg: (f.stats.atk || 25) * ((sk.dmg || 2.0) * 0.38), hitCd: 0 };
    f.vy = -15.5; f.vx = dir * 7.2; f.grounded = false;
  } else if (mType === 'fly_barrage') {
    f.skillMotion = { type: 'fly_barrage', timer: 32, maxTimer: 32, color: col, dmg: 0 };
    // True zero-gravity levitation: stay at current altitude without auto-rising!
    f.vy *= 0.25;
  }
}

function stepKineticSkillMotion(f, isPlayer) {
  const sm = f.skillMotion;
  if (!sm) { f.spinAngle = 0; return false; }
  sm.timer--;
  const dir = f.facing || 1;
  const targets = getValidTargetsFor(f);

  if (sm.type === 'spin_whirl') {
    // 360-DEG FREE-MOVE SPINNING SAW-DISC (+65% SPEED, UP/DOWN/LEFT/RIGHT, SLICES & STUNS ALL FOES!)
    f.spinAngle = (f.spinAngle || 0) + 0.58 * dir;
    const spd = 11.8 * f.getCadenceScale();
    if (isPlayer) {
      let mx = 0, my = 0;
      if (joy.active && (Math.abs(joy.nx) > 0.12 || Math.abs(joy.ny) > 0.12)) { mx = joy.nx; my = joy.ny; }
      else {
        if (keys.KeyA || keys.ArrowLeft) mx -= 1;
        if (keys.KeyD || keys.ArrowRight) mx += 1;
        if (keys.KeyW || keys.ArrowUp) my -= 1;
        if (keys.KeyS || keys.ArrowDown) my += 1;
      }
      const mag = Math.hypot(mx, my);
      if (mag > 0.05) {
        f.vx = (mx / Math.max(1, mag)) * spd;
        f.vy = (my / Math.max(1, mag)) * spd;
        if (Math.abs(mx) > 0.15) f.facing = mx >= 0 ? 1 : -1;
      } else {
        f.vx *= 0.86; f.vy *= 0.86;
      }
    } else {
      const near = targets[0];
      if (near) {
        const dx = near.x - f.x, dy = near.y - f.y, d = Math.max(1, Math.hypot(dx, dy));
        f.vx = (dx / d) * spd * 0.85; f.vy = (dy / d) * spd * 0.85;
      }
    }
    f.x = Math.max(54, Math.min(Game.stageW - 54, f.x + f.vx));
    f.y = Math.max(SKY_CEILING + 40, Math.min(FLOOR_Y, f.y + f.vy));
    f.grounded = f.y >= FLOOR_Y - 1;
    if (sm.hitCd > 0) sm.hitCd--;
    else {
      sm.hitCd = 8;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        if (Math.hypot(o.x - f.x, o.y - f.y) < 122) {
          applyDamage(f, o, sm.dmg, true, false, 'SPIN CUT!', { isSkill: true });
          o.stunTimer = Math.max(o.stunTimer || 0, 18);
          spawnSlashLine(f.x - 45, f.y - 70, o.x + 35, o.y - 50, sm.color, 8, 12);
        }
      }
    }
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; f.vy = 0; }
    return true;
  }

  if (sm.type === 'flip_slam') {
    f.spinAngle = (f.spinAngle || 0) + 0.44 * dir;
    if (sm.timer < 18 && !sm.slammed) f.vy = Math.min(22, f.vy + 1.8);
    if ((f.grounded || sm.timer <= 2) && !sm.slammed) {
      sm.slammed = true;
      if (isPlayerInvolved(f)) Game.trauma = Math.max(Game.trauma, 0.45);
      spawnRing(f.x, f.y - 10, 165, sm.color, 20);
      spawnHitSparks(f.x, f.y - 20, sm.color, 18);
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        if (Math.hypot(o.x - f.x, o.y - f.y) < 175) {
          applyDamage(f, o, sm.dmg, true, false, 'FLIP STUN!', { isSkill: true });
          o.stunTimer = Math.max(o.stunTimer || 0, 32);
          o.vy = -8.5; o.grounded = false;
        }
      }
    }
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
    return false;
  }

  if (sm.type === 'omnislash_dash') {
    if (sm.stepCd > 0) sm.stepCd--;
    else if (sm.jumpsLeft > 0) {
      sm.stepCd = 6; sm.jumpsLeft--;
      const cand = targets.filter(o => Math.abs(o.x - f.x) < 520);
      const tgt = cand.length ? cand[sm.jumpsLeft % cand.length] : null;
      const sx = f.x, sy = f.y - 62;
      if (tgt) {
        const side = (sm.jumpsLeft % 2 === 0) ? 1 : -1;
        f.x = Math.max(60, Math.min(Game.stageW - 60, tgt.x + side * 66));
        f.y = Math.max(SKY_CEILING + 50, Math.min(FLOOR_Y, tgt.y));
        f.facing = -side;
        applyDamage(f, tgt, sm.dmg, true, false, 'FLASH STUN!', { isSkill: true });
        tgt.stunTimer = Math.max(tgt.stunTimer || 0, 22);
      } else {
        f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 120));
      }
      spawnSlashLine(sx, sy, f.x, f.y - 62, sm.color, 11, 16);
      spawnHitSparks(f.x, f.y - 62, sm.color, 10);
    }
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
    return false;
  }

  if (sm.type === 'dash_drill') {
    f.spinAngle = (f.spinAngle || 0) + 0.52 * dir;
    f.vx = dir * 18.5;
    if (sm.hitCd > 0) sm.hitCd--;
    else {
      sm.hitCd = 7;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        if (Math.hypot(o.x - f.x, o.y - f.y) < 105) {
          applyDamage(f, o, sm.dmg, true, false, 'DRILL STUN!', { isSkill: true });
          o.stunTimer = Math.max(o.stunTimer || 0, 20);
          o.vx = dir * 10;
        }
      }
    }
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
    return false;
  }

  if (sm.type === 'rising_upper') {
    f.spinAngle = (f.spinAngle || 0) + 0.48 * dir;
    if (sm.hitCd > 0) sm.hitCd--;
    else {
      sm.hitCd = 8;
      for (let i = 0; i < targets.length; i++) {
        const o = targets[i];
        if (Math.hypot(o.x - f.x, o.y - f.y) < 115) {
          applyDamage(f, o, sm.dmg, true, false, 'UPPER STUN!', { isSkill: true });
          o.vy = -12.5; o.grounded = false;
          o.stunTimer = Math.max(o.stunTimer || 0, 24);
        }
      }
    }
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
    return false;
  }

  if (sm.type === 'fly_barrage') {
    f.vy *= 0.72;
    if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
    return false;
  }

  if (sm.timer <= 0) { f.skillMotion = null; f.spinAngle = 0; }
  return false;
}


/* ============================================================================
   v9.5 WEAPON-LOGICAL BASIC VFX CLASSIFIER & OVER-TIME FIELD STORM ENGINE
   ============================================================================ */
function getWeaponVfxKind(f) {
  if (!f || !f.char) return 'blade';
  const w = f.char.weapon || '';
  if (w === 'gauntlets' || w === 'kanabo' || w === 'seismic_mauls') return 'blunt';
  if (w === 'staff' || w === 'fans' || w === 'kusarigama' || w === 'trident_anchor' || w === 'lunar_whip' || w === 'web_needles' || w === 'sun_lance') return 'magic';
  if (w === 'claws' || w === 'fang_blades') return 'claw';
  if (f.char.isBeastHero && f.transformed && f.tfStage === 1) {
    if (f.char.id === 'kodiak') return 'blunt';
    if (f.char.id === 'fenrir' || f.char.id === 'nyx' || f.char.id === 'arachna') return 'claw';
    if (f.char.id === 'kraken' || f.char.id === 'aurelion' || f.char.id === 'anubis') return 'magic';
  }
  return 'blade';
}

function getBeastStormProfile(charId) {
  const map = {
    ignis:    { kind: 'meteor_rain',   color: '#f97316', dur: 300, interval: 20, r: 96,  fx: 'burn',   label: 'METEOR!' },
    valkor:   { kind: 'thunder_storm', color: '#22d3ee', dur: 300, interval: 18, r: 88,  fx: 'stun',   label: 'THUNDER!' },
    fenrir:   { kind: 'blizzard',      color: '#7dd3fc', dur: 290, interval: 20, r: 92,  fx: 'freeze', label: 'BLIZZARD!' },
    kraken:   { kind: 'geyser_field',  color: '#0ea5e9', dur: 290, interval: 22, r: 96,  fx: 'launch', label: 'GEYSER!' },
    anubis:   { kind: 'solar_pillars', color: '#fbbf24', dur: 290, interval: 20, r: 92,  fx: 'drain',  label: 'JUDGMENT!' },
    kodiak:   { kind: 'quake_field',   color: '#f59e0b', dur: 280, interval: 24, r: 112, fx: 'stun',   label: 'QUAKE!' },
    mantis:   { kind: 'acid_rain',     color: '#4ade80', dur: 280, interval: 18, r: 88,  fx: 'poison', label: 'ACID RAIN!' },
    nyx:      { kind: 'void_blades',   color: '#c084fc', dur: 280, interval: 17, r: 86,  fx: 'bleed',  label: 'VOID RAIN!' },
    arachna:  { kind: 'web_barrage',   color: '#ec4899', dur: 280, interval: 20, r: 92,  fx: 'poison', label: 'SILK BOMB!' },
    aurelion: { kind: 'starfall',      color: '#fde047', dur: 300, interval: 19, r: 98,  fx: 'stun',   label: 'STARFALL!' }
  };
  return map[charId] || { kind: 'meteor_rain', color: '#f97316', dur: 270, interval: 22, r: 90, fx: 'burn', label: 'STORM!' };
}

function spawnFieldStorm(owner, kind, color, dur, interval, dmgPerStrike, radius, statusFx, label) {
  if (!Game.fieldStorms) Game.fieldStorms = [];
  if (Game.fieldStorms.length >= 4) Game.fieldStorms.shift();
  Game.fieldStorms.push({
    owner, kind: kind || 'meteor_rain', color: color || '#f97316',
    life: dur || 270, maxLife: dur || 270, interval: Math.max(12, interval || 20),
    cd: 6, dmg: dmgPerStrike || 22, r: radius || 92, fx: statusFx || '',
    label: label || 'STORM!', x: owner ? owner.x : Camera.x, strikes: []
  });
}

function stepFieldStorms() {
  if (!Game.fieldStorms || !Game.fieldStorms.length) return;
  for (let i = Game.fieldStorms.length - 1; i >= 0; i--) {
    const st = Game.fieldStorms[i];
    st.life--;
    if (st.owner && st.owner.state !== STATES.KO && st.life > 12) {
      st.cd--;
      if (st.cd <= 0) {
        st.cd = st.interval;
        const targets = getValidTargetsFor(st.owner);
        const live = targets.filter(o => o.state !== STATES.KO && Math.abs(o.x - st.owner.x) < 760);
        const tgt = live.length ? live[Math.floor(Math.random() * live.length)] : null;
        const tx = tgt ? Math.max(70, Math.min(Game.stageW - 70, tgt.x + (Math.random() - 0.5) * 65))
                       : Math.max(70, Math.min(Game.stageW - 70, st.owner.x + (Math.random() - 0.5) * 620));
        const ty = tgt ? Math.min(FLOOR_Y, tgt.y) : FLOOR_Y;
        st.strikes.push({ x: tx, y: ty, life: 20, maxLife: 20, hitDone: false, seed: Math.random() * 10 });
      }
    }
    for (let j = st.strikes.length - 1; j >= 0; j--) {
      const k = st.strikes[j];
      k.life--;
      if (!k.hitDone && k.life <= 10) {
        k.hitDone = true;
        spawnRing(k.x, k.y - 12, st.r, st.color, 14);
        spawnHitSparks(k.x, k.y - 26, st.color, 10);
        if (isPlayerInvolved(st.owner)) {
          Game.trauma = Math.max(Game.trauma, 0.22);
          if (st.kind === 'thunder_storm') SE.SFX.lightning();
          else SE.SFX.hit(false, false, 1);
        }
        if (st.owner && st.owner.state !== STATES.KO) {
          const foes = getValidTargetsFor(st.owner);
          for (let m = 0; m < foes.length; m++) {
            const o = foes[m];
            if (o.state === STATES.KO) continue;
            if (Math.abs(o.x - k.x) < st.r && Math.abs(o.y - k.y) < 165) {
              const meta = { isSkill: true, drain: st.fx === 'drain' ? 0.25 : 0, extraStun: st.fx === 'stun' ? 20 : 0, launch: st.fx === 'launch' ? -11.5 : 0 };
              applyDamage(st.owner, o, st.dmg, true, false, st.label, meta);
              if (st.fx === 'burn') { o.bleedTimer = Math.max(o.bleedTimer || 0, 120); o.bleedDmg = Math.max(4, Math.round(st.dmg * 0.22)); }
              else if (st.fx === 'freeze') { o.chillTimer = Math.max(o.chillTimer || 0, 140); }
              else if (st.fx === 'poison') { o.poisonTimer = Math.max(o.poisonTimer || 0, 150); o.poisonDmg = Math.max(4, Math.round(st.dmg * 0.22)); }
              else if (st.fx === 'bleed') { o.bleedTimer = Math.max(o.bleedTimer || 0, 140); o.bleedDmg = Math.max(4, Math.round(st.dmg * 0.22)); }
            }
          }
        }
      }
      if (k.life <= 0) st.strikes.splice(j, 1);
    }
    if (st.life <= 0 && st.strikes.length === 0) Game.fieldStorms.splice(i, 1);
  }
}

function drawFieldStorms() {
  if (!Game.fieldStorms || !Game.fieldStorms.length) return;
  for (let i = 0; i < Game.fieldStorms.length; i++) {
    const st = Game.fieldStorms[i];
    for (let j = 0; j < st.strikes.length; j++) {
      const k = st.strikes[j];
      const prog = 1 - (k.life / k.maxLife);
      const a = Math.min(1, k.life / 12);
      ctx.save();
      // Telegraph ring on ground
      ctx.strokeStyle = st.color; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.55 * a;
      ctx.beginPath(); ctx.ellipse(k.x, k.y - 4, st.r * (0.4 + prog * 0.6), 14, 0, 0, Math.PI * 2); ctx.stroke();
      if (st.kind === 'thunder_storm') {
        // Jagged sky-to-ground thunderbolt
        ctx.strokeStyle = st.color; ctx.lineWidth = 10 * a; ctx.globalAlpha = 0.85 * a;
        ctx.beginPath(); ctx.moveTo(k.x - 14, k.y - 460);
        ctx.lineTo(k.x + 18, k.y - 310); ctx.lineTo(k.x - 16, k.y - 165); ctx.lineTo(k.x, k.y - 10); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5 * a; ctx.stroke();
      } else if (st.kind === 'geyser_field' || st.kind === 'quake_field') {
        // Erupting ground pillar / seismic fissure
        const h = (st.kind === 'geyser_field' ? 210 : 145) * Math.sin(Math.min(1, prog * 1.4) * Math.PI * 0.5);
        ctx.fillStyle = st.color; ctx.globalAlpha = 0.72 * a;
        ctx.beginPath(); ctx.moveTo(k.x - st.r * 0.42, k.y); ctx.lineTo(k.x, k.y - h); ctx.lineTo(k.x + st.r * 0.42, k.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.48 * a;
        ctx.beginPath(); ctx.moveTo(k.x - st.r * 0.16, k.y); ctx.lineTo(k.x, k.y - h * 0.85); ctx.lineTo(k.x + st.r * 0.16, k.y); ctx.closePath(); ctx.fill();
      } else if (st.kind === 'solar_pillars') {
        // Descending golden beam column
        ctx.fillStyle = st.color; ctx.globalAlpha = 0.48 * a;
        ctx.fillRect(k.x - 24 * a, k.y - 440, 48 * a, 440);
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.72 * a;
        ctx.fillRect(k.x - 9 * a, k.y - 440, 18 * a, 440);
      } else {
        // Falling meteor / starfall / blizzard lance / acid / void blade / web bomb
        const dropP = Math.min(1, prog * 1.85);
        const mx = k.x - (1 - dropP) * 95;
        const my = (k.y - 420) + dropP * 410;
        ctx.strokeStyle = st.color; ctx.lineWidth = 10 * a; ctx.globalAlpha = 0.78 * a;
        ctx.beginPath(); ctx.moveTo(mx - 42, my - 95); ctx.lineTo(mx, my); ctx.stroke();
        ctx.fillStyle = st.color; ctx.globalAlpha = 0.92 * a;
        ctx.beginPath(); ctx.arc(mx, my, (st.kind === 'meteor_rain' || st.kind === 'starfall') ? 18 : 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
}

function castHeroSkill(f, slotKey) {
  if (f.cds[slotKey] > 0 || f.state === STATES.KO) return false;
  const sk = (SE.getBeastStageSkill && f.char.isBeastHero && f.transformed) ? SE.getBeastStageSkill(f, slotKey) : ((f.slot === 0 && SE.getActiveSkill) ? SE.getActiveSkill(f.char.id, slotKey, SE.save) : f.char[slotKey]);
  const biomeCd = (Game.mapObj?.fx?.cdMult || 1.0) * (f.slot === 0 && Game.mode === 'SURVIVAL' ? Math.max(0.55, 1 - Game.survBuffs.spd * 0.08) : 1.0);
  const cdMult = (slotKey === 's1' ? (f.stats.s1CdMult || 1) : (slotKey === 's2' ? (f.stats.s2CdMult || 1) : (f.stats.s3CdMult || 1))) * biomeCd;
  f.cds[slotKey] = Math.round(sk.cd * cdMult / (f.transformed ? 1.22 : 1.0));

  const powerScale = slotKey === 's1' ? (f.stats.s1Mult || 1) : (slotKey === 's2' ? (f.stats.s2Mult || 1) : (f.stats.s3Mult || 1));
  const targets = f.slot === 0 ? getAliveEnemies().slice() : [Game.p1];
  const nearest = targets.reduce((b, e) => (!b || Math.hypot(e.x - f.x, e.y - f.y) < Math.hypot(b.x - f.x, b.y - f.y)) ? e : b, null);
  if (nearest && Math.abs(nearest.x - f.x) < 480) f.facing = nearest.x >= f.x ? 1 : -1;

  const col = sk.isCustom ? sk.color : (f.transformed ? f.char.tfAccent : f.char.accent), dir = f.facing;
  f._act = { slot: slotKey, t: 0, dur: slotKey === 's1' ? 42 : (slotKey === 's2' ? 48 : 66) };
  const br = f.stats.tree?.branch;
  const isUlt = slotKey === 's3';

  if (!isUlt && f.stats.fx?.spellBlade) f.spellBladeReady = true;
  if (!isUlt && f.stats.fx?.skillBolt && nearest) {
    spawnProjectile(f, nearest.x, -40, 0, 21, 24, f.stats.atk * 1.15, '#22d3ee', 'bolt', true);
    if (isPlayerInvolved(f)) SE.SFX.lightning();
  }

  if (isPlayerInvolved(f)) {
    SE.SFX.skill(slotKey === 's1' ? 0.95 : (slotKey === 's2' ? 1.15 : 1.45));
    if (window.AudioEngine) window.AudioEngine.play(slotKey === 's1' ? 'skill1' : (slotKey === 's2' ? 'skill2' : 'ult'));
  }
  spawnText(f.x, f.y - 144, sk.name.toUpperCase(), col, isUlt ? 19 : 15);
  if (!isSavageOffscreen(f.x, 760) && SE.Sprites && SE.Sprites.spawnSkillVFX) SE.Sprites.spawnSkillVFX(f.x, f.y, dir, Object.assign({ color: col }, sk), isUlt, targets);
  startKineticSkillMotion(f, slotKey, sk, col);
  if (isUlt) {
    if (isPlayerInvolved(f)) SE.showBanner(sk.name.toUpperCase() + '!', 36);
    f.invulnFrames = Math.max(f.invulnFrames, 24);
  }

  const swing = (dmgM, reachM, omni = false, vx = 0, vy = 0, extra = {}) => {
    f.state = STATES.ATTACK; f.stateFrame = 0; f.moveKey = 'skill';
    f.hitTargets.clear(); f.trail.length = 0; f.vx = vx; if (vy) { f.vy = vy; f.grounded = false; }
    f.activeSkillMeta = Object.assign({ dmgMult: dmgM * powerScale, reachMult: reachM, omni, gb: true, isSkill: true, ultChill: isUlt && f.stats.fx?.ultChill }, extra);
  };

  if (sk.isCustom) {
    const fxExtra = {};
    if (sk.fx === 'drain') fxExtra.drain = isUlt ? 0.45 : 0.35;
    if (sk.fx === 'crit') fxExtra.forceCrit = true;
    // Ultimates always land their advertised multi-hit combo, even if the opening swing
    // is jumped over, walked out of or interrupted.
    if (isUlt) {
      const hits = sk.hits || 8;
      scheduleBarrage(f, hits, 6, 460, f.stats.atk * sk.dmg * powerScale / hits, col, Object.assign({ omni: true }, fxExtra));
    }
    const applyCustomFx = (t) => {
      if (!t || t.state === STATES.KO) return;
      if (sk.fx === 'burn') { t.burnTimer = Math.max(t.burnTimer || 0, 210); }
      else if (sk.fx === 'freeze') { t.chillTimer = Math.max(t.chillTimer || 0, isUlt ? 160 : 100); if (isUlt) t.stunTimer = Math.max(t.stunTimer || 0, 28); }
      else if (sk.fx === 'stun') { t.stunTimer = Math.max(t.stunTimer || 0, isUlt ? 38 : 20); }
      else if (sk.fx === 'bleed') { t.bleedTimer = Math.max(t.bleedTimer || 0, 220); }
      else if (sk.fx === 'poison') { t.poisonTimer = Math.max(t.poisonTimer || 0, 220); }
      else if (sk.fx === 'launch') { t.vy = -13.5; t.grounded = false; }
      else if (sk.fx === 'pull') { t.x += (f.x - t.x) * 0.55; }
    };
    if (sk.fx === 'heal') {
      const healAmt = Math.round(f.maxHp * (isUlt ? 0.30 : (slotKey === 's2' ? 0.16 : 0.08)));
      f.hp = Math.min(f.maxHp, f.hp + healAmt);
      spawnText(f.x, f.y - 125, '+' + healAmt + ' HP', '#34d399', 15);
    } else if (sk.fx === 'shield') {
      const sh = Math.round(f.maxHp * (isUlt ? 0.45 : (slotKey === 's2' ? 0.25 : 0.15)));
      f.shieldHp = Math.min(f.maxHp, (f.shieldHp || 0) + sh);
      spawnText(f.x, f.y - 125, '+' + sh + ' SHIELD', '#38bdf8', 15);
    } else if (sk.fx === 'haste') {
      f.rageTimer = Math.max(f.rageTimer || 0, 210);
      spawnText(f.x, f.y - 125, 'HASTE!', '#22d3ee', 14);
    }

    if (sk.kind === 'blink') {
      // Athletic Shadow-Step Ambush with takeoff ghost, fast follow-through lunge & crisp stagger stun!
      f.invulnFrames = Math.max(f.invulnFrames, 18);
      const ox = f.x, oy = f.y;
      spawnRing(ox, oy - 60, 56, col, 12);
      spawnHitSparks(ox, oy - 64, col, 14);
      if (nearest && Math.abs(nearest.x - f.x) < 580) {
        f.x = Math.max(60, Math.min(Game.stageW - 60, nearest.x + (nearest.x >= f.x ? 74 : -74)));
        f.y = nearest.y; f.facing = nearest.x >= f.x ? 1 : -1;
        nearest.stunTimer = Math.max(nearest.stunTimer || 0, 16);
        applyCustomFx(nearest);
      } else {
        f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 260));
      }
      spawnSlashLine(ox, oy - 62, f.x, f.y - 62, col, 12, 18);
      spawnSlashLine(f.x - f.facing * 95, f.y - 98, f.x + f.facing * 95, f.y - 36, '#ffffff', 6, 14);
      swing(sk.dmg, 1.5, false, f.facing * 13, -3.5, fxExtra);
    } else if (sk.kind === 'dash') {
      // High-Speed Athletic Slide-Lunge with speed trail, aerial vault-hop & impact stun!
      f.invulnFrames = Math.max(f.invulnFrames, 16);
      const sx = f.x, passed = new Set();
      f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 305));
      spawnRing(sx, f.y - 54, 48, col, 12);
      spawnSlashLine(sx, f.y - 66, f.x, f.y - 66, col, 15, 20);
      spawnHitSparks(f.x, f.y - 64, col, 18);
      for (const o of targets) {
        if ((o.x - sx) * dir >= -30 && (o.x - f.x) * dir <= 80 && Math.abs(o.y - f.y) < 125) {
          o.stunTimer = Math.max(o.stunTimer || 0, 18);
          applyCustomFx(o);
          applyDamage(f, o, f.stats.atk * sk.dmg * powerScale, true, false, null, Object.assign({ isSkill: true }, fxExtra));
          passed.add(o.uid);
        }
      }
      swing(sk.dmg, 1.6, false, dir * 14, -4.5, fxExtra);
      passed.forEach(uid => f.hitTargets.add(uid)); // one hit per foe
    } else if (sk.kind === 'proj') {
      // Agile Ninja Back-Hop / Aerial Volley (leaps back cleanly while firing!)
      const cnt = slotKey === 's1' ? 2 : 3;
      for (let i = 0; i < cnt; i++) {
        spawnProjectile(f, f.x + dir * (40 + i * 24), f.y - 66 - (i - 1) * 14, dir * (17.5 + i * 1.6), (i - 1) * 0.7, 26, f.stats.atk * (sk.dmg / cnt) * powerScale, col, 'wave', true);
      }
      spawnRing(f.x, f.y - 24, 48, col, 12);
      spawnHitSparks(f.x + dir * 40, f.y - 66, col, 14);
      swing(sk.dmg * 0.48, 1.2, false, -dir * 8.5, -7.8, fxExtra);
    } else if (sk.kind === 'vortex') {
      spawnHitSparks(f.x, f.y - 66, col, 22);
      spawnSlashLine(f.x - 160, f.y - 90, f.x + 160, f.y - 40, col, 14, 22);
      for (const o of targets) {
        if (Math.abs(o.x - f.x) < (isUlt ? 460 : 320)) {
          o.x += (f.x - o.x) * 0.58;
          applyCustomFx(o);
        }
      }
      swing(sk.dmg, isUlt ? 2.4 : 1.75, true, 0, 0, fxExtra);
    } else if (sk.kind === 'slam') {
      f.invulnFrames = Math.max(f.invulnFrames, 18);
      spawnSlashLine(f.x - 150, f.y - 12, f.x + 150, f.y - 12, col, 18, 22);
      spawnHitSparks(f.x, f.y - 20, col, 24);
      Game.shake = Math.max(Game.shake, isUlt ? 16 : 10);
      for (const o of targets) {
        if (Math.abs(o.x - f.x) < (isUlt ? 380 : 250)) applyCustomFx(o);
      }
      swing(sk.dmg, isUlt ? 2.3 : 1.65, true, dir * 4, sk.fx === 'launch' ? -11 : 0, fxExtra);
    } else if (sk.kind === 'meteor' || sk.kind === 'storm') {
      // Over-time Field Storm! Keeps raining meteors / thunderbolts / starfall across the arena for 4-5s while you fight!
      const sp = getBeastStormProfile(f.char.id);
      const stormKind = sk.stormKind || (sk.fx === 'stun' ? 'thunder_storm' : (sk.fx === 'freeze' ? 'blizzard' : sp.kind));
      const dur = isUlt ? 300 : 210;
      const iv = isUlt ? 18 : 22;
      const perDmg = f.stats.atk * (sk.dmg * (isUlt ? 0.24 : 0.30)) * powerScale;
      spawnFieldStorm(f, stormKind, col, dur, iv, perDmg, isUlt ? 102 : 88, sk.fx || sp.fx, sp.label);
      Game.shake = Math.max(Game.shake, isUlt ? 14 : 8);
      spawnRing(f.x, f.y - 50, isUlt ? 160 : 110, col, 18);
      swing(sk.dmg * 0.45, isUlt ? 1.9 : 1.5, true, 0, 0, fxExtra);
    } else if (sk.kind === 'beam') {
      // Piercing Bijuu / Elemental Cannon Beam + spawns signature Over-Time Field Storm!
      f.invulnFrames = Math.max(f.invulnFrames, isUlt ? 30 : 16);
      for (let b = 0; b < (isUlt ? 4 : 2); b++) {
        spawnProjectile(f, f.x + dir * (48 + b * 32), f.y - 68 + (b % 2 ? -8 : 8), dir * (22 + b * 2), 0, isUlt ? 28 : 20, f.stats.atk * (sk.dmg * 0.24) * powerScale, col, 'wave', true);
      }
      spawnSlashLine(f.x + dir * 24, f.y - 68, f.x + dir * 680, f.y - 68, col, isUlt ? 26 : 16, 22);
      spawnHitSparks(f.x + dir * 56, f.y - 68, col, 22);
      const sp = getBeastStormProfile(f.char.id);
      spawnFieldStorm(f, sp.kind, col, isUlt ? sp.dur : 180, sp.interval, f.stats.atk * (isUlt ? 0.95 : 0.72) * powerScale, sp.r, sk.fx || sp.fx, sp.label);
      Game.shake = Math.max(Game.shake, isUlt ? 16 : 9);
      swing(sk.dmg * 0.45, 2.2, false, -dir * 4.5, 0, fxExtra);
    } else if (sk.kind === 'barrage') {
      const hits = sk.hits || (isUlt ? 8 : 4);
      f.invulnFrames = Math.max(f.invulnFrames, isUlt ? 32 : 18);
      for (let i = 0; i < hits; i++) {
        const ang = (i / hits) * Math.PI * 2;
        const rx = f.x + Math.cos(ang) * (isUlt ? 170 : 115);
        const ry = f.y - 75 + Math.sin(ang) * 65;
        spawnSlashLine(rx - 95, ry - 45, rx + 95, ry + 45, col, isUlt ? 11 : 8, 20);
      }
      spawnHitSparks(f.x, f.y - 70, col, 24);
      for (const o of targets) {
        if (Math.abs(o.x - f.x) < (isUlt ? 360 : 240)) applyCustomFx(o);
      }
      swing(sk.dmg, isUlt ? 2.35 : 1.7, true, dir * 5, 0, fxExtra);
    } else {
      // 'nova' or 'heal_shield'
      spawnSlashLine(f.x - 190, f.y - 70, f.x + 190, f.y - 70, col, 16, 22);
      spawnSlashLine(f.x, f.y - 200, f.x, f.y + 10, col, 16, 22);
      spawnHitSparks(f.x, f.y - 70, col, 26);
      Game.shake = Math.max(Game.shake, isUlt ? 15 : 8);
      for (const o of targets) {
        if (Math.abs(o.x - f.x) < (isUlt ? 420 : 270)) applyCustomFx(o);
      }
      spawnRing(f.x, f.y - 36, isUlt ? 150 : 105, col, 16); for (const o of targets) { if (Math.abs(o.x - f.x) < (isUlt ? 340 : 220)) o.stunTimer = Math.max(o.stunTimer || 0, isUlt ? 24 : 14); } swing(sk.dmg, isUlt ? 2.5 : 1.75, true, dir * (sk.kind === 'meteor' ? -5.5 : 9.5), sk.kind === 'slam' ? -13.5 : (sk.kind === 'meteor' ? -11.0 : -6.5), fxExtra);
    }
    return true;
  }

  if (slotKey === 's1') {
    f.invulnFrames = Math.max(f.invulnFrames, 14);
    if (['akane_flash','vex_flash','carmilla_flash','umbra_flash'].includes(sk.id)) {
      spawnHitSparks(f.x, f.y - 64, col, 12);
      if (nearest && Math.abs(nearest.x - f.x) < 520) {
        f.x = Math.max(60, Math.min(Game.stageW - 60, nearest.x + (nearest.x >= f.x ? 70 : -70)));
        f.y = nearest.y; f.facing = nearest.x >= f.x ? 1 : -1;
      } else { f.x = Math.max(60, Math.min(Game.stageW - 60, f.x + dir * 240)); }
      spawnSlashLine(f.x - f.facing * 90, f.y - 90, f.x + f.facing * 90, f.y - 45, col, 9, 18);
      if (nearest && Math.abs(nearest.x - f.x) < 160) nearest.stunTimer = Math.max(nearest.stunTimer || 0, 16); swing(sk.dmg, 1.42, false, f.facing * 12.5, -3.5, { drain: sk.id === 'carmilla_flash' ? 0.35 : 0 });
    } else if (sk.id === 'kage_flash') {
      const tg = targets.filter(o => (o.x - f.x) * dir > 20 && Math.abs(o.x - f.x) < 520).sort((a, b) => Math.abs(b.x - f.x) - Math.abs(a.x - f.x))[0] || nearest;
      if (tg && Math.abs(tg.x - f.x) < 540) {
        f.chainFX = { x1: f.x, y1: f.y - 66, x2: tg.x, y2: tg.y - 66, life: 16 };
        tg.x = f.x + dir * 82; tg.y = f.y; tg.vx = 0; tg.stunFrames = 36;
        applyDamage(f, tg, f.stats.atk * sk.dmg * powerScale, true, false, 'ZIP SNARE!', { isSkill: true });
      }
      swing(1.0, 1.1, false, dir * 8, 0);
    } else if (sk.id === 'jin_flash') {
      if (!f.grounded) swing(sk.dmg * 1.1, 1.28, false, dir * 10, -16.5, { launch: -15 });
      else swing(sk.dmg, 1.35, false, dir * 24, 0);
    } else if (sk.id === 'ren_flash') {
      swing(sk.dmg * (br === 'b' ? 1.35 : 1), 1.4, false, dir * 22, -10, { launch: -14 });
    } else if (sk.id === 'sora_flash') {
      swing(sk.dmg, 1.35, false, dir * 22, 0);
      spawnProjectile(f, f.x + dir * 48, f.y - 64, dir * 17, 0, 17, f.stats.atk * 1.25 * powerScale, '#bae6fd', 'ice', true);
    } else {
      if (sk.id === 'goro_flash' || sk.id === 'kurogane_flash') f.armorBuffTimer = Math.max(f.armorBuffTimer, 40);
      spawnSlashLine(f.x, f.y - 68, f.x + dir * 260, f.y - 68, col, 10, 18);
      swing(sk.dmg * (sk.id === 'goro_flash' && br === 'b' ? 1.25 : 1), 1.45, false, dir * 26, 0, { extraStun: sk.id === 'raijin_flash' ? 36 : 0, chain: sk.id === 'raijin_flash' && br === 'a' });
      if (sk.id === 'goro_flash' && br === 'b') spawnZone(f, f.x + dir * 130, f.y, 130, f.stats.atk * 0.9 * powerScale, '#f97316', 'shockwave', 22, 20, 0, false);
    }
    return true;
  }

  if (slotKey === 's2') {
    const perHit = (f.stats.atk * sk.dmg * powerScale) / 3;
    swing(sk.dmg * 0.4, 1.32, false, dir * 5, 0);
    if (sk.id === 'kuro_slashes') {
      f.vx = dir * 13.5; spawnRing(f.x, f.y - 60, 54, col, 12); // Fast Iaido step-through advance
      scheduleBarrage(f, 3, 6, 220, perHit, col, {});
      spawnProjectile(f, f.x + dir * 45, f.y - 68, dir * 14, 0, 20, f.stats.atk * 1.15 * powerScale, col, 'wave', true);
      if (f.transformed) spawnProjectile(f, f.x + dir * 45, f.y - 44, dir * 15, 0, 18, f.stats.atk * 0.95 * powerScale, col, 'wave', true);
    } else if (sk.id === 'akane_slashes') {
      f.vx = -dir * 9.5; f.vy = -8.5; f.grounded = false; // Agile kunoichi back-vault kunai fan
      scheduleBarrage(f, 4, 4, 190, (f.stats.atk * sk.dmg * powerScale) / 4, col, {});
      [-1.8, 0, 1.8].forEach(vy => spawnProjectile(f, f.x + dir * 30, f.y - 72, dir * 15, vy, 9, f.stats.atk * 0.75 * powerScale, col, 'kunai', false));
    } else if (sk.id === 'goro_slashes') {
      f.vx = dir * 10.5; f.vy = -11.0; f.grounded = false; // Leaping Oni kanabo smash
      scheduleBarrage(f, 2, 10, 230, (f.stats.atk * sk.dmg * powerScale) / 2, '#f97316', {});
      spawnZone(f, f.x + dir * 100, f.y, 155, f.stats.atk * 1.0 * powerScale, '#f97316', 'shockwave', 24, 20, 0, false);
    } else if (sk.id === 'ren_slashes') {
      f.vx = dir * 11.5; f.vy = -6.0; f.grounded = false; // Vaulting monk staff sweep
      scheduleBarrage(f, 4, 5, 220, (f.stats.atk * sk.dmg * powerScale) / 4, '#34d399', { omni: true });
      if (!(Game.mode === 'SURVIVAL' && f.isAI)) {
        const heal = Math.round(f.maxHp * 0.10 * (1 + (f.stats.fx?.healAmp || 0)));
        f.hp = Math.min(f.maxHp, f.hp + heal); if (br === 'a') f.addMeter(20);
        SE.SFX.heal(); spawnText(f.x, f.y - 125, `+${heal} HP`, '#34d399', 17);
      }
    } else if (sk.id === 'kage_slashes') {
      f.vx = -dir * 10.0; f.vy = -8.5; f.grounded = false; // Shadow back-flip smoke trap
      scheduleBarrage(f, 3, 6, 225, perHit, '#a3e635', {});
      spawnZone(f, f.x + dir * 105, f.y - 30, br === 'a' ? 190 : 140, f.stats.atk * 0.48 * powerScale, '#84ff00', 'poison', 240, 26, 0, false);
    } else if (sk.id === 'sora_slashes') {
      f.vx = dir * 14.0; // Gliding naginata ice-skate advance
      scheduleBarrage(f, 3, 6, 235, perHit, '#60a5fa', {});
      [95, 185, 275].forEach((d, i) => spawnZone(f, Math.max(60, Math.min(Game.stageW - 60, f.x + dir * d)), f.y, 62, f.stats.atk * 1.0 * powerScale, '#60a5fa', 'spikes', 36 + i * 8, 30, 0, false));
    } else if (sk.id === 'jin_slashes') {
      f.vx = dir * 13.0; // Advancing brawler rush
      f.armorBuffTimer = Math.max(f.armorBuffTimer, 34);
      scheduleBarrage(f, 4, 4, 180, (f.stats.atk * sk.dmg * powerScale) / 4, '#fbbf24', { extraStun: 48 });
    } else if (sk.id === 'vex_slashes') {
      f.vx = dir * 14.5; f.vy = -7.0; f.grounded = false; // Predatory leap-pounce into stealth
      f.stealthTimer = 120;
      scheduleBarrage(f, 4, 4, 200, (f.stats.atk * sk.dmg * powerScale) / 4, '#c084fc', {});
    } else if (sk.id === 'raijin_slashes') {
      f.vx = dir * 15.0; f.vy = -4.0; f.grounded = false; // Lightning blink-step surge
      scheduleBarrage(f, 3, 6, 215, perHit, '#22d3ee', { chain: br === 'a' });
      spawnZone(f, f.x, f.y - 60, 155, f.stats.atk * 0.58 * powerScale, '#22d3ee', 'storm', 240, 24, 0, true);
    } else if (sk.id === 'carmilla_slashes') {
      f.vx = -dir * 8.5; f.vy = -7.5; f.grounded = false; // Graceful aerial fan-glide
      scheduleBarrage(f, 2, 7, 210, (f.stats.atk * sk.dmg * powerScale) / 2, '#f43f5e', { drain: 0.25 });
      spawnProjectile(f, f.x + dir * 35, f.y - 72, dir * 14, 0, 18, f.stats.atk * 1.1 * powerScale, '#f43f5e', 'fan', true, true);
      if (br === 'b') spawnProjectile(f, f.x + dir * 35, f.y - 42, dir * 13, 0, 16, f.stats.atk * 0.95 * powerScale, '#ff0055', 'fan', true, true);
    } else if (sk.id === 'kurogane_slashes') {
      f.vx = dir * 12.5; f.armorBuffTimer = Math.max(f.armorBuffTimer || 0, 28); // Charging shogun odachi cleave
      scheduleBarrage(f, 2, 8, 250, (f.stats.atk * sk.dmg * powerScale) / 2, '#ef4444', {});
      spawnProjectile(f, f.x + dir * 48, f.y - 68, dir * 14, 0, 34, f.stats.atk * 1.45 * powerScale * (br === 'a' ? 1.25 : 1), '#ef4444', 'echo', true);
      if (br === 'a') spawnProjectile(f, f.x - dir * 48, f.y - 68, -dir * 14, 0, 32, f.stats.atk * 1.3 * powerScale, '#ff4500', 'echo', true);
    } else if (sk.id === 'umbra_slashes') {
      f.vx = dir * 11.5; f.vy = -6.5; f.grounded = false; // Phantom float-step through stasis
      scheduleBarrage(f, 3, 6, 250, perHit, '#a855f7', {});
      if (f.slot === 0) Game.stasisTimer = br === 'b' ? 270 : 180;
    } else {
      // Unique S2 kit for the 10 Beast -> Hybrid Warriors
      const c = f.char;
      const hits = (c.id === 'mantis' || c.id === 'nyx' || c.id === 'fenrir') ? 4 : 3;
      scheduleBarrage(f, hits, 5, 225, (f.stats.atk * sk.dmg * powerScale) / hits, col, { drain: c.tfLs || 0.08 });
      if (c.id === 'fenrir' || c.id === 'valkor' || c.id === 'arachna') {
        [-1.2, 0, 1.2].forEach(vy => spawnProjectile(f, f.x + dir * 40, f.y - 68, dir * 15, vy, 14, f.stats.atk * 0.85 * powerScale, col, 'wave', true));
      } else if (c.id === 'ignis' || c.id === 'kodiak' || c.id === 'kraken') {
        spawnZone(f, f.x + dir * 120, f.y - 10, 155, f.stats.atk * 0.85 * powerScale, col, 'shockwave', 28, 22, c.id === 'kraken' ? 7 : 0, false);
      } else if (c.id === 'mantis' || c.id === 'anubis') {
        spawnZone(f, f.x + dir * 115, f.y - 30, 150, f.stats.atk * 0.55 * powerScale, col, 'poison', 200, 26, 0, false);
      } else {
        spawnProjectile(f, f.x + dir * 44, f.y - 66, dir * 16, 0, 20, f.stats.atk * 1.15 * powerScale, col, 'wave', true);
      }
    }
    return true;
  }

  const hits = sk.hits || 6;
  const hitDmg = (f.stats.atk * sk.dmg * powerScale) / hits;
  const interval = hits >= 9 ? 4 : (hits >= 7 ? 5 : 7);
  const ultExtra = {
    omni: ['akane_ult','goro_ult','ren_ult','vex_ult','carmilla_ult','umbra_ult'].includes(sk.id),
    pull: sk.id === 'ren_ult' || sk.id === 'carmilla_ult' || sk.id === 'umbra_ult',
    burstPoison: sk.id === 'kage_ult',
    drain: sk.id === 'carmilla_ult' ? 0.30 : 0,
    chain: sk.id === 'raijin_ult' && br === 'a',
    ultChill: Boolean(f.stats.fx?.ultChill)
  };
  swing(0.5, 1.4, ultExtra.omni, dir * 6, 0);
  scheduleBarrage(f, hits, interval, 320, hitDmg, col, ultExtra);

  if (sk.id === 'goro_ult') {
    spawnZone(f, f.x + dir * 110, f.y, 185, f.stats.atk * 1.2 * powerScale, '#f97316', 'shockwave', 28, 22, 0, false);
    spawnZone(f, f.x - dir * 110, f.y, 165, f.stats.atk * 1.0 * powerScale, '#f97316', 'shockwave', 28, 22, 0, false);
  } else if (sk.id === 'ren_ult') {
    spawnZone(f, f.x + dir * 80, f.y - 50, br === 'b' ? 220 : 170, f.stats.atk * 0.65 * powerScale, '#34d399', 'vortex', 150, 22, 5.5, false);
  } else if (sk.id === 'sora_ult') {
    for (let i = 0; i < targets.length; i++) { const o = targets[i]; if (Math.abs(o.x - f.x) < 310 && Math.abs(o.y - f.y) < 180) { o.freezeTimer = 110; o.chillTimer = 260; } }
    if (br === 'a') f.shieldHp = Math.max(f.shieldHp, Math.round(f.maxHp * 0.24));
  } else if (sk.id === 'raijin_ult') {
    for (let i = 0; i < 6; i++) {
      const tx = targets[i] ? targets[i].x : Math.max(80, Math.min(Game.stageW - 80, f.x + dir * (70 + i * 80)));
      spawnProjectile(f, tx, -80, 0, 22, 26, f.stats.atk * 0.9 * powerScale, '#67e8f9', 'bolt', true);
    }
  } else if (sk.id === 'carmilla_ult') {
    spawnZone(f, f.x, f.y - 60, 195, f.stats.atk * 0.65 * powerScale, '#ff0055', 'lotus', 140, 22, 4.0, true);
  } else if (sk.id === 'kurogane_ult') {
    [100, 200, 300, 400].forEach((d, i) => spawnZone(f, Math.max(60, Math.min(Game.stageW - 60, f.x + dir * d)), f.y, 68, f.stats.atk * 1.1 * powerScale, '#ff4500', 'geyser', 42 + i * 8, 30, 0, false));
  } else if (sk.id === 'umbra_ult') {
    spawnProjectile(f, f.x + dir * 50, f.y - 70, dir * 15, 0, 38, f.stats.atk * 1.5 * powerScale, '#e879f9', 'wave', true);
    spawnZone(f, f.x + dir * 150, f.y - 65, br === 'a' ? 240 : 175, f.stats.atk * 0.7 * powerScale, '#e879f9', 'rift', 95, 24, 5.2, false);
  } else if (f.char.isBeastHero) {
    // Base-form Beast Ultimates also summon their signature Over-Time Field Storm (Flame Meteors, Thunderbolts, Blizzard, etc.)!
    const sp = getBeastStormProfile(f.char.id);
    spawnFieldStorm(f, sp.kind, col, sp.dur, sp.interval, f.stats.atk * 0.85 * powerScale, sp.r, sp.fx, sp.label);
  }
  return true;
}

function startBasicAttack(f, moveKey) {
  if (f._act && f._act.t >= f._act.dur * 0.7) f._act = null;
  f.state = STATES.ATTACK; f.stateFrame = 0; f.moveKey = moveKey;
  f.hitTargets.clear(); f.activeSkillMeta = null; f.trail.length = 0; f.parryActiveTimer = 0;
  if (f.slot === 0 && moveKey !== 'air') {
    const moveL = keys.KeyA || keys.ArrowLeft || joy.nx < -0.22, moveR = keys.KeyD || keys.ArrowRight || joy.nx > 0.22;
    if (!moveL && !moveR) { const near = getNearestEnemy(f.x); if (near && Math.abs(near.x - f.x) < 300) f.facing = near.x >= f.x ? 1 : -1; }
  }
  if (moveKey === 'air') f.vx = f.facing * Math.max(Math.abs(f.vx), 6.2);
  else f.vx = f.facing * 3.0;

  const basicLv5 = (f.stats.tree?.basic || 1) >= 5;
  if (moveKey === 'light3' && (f.transformed || basicLv5)) {
    const col = f.transformed ? f.char.tfAccent : f.char.accent;
    if (['kuro','kurogane','umbra'].includes(f.char.id) || basicLv5) spawnProjectile(f, f.x + f.facing * 42, f.y - 66, f.facing * 14, 0, 18, f.stats.atk * 0.95, col, 'wave', true);
    else if (f.char.id === 'sora') spawnProjectile(f, f.x + f.facing * 42, f.y - 60, f.facing * 15, 0, 13, f.stats.atk * 0.95, '#bae6fd', 'ice', false);
    else if (f.char.id === 'raijin') { const n = f.slot === 0 ? getNearestEnemy(f.x) : Game.p1; if (n) spawnProjectile(f, n.x, -60, 0, 20, 20, f.stats.atk * 1.0, '#67e8f9', 'bolt', true); }
  }
  // v9.5 Balanced Beast 3-Hit Combo: light1 & light2 are wide-reach melee/claw/wing strikes; ONLY light3 combo finisher fires 1 elemental burst!
  if (f.char.isBeastHero && f.transformed && moveKey === 'light3' && (f.beastShotCd || 0) <= 0) {
    f.beastShotCd = 26;
    const dir = f.facing || 1;
    const col = f.tfStage === 2 ? (f.char.hybridAccent || f.char.tfAccent) : f.char.tfAccent;
    const sx = f.x + dir * 52, sy = f.y - 68;
    if (f.char.id === 'ignis') {
      spawnProjectile(f, sx, sy, dir * 18, 0, 17, f.stats.atk * 0.95, '#f97316', 'fire', true);
      spawnHitSparks(sx, sy, '#fb923c', 8);
    } else if (f.char.id === 'valkor') {
      spawnProjectile(f, sx, sy, dir * 21, 0, 14, f.stats.atk * 0.90, '#67e8f9', 'bolt', true);
      spawnHitSparks(sx, sy, '#22d3ee', 8);
    } else if (f.char.id === 'aurelion') {
      spawnProjectile(f, sx, sy, dir * 22, 0, 16, f.stats.atk * 1.00, '#fde047', 'wave', true);
      spawnHitSparks(sx, sy, '#fef08a', 8);
    } else {
      const pKind = f.char.id === 'fenrir' ? 'ice' : (f.char.id === 'arachna' ? 'kunai' : 'wave');
      spawnProjectile(f, sx, sy, dir * 16.5, 0, 15, f.stats.atk * 0.85, col, pKind, true);
      spawnRing(sx, sy, 48, col, 10);
    }
  }
  // v9.5 Weapon-Logical Basic Swing VFX & SFX (punch shockwaves for Jin/Goro/Kodiak, energy pulses for mages, claw rakes for claws!)
  const wKind = getWeaponVfxKind(f);
  const wCol = f.transformed ? f.char.tfAccent : f.char.accent;
  const wx = f.x + (f.facing || 1) * (moveKey === 'light3' ? 58 : 42), wy = f.y - 68;
  if (wKind === 'blunt') {
    spawnRing(wx, wy, moveKey === 'light3' ? 64 : 44, wCol, 10);
    spawnHitSparks(wx, wy, wCol, moveKey === 'light3' ? 9 : 5);
    if (isPlayerInvolved(f)) SE.SFX.hit(moveKey === 'light3', false, 1);
  } else if (wKind === 'magic') {
    spawnRing(wx, wy, moveKey === 'light3' ? 60 : 42, wCol, 12);
    for (let k = 0; k < (moveKey === 'light3' ? 6 : 4); k++) {
      const ang = (k / 6) * Math.PI * 2;
      spawnParticle(wx + Math.cos(ang) * 10, wy + Math.sin(ang) * 10, Math.cos(ang) * 3.2 + (f.facing || 1) * 2.4, Math.sin(ang) * 2.2, 14, 4.2, wCol, 0);
    }
    if (isPlayerInvolved(f)) SE.SFX.skill(moveKey === 'light3' ? 1.05 : 0.85);
  } else {
    if (isPlayerInvolved(f)) SE.SFX.slash(moveKey === 'light3');
  }
}

function smashCratesInBox(box, attacker) {
  if (window.SE && SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.damageStructuresInBox(box, attacker);
  if (!attacker || attacker.slot !== 0 || !Game.crateChunks.length) return;
  const c0 = Math.max(0, Math.floor((box.x - 40) / CHUNK_SIZE));
  const c1 = Math.min(Game.crateChunks.length - 1, Math.floor((box.x + box.w + 40) / CHUNK_SIZE));
  for (let c = c0; c <= c1; c++) {
    const arr = Game.crateChunks[c];
    for (let i = 0; i < arr.length; i++) {
      const cr = arr[i]; if (!cr.alive) continue;
      if (rectOverlap(box, { x: cr.x, y: cr.y - cr.h, w: cr.w, h: cr.h })) {
        cr.hp--;
        spawnHitSparks(cr.x + cr.w * 0.5, cr.y - cr.h * 0.5, '#d97706', 8);
        if (cr.hp <= 0) {
          cr.alive = false; SE.SFX.clang(0.8);
          if (Game.mode === 'SURVIVAL') spawnRandomStatDrop(cr.x + 18, cr.y);
          else { const r = Math.random(); spawnPickup(cr.x + 18, cr.y, r < 0.42 ? 'hp' : (r < 0.78 ? 'energy' : 'vial')); }
          if (SE.MatchShop) SE.MatchShop.earnGold(20, 'CRATE'); spawnText(cr.x + 18, cr.y - 45, '+20 G LOOT!', '#fde047', 14);
        }
      }
    }
  }
}

function triggerPerfectParry(def, att, fromCounterSkill = false) {
  def.parryWindow = 0; def.parryActiveTimer = 0; def.parryLockCd = 0; def.counterTimer = 0;
  def.state = STATES.IDLE; def.invulnFrames = 26; def.cds.dash = 0;
  def.addMeter(25);
  const amp = 1 + (def.stats.fx?.healAmp || 0);
  const heal = Math.round(def.maxHp * (fromCounterSkill ? 0.11 : (def.stats.parryHeal || 0.06)) * amp);
  def.hp = Math.min(def.maxHp, def.hp + heal);

  if (def.slot === 0 && def.stats.fx?.parryFreeze) { Game.stasisTimer = Math.max(Game.stasisTimer, 110); spawnText(def.x, def.y - 172, 'CHRONO PARRY!', '#c084fc', 18); }
  if (def.slot === 0 && def.stats.fx?.parryImmune) { def.parryImmuneTimer = 120; spawnText(def.x, def.y - 194, 'WIND IMMUNE 2s!', '#a3e635', 16); }

  if (isPlayerInvolved(def, att)) {
    SE.SFX.parry();
    Game.hitstop = Game.mode === 'SAVAGE' ? 3 : 8;
    Game.trauma = Math.max(Game.trauma, Game.mode === 'SAVAGE' ? 0.25 : 0.40);
  }
  spawnHitSparks((def.x + (att ? att.x : def.x)) * 0.5, def.y - 74, '#fde047', 20);
  spawnText(def.x, def.y - 148, 'PERFECT PARRY!', '#fde047', 22);
  spawnText(def.x, def.y - 118, `+${heal} HP`, '#34d399', 15);

  if (att && att.state !== STATES.KO) {
    def.facing = att.x >= def.x ? 1 : -1;
    att.state = STATES.HITSTUN; att.stateFrame = 0;
    att.stunFrames = 58; att.parryStun = 58;
    att.vx = (att.x >= def.x ? 1 : -1) * 11; att.buffer.length = 0;
    const riposteDmg = Math.max(1, Math.round(def.stats.atk * (def.stats.parryMult || 0.95) * (1 - att.stats.dr)));
    att.hp = Math.max(0, att.hp - riposteDmg); att.flashFrames = 8;
    spawnText(att.x, att.y - 128, `STUN -${riposteDmg}`, '#fde047', 19);
    if (att.hp <= 0) handleKO(def, att);
  }
}

function triggerChainLightning(att, originFoe, dmg) {
  const src = att.slot === 0 ? getAliveEnemies() : [Game.p1];
  let count = 0;
  for (let i = 0; i < src.length && count < 2; i++) {
    const t = src[i];
    if (t === originFoe || t.state === STATES.KO || Math.abs(t.x - originFoe.x) >= 300) continue;
    if (count === 0) SE.SFX.lightning();
    count++;
    spawnArc(originFoe.x, originFoe.y - 68, t.x, t.y - 68, '#38bdf8');
    const zDmg = Math.max(1, Math.round(dmg * 0.55 * (1 - t.stats.dr)));
    t.hp = Math.max(0, t.hp - zDmg); t.flashFrames = 5;
    spawnText(t.x, t.y - 120, `⚡-${zDmg}`, '#67e8f9', 16);
    if (t.hp <= 0) handleKO(att, t);
  }
}

function applyDamage(att, def, rawBase, guardBreak, isLow, labelOverride = null, extraMeta = null) {
  if (def.state === STATES.KO || def.invulnFrames > 0) return;
  if (def.parryImmuneTimer > 0) { spawnText(def.x, def.y - 130, 'IMMUNE!', '#a3e635', 15); return; }
  att.lastCombatTick = Game.tick; def.lastCombatTick = Game.tick;

  if (def.parryWindow > 0 && (def.state === STATES.BLOCK || def.parryActiveTimer > 0)) { triggerPerfectParry(def, att, false); return; }
  const autoParry = def.char.id === 'kurogane' ? (def.stats.tree?.branch === 'b' ? 0.32 : 0.22) : 0;
  if (autoParry > 0 && !guardBreak && def.state !== STATES.HITSTUN && Math.random() < autoParry) { triggerPerfectParry(def, att, false); return; }

  const isBlocking = def.state === STATES.BLOCK && !isLow && !guardBreak && (att.x - def.x) * def.facing >= -14;
  let guaranteedCrit = Boolean(extraMeta?.trueCrit);
  if (att.stealthTimer > 0 && !isBlocking) { guaranteedCrit = true; att.stealthTimer = 0; }
  let critProb = att.stats.critChance + (att.transformed && att.char.id === 'kuro' ? 0.25 : 0);
  if (att.char.id === 'kage' && att.stats.tree?.branch === 'b' && def.poisonTimer > 0) critProb += 0.18;
  const isCrit = !isBlocking && (guaranteedCrit || Math.random() < critProb);
  const isCounter = !isBlocking && def.state === STATES.ATTACK;

  let dmg = rawBase * (0.94 + Math.random() * 0.12);
  const bFx = Game.mapObj?.fx || {};
  if (bFx.atkMult) dmg *= bFx.atkMult;
  if (extraMeta?.isSkill && bFx.skillDmgMult && att.slot === 0) dmg *= bFx.skillDmgMult;
  if (extraMeta?.isSkill && att.slot === 0 && Game.mode === 'SURVIVAL' && Game.survBuffs.skill > 0) dmg *= (1 + Game.survBuffs.skill * 0.10);
  if (Game.mode === 'SURVIVAL' && att.slot === 0 && def.isAI && def.hp <= def.maxHp * 0.18) dmg *= 1.35;
  if (att.weakenTimer > 0) dmg *= 0.80;
  if (att.transformed) {
    let tfMult = (att.tfStage === 2 && att.char.hybridAtk) ? att.char.hybridAtk : att.stats.awakenMult;
    // Stabilize Trials transformation damage so neither player nor boss one-shots
    if (Game.mode === 'CAMPAIGN') tfMult = Math.min(tfMult, 1.24);
    dmg *= tfMult;
  }
  if (att.rageBuffTimer > 0) dmg *= 1.30;
  if (!att.grounded && att.stats.fx?.airDmg) dmg *= (1 + att.stats.fx.airDmg);
  if (att.char.id === 'jin') {
    const cap = att.stats.tree?.branch === 'a' ? 0.80 : 0.50;
    dmg *= (1 + Math.min(cap, att.comboHits * 0.05 * (att.stats.passiveScale || 1)));
  }
  if (isCounter && att.char.id === 'kuro') dmg *= (1 + 0.18 * (att.stats.passiveScale || 1));
  if (isCrit) {
    dmg *= (guaranteedCrit ? 2.2 : att.stats.critMult);
    if (att.char.id === 'kuro' && att.stats.tree?.branch === 'a') { att.cds.s1 = Math.max(0, att.cds.s1 - 60); att.cds.s2 = Math.max(0, att.cds.s2 - 60); }
  }

  let trueBonus = 0;
  if (att.spellBladeReady && !extraMeta?.isSkill) { att.spellBladeReady = false; trueBonus = att.stats.atk * 0.75; spawnText(def.x, def.y - 156, 'TRUE ECLIPSE!', '#e879f9', 16); }
  if (att.stats.fx?.hpShred) dmg += Math.min(att.stats.atk * 2.4, def.maxHp * att.stats.fx.hpShred);
  if (att.stats.fx?.execute && def.hp < def.maxHp * 0.40) dmg *= (1 + att.stats.fx.execute);

  let effDef = def.stats.def;
  let pen = (att.stats.fx?.armorPen || 0) + (extraMeta?.armorPenBonus || 0);
  if (att.transformed && att.char.id === 'jin') pen += 0.35;
  if (att.char.id === 'umbra') pen += 0.15;
  if (att.char.id === 'sora' && att.stats.tree?.branch === 'b') pen += 0.30;
  effDef *= Math.max(0.15, 1 - pen);

  let dr = effDef / (effDef + 120);
  if (def.char.id === 'goro') dr = Math.min(0.85, dr + 0.10 * (def.stats.passiveScale || 1));
  if (def.transformed) dr = Math.min(0.85, dr + def.char.tfDr);
  if (def.armorBuffTimer > 0) dr = Math.min(0.88, dr + 0.35);
  if (def.queenBuff > 0) dr = Math.min(0.88, dr + 0.35);
  dmg = dmg * (1 - dr) + trueBonus;

  if (isBlocking) {
    dmg = def.stats.fx?.zeroChip ? 0 : Math.max(1, Math.round(dmg * 0.15));
    if (dmg > 0) def.hp = Math.max(1, def.hp - dmg);
    if (isPlayerInvolved(att, def)) SE.SFX.clang(1.0);
    def.addMeter(7); att.addMeter(4);
    spawnHitSparks((att.x + def.x) / 2, def.y - 72, '#e2e8f0', 6);
    spawnText(def.x, def.y - 118, dmg === 0 ? 'GUARDED!' : `BLK -${dmg}`, '#cbd5e1', 14);
    if (def.char.id === 'raijin') { att.hp = Math.max(1, att.hp - Math.round(def.stats.atk * 0.5)); spawnArc(def.x, def.y - 70, att.x, att.y - 70, '#22d3ee'); }
    def.vx = (def.x >= att.x ? 1 : -1) * 5.2;
    return;
  }

  if (extraMeta?.burstPoison && def.poisonTimer > 0) { dmg += def.poisonDmg * 6; def.poisonTimer = 0; spawnText(def.x, def.y - 150, 'VENOM BURST!', '#84ff00', 18); }

  // Final Trials cap on single transformed/field hits (~26% Max HP cap in Trials)
  if (Game.mode === 'CAMPAIGN' && att.transformed && extraMeta?.isSkill) {
    dmg = Math.min(dmg, Math.round(def.maxHp * 0.26));
  }
  // v9.8 Savage Mode Anti-One-Shot Stabilizer: cap any single hit at 22% Max HP & soften burst
  if (Game.mode === 'SAVAGE') {
    dmg = Math.min(dmg * 0.78, Math.round(def.maxHp * 0.22));
  }
  dmg = Math.max(1, Math.round(dmg));
  if (def.shieldHp > 0) {
    const abs = Math.min(def.shieldHp, dmg); def.shieldHp -= abs; dmg -= abs;
    if (dmg === 0) { spawnHitSparks(def.x, def.y - 70, '#38bdf8', 8); spawnText(def.x, def.y - 120, 'SHIELDED', '#67e8f9', 15); return; }
  }

  def.hp = Math.max(0, def.hp - dmg);
  att.comboHits++; att.maxCombo = Math.max(att.maxCombo, att.comboHits);
  att.comboTimer = (att.char.id === 'jin' && att.stats.tree?.branch === 'a') ? 190 : 105;
  att.hitCount++;
  att.addMeter(isCrit ? 12 : 8); def.addMeter(9);

  if (att.char.id === 'kuro' && att.hitCount % 4 === 0) { att.cds.s1 = Math.max(0, att.cds.s1 - 36); att.cds.s2 = Math.max(0, att.cds.s2 - 36); }
  if (att.stats.fx?.windWave && att.hitCount % 4 === 0) spawnProjectile(att, att.x + att.facing * 42, att.y - 68, att.facing * 15, 0, 15, att.stats.atk * 0.75, '#67e8f9', 'wave', true);

  const healAmp = 1 + (att.stats.fx?.healAmp || 0);
  let totalLs = (att.stats.lifesteal || 0) + (att.transformed ? att.char.tfLs : 0) + (att.lsBuffTimer > 0 ? 0.15 : 0) +
                  (att.queenBuff > 0 ? 0.25 : 0) + (extraMeta?.isSkill ? (att.stats.fx?.skillVamp || 0) : 0) + (extraMeta?.drain || 0) +
                  (att.slot === 0 ? (Game.mapObj?.fx?.lifestealBonus || 0) : 0);
  if (Game.mode === 'SURVIVAL' && att.isAI) totalLs = 0;
  if (totalLs > 0) {
    const drainHp = Math.max(1, Math.round(dmg * totalLs * healAmp));
    const over = (att.hp + drainHp) - att.maxHp;
    att.hp = Math.min(att.maxHp, att.hp + drainHp);
    if (over > 0 && att.char.id === 'carmilla' && att.stats.tree?.branch === 'a') att.shieldHp = Math.min(Math.round(att.maxHp * 0.30), att.shieldHp + over);
    if (drainHp >= 6) spawnParticle(att.x + (Math.random() - 0.5) * 26, att.y - 68, 0, -2.2, 18, 3.4, '#fb7185', -0.05);
  }

  if ((att.stats.fx?.chainLight && att.hitCount % 3 === 0) || extraMeta?.chain) triggerChainLightning(att, def, dmg);
  if (att.stats.fx?.bleedHit || (att.char.id === 'akane' && att.transformed)) {
    const bMult = (att.char.id === 'akane' && att.stats.tree?.branch === 'a') ? 2.0 : 1.0;
    def.bleedTimer = 165; def.bleedDmg = Math.max(3, Math.round(att.stats.atk * 0.10 * bMult));
  }
  if (att.char.id === 'kage' || att.stats.fx?.poisonHit) {
    def.poisonTimer = 185; def.poisonDmg = Math.max(3, Math.round(att.stats.atk * (att.transformed ? 0.15 : 0.08)));
    if (att.char.id === 'kage' && att.transformed && isCrit) { const b = Math.round(att.stats.atk * 0.9); def.hp = Math.max(0, def.hp - b); spawnText(def.x, def.y - 148, `TOXIN +${b}`, '#84ff00', 16); }
  }
  if (att.char.id === 'sora') def.chillTimer = att.transformed ? 160 : 95;
  if (att.char.id === 'jin' && att.stats.tree?.branch === 'b') { const fd = Math.round(att.stats.atk * 0.25); def.hp = Math.max(0, def.hp - fd); }

  const vexEvery = (att.char.id === 'vex' && att.stats.tree?.branch === 'a') ? 3 : 4;
  if (att.char.id === 'vex' && att.hitCount % vexEvery === 0) {
    const bomb = Math.round(att.stats.atk * 1.2 * (att.stats.passiveScale || 1));
    def.hp = Math.max(0, def.hp - bomb);
    if (att.stats.tree?.branch === 'b') att.hp = Math.min(att.maxHp, att.hp + Math.round(bomb * 0.4));
    spawnHitSparks(def.x, def.y - 72, '#d946ef', 12); spawnText(def.x, def.y - 148, `MARK -${bomb}`, '#e879f9', 17);
  }

  const refl = (def.stats.fx?.reflect || 0) + (def.transformed && def.char.id === 'carmilla' ? 0.20 : 0);
  if (refl > 0 && att.state !== STATES.KO) { att.hp = Math.max(1, att.hp - Math.max(1, Math.round(dmg * refl))); }
  if (def.stats.fx?.chillAttacker) att.chillTimer = Math.max(att.chillTimer, 90);
  if (def.stats.fx?.weakenAttacker) att.weakenTimer = 180;
  if (def.stats.fx?.queenWings && def.queenCd <= 0 && def.hp > 0 && def.hp <= def.maxHp * 0.40) {
    def.queenBuff = 300; def.queenCd = 900; spawnText(def.x, def.y - 155, 'CRIMSON WINGS!', '#e11d48', 17);
  }
  if (def.stats.fx?.roseShield && def.roseCd <= 0 && def.hp > 0 && def.hp <= def.maxHp * 0.35) {
    def.shieldHp = Math.round(def.maxHp * 0.35 * (1 + (def.stats.fx?.healAmp || 0))); def.roseCd = 1080;
    spawnText(def.x, def.y - 155, 'ROSE GOLD SHIELD!', '#fda4af', 17);
  }

  const hasArmor = def.armorBuffTimer > 0 || (def.state === STATES.ATTACK && def.moveKey && def.moves[def.moveKey].unbreak) ||
                   (def.char.id === 'goro' && def.stats.tree?.branch === 'a' && def.moveKey === 'light3') ||
                   (def.transformed && def.char.id === 'goro' && def.state === STATES.ATTACK);
  // v9.5: Basic attacks NEVER cause stun/hitstun! Only Skills, Low/Launchers, or Explicit Stun Effects can stun.
  const canStun = Boolean(extraMeta?.isSkill || isLow || extraMeta?.forceStun || (extraMeta?.extraStun > 0) || extraMeta?.launch);
  if (!hasArmor && def.hp > 0) {
    if (canStun) {
      def.state = STATES.HITSTUN; def.stateFrame = 0; def.parryActiveTimer = 0;
      def.stunFrames = (extraMeta?.extraStun || (isLow ? 22 : (guardBreak ? 22 : 14)));
      def.vx = (def.x >= att.x ? 1 : -1) * (guardBreak ? 9.5 : 6.2);
      if (extraMeta?.launch) { def.vy = extraMeta.launch; def.grounded = false; }
      else if (isLow) { def.vy = -5.5; def.grounded = false; }
      def.buffer.length = 0;
    } else {
      // Crisp non-stunning knockback push on basic hits
      def.vx += (def.x >= att.x ? 1 : -1) * 3.0;
    }
  } else if (hasArmor) spawnText(def.x, def.y - 142, 'ARMORED', '#fb923c', 13);

  def.flashFrames = 6;
  spawnHitSparks((att.x + def.x) / 2, def.y - 72, isCrit ? '#fde047' : (att.transformed ? att.char.tfAccent : '#fb7185'), isCrit ? 12 : 7);
  spawnText(def.x, def.y - 120, labelOverride || (isCrit ? `CRIT ${dmg}!` : `-${dmg}`), isCrit ? '#fde047' : '#ffffff', isCrit ? 22 : 17);
  if (isPlayerInvolved(att, def)) {
    if (Game.mode === 'SAVAGE') {
      if (isCrit) Game.hitstop = Math.max(Game.hitstop, 2);
      Game.trauma = Math.max(Game.trauma, isCrit ? 0.22 : (guardBreak ? 0.16 : 0.08));
    } else {
      Game.hitstop = Math.min(7, isCrit ? 5 : (guardBreak ? 4 : 2));
      Game.trauma = Math.max(Game.trauma, isCrit ? 0.42 : (guardBreak ? 0.32 : 0.18));
    }
    SE.SFX.hit(guardBreak || isCrit, isCrit, att.comboHits);
  }

  if (def.isAI && def.role === 'boss' && def.hp > 0 && def.bossPhase === 1 && def.hp <= def.maxHp * 0.55) {
    def.bossPhase = 2; def.meter = 100; triggerTransformationField(def);
  }
  if (Game.mode === 'PRACTICE') {
    if (def.slot === 0 && def.hp < def.maxHp * 0.15) { def.hp = def.maxHp; spawnText(def.x, def.y - 145, 'SPARRING HEAL', '#34d399', 16); }
    if (def.slot === 1 && def.hp <= 0) { def.hp = def.maxHp; Game.p1.addMeter(50); spawnText(def.x, def.y - 145, 'K.O. RESET!', '#fde047', 19); return; }
  }
  if (def.hp <= 0 && def.reviveAvailable) {
    def.reviveAvailable = false; def.hp = Math.round(def.maxHp * 0.40);
    def.shieldHp = Math.round(def.maxHp * 0.25); def.invulnFrames = 60; def.state = STATES.IDLE;
    if (def.stats.fx?.reviveEnergy) def.meter = 100;
    SE.SFX.transform(); spawnHitSparks(def.x, def.y - 68, '#f59e0b', 24);
    SE.showBanner('IMMORTAL REVIVE!', 50);
    const foes = def.slot === 0 ? getAliveEnemies().slice() : [Game.p1];
    for (let i = 0; i < foes.length; i++) {
      const o = foes[i];
      if (Math.abs(o.x - def.x) < 250) { o.vx = (o.x >= def.x ? 1 : -1) * 16; applyDamage(def, o, def.stats.atk * 1.4, true, false, 'FIRE NOVA!'); }
    }
    return;
  }
  if (def.hp <= 0) handleKO(att, def);
}

function handleKO(att, def) {
  if (def.state === STATES.KO) return;
  def.state = STATES.KO; def.stateFrame = 0; def.koTimer = 0; def.hasToken = false; def.barrageQueue.length = 0;
  def.vx = (def.x >= (att ? att.x : (Game.savageCollapse?.center || Game.p1?.x || 0)) ? 1 : -1) * 9; def.vy = -7; def.grounded = false;

  if (att && att.slot === 0 && att.stats.fx?.killNova && def.slot === 1) {
    const h = Math.round(att.maxHp * 0.15 * (1 + (att.stats.fx?.healAmp || 0)));
    att.hp = Math.min(att.maxHp, att.hp + h); att.addMeter(25);
    spawnHitSparks(def.x, def.y - 60, '#e879f9', 18); spawnText(def.x, def.y - 145, 'SOUL NOVA!', '#e879f9', 18);
    const foes = getAliveEnemies().slice();
    for (let i = 0; i < foes.length; i++) { if (Math.abs(foes[i].x - def.x) < 220) applyDamage(att, foes[i], att.stats.atk * 1.35, true, false); }
  }
  if (Game.mode === 'CAMPAIGN') { Game.hitstop = 10; Game.slowMo = 30; Game.trauma = 0.72; SE.SFX.gong(); endCampaignRound(def.slot === 1 ? 0 : 1); return; }
  if (Game.mode === 'MULTIPLAYER') { Game.hitstop = 10; Game.slowMo = 26; Game.trauma = 0.7; SE.SFX.gong(); setTimeout(() => finishMultiplayerMatch(def.slot !== 0), 900); return; }
  if (att && att.slot === 0 && def.slot !== 0 && SE.MatchShop) {
    const mg = SE.MatchShop.onEnemyKO(def, att);
    if (mg > 0) spawnText(def.x, def.y - 118, `+${mg} G${SE.MatchShop.state.killStreak >= 2 ? ' BOUNTY!' : ''}`, '#fde047', 15);
  }
  if (Game.mode === 'SAVAGE') {
    if (att && att.slot === 0) Game.kills++;
    spawnHitSparks(def.x, def.y - 60, '#fde047', 14);
    // Drop loot/heal on any KO in Savage Mode so survivors can grab it!
    if (Math.random() < 0.75) spawnRandomStatDrop(def.x, def.y);
    else spawnPickup(def.x, def.y, 'hp');
    if (def.slot === 0) {
      Game.hitstop = 10; Game.slowMo = 30; Game.trauma = 0.75; SE.SFX.gong();
      setTimeout(() => finishSavageMode(false), 900);
      return;
    }
    const aliveBots = getAliveEnemies();
    if (aliveBots.length === 0) {
      Game.hitstop = 10; Game.slowMo = 30; Game.trauma = 0.75; SE.SFX.gong();
      setTimeout(() => finishSavageMode(true), 900);
    }
    return;
  }
  if (def.slot === 0) { Game.hitstop = 10; Game.slowMo = 30; Game.trauma = 0.75; SE.SFX.gong(); setTimeout(() => finishGangMode(false), 900); return; }

  Game.kills++; Game.hitstop = 4; Game.trauma = Math.max(Game.trauma, 0.28); spawnHitSparks(def.x, def.y - 60, '#fde047', 12);
  if (Game.mode === 'SURVIVAL') {
    if (Game.mapObj?.fx?.killHealPct && Game.p1) {
      const kh = Math.round(Game.p1.maxHp * Game.mapObj.fx.killHealPct);
      Game.p1.hp = Math.min(Game.p1.maxHp, Game.p1.hp + kh);
      spawnText(Game.p1.x, Game.p1.y - 135, `SOUL +${kh}`, '#c084fc', 14);
    }
    const dropRate = Math.min(0.92, 0.65 + (Game.mapObj?.fx?.dropBonus || 0));
    if (def.role === 'boss') {
      spawnRandomStatDrop(def.x - 24, def.y);
      spawnRandomStatDrop(def.x + 24, def.y);
    } else if (Math.random() < dropRate) {
      const r = Math.random();
      if (r < 0.68) spawnRandomStatDrop(def.x, def.y);
      else spawnPickup(def.x, def.y, r < 0.84 ? 'hp' : (r < 0.94 ? 'energy' : 'vial'));
    }
  } else if (Game.mode === 'RAID') {
    if (def === Game.targetBoss) {
      for (let i = 0; i < Game.enemies.length; i++) { const e = Game.enemies[i]; if (e.state !== STATES.KO) { e.hp = 0; e.state = STATES.KO; e.vy = -6; } }
      Game.hitstop = 10; Game.slowMo = 30; SE.SFX.gong(); setTimeout(() => finishGangMode(true), 950);
    } else if (Math.random() < 0.60) spawnPickup(def.x, def.y, 'hp');
  }
}

function endCampaignRound(winnerSlot) {
  if (Game.phase !== 'FIGHT') return;
  Game.phase = 'ROUND_END'; Game.phaseTimer = 82;
  (winnerSlot === 0 ? Game.p1 : Game.enemies[0]).roundsWon++;
  SE.showBanner(winnerSlot === 0 ? 'K.O. — VICTORY' : 'DEFEATED', 68); SE.UI.updateFightHUD(true);
  if (window.AudioEngine) window.AudioEngine.stinger(winnerSlot === 0 ? 'victory' : 'defeat');
}

// v9.7 Post-Battle Reward Show & Claim Controller (credits rewards cleanly once; auto-claims if navigating away)
Game.pendingReward = null;
SE.setupRewardClaimPopup = function(opts) {
  const modeBadge = document.getElementById('resModeBadge');
  const tray = document.getElementById('resRewardTray');
  const claimRow = document.getElementById('resClaimRow');
  const claimBtn = document.getElementById('resClaimBtn');
  if (modeBadge) modeBadge.textContent = opts.badge || 'BATTLE REWARDS';

  const gold = Math.max(0, Math.round(opts.gold || 0));
  const orbs = Math.max(0, Math.round(opts.orbs || 0));
  const sp = Math.max(0, Math.round(opts.sp || 0));
  const potionKind = opts.potionKind || null;
  const alreadyCredited = !!opts.alreadyCredited;
  const hasAny = gold > 0 || orbs > 0 || sp > 0 || !!potionKind || !!opts.extraCard;

  Game.pendingReward = hasAny ? { gold, orbs, sp, potionKind, alreadyCredited, claimed: false } : null;

  if (tray) {
    if (hasAny) {
      const cards = [];
      if (gold > 0) cards.push(`<div class="res-rew-card"><div class="res-rew-ico">🪙</div><div class="res-rew-val" style="color:#fcd34d">+${gold.toLocaleString()} G</div><div class="res-rew-lbl">${opts.goldLabel || 'Gold'}</div></div>`);
      if (orbs > 0) cards.push(`<div class="res-rew-card"><div class="res-rew-ico">🔮</div><div class="res-rew-val" style="color:#e879f9">+${orbs}</div><div class="res-rew-lbl">Shadow Orbs</div></div>`);
      if (sp > 0) cards.push(`<div class="res-rew-card"><div class="res-rew-ico">✨</div><div class="res-rew-val" style="color:#86efac">+${sp} SP</div><div class="res-rew-lbl">Skill Points</div></div>`);
      if (potionKind) cards.push(`<div class="res-rew-card"><div class="res-rew-ico">${potionKind === 'chrono' ? '📜' : '🧪'}</div><div class="res-rew-val" style="color:#67e8f9">+1</div><div class="res-rew-lbl">${potionKind === 'chrono' ? 'Chrono Scroll' : 'Blood Vial'}</div></div>`);
      if (opts.extraCard) cards.push(`<div class="res-rew-card"><div class="res-rew-ico">${opts.extraCard.icon || '🏆'}</div><div class="res-rew-val" style="color:${opts.extraCard.color || '#fde047'}">${opts.extraCard.val}</div><div class="res-rew-lbl">${opts.extraCard.label}</div></div>`);
      tray.innerHTML = cards.join('');
      tray.style.display = 'grid';
    } else {
      tray.innerHTML = '';
      tray.style.display = 'none';
    }
  }
  if (claimRow && claimBtn) {
    if (hasAny) {
      claimRow.style.display = 'flex';
      claimBtn.disabled = false;
      claimBtn.classList.remove('claimed');
      claimBtn.textContent = '🎁 CLAIM REWARDS';
      claimRow.style.display = 'none';
      SE.autoClaim();
    } else {
      claimRow.style.display = 'none';
    }
  }
};

SE.autoClaim = function() {
  /* wait one turn: survival edits the reward right after opening the popup */
  setTimeout(() => {
    if (!Game.pendingReward || Game.pendingReward.claimed) return;
    SE.claimPendingRewards(true);
    const row = document.getElementById('resClaimRow'); if (row) row.style.display = 'none';
    const card = document.getElementById('xPassive'); if (card) card.classList.remove('on');
    const b = document.getElementById('resModeBadge'); if (b && !/ADDED/.test(b.textContent)) b.textContent += ' • ✓ ADDED';
  }, 0);
};

SE.claimPendingRewards = function(silent) {
  const pr = Game.pendingReward;
  if (!pr || pr.claimed) return false;
  pr.claimed = true;
  if (!pr.alreadyCredited) {
    if (pr.gold > 0) SE.save.gold += pr.gold;
    if (pr.orbs > 0) SE.save.orbs += pr.orbs;
    if (pr.sp > 0) SE.save.sp += pr.sp;
    if (pr.potionKind && SE.save.potions && SE.save.potions[pr.potionKind] < 99) {
      SE.save.potions[pr.potionKind]++;
    }
    SE.SaveManager.save(SE.save);
  }
  const claimBtn = document.getElementById('resClaimBtn');
  if (claimBtn) {
    claimBtn.disabled = true;
    claimBtn.classList.add('claimed');
    claimBtn.textContent = '✅ REWARDS CLAIMED!';
  }
  const tray = document.getElementById('resRewardTray');
  if (tray) tray.querySelectorAll('.res-rew-card').forEach(c => c.classList.add('claimed'));
  if (!silent) {
    if (SE.SFX && SE.SFX.heal) SE.SFX.heal();
    if (SE.UI && SE.UI.toast) SE.UI.toast('🎁 Battle rewards claimed!');
  }
  if (SE.UI && SE.UI.refreshMenus) SE.UI.refreshMenus();
  return true;
};

function finishCampaignMatch(playerWon) {
  Game.paused = true;
  if (SE.BotLearningAI) SE.BotLearningAI.recordMatchResult(playerWon, Game.levelCfg ? Game.levelCfg.lv : 1);
  if (SE.Scoreboard) SE.Scoreboard.record({ mode: 'CAMPAIGN', hero: Game.p1?.char?.id, score: (Game.levelCfg?.lv || 1) * (playerWon ? 150 : 35) + (Game.p1?.maxCombo || 0) * 12, kos: playerWon ? 1 : 0, stage: 'Trial ' + (Game.levelCfg?.lv || 1), won: playerWon });
  const cfg = Game.levelCfg, unl = document.getElementById('resUnlock'); unl.style.display = 'none';
  const nextBtn = document.getElementById('resNext');
  if (playerWon) {
    const comboMult = 1 + Math.min(0.25, Game.p1.maxCombo * 0.025);
    let gGain = Math.round(cfg.gold * comboMult), oGain = cfg.orbs, spGain = cfg.lv > SE.save.maxCleared ? 1 : 0;
    const prev = SE.save.maxCleared;
    SE.save.maxCleared = Math.max(SE.save.maxCleared, cfg.lv);
    let extraBanner = '';
    if (cfg.lv === 100 && !SE.save.championClaimed) { SE.save.championClaimed = true; gGain += 700; oGain += 500; spGain += 5; extraBanner = 'ETERNAL CHAMPION! All 100 Trials Conquered (+700 G, +500 Orbs, +5 SP)!'; }
    const newly = SE.ROSTER.filter(c => c.unlock > prev && c.unlock <= SE.save.maxCleared);
    if (newly.length || extraBanner) { unl.style.display = 'block'; unl.textContent = extraBanner || `NEW WARRIOR UNLOCKED: ${newly.map(c => `${c.name} (${c.title})`).join(', ')}!`; }
    SE.SaveManager.save(SE.save);
    document.getElementById('resTitle').textContent = cfg.lv === 100 ? '100th Trial Conquered!' : `Trial ${cfg.lv} Cleared!`;
    document.getElementById('resBody').innerHTML = `<div><b>Defeated:</b> ${cfg.enemyName}</div><div><b>Max Combo:</b> ${Game.p1.maxCombo} (+${Math.round((comboMult-1)*100)}% Gold Bonus)</div>`;
    SE.setupRewardClaimPopup({ badge: `TRIAL ${cfg.lv} VICTORY`, gold: gGain, orbs: oGain, sp: spGain, potionKind: cfg.isBoss ? 'blood' : null });
    if (nextBtn) {
      nextBtn.style.display = cfg.lv < 100 ? 'inline-block' : 'none';
      nextBtn.textContent = `Next Trial (${Math.min(100, cfg.lv + 1)}) ▶`;
      nextBtn.onclick = () => { SE.claimPendingRewards(true); SE.startLevel(Math.min(100, cfg.lv + 1)); };
    }
  } else {
    const cons = Math.round(cfg.gold * 0.22);
    document.getElementById('resTitle').textContent = `Defeated on Trial ${cfg.lv}`;
    document.getElementById('resBody').innerHTML = `<div><b>${cfg.enemyName}</b> won the duel.</div><div>Claim your battle spoils below and retry!</div>`;
    SE.setupRewardClaimPopup({ badge: `TRIAL ${cfg.lv} SPOILS`, gold: cons, goldLabel: 'Spoils Gold' });
    if (nextBtn) nextBtn.style.display = 'none';
  }
  SE.UI.refreshMenus(); document.getElementById('modalResult').classList.add('open');
}

function finishGangMode(wonRaid) {
  if (Game.paused) return;
  Game.paused = true;
  if (SE.Scoreboard) SE.Scoreboard.record({ mode: Game.mode === 'RAID' ? 'RAID' : 'SURVIVAL', hero: Game.p1?.char?.id, score: (Game.mode === 'RAID' ? ((Game.raidActIdx || 0) + 1) * 350 : Game.wave * 220) + Game.kills * 45, kos: Game.kills, stage: Game.mode === 'RAID' ? ('Boss Raid Lv ' + (((Game.raidActIdx || 0) + 1) * 10)) : ('Wave ' + Game.wave), won: wonRaid });
  if (window.AudioEngine) window.AudioEngine.stinger(wonRaid ? 'victory' : 'defeat');
  document.getElementById('resUnlock').style.display = 'none';
  const nextBtn = document.getElementById('resNext');
  if (Game.mode === 'SURVIVAL') {
    SE.save.bestWave = Math.max(SE.save.bestWave, Game.wave); SE.SaveManager.save(SE.save);
    document.getElementById('resTitle').textContent = `Survival Ended — Wave ${Game.wave}`;
    document.getElementById('resBody').innerHTML = `<div><b>Gang KOs:</b> ${Game.kills} &bull; <b>Best Record:</b> Wave ${SE.save.bestWave}</div>`;
    // Survival wave loot was already streamed per wave; add a Survival Completion Bonus to claim!
    const bonusG = SE.coin(Math.max(50, Game.kills * 15 + Game.wave * 40));
    SE.setupRewardClaimPopup({
      badge: `SURVIVAL • WAVE ${Game.wave}`,
      gold: Game.raidGold + bonusG,
      orbs: Game.raidOrbs,
      sp: Game.raidSp,
      goldLabel: 'Survival Loot',
      alreadyCredited: false
    });
    // Only credit the completion bonus (wave loot was already credited during waves)
    if (Game.pendingReward) {
      Game.pendingReward.gold = bonusG;
      Game.pendingReward.orbs = 0;
      Game.pendingReward.sp = 0;
    }
    if (nextBtn) {
      const nextMapIdx = ((Game.biomeIndex || 0) + 1) % SE.MAPS.length;
      const nextMapName = SE.MAPS[nextMapIdx] ? SE.MAPS[nextMapIdx].name : 'Next Arena';
      nextBtn.style.display = 'inline-block';
      nextBtn.textContent = `Next Survival (${nextMapName}) ▶`;
      nextBtn.onclick = () => {
        SE.claimPendingRewards(true);
        SE.save.gangMapIdx = nextMapIdx;
        SE.startGangSurvival(nextMapIdx);
      };
    }
  } else {
    const cfg = Game.levelCfg || { gold: 5, orbs: 4, enemyName: 'Boss' };
    const gGain = Math.round(cfg.gold * (wonRaid ? 1.9 : 0.25)), oGain = Math.round(cfg.orbs * (wonRaid ? 1.8 : 0.20)), spGain = wonRaid ? 2 : 0;
    if (wonRaid) { SE.save.raidsCleared++; SE.SaveManager.save(SE.save); }
    document.getElementById('resTitle').textContent = wonRaid ? 'Boss Raid Conquered!' : 'Raid Failed';
    document.getElementById('resBody').innerHTML = `<div><b>Target:</b> ${cfg.enemyName} + Guards &bull; <b>KOs:</b> ${Game.kills}</div>`;
    SE.setupRewardClaimPopup({
      badge: wonRaid ? 'BOSS RAID VICTORY' : 'BOSS RAID SPOILS',
      gold: gGain,
      orbs: oGain,
      sp: spGain,
      potionKind: wonRaid ? 'chrono' : null,
      goldLabel: wonRaid ? 'Boss Bounty' : 'Raid Spoils'
    });
    if (nextBtn) {
      const nextAct = ((Game.raidActIdx || 0) + 1) % 10;
      const nextLv = (nextAct + 1) * 10;
      nextBtn.style.display = 'inline-block';
      nextBtn.textContent = `Next Boss Raid (Lv ${nextLv}) ▶`;
      nextBtn.onclick = () => {
        SE.claimPendingRewards(true);
        SE.startBossRaid(nextAct, SE.save.gangMapIdx);
      };
    }
  }
  SE.UI.refreshMenus(); document.getElementById('modalResult').classList.add('open');
}

/* ============================================================================
   7. DEFENSIVE NON-STICKY AI & 60 HZ SIMULATION (ZERO-CD MULTI-AIR JUMP!)
   ============================================================================ */
function updateDefensiveAI(ai, pl, stepTicks) {
  if (ai.state === STATES.KO || ai.state === STATES.HITSTUN || ai.state === STATES.TRANSFORM ||
      ai.state === STATES.DASH || ai.freezeTimer > 0) return;
  const dtStep = Math.max(1, stepTicks || 1);

  // In SAVAGE Mode, bots fight the nearest alive fighter on the same map (other bots OR player!)
  if (Game.mode === 'SAVAGE') {
    const ffaTarget = getNearestTargetFor(ai);
    if (!ffaTarget) {
      // No one else on this map right now — patrol slightly instead of freezing
      ai.state = STATES.WALK;
      ai._patrolDir = ai._patrolDir || (Math.random() < 0.5 ? -1 : 1);
      if (ai.x < 180) ai._patrolDir = 1;
      else if (ai.x > Game.stageW - 180) ai._patrolDir = -1;
      ai.facing = ai._patrolDir;
      ai.vx = ai._patrolDir * 4.2 * ai.getCadenceScale();
      return;
    }
    pl = ffaTarget;
  }
  if (!pl || pl.state === STATES.KO) return;

  const isGang = Game.mode === 'SURVIVAL' || Game.mode === 'RAID';
  const isSavageAI = Game.mode === 'SAVAGE';
  const baseCfg = ai.aiCfg || Game.levelCfg || { reactMs: 240, blockProb: 0.24, dashProb: 0.26, comboProb: 0.50 };
  const learnLv = Game.mode === 'CAMPAIGN' ? (Game.levelCfg ? Game.levelCfg.lv : 1) : (Game.wave || 1) * 8;
  const learned = ((Game.mode === 'CAMPAIGN' || isSavageAI) && SE.BotLearningAI && SE.BotLearningAI.isEnabled())
    ? SE.BotLearningAI.getTacticalProfile(learnLv) : null;
  const cfg = learned ? {
    ...baseCfg,
    reactMs: Math.min(baseCfg.reactMs || 230, learned.reactMs),
    blockProb: Math.min(isSavageAI ? 0.26 : 0.36, Math.max(baseCfg.blockProb || 0.20, learned.parryProb * 0.7 + 0.08)),
    dashProb: Math.max(baseCfg.dashProb || 0.25, learned.dashPunishProb * 0.50),
    comboProb: Math.max(baseCfg.comboProb || 0.48, learned.comboProb * 0.92),
    skillProb: Math.max(baseCfg.skillProb || 0.28, learned.skillProb * 0.65),
    antiAirProb: learned.antiAirProb
  } : baseCfg;

  const dx = pl.x - ai.x, dy = pl.y - ai.y, dist = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const reach = ai.char.reach * ai.scale, idealSpacing = reach + 70;
  ai.facing = dir;
  if (ai.attackCooldown > 0) ai.attackCooldown = Math.max(0, ai.attackCooldown - dtStep);
  if (ai.stanceTimer > 0) ai.stanceTimer = Math.max(0, ai.stanceTimer - dtStep);

  // MID-AIR PURSUIT & DOUBLE-JUMP + AIR ATTACKS
  if (!ai.grounded) {
    const airSpd = 8.0 * ai.getCadenceScale();
    if (dist > 36) ai.vx += Math.sign(dx) * 0.68;
    ai.vx = Math.max(-airSpd, Math.min(airSpd, ai.vx));
    ai._airJumps = ai._airJumps || 0;
    if (dy < -65 && ai.vy > -2.5 && ai._airJumps < 3 && dist < 440) {
      ai._airJumps++;
      ai.vy = -18.8 * (ai.stats.jumpMult || 1);
      ai.vx = dir * 8.4 * ai.getCadenceScale();
      spawnRing(ai.x, ai.y - 4, 34, '#94a3b8', 10);
    }
    if (ai.state !== STATES.ATTACK && ai.attackCooldown <= 0 && dist < reach * 1.24 && Math.abs(dy) < 95) {
      startBasicAttack(ai, 'air');
      ai.attackCooldown = 28;
    }
    return;
  }
  ai._airJumps = 0;

  // Continue combos smoothly while already attacking
  if (ai.state === STATES.ATTACK) {
    const m = ai.moves[ai.moveKey], total = Math.round((m.st + m.ac + m.rc) / ai.getCadenceScale());
    if (ai.hitTargets.size > 0 && ai.stateFrame >= total - 5 && dist < reach * 1.25 && Math.random() < (cfg.comboProb || 0.52)) {
      if (ai.moveKey === 'light1') startBasicAttack(ai, 'light2');
      else if (ai.moveKey === 'light2' && Math.random() < 0.48) startBasicAttack(ai, 'light3');
    }
    return;
  }

  // Grounded vertical chase: jump when target is high on a platform or airborne
  const jumpChaseProb = cfg.antiAirProb || 0.52;
  if (dy < -55 && dist < 520 && Math.random() < (dist < 280 ? jumpChaseProb * 0.16 : 0.08)) {
    ai.state = STATES.JUMP; ai.stateFrame = 0;
    ai.vy = -20.2 * (ai.stats.jumpMult || 1);
    ai.vx = dir * 8.6 * ai.getCadenceScale();
    ai.grounded = false; ai.groundPlat = null;
    return;
  }

  // Long-range closing chase (don't stand idle!)
  if (dist > 440) {
    ai.state = STATES.WALK; ai.vx = dir * (isSavageAI ? 6.5 : 5.9) * ai.getMoveScale();
    if (dy < -65 && Math.random() < 0.09) { ai.state = STATES.JUMP; ai.vy = -19.8; ai.vx = dir * 8.4; ai.grounded = false; }
    return;
  }

  if (ai.hasToken) { ai.tokenHold = Math.max(0, ai.tokenHold - dtStep); if (ai.tokenHold <= 0) ai.hasToken = false; }
  let activeTokens = 0;
  if (isGang) {
    for (let i = 0; i < Game.enemies.length; i++) {
      const e = Game.enemies[i];
      if (e.state !== STATES.KO && e.hasToken) activeTokens++;
    }
  }

  // Helper: balanced offensive strike (not too rough, but genuinely fights!)
  const calcAtkCd = () => {
    if (isSavageAI) {
      const risk = (Game.savageBetRisk || 0);
      return Math.max(24, Math.round((42 - risk * 14) + Math.random() * 10));
    }
    return Math.max(28, 52 - Math.round((Game.levelCfg?.lv || 20) * 0.20) + Math.floor(Math.random() * 8));
  };

  // Immediate melee engagement when ready to strike (prevents standing around in IDLE/BLOCK!)
  const canFightNow = !isGang || ai.role === 'boss' || ai.hasToken;
  if (canFightNow && ai.attackCooldown <= 0 && Math.abs(dy) < 92 && dist <= reach * 1.18 && ai.aiStance !== 'GUARD_WAIT') {
    const roll = Math.random();
    const sRate = cfg.skillProb || (isSavageAI ? 0.34 : 0.30);
    if (ai.cds.s3 <= 0 && roll < (ai.role === 'boss' ? 0.14 : 0.07)) castHeroSkill(ai, 's3');
    else if (ai.cds.s2 <= 0 && roll < sRate * 0.60) castHeroSkill(ai, 's2');
    else if (ai.cds.s1 <= 0 && roll < sRate) castHeroSkill(ai, 's1');
    else startBasicAttack(ai, 'light1');
    ai.attackCooldown = calcAtkCd();
    ai.aiStance = Math.random() < 0.55 ? 'FOOTSIE' : 'APPROACH';
    ai.stanceTimer = 18 + Math.floor(Math.random() * 14);
    return;
  }

  ai.aiTimer = Math.max(0, ai.aiTimer - dtStep);
  if (ai.aiTimer <= 0) {
    const rf = Math.max(7, Math.round((cfg.reactMs || 220) / 16.67));
    ai.aiTimer = Math.round(rf * (0.72 + Math.random() * 0.42));

    // Dodge incoming projectiles
    for (let i = 0; i < POOL_PROJ.length; i++) {
      const pr = POOL_PROJ[i]; if (!pr.active || pr.ownerRef === ai) continue;
      if (((pr.x < ai.x && pr.vx > 0) || (pr.x > ai.x && pr.vx < 0)) && Math.abs(pr.x - ai.x) < 220 && Math.abs(pr.y - (ai.y - 60)) < 75) {
        const r = Math.random();
        if (r < 0.48) { ai.state = STATES.JUMP; ai.stateFrame = 0; ai.vy = -19; ai.vx = dir * 5.8; ai.grounded = false; return; }
        if (r < 0.80 && ai.cds.dash <= 0) { ai.state = STATES.DASH; ai.stateFrame = 0; ai.invulnFrames = 13; ai.cds.dash = 52; ai.vx = -dir * 18; return; }
        ai.aiStance = 'GUARD_WAIT'; ai.stanceTimer = 16; return;
      }
    }

    if (ai.meter >= 100 && !ai.transformed && ai.hp < ai.maxHp * 0.65 && dist < 340) { triggerTransformationField(ai); return; }

    // Reactive defense ONLY when target is actively attacking right in front of the bot!
    if (pl.state === STATES.ATTACK && dist < pl.char.reach * 1.45 && Math.abs(dy) < 95) {
      const m = pl.moves[pl.moveKey];
      if (m && pl.stateFrame > (m.st + m.ac) / pl.getCadenceScale() && dist < reach * 1.25 && ai.attackCooldown <= 0) {
        startBasicAttack(ai, 'light1'); ai.attackCooldown = calcAtkCd(); ai.aiStance = 'FOOTSIE'; ai.stanceTimer = 20; return;
      }
      const r = Math.random();
      const blk = Math.min(isSavageAI ? 0.24 : 0.34, cfg.blockProb || 0.22);
      if (r < blk) {
        ai.aiStance = 'GUARD_WAIT'; ai.stanceTimer = 16 + Math.floor(Math.random() * 8);
        if (ai.parryLockCd <= 0 && Math.random() < (ai.role === 'boss' ? 0.14 : 0.06)) { ai.parryWindow = ai.stats.parryWindow || 8; ai.parryActiveTimer = ai.parryWindow; ai.parryLockCd = 65; }
        return;
      }
      if (r < blk + (cfg.dashProb || 0.24) && ai.cds.dash <= 0) {
        ai.state = STATES.DASH; ai.stateFrame = 0; ai.invulnFrames = 13; ai.cds.dash = 54; ai.vx = -dir * 18.5; ai.aiStance = 'APPROACH'; ai.stanceTimer = 18; return;
      }
      if (Math.random() < 0.30) { ai.state = STATES.JUMP; ai.stateFrame = 0; ai.vy = -18.5; ai.vx = dir * 6.5; ai.grounded = false; ai.aiStance = 'APPROACH'; ai.stanceTimer = 20; return; }
    }

    if (isGang && ai.role !== 'boss' && !ai.hasToken) {
      if (activeTokens < Game.maxTokens && Game.tokenCooldown <= 0 && dist < 420 && ai.attackCooldown <= 0) { ai.hasToken = true; ai.tokenHold = 110; Game.tokenCooldown = 30; }
      else { ai.aiStance = 'FLANK_WAIT'; ai.stanceTimer = 28; return; }
    }

    if (dy < -70 && dist < 290 && Math.random() < 0.55) { ai.state = STATES.JUMP; ai.stateFrame = 0; ai.vy = -19.8; ai.vx = dir * 8.0; ai.grounded = false; return; }
    if (dy > 80 && ai.y < FLOOR_Y - 10 && Math.random() < 0.50) { ai.dropThrough = 14; ai.y += 4; ai.grounded = false; return; }

    // Mid-range skill opener to close distance
    if (canFightNow && ai.attackCooldown <= 0 && Math.abs(dy) < 92 && dist < 380 && dist > reach * 1.15 && ai.cds.s1 <= 0 && Math.random() < 0.34) {
      castHeroSkill(ai, 's1'); ai.attackCooldown = calcAtkCd() + 6; ai.aiStance = 'APPROACH'; ai.stanceTimer = 22; return;
    }

    if (ai.stanceTimer <= 0) {
      if (isSavageAI) {
        // Savage bots stay active: approach to fight or weave brief footsies during cooldown (no passive turtling!)
        ai.aiStance = (ai.attackCooldown > 10 && dist < reach * 0.95) ? 'FOOTSIE' : 'APPROACH';
        ai.stanceTimer = 14 + Math.floor(Math.random() * 10);
      } else if (ai.attackCooldown > 12) {
        ai.aiStance = Math.random() < 0.72 ? 'FOOTSIE' : 'APPROACH';
        ai.stanceTimer = 20 + Math.floor(Math.random() * 14);
      } else {
        ai.aiStance = Math.random() < 0.80 ? 'APPROACH' : 'FOOTSIE';
        ai.stanceTimer = 18 + Math.floor(Math.random() * 14);
      }
    }
  }

  // Never stay stuck in GUARD_WAIT if opponent isn't attacking anymore!
  if (ai.aiStance === 'GUARD_WAIT' && (ai.stanceTimer <= 0 || pl.state !== STATES.ATTACK)) {
    ai.aiStance = 'APPROACH';
  }

  const moveSpd = (isSavageAI ? 5.9 : 5.2) * ai.getMoveScale();
  if (ai.aiStance === 'GUARD_WAIT') { ai.state = STATES.BLOCK; ai.vx *= 0.70; }
  else if (ai.aiStance === 'DISENGAGE') { if (dist < idealSpacing + 20) { ai.state = STATES.WALK; ai.vx = -dir * moveSpd * 0.95; } else { ai.aiStance = 'APPROACH'; ai.state = STATES.WALK; ai.vx = dir * moveSpd * 0.8; } }
  else if (ai.aiStance === 'FLANK_WAIT') { const diff = (pl.x + ai.flankSide * (ai.role === 'ranged' ? 280 : 210)) - ai.x; if (Math.abs(diff) > 26) { ai.state = STATES.WALK; ai.vx = Math.sign(diff) * moveSpd; } else { ai.state = STATES.IDLE; ai.vx *= 0.72; } }
  else if (ai.aiStance === 'FOOTSIE') { if (dist < reach * 0.82) { ai.state = STATES.WALK; ai.vx = -dir * moveSpd * 0.85; } else if (dist > reach * 1.25) { ai.state = STATES.WALK; ai.vx = dir * moveSpd * 0.92; } else { ai.state = STATES.IDLE; ai.vx *= 0.72; } }
  else if (ai.aiStance === 'APPROACH') { if (dist > reach * 0.88) { ai.state = STATES.WALK; ai.vx = dir * moveSpd; } else { ai.state = STATES.IDLE; ai.vx *= 0.72; } }
  else { ai.state = STATES.WALK; ai.vx = dir * moveSpd * 0.85; }
}

function executeUnlimitedJump(f, moveL, moveR) {
  const isAir = !f.grounded;
  f.parryActiveTimer = 0; f.state = STATES.JUMP; f.stateFrame = 0;
  f.grounded = false; f.groundPlat = null;
  const jMult = f.stats.jumpMult || 1;
  // Directional angled jump when using joystick upper 50% hemisphere (launches cleanly along joystick angle!)
  if (f.slot === 0 && joy.active && joy.ny < -0.25) {
    const mag = Math.max(0.55, Math.hypot(joy.nx, joy.ny));
    const ux = joy.nx / mag, uy = joy.ny / mag;
    const launch = (isAir ? 19.2 : 20.6) * jMult;
    f.vy = Math.min(-11.5 * jMult, uy * launch);
    f.vx = ux * 15.2 * f.getCadenceScale();
    if (Math.abs(joy.nx) > 0.14) f.facing = joy.nx >= 0 ? 1 : -1;
  } else {
    f.vy = (isAir ? -18.2 : -19.6) * jMult;
    if (moveL) { f.vx = -11.4 * f.getCadenceScale(); f.facing = -1; }
    else if (moveR) { f.vx = 11.4 * f.getCadenceScale(); f.facing = 1; }
  }
  if (isPlayerInvolved(f)) SE.SFX.jump(isAir);
  spawnRing(f.x, f.y - 4, isAir ? 54 : 36, isAir ? '#67e8f9' : '#94a3b8', 14);
  spawnHitSparks(f.x, f.y - 4, isAir ? '#bae6fd' : '#94a3b8', 5);

  if (isAir && f.slot === 0 && f.stats.fx?.airBurst) {
    const foes = getAliveEnemies().slice();
    for (let i = 0; i < foes.length; i++) {
      const o = foes[i];
      if (Math.abs(o.x - f.x) < 130 && Math.abs(o.y - f.y) < 120) {
        applyDamage(f, o, f.stats.atk * 0.65, false, false, 'AIR BURST!', { isSkill: true });
      }
    }
  }
}

function trigger2xDash(f, moveL, moveR) {
  f._act = null;
  f.parryActiveTimer = 0; f.state = STATES.DASH; f.stateFrame = 0; f.dashHitSet.clear();
  f.invulnFrames = (f.char.id === 'akane' ? 18 : 14) + (f.stats.dashIfr || 0);
  f.cds.dash = Math.round(32 * (f.stats.dashMult || 1));
  const d = moveL ? -1 : (moveR ? 1 : f.facing); f.facing = d;
  // Stable, crisp dash scaled by hero archetype
  f.vx = d * 30.0 * f.getMoveScale();
  if (!f.grounded) f.vy = -1.2;
  if (isPlayerInvolved(f)) SE.SFX.dash();
  const dp = (SE.DASH_PROFILES && SE.DASH_PROFILES[f.char.id]) || { color: f.char.accent, label: 'DASH!' };
  const col = f.transformed ? f.char.tfAccent : (dp.color || f.char.accent);
  spawnHitSparks(f.x, f.y - 54, col, 12);
  spawnSlashLine(f.x, f.y - 58, f.x + d * 140, f.y - 58, col, 6, 14);
  if (f.char.id === 'nyx') f.stealthTimer = Math.max(f.stealthTimer, 90);
  if (f.char.id === 'akane' && f.stats.tree?.branch === 'b') spawnZone(f, f.x, f.y - 50, 95, f.stats.atk * 1.1, '#ff1e56', 'shockwave', 22, 20, 0, false);
}

function updateFighter(f, isPlayer) {
  f.stateFrame++;
  // sprite animation clocks (advance with the fighter, so they freeze during hit-stop)
  if (f._act) f._act.t++;
  if (f._tfAnim) f._tfAnim.t++;
  if (f.state === STATES.WALK) f._runDist = (f._runDist || 0) + Math.abs(f.vx);
  if (f.state === STATES.KO) { f._act = null; f._tfAnim = null; }
  if (f.state === STATES.KO) f.koTimer++;
  if (f.invulnFrames > 0) f.invulnFrames--;
  if (f.parryWindow > 0) f.parryWindow--; if (f.parryActiveTimer > 0) f.parryActiveTimer--;
  if (f.parryLockCd > 0) f.parryLockCd--; if (f.parryStun > 0) f.parryStun--;
  if (f.parryImmuneTimer > 0) f.parryImmuneTimer--; if (f.weakenTimer > 0) f.weakenTimer--;
  if (f.queenBuff > 0) f.queenBuff--; if (f.queenCd > 0) f.queenCd--; if (f.roseCd > 0) f.roseCd--;
  if (f.dropThrough > 0) f.dropThrough--;
  if (f.cds.s1 > 0) f.cds.s1--; if (f.cds.s2 > 0) f.cds.s2--; if (f.cds.s3 > 0) f.cds.s3--; if (f.cds.dash > 0) f.cds.dash--; if (f.beastShotCd > 0) f.beastShotCd--;
  if (f.flashFrames > 0) f.flashFrames--; if (f.chillTimer > 0) f.chillTimer--;
  if (f.counterTimer > 0) f.counterTimer--; if (f.armorBuffTimer > 0) f.armorBuffTimer--; if (f.stealthTimer > 0) f.stealthTimer--;
  if (f.lsBuffTimer > 0) f.lsBuffTimer--; if (f.regenBuffTimer > 0) f.regenBuffTimer--; if (f.rageBuffTimer > 0) f.rageBuffTimer--;
  if (f.chainFX) { f.chainFX.life--; if (f.chainFX.life <= 0) f.chainFX = null; }
  if (f.comboTimer > 0) { f.comboTimer--; if (f.comboTimer === 0) f.comboHits = 0; }
  if (f.state === STATES.BLOCK) f.blockStreak++; else f.blockStreak = 0;

  stepBarrageQueue(f);

  if (isPlayer && Game.phase === 'FIGHT' && f.state !== STATES.KO && !f.transformed && Game.tick % 20 === 0) f.addMeter(1.1);
  if (f.stats.fx?.shieldPct && f.state !== STATES.KO) {
    f.shieldCd--;
    if (f.shieldCd <= 0) { f.shieldHp = Math.round(f.maxHp * f.stats.fx.shieldPct * (1 + (f.stats.fx?.healAmp || 0))); f.shieldCd = 600; spawnHitSparks(f.x, f.y - 68, '#38bdf8', 8); }
  }
  if (isPlayer && f.stats.fx?.fireAura && f.state !== STATES.KO && Game.phase === 'FIGHT' && Game.tick % 48 === 0) {
    const auraDmg = Math.max(4, Math.round(f.stats.atk * 0.42));
    const foes = getAliveEnemies().slice();
    for (let i = 0; i < foes.length; i++) {
      const o = foes[i];
      if (Math.abs(o.x - f.x) < 165 && Math.abs(o.y - f.y) < 110) {
        o.hp = Math.max(0, o.hp - auraDmg); o.flashFrames = 4;
        spawnParticle(o.x, o.y - 65, 0, -2, 16, 4, '#fb923c', -0.05); spawnText(o.x, o.y - 110, `🔥-${auraDmg}`, '#fb923c', 14);
        if (o.hp <= 0) handleKO(f, o);
      }
    }
  }
  if (f.state !== STATES.KO && Game.phase === 'FIGHT' && Game.tick % 30 === 0 && f.hp < f.maxHp) {
    let rPct = (f.stats.regenPct || 0) + (f.regenBuffTimer > 0 ? 0.04 : 0) + (f.transformed && f.char.id === 'ren' ? 0.026 : 0);
    if (f.stats.fx?.oocRegen && (Game.tick - f.lastCombatTick > 210)) rPct *= 2.0;
    if (Game.mode === 'SURVIVAL' && f.isAI) rPct = 0;
    if (rPct > 0) {
      const heal = Math.max(1, Math.round(f.maxHp * rPct * 0.5 * (1 + (f.stats.fx?.healAmp || 0))));
      f.hp = Math.min(f.maxHp, f.hp + heal);
      spawnParticle(f.x + (Math.random() - 0.5) * 28, f.y - 60, 0, -1.6, 20, 3, '#34d399', -0.04);
      if (isPlayer && Game.tick % 60 === 0 && heal >= 4) spawnText(f.x, f.y - 110, `+${heal}`, '#34d399', 13);
    }
  }

  if (f.grounded && f.groundPlat && f.groundPlat.dy) f.y += f.groundPlat.dy;
  if (f.freezeTimer > 0) { f.freezeTimer--; f.vx *= 0.7; apply2DPhysics(f); return; }

  if (f.poisonTimer > 0 && f.state !== STATES.KO) {
    f.poisonTimer--;
    if (f.poisonTimer % 30 === 0) { f.hp = Math.max(1, f.hp - f.poisonDmg); spawnParticle(f.x + (Math.random() - 0.5) * 28, f.y - 70, 0, -1.2, 18, 3.5, '#84ff00', -0.02); }
  }
  if (f.bleedTimer > 0 && f.state !== STATES.KO) {
    f.bleedTimer--;
    if (f.bleedTimer % 25 === 0) {
      f.hp = Math.max(1, f.hp - f.bleedDmg); spawnParticle(f.x + (Math.random() - 0.5) * 24, f.y - 65, 0, 1.4, 16, 3, '#ff1e56', 0.12);
      if (f.isAI && Game.p1?.char.id === 'akane' && Game.p1.stats.tree?.branch === 'a') Game.p1.hp = Math.min(Game.p1.maxHp, Game.p1.hp + Math.round(f.bleedDmg * 0.5));
    }
  }
  if (f.transformed) {
    f.tfTimer -= 1 / 60; f.meter = Math.max(0, (f.tfTimer / f.stats.awakenDur) * 100);
    if (Game.tick % (isMobile ? 5 : 3) === 0) spawnParticle(f.x + (Math.random() - 0.5) * 44, f.y - Math.random() * 105, (Math.random() - 0.5) * 0.8, -1.8 - Math.random() * 1.4, 20, 3, f.char.tfAccent, -0.04);
    if (f.char.id === 'umbra') {
      const tgts = Game.mode === 'SAVAGE' ? getValidTargetsFor(f) : (f.slot === 0 ? getAliveEnemies() : [Game.p1]);
      for (let i = 0; i < tgts.length; i++) tgts[i].chillTimer = Math.max(tgts[i].chillTimer, 10);
    }
    if (f.tfTimer <= 0) {
      if (f.char.isBeastHero && f.tfStage === 1) {
        // BEAST FORM -> HYBRID FORM TRANSITION!
        f.tfStage = 2;
        f.cds.s3 = 0; // the hybrid ultimate is a different skill: ready on arrival
        f.tfTimer = (f.char.hybridDur || 9.0) + (f.stats.tree?.branch === 'a' && f.char.id === 'fenrir' ? 2.5 : 0);
        f.meter = 100;
        const hCol = f.char.hybridAccent || f.char.tfAccent;
        spawnRing(f.x, f.y - 50, 120, hCol, 22);
        spawnHitSparks(f.x, f.y - 60, hCol, 16);
        spawnText(f.x, f.y - 145, (f.char.hybridName || 'HYBRID FORM').toUpperCase() + '!', hCol, 18);
        if (f.slot === 0) SE.showBanner('⚡ HYBRID FORM: ' + (f.char.hybridName || f.char.name).toUpperCase(), 48);
        if (f.slot === 0 && SE.UI && SE.UI.syncHeroSkillButtons) SE.UI.syncHeroSkillButtons();
      } else {
        // Return cleanly to BASE FORM
        f.transformed = false; f.tfStage = 0; f.meter = 0;
        if (f.slot === 0 && SE.UI && SE.UI.syncHeroSkillButtons) SE.UI.syncHeroSkillButtons();
        if (window.AudioEngine && (f.slot === 0 || f.role === 'boss')) window.AudioEngine.stopTransform();
      }
    }
  }

  const moveL = isPlayer && (keys.KeyA || keys.ArrowLeft || joy.nx < -0.22);
  const moveR = isPlayer && (keys.KeyD || keys.ArrowRight || joy.nx > 0.22);
  const crouch = isPlayer && (keys.KeyS || keys.ArrowDown || joy.ny > 0.55);
  const holdParryBtn = isPlayer && (keys.KeyF || SE.parryBtnHeld);

  if (f.skillMotion && f.state !== STATES.KO) { if (stepKineticSkillMotion(f, isPlayer)) return; }
  if (f.state === STATES.KO) { f.vx *= 0.90; f.skillMotion = null; f.spinAngle = 0; }
  else if (f.state === STATES.TRANSFORM) { if (f.stateFrame >= 20) { f.state = STATES.IDLE; f.stateFrame = 0; } }
  else if (f.state === STATES.HITSTUN) { f.vx *= 0.84; if (f.stateFrame >= f.stunFrames * 0.5) { f.state = STATES.IDLE; f.stateFrame = 0; f.parryStun = 0; } }
  else if (f.state === STATES.DASH) {
    f.vx *= 0.94;
    if (f.stateFrame % 3 === 0) spawnGhost(f.x, f.y, f.facing, f.scale, f.transformed ? f.char.tfAccent : f.char.accent);
    // Unique Damaging Dash for EVERY character (all 22 heroes!)
    const dp = (SE.DASH_PROFILES && SE.DASH_PROFILES[f.char.id]) || { dmg: 0.78, color: f.char.accent, kb: 7, status: '', label: 'DASH HIT!' };
    const dashFoes = getValidTargetsFor(f);
    for (let i = 0; i < dashFoes.length; i++) {
      const o = dashFoes[i];
      if (!f.dashHitSet.has(o.uid) && Math.abs(o.x - f.x) < 96 && Math.abs(o.y - f.y) < 98) {
        f.dashHitSet.add(o.uid);
        const bonusMult = (isPlayer && f.stats.fx?.dashShock) ? 0.35 : 0;
        if (isPlayer && f.stats.fx?.dashShock) f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.05));
        const gb = dp.status === 'guardbreak';
        const meta = { isSkill: true, trueCrit: dp.status === 'crit_edge' && Math.random() < 0.35, armorPenBonus: dp.status === 'armor_pen' ? 0.30 : 0, chain: dp.status === 'chain', drain: (dp.status === 'siphon' || dp.status === 'lifesteal') ? 0.22 : 0 };
        applyDamage(f, o, f.stats.atk * (dp.dmg + bonusMult), gb, false, dp.label, meta);
        spawnHitSparks(o.x, o.y - 56, dp.color, 10);
        if (dp.status === 'bleed') { o.bleedTimer = Math.max(o.bleedTimer, 110); o.bleedDmg = Math.max(3, Math.round(f.stats.atk * 0.16)); }
        else if (dp.status === 'poison') { o.poisonTimer = Math.max(o.poisonTimer, 120); o.poisonDmg = Math.max(3, Math.round(f.stats.atk * 0.16)); }
        else if (dp.status === 'chill') { o.chillTimer = Math.max(o.chillTimer, 110); }
        else if (dp.status === 'launch') { o.vy = -12.5; o.grounded = false; }
        else if (dp.status === 'pull') { o.vx = Math.sign(f.x - o.x) * 11; }
        else if (dp.status === 'stun') { o.stunFrames = Math.max(o.stunFrames, 24); }
        else if (dp.status === 'burn') { o.bleedTimer = Math.max(o.bleedTimer, 90); o.bleedDmg = Math.max(4, Math.round(f.stats.atk * 0.18)); }
        o.vx += f.facing * (dp.kb || 6) * 0.45;
      }
    }
    if (f.stateFrame >= 14) { f.state = f.grounded ? STATES.IDLE : STATES.JUMP; f.stateFrame = 0; }
  } else if (f.state === STATES.ATTACK) {
    f.vx *= (f.grounded ? 0.70 : 0.94);
    if (isFlyingBeast(f)) { f.vy *= 0.76; if (Math.abs(f.vy) < 0.15) f.vy = 0; }
    if (f.grounded && Math.abs(f.vx) < 0.25) f.vx = 0;
    const m = f.moves[f.moveKey], sc = f.getCadenceScale();
    const total = Math.max(8, Math.round((m.st + m.ac + m.rc) / sc));
    const hb = f.getActiveHitbox();
    if (hb) {
      smashCratesInBox(hb, f);
      const targets = Game.mode === 'SAVAGE' ? getValidTargetsFor(f) : (f.slot === 0 ? getAliveEnemies().slice() : [Game.p1]);
      for (let i = 0; i < targets.length; i++) {
        const opp = targets[i];
        if (opp.state === STATES.KO || f.hitTargets.has(opp.uid)) continue;
        if (rectOverlap(hb, opp.getHurtbox())) {
          f.hitTargets.add(opp.uid);
          const dmgMult = f.activeSkillMeta ? f.activeSkillMeta.dmgMult : (m.dmg * (f.stats.basicMult || 1));
          const gb = Boolean(m.gb || f.activeSkillMeta?.gb || (f.transformed && f.char.id === 'goro'));
          applyDamage(f, opp, f.stats.atk * dmgMult, gb, false, null, f.activeSkillMeta);
        }
      }
    }
    /* v5.1 combat: hit-confirm cancels open the cancel window much earlier (whiffs stay punishable) */
    const hitConfirm = f.hitTargets.size > 0;
    const cancelAt = hitConfirm ? Math.max(Math.round(m.st / sc) + 2, Math.round(total * 0.46)) : total - 7;
    if (isPlayer && f.stateFrame >= cancelAt) {
      const next = f.popBuffered(Game.tick);
      if (next === 'dash' && hitConfirm && f.cds.dash <= 0) { trigger2xDash(f, moveL, moveR); return; }
      if (next === 'light' && hitConfirm && (f.moveKey === 'light3' || f.moveKey === 'air')) { startBasicAttack(f, f.grounded ? 'light1' : 'air'); return; }
      if (next === 'parry' && f.parryLockCd <= 0) {
        f.state = STATES.BLOCK; f.stateFrame = 0; f.moveKey = null; f.vx *= 0.4;
        f.parryWindow = f.stats.parryWindow || 16; f.parryActiveTimer = f.parryWindow; f.parryLockCd = 24;
        return;
      }
      if (next === 'jump') { executeUnlimitedJump(f, moveL, moveR); return; }
      if (next === 'light' && f.moveKey === 'light1') { startBasicAttack(f, 'light2'); return; }
      if (next === 'light' && f.moveKey === 'light2') { startBasicAttack(f, 'light3'); return; }
      if (next === 's1') { castHeroSkill(f, 's1'); return; }
      if (next === 's2') { castHeroSkill(f, 's2'); return; }
      if (next === 's3') { castHeroSkill(f, 's3'); return; }
      if (next === 'transform') { triggerTransformationField(f); return; }
    }
    if (f.stateFrame >= total) { f.state = f.grounded ? STATES.IDLE : STATES.JUMP; f.stateFrame = 0; f.moveKey = null; f.activeSkillMeta = null; }
  } else if (isPlayer && Game.phase === 'FIGHT') {
    const flyingNow = isFlyingBeast(f);
    // Top 50% directional joystick jump zone (disabled while Winged Beast is free-flying; Jump button still works!)
    const joyUpZone = !flyingNow && SE.save.ui.joyUpJump && (joy.ny <= -0.42);
    let joyUpTrig = false;
    if (joyUpZone) {
      if (!joy.jumpConsumed || (joy.jumpHoldCd || 0) <= 0) {
        joyUpTrig = true;
        joy.jumpConsumed = true;
        joy.jumpHoldCd = 14; // Snappy 0.23s directional jump cadence at 60 FPS
      } else {
        joy.jumpHoldCd--;
      }
    } else {
      joy.jumpConsumed = false;
      joy.jumpHoldCd = 0;
    }
    const act = f.popBuffered(Game.tick);
    const wantJump = act === 'jump' || joyUpTrig;

    if (f.grounded && f.y < FLOOR_Y - 5 && crouch && wantJump) {
      f.dropThrough = 14; f.y += 5; f.vy = 2.5; f.grounded = false; f.groundPlat = null; f.state = STATES.JUMP;
      if (joyUpTrig) joy.jumpConsumed = true;
    } else if (wantJump) {
      executeUnlimitedJump(f, moveL, moveR);
      if (joyUpTrig) joy.jumpConsumed = true;
    } else if (act === 'transform' && f.meter >= 100 && !f.transformed) {
      triggerTransformationField(f);
    } else if (act === 'dash' && f.cds.dash <= 0) {
      trigger2xDash(f, moveL, moveR);
    } else if (act === 's1') { castHeroSkill(f, 's1'); }
    else if (act === 's2') { castHeroSkill(f, 's2'); }
    else if (act === 's3') { castHeroSkill(f, 's3'); }
    else if (act === 'parry') {
      f.state = STATES.BLOCK; f.vx *= 0.45;
      if (f.parryLockCd <= 0) { f.parryWindow = f.stats.parryWindow || 16; f.parryActiveTimer = f.parryWindow; f.parryLockCd = 24; }
    } else if (act === 'light') {
      startBasicAttack(f, f.grounded ? 'light1' : 'air');
    } else if (flyingNow) {
      // FULL 360-DEG FREE-FLIGHT WITH JOYSTICK/WASD (Ignis Red Fire Dragon, Valkor Thunderbird, Aurelion Griffin!)
      const flySpd = 9.2 * (Game.mapObj?.fx?.spdMult || 1.0) * f.getMoveScale();
      let fx = 0, fy = 0;
      if (joy.active && (Math.abs(joy.nx) > 0.12 || Math.abs(joy.ny) > 0.12)) { fx = joy.nx; fy = joy.ny; }
      else {
        if (moveL) fx -= 1; if (moveR) fx += 1;
        if (keys.KeyW || keys.ArrowUp) fy -= 1; if (crouch) fy += 1;
      }
      const fm = Math.hypot(fx, fy);
      if (fm > 0.05) {
        f.vx += ((fx / Math.max(1, fm)) * flySpd - f.vx) * 0.35;
        f.vy += ((fy / Math.max(1, fm)) * flySpd - f.vy) * 0.35;
        if (Math.abs(fx) > 0.12) f.facing = fx >= 0 ? 1 : -1;
        f.state = STATES.WALK;
      } else {
        // True zero-gravity levitation: stop cleanly in mid-air with zero drift up or down!
        f.vx *= 0.76; f.vy *= 0.76;
        if (Math.abs(f.vx) < 0.15) f.vx = 0;
        if (Math.abs(f.vy) < 0.15) f.vy = 0;
        f.state = STATES.IDLE;
      }
      if (f.y < FLOOR_Y - 4) f.grounded = false;
    } else if (!f.grounded) {
      const airMax = 7.6 * (Game.mapObj?.fx?.spdMult || 1.0) * f.getMoveScale();
      if (moveL) { f.vx = Math.max(f.vx - 0.78, -airMax); f.facing = -1; }
      else if (moveR) { f.vx = Math.min(f.vx + 0.78, airMax); f.facing = 1; }
      else { f.vx *= 0.94; }
    } else if (holdParryBtn || f.parryActiveTimer > 0) {
      f.state = STATES.BLOCK; f.vx *= 0.42; if (Math.abs(f.vx) < 0.3) f.vx = 0; f.runFrames = 0;
    } else if (moveL || moveR) {
      const dir = moveR ? 1 : -1;
      f.state = STATES.WALK; f.runFrames = Math.min(45, f.runFrames + 1);
      const sprintBoost = f.runFrames > 18 ? 1.13 : 1.0;
      const analog = joy.active ? Math.min(1, Math.max(0.55, Math.abs(joy.nx))) : 1;
      const bSpd = Game.mapObj?.fx?.spdMult || 1.0;
      const targetVx = dir * 6.95 * sprintBoost * analog * bSpd * (f.stealthTimer > 0 ? 1.14 : 1.0) * f.getMoveScale();
      const isIce = Game.mapObj?.id === 'ice';
      const accel = isIce ? 0.28 : 0.50;
      f.vx += (targetVx - f.vx) * accel;
      f.facing = dir;
      if (f.runFrames > 16 && Game.tick % 6 === 0) spawnParticle(f.x - dir * 16, f.y - 4, -dir * 2.5, -1.2, 12, 2.4, '#94a3b8', 0.08);
    } else {
      f.state = STATES.IDLE;
      const stopFriction = Game.mapObj?.fx?.frictionMult || 0.44;
      f.vx *= stopFriction;
      if (Math.abs(f.vx) < 0.38) f.vx = 0;
      f.runFrames = 0;
    }
  }

  apply2DPhysics(f);
  if (Game.mode === 'CAMPAIGN' && (f.state === STATES.IDLE || f.state === STATES.BLOCK)) {
    const opp = f.slot === 0 ? Game.enemies[0] : Game.p1;
    if (opp) f.facing = opp.x >= f.x ? 1 : -1;
  }
}

function apply2DPhysics(f) {
  const wasGrounded = f.grounded;
  const effGravity = GRAVITY * (Game.mapObj?.fx?.gravityMult || 1.0) * (f.floatT > 0 ? 0.38 : 1);
  f.prevY = f.y;
  f.x += f.vx;
  if (Game.mode === 'SURVIVAL') {
    if (f.slot !== 0) f.x = Math.max(-900, Math.min(Game.stageW + 900, f.x));
  } else if (Game.mode === 'SAVAGE') {
    if (f.slot !== 0) f.x = Math.max(54, Math.min(Game.stageW - 54, f.x));
  } else {
    f.x = Math.max(54, Math.min(Game.stageW - 54, f.x));
  }

  const nearPlats = getPlatformsNearX(f.x);
  if (f.grounded && Math.abs(f.vx) > 0.3 && f.dropThrough === 0) {
    let stepped = false;
    for (let i = 0; i < nearPlats.length; i++) {
      const p = nearPlats[i];
      if ((p.kind === 'stair' || p.kind === 'terrace') && f.x >= p.x - 4 && f.x <= p.x + p.w + 4) {
        const stepUp = f.y - p.y;
        if (stepUp > 2 && stepUp <= 32) { f.y = p.y; f.groundPlat = p; stepped = true; break; }
      }
    }
    if (!stepped && f.groundPlat && (f.groundPlat.kind === 'stair' || f.groundPlat.kind === 'terrace')) {
      const below = getGroundBelow(f.x, f.y);
      if (below > f.y && below - f.y <= 30) f.y = below;
    }
  }

  f.y += f.vy;
  if (f.y < SKY_CEILING) {
    if ((Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE') && f.slot === 0 && Game.mapShiftCd <= 0 && f.vy < -0.5) {
      const nb = getWorldNeighbors(Game.mapObj.id);
      if (nb.up) { transitionToMap(nb.up, 'fromBelow'); return; }
    }
    f.y = SKY_CEILING; f.vy = Math.max(0, f.vy);
  }

  let landed = false, landedPlat = null;
  if (f.vy >= 0 && f.dropThrough === 0) {
    for (let i = 0; i < nearPlats.length; i++) {
      const p = nearPlats[i];
      if (f.x >= p.x - 10 && f.x <= p.x + p.w + 10) {
        if (p.kind === 'jumpPad' && f.y >= p.y - 6 && f.y <= FLOOR_Y + 4) {
          if (MapGimmicks.touch(f, p)) return;   // map-specific pad (see mapgimmicks.js)
          continue;
        }
        if (p.kind !== 'jumpPad' && f.prevY <= p.y + 14 && f.y >= p.y - 2) {
          if (!landed || p.y < landedPlat.y) { landed = true; landedPlat = p; }
        }
      }
    }
  }

  if (landed) {
    f.y = landedPlat.y; f.vy = 0; f.grounded = true; f.groundPlat = landedPlat;
    if (!wasGrounded) { const icy = (Game.mapObj?.id === 'ice' || landedPlat?.kind === 'iceShelf'); const holdingDir = (f.slot === 0 && (keys.KeyA || keys.ArrowLeft || keys.KeyD || keys.ArrowRight || Math.abs(joy.nx) > 0.22)); f.vx *= (icy ? 0.74 : (holdingDir ? 0.68 : 0.36)); if (Math.abs(f.vx) < 0.4) f.vx = 0; }
    if (f.state === STATES.JUMP) f.state = STATES.IDLE;
  } else if (Game.mapObj?.id === 'clouds') {
    // Sky Clouds has NO solid ground! Fall down to descend to the surface map below.
    if (f.y > FLOOR_Y + 95) {
      if ((Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE') && f.slot === 0 && Game.mapShiftCd <= 0) {
        const nb = getWorldNeighbors(Game.mapObj.id);
        transitionToMap(nb.down || 'jungle', 'fromAbove');
        return;
      } else {
        f.y = FLOOR_Y - 190; f.vy = -8; // AI or non-survival respawns on cloud level
      }
    }
    f.grounded = false; f.groundPlat = null; if (!isFlyingBeast(f)) f.vy += effGravity;
  } else if (f.y >= FLOOR_Y) {
    f.y = FLOOR_Y; f.vy = 0; f.grounded = true; f.groundPlat = null;
    if (!wasGrounded) { const holdingDir = (f.slot === 0 && (keys.KeyA || keys.ArrowLeft || keys.KeyD || keys.ArrowRight || Math.abs(joy.nx) > 0.22)); f.vx *= (Game.mapObj?.id === 'ice' ? 0.65 : (holdingDir ? 0.68 : 0.36)); if (Math.abs(f.vx) < 0.4) f.vx = 0; }
    if (f.state === STATES.JUMP) f.state = STATES.IDLE;
  } else { f.grounded = false; f.groundPlat = null; if (!isFlyingBeast(f) && !(f.skillMotion && (f.skillMotion.type === 'spin_whirl' || f.skillMotion.type === 'fly_barrage'))) f.vy += effGravity; }
}

function stepWaveAndRaidDirector() {
  if (Game.phase !== 'FIGHT' || !Game.p1 || Game.p1.state === STATES.KO) return;
  if (Game.mode === 'SAVAGE') {
    if (Game.mapShiftCd > 0) Game.mapShiftCd--;
    Game.lastPlayerX = Game.p1.x;
    for (let i = Game.enemies.length - 1; i >= 0; i--) {
      const e = Game.enemies[i];
      if (e.hp <= 0 && e.state !== STATES.KO) handleKO(Game.p1, e);
      if (e.state === STATES.KO && e.koTimer > 60) Game.enemies.splice(i, 1);
    }
    // Destructible Underworld / Emergency Escape Floor Rift in Savage Mode
    const rf = Game.downRift;
    if (rf && Game.mapShiftCd <= 0) {
      if (rf.hitCd > 0) rf.hitCd--;
      const near = Math.abs(Game.p1.x - rf.x) < rf.w * 0.55 && Game.p1.y >= FLOOR_Y - 40;
      const holdingDown = keys.KeyS || keys.ArrowDown || joy.ny > 0.72;
      if (near && holdingDown && rf.hitCd <= 0 && !rf.open) {
        rf.hp--; rf.hitCd = 24;
        Game.trauma = Math.max(Game.trauma, 0.25);
        spawnHitSparks(rf.x, FLOOR_Y - 8, '#f43f5e', 12);
        spawnRing(rf.x, FLOOR_Y - 6, 90, '#a855f7', 14);
        if (window.AudioEngine) window.AudioEngine.play('guardBreak');
        if (rf.hp <= 0) {
          rf.open = true; rf.openTimer = 0;
          const safeTgt = getSafeSavageMapId(rf.target);
          rf.target = safeTgt;
          const tgtM = getMapById(safeTgt);
          SE.showBanner(`💥 RIFT OPEN! HOLD DOWN TO JUMP → ${tgtM.icon} ${tgtM.name.toUpperCase()}`, 56);
        } else {
          spawnText(rf.x, FLOOR_Y - 96, `RIFT ${rf.hp}/${rf.maxHp} — HOLD DOWN!`, '#fca5a5', 13);
        }
      } else if (rf.open && near && holdingDown) {
        const tgt = getSafeSavageMapId(rf.target); Game.downRift = null;
        transitionToMap(tgt, 'fromAbove');
      }
    }
    // Seamless stitched map crossing at x = 0 and x = stageW in Savage Mode!
    if (Game.mapShiftCd <= 0) {
      const nb = getWorldNeighbors(Game.mapObj.id);
      if (Game.p1.x >= Game.stageW && nb.right) {
        const nextId = getSafeSavageMapId(nb.right);
        if (nextId && nextId !== Game.mapObj.id) transitionToMap(nextId, 'fromRight');
        else Game.p1.x = Game.stageW - 60;
      } else if (Game.p1.x < 0 && nb.left) {
        const nextId = getSafeSavageMapId(nb.left);
        if (nextId && nextId !== Game.mapObj.id) transitionToMap(nextId, 'fromLeft');
        else Game.p1.x = 60;
      }
    }
    if (Game.tick % 240 === 0) {
      const rx = Math.max(160, Math.min(Game.stageW - 160, Camera.x + (Math.random() - 0.5) * 900));
      if (Math.random() < 0.55) spawnRandomStatDrop(rx, FLOOR_Y - 120);
      else spawnPickup(rx, FLOOR_Y - 120, Math.random() < 0.65 ? 'hp' : 'energy');
    }
    return;
  }

  for (let i = Game.enemies.length - 1; i >= 0; i--) {
    const e = Game.enemies[i];
    if (e.hp <= 0 && e.state !== STATES.KO) handleKO(Game.p1, e);
    if (e.state === STATES.KO && e !== Game.targetBoss && e.koTimer > 50) Game.enemies.splice(i, 1);
  }

  if (Game.mode === 'SURVIVAL' || Game.mode === 'RAID') {
    for (let i = 0; i < Game.enemies.length; i++) {
      const e = Game.enemies[i]; if (e.state === STATES.KO) continue;
      if (Math.abs(e.x - Game.p1.x) > 1250) {
        const ahead = Game.p1.x + (Game.p1.facing || 1) * (460 + Math.random() * 200);
        e.x = Math.max(120, Math.min(Game.stageW - 120, ahead));
        e.y = getGroundBelow(e.x, 0);
        spawnHitSparks(e.x, e.y - 60, e.char.accent, 8);
      }
    }
  }

  if (Game.mode === 'SURVIVAL') {
    if (Game.mapShiftCd > 0) Game.mapShiftCd--;
    Game.lastPlayerX = Game.p1.x;
    // Destructible Underworld Floor Rift: shatter with attacks/skills OR press Down to plunge!
    const rf = Game.downRift;
    if (rf && Game.mapShiftCd <= 0) {
      if (rf.hitCd > 0) rf.hitCd--;
      const near = Math.abs(Game.p1.x - rf.x) < rf.w * 0.55 && Game.p1.y >= FLOOR_Y - 40;
      const holdingDown = keys.KeyS || keys.ArrowDown || joy.ny > 0.72;
      if (near && holdingDown && rf.hitCd <= 0 && !rf.open) {
        rf.hp--; rf.hitCd = 24;
        Game.trauma = Math.max(Game.trauma, 0.30);
        spawnHitSparks(rf.x, FLOOR_Y - 8, '#f43f5e', 14);
        spawnRing(rf.x, FLOOR_Y - 6, 95, '#a855f7', 16);
        if (window.AudioEngine) window.AudioEngine.play('guardBreak');
        if (rf.hp <= 0) {
          rf.open = true; rf.openTimer = 0;
          const tgtM = getMapById(rf.target);
          SE.showBanner(`💥 RIFT OPEN! HOLD DOWN TO DESCEND → ${tgtM.icon} ${tgtM.name.toUpperCase()}`, 64);
          spawnRing(rf.x, FLOOR_Y - 8, 175, tgtM.particle || '#ef4444', 24);
        } else {
          spawnText(rf.x, FLOOR_Y - 96, `RIFT ${rf.hp}/${rf.maxHp} — HOLD DOWN!`, '#fca5a5', 13);
        }
      } else if (rf.open && near && holdingDown) {
        const tgt = rf.target; Game.downRift = null;
        transitionToMap(tgt, 'fromAbove');
      }
    }
    // Seamless stitched biome crossing right at x = 0 and x = stageW!
    if (Game.mapShiftCd <= 0) {
      const nb = getWorldNeighbors(Game.mapObj.id);
      if (Game.p1.x >= Game.stageW && nb.right) transitionToMap(nb.right, 'fromRight');
      else if (Game.p1.x < 0 && nb.left) transitionToMap(nb.left, 'fromLeft');
    }
    const alive = getAliveEnemies().length;
    const maxActive = isMobile ? 4 : 5;
    if (Game.waveState === 'ACTIVE') {
      if (Game.waveSpawnTimer > 0) Game.waveSpawnTimer--;
      if (Game.waveQueue > 0 && alive < maxActive && Game.waveSpawnTimer <= 0) {
        const _st = totalBuffStacks();
        const eqLv = Math.min(100, Math.round(1 + (Game.wave - 1) * 3.0 + _st * 0.55));
        const roles = ['assassin','duelist','ranged','bruiser'];
        const side = Math.random() < 0.65 ? (Game.p1.facing || 1) : -(Game.p1.facing || 1);
        const visHalfW = Math.max(460, (vw / ((vh / VIEW_H) * Camera.zoom)) * 0.52);
        Game.enemies.push(createGrunt(eqLv, roles[(Game.wave + Game.waveQueue) % roles.length], Camera.x + side * (visHalfW + 70), 0.29, 0.62));
        Game.waveQueue--; Game.waveSpawnTimer = 52;
      }
      if (alive === 0 && Game.waveQueue === 0) {
        const wGold = SE.coin(120 + Game.wave * 75 + Game.wave * Game.wave * 3.6);
        const wOrbs = Math.round(6 + Game.wave * 1.9);
        Game.raidGold += wGold; Game.raidOrbs += wOrbs; Game.raidSp += 1;
        SE.save.gold += wGold; SE.save.orbs += wOrbs; SE.save.sp += 1;
        SE.save.bestWave = Math.max(SE.save.bestWave, Game.wave);
        scheduleSave();
        Game.p1.hp = Math.min(Game.p1.maxHp, Game.p1.hp + Math.round(Game.p1.maxHp * 0.20));
        Game.waveState = 'INTERMISSION'; Game.waveIntermission = 80;
        SE.SFX.heal(); SE.showBanner(`WAVE ${Game.wave} CLEARED! +${wGold}G  +1 SP`, 68);
        spawnRandomStatDrop(Game.p1.x + Game.p1.facing * 75, Game.p1.y);
        /* Maps shift via spherical edge & sky transitions */
      }
    } else if (Game.waveState === 'INTERMISSION') {
      Game.waveIntermission--;
      if (Game.waveIntermission <= 0) beginSurvivalWave(Game.wave + 1);
    }
  } else if (Game.mode === 'RAID' && Game.targetBoss && Game.targetBoss.state !== STATES.KO) {
    const b = Game.targetBoss, lv = Math.max(1, Game.levelCfg.lv - 5);
    if (Game.raidReinforced === 0 && b.hp <= b.maxHp * 0.70) {
      Game.raidReinforced = 1;
      Game.enemies.push(createGrunt(lv, 'assassin', Game.p1.x - 420, 0.40, 0.62, 'Raid Guard'));
      Game.enemies.push(createGrunt(lv, 'bruiser',  Game.p1.x + 420, 0.44, 0.64, 'Raid Enforcer'));
      SE.showBanner('BOSS REINFORCEMENTS ARRIVING!', 48);
    } else if (Game.raidReinforced === 1 && b.hp <= b.maxHp * 0.35) {
      Game.raidReinforced = 2;
      Game.enemies.push(createGrunt(lv, 'ranged',   Game.p1.x - 440, 0.42, 0.62, 'Raid Guard'));
      Game.enemies.push(createGrunt(lv, 'assassin', Game.p1.x + 440, 0.42, 0.64, 'Raid Guard'));
      SE.showBanner('FINAL BODYGUARD SQUAD!', 48);
    }
  }
}

function stepBiomeEffects() {
  if (Game.phase !== 'FIGHT' || !Game.p1 || Game.p1.state === STATES.KO) return;
  const b = Game.mapObj, fx = b?.fx;
  if (!fx) return;
  if (Game.biomeFlash > 0) Game.biomeFlash--;
  if (fx.passiveEnergy && Game.tick % 60 === 0 && !Game.p1.transformed) Game.p1.addMeter(fx.passiveEnergy);
  if (!fx.hazard || fx.hazard === 'none') return;
  Game.biomeHazardTimer--;
  if (Game.biomeHazardTimer > 0) return;
  Game.biomeHazardTimer = 240;
  const foes = getAliveEnemies();
  const tgt = foes.length ? foes[Math.floor(Math.random() * foes.length)] : null;
  if (fx.hazard === 'frost_pulse' && tgt) {
    tgt.chillTimer = Math.max(tgt.chillTimer, 150);
    spawnRing(tgt.x, tgt.y - 40, 110, '#7dd3fc', 20);
    spawnText(tgt.x, tgt.y - 135, '❄ CRYO CHILL!', '#7dd3fc', 15);
  } else if ((fx.hazard === 'lava_geyser' || fx.hazard === 'hell_pillar') && tgt) {
    spawnZone(Game.p1, tgt.x, tgt.y, 75, Game.p1.stats.atk * 0.85, fx.hazard === 'hell_pillar' ? '#ef4444' : '#f97316', 'geyser', 45, 22, 0, false);
    spawnText(tgt.x, tgt.y - 145, fx.hazard === 'hell_pillar' ? '🔥 HELLFIRE!' : '🌋 MAGMA!', '#fb923c', 15);
  } else if (fx.hazard === 'heaven_heal') {
    const h = Math.round(Game.p1.maxHp * 0.04);
    Game.p1.hp = Math.min(Game.p1.maxHp, Game.p1.hp + h);
    Game.p1.addMeter(8);
    spawnRing(Game.p1.x, Game.p1.y - 40, 90, '#fef08a', 20);
    spawnText(Game.p1.x, Game.p1.y - 135, `✨ GRACE +${h}`, '#fef08a', 15);
  } else if (fx.hazard === 'tidal_wave' && foes.length) {
    foes.forEach(e => { e.vx = (e.x >= Game.p1.x ? 1 : -1) * 14; e.vy = -5; });
    spawnRing(Game.p1.x, Game.p1.y - 20, 180, '#38bdf8', 22);
    spawnText(Game.p1.x, Game.p1.y - 135, '🌊 TIDAL SURGE!', '#7dd3fc', 16);
  } else if (fx.hazard === 'jungle_spores' && tgt) {
    spawnZone(Game.p1, tgt.x, tgt.y - 30, 115, Game.p1.stats.atk * 0.45, '#4ade80', 'poison', 150, 28, 0, false);
    spawnText(tgt.x, tgt.y - 140, '🌿 SPORE CLOUD!', '#86efac', 14);
  } else if (fx.hazard === 'sky_lightning' && tgt) {
    spawnProjectile(Game.p1, tgt.x, -40, 0, 24, 28, Game.p1.stats.atk * 1.15, '#38bdf8', 'bolt', true);
    SE.SFX.lightning();
    spawnText(tgt.x, tgt.y - 150, '⚡ THUNDERSTRIKE!', '#bae6fd', 15);
  } else if (fx.hazard === 'crystal_pulse') {
    Game.p1.addMeter(12);
    spawnRing(Game.p1.x, Game.p1.y - 50, 95, '#67e8f9', 18);
  }
}

function applyStatDrop(p, drop) {
  const cur = Game.survBuffs[drop.stat] || 0;
  if (drop.stat !== 'skill' && cur >= 8) {
    p.addMeter(15);
    spawnText(p.x, p.y - 135, `${drop.icon} MAX STACK (+15 EN)`, '#94a3b8', 15);
    return;
  }
  Game.survBuffs[drop.stat] = cur + 1;
  if (drop.stat === 'atk') {
    p.stats.atk = Math.round(p.stats.atk * (1 + drop.val));
  } else if (drop.stat === 'def') {
    p.stats.def = Math.round(p.stats.def + Math.max(2, p.stats.def * drop.val));
    p.stats.dr = Math.min(0.72, p.stats.def / (p.stats.def + 140));
    p.shieldHp = Math.min(p.maxHp, p.shieldHp + Math.round(p.maxHp * 0.08));
  } else if (drop.stat === 'spd') {
    p.stats.spdMult = Math.min(1.65, p.stats.spdMult * (1 + drop.val));
  } else if (drop.stat === 'crit') {
    p.stats.critChance = Math.min(0.68, p.stats.critChance + drop.val);
    p.stats.critMult = Math.min(2.6, p.stats.critMult + 0.06);
  } else if (drop.stat === 'hp') {
    const add = Math.round(p.maxHp * drop.val);
    p.maxHp += add; p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.08));
  } else if (drop.stat === 'skill') {
    p.addMeter(20);
  }
  SE.SFX.heal();
  spawnRing(p.x, p.y - 50, 72, drop.color, 16);
  spawnText(p.x, p.y - 135, `${drop.icon} ${drop.label}`, drop.color, 17);
  SE.UI.updateFightHUD(true);
}

/* Feed the music engine: louder / denser when the player is hurt or a boss is below half HP. */
function updateMusicIntensity() {
  if (!window.AudioEngine || !Game.p1 || Game.phase !== 'FIGHT') return;
  let v = 1 - Game.p1.hp / Math.max(1, Game.p1.maxHp);
  const b = Game.targetBoss;
  if (b && b.maxHp) v = Math.max(v, 1 - b.hp / b.maxHp);
  window.AudioEngine.setIntensity(Math.max(0, Math.min(1, v)));
}

function stepSimulation() {
  if (Game.is3D) return;
  Game.tick++;
  stepBiomeEffects();
  MapGimmicks.step();
  if (Game.tick % 30 === 0) updateMusicIntensity();
  for (let i = 0; i < Game.clouds.length; i++) { const cl = Game.clouds[i]; cl.x += cl.speed; if (cl.x > vw + 180) cl.x = -cl.w - 120; }
  const c0 = Math.max(0, Math.floor((Camera.x - 1100) / CHUNK_SIZE));
  const c1 = Math.min(Game.chunks.length - 1, Math.floor((Camera.x + 1100) / CHUNK_SIZE));
  for (let c = c0; c <= c1; c++) {
    const arr = Game.chunks[c];
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.kind === 'floatRock') { const ny = p.baseY + Math.sin(Game.tick * 0.032 + p.phase) * p.amp; p.dy = ny - p.y; p.y = ny; }
    }
  }
  for (let i = 0; i < ENV_PARTICLES.length; i++) { const ep = ENV_PARTICLES[i]; ep.nx += ep.vx; ep.ny += ep.vy; if (ep.nx < -0.02) ep.nx = 1.02; if (ep.ny > 1.02) { ep.ny = -0.02; ep.nx = Math.random(); } }

  if (Game.mode === 'LOBBY') {
    if (Game.lobbyHero?.transformed && Game.tick % 5 === 0) spawnParticle(Game.lobbyHero.x+(Math.random()-0.5)*50, Game.lobbyHero.y-Math.random()*120, (Math.random()-0.5)*0.7, -1.7-Math.random(), 22, 3, Game.lobbyHero.char.tfAccent, -0.03);
    for (let i = 0; i < POOL_PARTICLES.length; i++) { const p = POOL_PARTICLES[i]; if (!p.active) continue; p.x+=p.vx; p.y+=p.vy; p.vy+=p.gravity; p.life--; if (p.life<=0) p.active=false; }
    return;
  }

  if (Game.paused) return;
  if (Game.trauma > 0) Game.trauma = Math.max(0, Game.trauma - 0.032);
  if (Game.stasisTimer > 0) Game.stasisTimer--;
  if (Game.tokenCooldown > 0) Game.tokenCooldown--;
  if (Game.fieldFlash > 0) Game.fieldFlash--;
  if (Game.fieldFX) { Game.fieldFX.life--; if (Game.fieldFX.life <= 0) Game.fieldFX = null; }
  stepFieldStorms();

  for (let i = 0; i < POOL_PARTICLES.length; i++) { const p = POOL_PARTICLES[i]; if (!p.active) continue; p.x+=p.vx; p.y+=p.vy; p.vy+=p.gravity; p.life--; if (p.life<=0) p.active=false; }
  for (let i = 0; i < POOL_TEXTS.length; i++) { const t = POOL_TEXTS[i]; if (!t.active) continue; t.y+=t.vy; t.vy*=0.96; t.life--; if (t.life<=0) t.active=false; }
  for (let i = 0; i < POOL_GHOSTS.length; i++) { const g = POOL_GHOSTS[i]; if (!g.active) continue; g.life--; if (g.life<=0) g.active=false; }
  for (let i = 0; i < POOL_ARCS.length; i++) { const a = POOL_ARCS[i]; if (!a.active) continue; a.life--; if (a.life<=0) a.active=false; }
  for (let i = 0; i < POOL_SLASHES.length; i++) { const s = POOL_SLASHES[i]; if (!s.active) continue; s.life--; if (s.life<=0) s.active=false; }
  for (let i = 0; i < POOL_RINGS.length; i++) { const r = POOL_RINGS[i]; if (!r.active) continue; r.life--; r.r = r.maxR * (1 - r.life / r.maxLife); if (r.life<=0) r.active=false; }

  if (Game.hitstop > 0) { Game.hitstop--; return; }
  if (Game.slowMo > 0) { Game.slowMo--; if (Game.slowMo % 2 === 0) return; }

  if (Game.mode === 'CAMPAIGN' && Game.phase === 'INTRO') {
    Game.phaseTimer--; if (Game.phaseTimer === 16) SE.showBanner('FIGHT!', 24); if (Game.phaseTimer <= 0) Game.phase = 'FIGHT';
    updateFighter(Game.p1, false);
    for (let i = 0; i < Game.enemies.length; i++) updateFighter(Game.enemies[i], false);
    updateDynamicCamera(); return;
  }
  if (Game.mode === 'CAMPAIGN' && Game.phase === 'ROUND_END') {
    Game.phaseTimer--; updateFighter(Game.p1, false);
    for (let i = 0; i < Game.enemies.length; i++) updateFighter(Game.enemies[i], false);
    if (Game.phaseTimer <= 0) {
      if (Game.p1.roundsWon >= 2 || Game.enemies[0].roundsWon >= 2) finishCampaignMatch(Game.p1.roundsWon >= 2);
      else { Game.round++; setupCampaignRound(true); }
    }
    return;
  }

  Game.timerAcc++;
  if (Game.timerAcc >= 60) {
    Game.timerAcc = 0;
    if (Game.mode === 'SURVIVAL' || Game.mode === 'PRACTICE' || Game.mode === 'SAVAGE') Game.timer++;
    else {
      Game.timer = Math.max(0, Game.timer - 1);
      if (Game.timer === 0) {
        if (Game.mode === 'CAMPAIGN') endCampaignRound(Game.p1.hp / Game.p1.maxHp >= Game.enemies[0].hp / Game.enemies[0].maxHp ? 0 : 1);
        else finishGangMode(false);
      }
    }
  }

  updateFighter(Game.p1, true);
  if (SE.BotLearningAI && SE.BotLearningAI.isEnabled()) {
    if (Game.mode === 'CAMPAIGN' && Game.enemies[0]) SE.BotLearningAI.observeFrame(Game.p1, Game.enemies[0]);
    else if (Game.mode === 'SAVAGE' && Game.tick % 3 === 0) {
      const nearFoe = getNearestTargetFor(Game.p1);
      if (nearFoe) SE.BotLearningAI.observeFrame(Game.p1, nearFoe);
    }
  }
  if (Game.mode === 'MULTIPLAYER' && SE.Multiplayer) {
    SE.Multiplayer.stepSync(Game.p1, Game.enemies);
    for (let i = 0; i < Game.enemies.length; i++) updateFighter(Game.enemies[i], false);
  } else {
    const isSav = Game.mode === 'SAVAGE';
    const curMapId = Game.mapObj ? Game.mapObj.id : 'jungle';
    for (let i = 0; i < Game.enemies.length; i++) {
      const e = Game.enemies[i];
      if (isSav && e.mapId && e.mapId !== curMapId) continue; // Off-map Savage bots simulated cleanly below!
      const offDist = isSav ? Math.abs(e.x - Camera.x) : 0;
      const aiStride = isSav ? (offDist < 1250 ? 1 : 2) : (!isMobile || e.role === 'boss' ? 1 : 2);
      if (aiStride === 1 || ((Game.tick + i) % aiStride === 0)) updateDefensiveAI(e, Game.p1, aiStride);
      updateFighter(e, false);
    }
  }
  stepWaveAndRaidDirector();

  // SAVAGE MODE: Off-map bot-vs-bot skirmishes + Battle Royale Map Destruction + Final Arena Collapse
  if (Game.mode === 'SAVAGE' && Game.phase === 'FIGHT') {
    const curMapId = Game.mapObj ? Game.mapObj.id : 'jungle';
    // 0. Process Cross-Map Pursuing Bots (bots that chased the player through a border or rift!)
    if (Game.savagePursuers && Game.savagePursuers.length) {
      for (let pi = Game.savagePursuers.length - 1; pi >= 0; pi--) {
        const q = Game.savagePursuers[pi];
        if (!q.bot || q.bot.state === STATES.KO) { Game.savagePursuers.splice(pi, 1); continue; }
        q.delay--;
        if (q.delay <= 0) {
          Game.savagePursuers.splice(pi, 1);
          const b = q.bot;
          b.mapId = curMapId;
          if (q.entryMode === 'fromRight') { b.x = 120 + Math.floor(Math.random() * 140); b.y = FLOOR_Y; b.facing = 1; }
          else if (q.entryMode === 'fromLeft') { b.x = Game.stageW - 120 - Math.floor(Math.random() * 140); b.y = FLOOR_Y; b.facing = -1; }
          else if (q.entryMode === 'fromBelow') { b.x = Math.max(160, Math.min(Game.stageW - 160, Game.p1.x + (Math.random() < 0.5 ? -220 : 220))); b.y = FLOOR_Y - 120; b.vy = -8; }
          else { b.x = Math.max(160, Math.min(Game.stageW - 160, Game.p1.x + (Math.random() < 0.5 ? -220 : 220))); b.y = SKY_CEILING + 120; b.vy = 2; }
          b.grounded = false;
          spawnHitSparks(b.x, b.y - 50, b.char.accent || '#fb923c', 10);
          spawnText(b.x, b.y - 125, `⚔️ ${b.displayName.toUpperCase()} CHASED!`, '#fb923c', 13);
        }
      }
    }

    // 1a. Active On-Map Bots Leaving / Fleeing to Neighboring Safe Maps (every 2s)
    if (Game.tick % 120 === 0 && Game.savageWorld) {
      const sw = Game.savageWorld;
      const nbCur = getWorldNeighbors(curMapId);
      const px = Game.p1 ? Game.p1.x : 2400;
      for (let i = 0; i < Game.enemies.length; i++) {
        const e = Game.enemies[i];
        if (e.state === STATES.KO || e.mapId !== curMapId) continue;
        const nearLeft = e.x < 320 && nbCur.left && !sw.destroyedMaps.has(nbCur.left);
        const nearRight = e.x > Game.stageW - 320 && nbCur.right && !sw.destroyedMaps.has(nbCur.right);
        const lowHp = e.hp < e.maxHp * 0.36;
        const farAway = Math.abs(e.x - px) > 1050;
        if ((nearLeft || nearRight) && ((lowHp && Math.random() < 0.45) || (farAway && Math.random() < 0.32))) {
          const destId = nearLeft ? nbCur.left : nbCur.right;
          const destM = getMapById(destId);
          e.mapId = destId;
          e.x = nearLeft ? (Game.stageW - 160) : 160;
          e.y = FLOOR_Y;
          spawnHitSparks(nearLeft ? 90 : Game.stageW - 90, FLOOR_Y - 50, '#94a3b8', 8);
          spawnText(nearLeft ? 150 : Game.stageW - 150, FLOOR_Y - 120, `🏃 ${e.displayName} → ${destM.icon} ${destM.name}`, '#fde047', 13);
        }
      }
    }

    // 1b. Proactive Incoming Hunters: bots from adjacent maps cross into player's map to chase/ambush! (every 3.5s)
    if (Game.tick % 210 === 0 && Game.savageWorld && Game.p1 && Game.p1.state !== STATES.KO) {
      const sw = Game.savageWorld;
      let localNow = 0;
      for (let i = 0; i < Game.enemies.length; i++) {
        if (Game.enemies[i].state !== STATES.KO && Game.enemies[i].mapId === curMapId) localNow++;
      }
      if (localNow < 6) {
        const nbCur = getWorldNeighbors(curMapId);
        const sides = [
          { id: nbCur.left,  enterX: 110,                facing: 1,  enterY: FLOOR_Y },
          { id: nbCur.right, enterX: Game.stageW - 110,  facing: -1, enterY: FLOOR_Y },
          { id: nbCur.up,    enterX: Math.max(180, Math.min(Game.stageW - 180, Game.p1.x + (Math.random() < 0.5 ? -260 : 260))), facing: 1, enterY: SKY_CEILING + 110 },
          { id: nbCur.down,  enterX: Math.max(180, Math.min(Game.stageW - 180, Game.p1.x + (Math.random() < 0.5 ? -260 : 260))), facing: -1, enterY: FLOOR_Y - 40 }
        ].filter(s => s.id && !sw.destroyedMaps.has(s.id));
        let entered = 0;
        for (let si = 0; si < sides.length && entered < 2 && localNow < 6; si++) {
          const s = sides[si];
          for (let ei = 0; ei < Game.enemies.length; ei++) {
            const b = Game.enemies[ei];
            if (b.state !== STATES.KO && b.mapId === s.id && Math.random() < 0.55) {
              const fromM = getMapById(s.id);
              b.mapId = curMapId;
              b.x = s.enterX; b.y = s.enterY; b.facing = s.facing; b.grounded = false;
              spawnHitSparks(b.x, b.y - 50, b.char.accent || '#fb923c', 10);
              spawnText(b.x, b.y - 125, `⚔️ ${b.displayName} FROM ${fromM.icon} ${fromM.name}!`, '#fb923c', 13);
              entered++; localNow++;
              break;
            }
          }
        }
      }
    }

    // 1c. Lightweight off-map bot-vs-bot skirmishes + frequent cross-map migration every 1.5s
    if (Game.tick % 90 === 0) {
      const byMap = Object.create(null);
      for (let i = 0; i < Game.enemies.length; i++) {
        const e = Game.enemies[i];
        if (e.state === STATES.KO || e.mapId === curMapId) continue;
        (byMap[e.mapId] = byMap[e.mapId] || []).push(e);
      }
      const sw = Game.savageWorld;
      for (const mId in byMap) {
        const arr = byMap[mId];
        if (arr.length >= 2) {
          // Pairwise skirmish: bots actively fight each other on other maps
          const a = arr[Math.floor(Math.random() * arr.length)];
          let b = arr[Math.floor(Math.random() * arr.length)];
          if (b === a) b = arr[(arr.indexOf(a) + 1) % arr.length];
          const dmgAB = Math.max(12, Math.round(a.stats.atk * (0.85 + Math.random() * 0.75)));
          const dmgBA = Math.max(12, Math.round(b.stats.atk * (0.85 + Math.random() * 0.75)));
          b.hp = Math.max(0, b.hp - dmgAB);
          a.hp = Math.max(0, a.hp - dmgBA);
          if (b.hp <= 0) handleKO(a, b);
          if (a.hp <= 0 && a.state !== STATES.KO) handleKO(b, a);
        }
        // Frequent map changing: even on populated maps, bots roam or flee to adjacent safe maps!
        if (sw && arr.length > 0 && Math.random() < (arr.length === 1 ? 0.72 : 0.34)) {
          const mover = arr.find(x => x.state !== STATES.KO && x.hp < x.maxHp * 0.45) || arr.find(x => x.state !== STATES.KO);
          if (mover) {
            const nb = getWorldNeighbors(mover.mapId);
            const safeNbs = [nb.left, nb.right, nb.up, nb.down].filter(id => id && !sw.destroyedMaps.has(id));
            if (safeNbs.length) {
              const targetNb = (safeNbs.includes(curMapId) && Math.random() < 0.45)
                ? curMapId
                : (safeNbs.find(id => byMap[id] && byMap[id].length > 0) || safeNbs[Math.floor(Math.random() * safeNbs.length)]);
              mover.mapId = targetNb;
              mover.x = targetNb === curMapId
                ? (Math.random() < 0.5 ? 140 : Game.stageW - 140)
                : (220 + Math.floor(Math.random() * (Game.stageW - 440)));
              mover.y = FLOOR_Y;
            }
          }
        }
      }
    }

    // 2. Battle Royale Map Destruction after delay (maps steadily collapse until 1 Final Arena remains!)
    const sw = Game.savageWorld;
    if (sw) {
      sw.elapsed += 1 / 60;
      if (sw.elapsed >= sw.startDelay && sw.destroyIdx < sw.destroyQueue.length) {
        if (!sw.warningMapId) {
          sw.nextTimer -= 1 / 60;
          if (sw.nextTimer <= 0) {
            sw.warningMapId = sw.destroyQueue[sw.destroyIdx];
            sw.warnLeft = sw.warnDuration;
            const wm = getMapById(sw.warningMapId);
            const isHere = sw.warningMapId === curMapId;
            SE.showBanner(isHere
              ? `⚠️ ${wm.icon} ${wm.name.toUpperCase()} COLLAPSING IN ${Math.ceil(sw.warnLeft)}s — EVACUATE!`
              : `⚠️ ${wm.icon} ${wm.name.toUpperCase()} DESTROYING IN ${Math.ceil(sw.warnLeft)}s!`, 64);
          }
        } else {
          sw.warnLeft -= 1 / 60;
          if (sw.warnLeft <= 0) {
            const deadId = sw.warningMapId;
            sw.destroyedMaps.add(deadId);
            sw.warningMapId = null;
            sw.destroyIdx++;
            sw.nextTimer = sw.interval;
            const dm = getMapById(deadId);
            const safeLeft = Math.max(1, SE.MAPS.length - sw.destroyedMaps.size);
            SE.showBanner(`💥 ${dm.icon} ${dm.name.toUpperCase()} DESTROYED! (${safeLeft}/${SE.MAPS.length} Maps Safe)`, 68);
            if (window.AudioEngine) window.AudioEngine.play('guardBreak');
            // Evacuate bots on the destroyed map toward safe maps (a few low-HP bots fall to the storm)
            const nextSafeId = getSafeSavageMapId(deadId);
            for (let i = 0; i < Game.enemies.length; i++) {
              const e = Game.enemies[i];
              if (e.state === STATES.KO || e.mapId !== deadId) continue;
              if (e.hp < e.maxHp * 0.25 && Math.random() < 0.45) {
                e.hp = 0; handleKO(null, e);
              } else {
                e.mapId = (safeLeft === 1) ? sw.finalMapId : nextSafeId;
                e.x = 240 + Math.floor(Math.random() * (Game.stageW - 480));
                e.y = FLOOR_Y;
              }
            }
            // If only the Final Safe Map remains, gather all stragglers there & trigger shrinking arena storm!
            if (safeLeft <= 1) {
              const fm = getMapById(sw.finalMapId);
              SE.showBanner(`🔥 FINAL ARENA: ${fm.icon} ${fm.name.toUpperCase()} — STORM CLOSING IN!`, 84);
              for (let i = 0; i < Game.enemies.length; i++) {
                const e = Game.enemies[i];
                if (e.state !== STATES.KO && e.mapId !== sw.finalMapId) {
                  e.mapId = sw.finalMapId;
                  e.x = 300 + Math.floor(Math.random() * (Game.stageW - 600));
                  e.y = FLOOR_Y;
                }
              }
              if (Game.savageCollapse) Game.savageCollapse.active = true;
            }
          }
        }
      }
      // If player is standing on an already-destroyed map: open emergency escape Rift & tick storm damage!
      if (sw.destroyedMaps.has(curMapId)) {
        if (!Game.downRift || !Game.downRift.open) {
          const escId = getSafeSavageMapId(curMapId);
          Game.downRift = { x: Math.max(300, Math.min(Game.stageW - 300, Game.p1.x)), w: 148, hp: 0, maxHp: 3, open: true, openTimer: 0, target: escId, hitCd: 0 };
        }
        if (Game.tick % 60 === 0 && Game.p1 && Game.p1.state !== STATES.KO) {
          const sdmg = Math.max(14, Math.round(Game.p1.maxHp * 0.035));
          Game.p1.hp = Math.max(0, Game.p1.hp - sdmg); Game.p1.flashFrames = 6;
          spawnText(Game.p1.x, Game.p1.y - 130, `☠ DESTROYED ZONE -${sdmg}`, '#fb7185', 14);
          if (Game.p1.hp <= 0) handleKO(null, Game.p1);
        }
      }
    }

    // 3. Final Arena Horizontal Shrinking Storm (active once final map is reached or after long delay)
    const storm = Game.savageCollapse;
    if (storm && (storm.active || (sw && sw.elapsed >= storm.startAfter))) {
      storm.elapsed += 1 / 60;
      const t = Math.min(1, storm.elapsed / storm.duration);
      const half = storm.startHalf + (storm.endHalf - storm.startHalf) * t;
      storm.currentHalf = half;
      const hurtOutside = (f) => {
        if (!f || f.state === STATES.KO || !isOnCurrentMap(f) || Math.abs(f.x - storm.center) <= half) return;
        if (Game.tick % 40 === 0) {
          const dmg = Math.max(10, Math.round(f.maxHp * 0.022));
          f.hp = Math.max(0, f.hp - dmg); f.flashFrames = 5;
          spawnText(f.x, f.y - 115, '☠ STORM -' + dmg, '#fb7185', 13);
          if (f.hp <= 0) handleKO(null, f);
        }
      };
      hurtOutside(Game.p1);
      for (let si = 0; si < Game.enemies.length; si++) hurtOutside(Game.enemies[si]);
    }
  }

  /* Non-allocating body separation (same map only in Savage!) */
  const p1 = Game.p1;
  for (let i = 0; i < Game.enemies.length; i++) {
    const b = Game.enemies[i]; if (b.state === STATES.KO || !isOnCurrentMap(b)) continue;
    if (p1.state !== STATES.KO) {
      const dx = b.x - p1.x;
      const solo = Game.mode === 'CAMPAIGN';
      if (Math.abs(dx) < (solo ? 72 : 56) && Math.abs(p1.y - b.y) < 76 && (solo || p1.state !== STATES.DASH)) {
        const push = ((solo ? 72 : 56) - Math.abs(dx)) * 0.45, sign = dx >= 0 ? 1 : -1;
        const mine = solo ? push : push * 0.2, theirs = solo ? push : push * 1.8;
        if (Game.mode !== 'SAVAGE') p1.x = Math.max(54, Math.min(Game.stageW - 54, p1.x - sign * mine));
        else p1.x -= sign * mine;
        b.x = Math.max(54, Math.min(Game.stageW - 54, b.x + sign * theirs));
      }
    }
    for (let j = i + 1; j < Game.enemies.length; j++) {
      const c = Game.enemies[j]; if (c.state === STATES.KO || !isOnCurrentMap(c)) continue;
      const dx = c.x - b.x;
      if (Math.abs(dx) < 60 && Math.abs(b.y - c.y) < 76) {
        const push = (60 - Math.abs(dx)) * 0.45, sign = dx >= 0 ? 1 : -1;
        b.x = Math.max(54, Math.min(Game.stageW - 54, b.x - sign * push));
        c.x = Math.max(54, Math.min(Game.stageW - 54, c.x + sign * push));
      }
    }
  }

  for (let i = 0; i < POOL_PROJ.length; i++) {
    const pr = POOL_PROJ[i]; if (!pr.active) continue;
    pr.x += pr.vx; pr.y += pr.vy; pr.life--;
    if (pr.boomerang && !pr.back && pr.life < pr.maxLife * 0.55) { pr.back = true; pr.vx = -pr.vx; pr.hitIds.clear(); }
    const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
    if (pr.owner === 0) smashCratesInBox(box, pr.ownerRef);
    const targets = getValidTargetsFor(pr.ownerRef || (pr.owner === 0 ? Game.p1 : Game.enemies[0]));
    for (let j = 0; j < targets.length; j++) {
      const tg = targets[j]; if (tg.state === STATES.KO || pr.hitIds.has(tg.uid)) continue;
      if (rectOverlap(box, tg.getHurtbox())) {
        if ((tg.parryWindow > 0 && (tg.state === STATES.BLOCK || tg.parryActiveTimer > 0)) || tg.counterTimer > 0) {
          pr.owner = tg.slot; pr.ownerRef = tg; pr.vx = -pr.vx * 1.4; pr.dmg *= 1.55; pr.hitIds.clear(); pr.life = 85;
          tg.parryWindow = 0; tg.parryActiveTimer = 0; tg.parryLockCd = 0; tg.addMeter(18);
          SE.SFX.parry(); spawnHitSparks(pr.x, pr.y, '#fde047', 12); spawnText(tg.x, tg.y - 135, 'REFLECTED!', '#fde047', 19);
          break;
        }
        pr.hitIds.add(tg.uid);
        applyDamage(pr.ownerRef, tg, pr.dmg, pr.kind === 'bolt' || pr.kind === 'echo', false, null, { isSkill: true });
        if (!pr.pierce) { pr.active = false; break; }
      }
    }
    if (pr.life <= 0 || pr.x < -60 || pr.x > Game.stageW + 60 || pr.y > FLOOR_Y + 25) pr.active = false;
  }

  for (let i = 0; i < POOL_ZONES.length; i++) {
    const z = POOL_ZONES[i]; if (!z.active) continue;
    z.life--;
    if (z.follow && z.ownerRef) { z.x = z.ownerRef.x; z.y = z.ownerRef.y - 60; }
    const targets = getValidTargetsFor(z.ownerRef || (z.owner === 0 ? Game.p1 : Game.enemies[0]));
    for (let j = 0; j < targets.length; j++) {
      const tg = targets[j]; if (tg.state === STATES.KO) continue;
      if (Math.abs(tg.x - z.x) < z.r && Math.abs((tg.y - 50) - z.y) < 130) {
        if (z.pull > 0) tg.x += Math.sign(z.x - tg.x) * z.pull;
        if (z.kind === 'poison' && z.ownerRef?.char.id === 'kage' && z.ownerRef.stats.tree?.branch === 'a') tg.chillTimer = Math.max(tg.chillTimer, 20);
        if (z.life % z.tickEvery === 0) {
          const meta = { isSkill: true, drain: z.kind === 'lotus' ? 0.28 : 0, launch: z.kind === 'spikes' ? -12 : 0 };
          applyDamage(z.ownerRef, tg, z.dmg, z.kind === 'shockwave' || z.kind === 'geyser', z.kind === 'spikes', null, meta);
        }
      }
    }
    if (z.life <= 0) z.active = false;
  }

  for (let i = 0; i < POOL_PICKUPS.length; i++) {
    const pk = POOL_PICKUPS[i]; if (!pk.active) continue;
    pk.life--; pk.y += pk.vy;
    const gY = getGroundBelow(pk.x, pk.y) - 14;
    if (pk.y < gY) pk.vy += 0.55; else { pk.y = gY; pk.vy = 0; }
    // In SAVAGE Mode, EVERY character (player AND AI bots!) can pick up buffs & heals — zero per-frame array alloc!
    SAVAGE_COLLECTORS.length = 0;
    if (Game.p1) SAVAGE_COLLECTORS.push(Game.p1);
    if (Game.mode === 'SAVAGE') {
      const aliveE = getAliveEnemies();
      for (let ei = 0; ei < aliveE.length; ei++) {
        if (isOnCurrentMap(aliveE[ei])) SAVAGE_COLLECTORS.push(aliveE[ei]);
      }
    }
    const collectors = SAVAGE_COLLECTORS;
    for (let ci = 0; ci < collectors.length; ci++) {
      const colF = collectors[ci];
      if (!colF || colF.state === STATES.KO) continue;
      if (Math.abs(pk.x - colF.x) < 58 && Math.abs(pk.y - (colF.y - 50)) < 90) {
        pk.active = false;
        const sd = (SE.STAT_DROPS || []).find(d => d.kind === pk.kind);
        if (sd) {
          if (colF.slot === 0) applyStatDrop(colF, sd);
          else {
            if (sd.stat === 'atk') colF.stats.atk = Math.round(colF.stats.atk * (1 + sd.val));
            else if (sd.stat === 'hp') { colF.maxHp = Math.round(colF.maxHp * (1 + sd.val)); colF.hp = Math.min(colF.maxHp, colF.hp + Math.round(colF.maxHp * 0.14)); }
            else if (sd.stat === 'spd') colF.stats.spdMult *= (1 + sd.val);
            else colF.addMeter(25);
            spawnText(colF.x, colF.y - 118, colF.char.name + ' ' + sd.short + '!', sd.color, 13);
          }
        } else if (pk.kind === 'hp') {
          if (colF.slot === 0) SE.SFX.heal();
          const h = Math.round(colF.maxHp * 0.24); colF.hp = Math.min(colF.maxHp, colF.hp + h);
          spawnText(colF.x, colF.y - 120, `+${h} HP`, '#34d399', 16);
        } else if (pk.kind === 'vial' && colF.slot === 0) {
          SE.SFX.heal(); SE.save.potions.blood = Math.min(99, SE.save.potions.blood + 1); scheduleSave(); spawnText(colF.x, colF.y - 120, '+1 BLOOD VIAL!', '#fb7185', 17); SE.UI.updateFightHUD(true);
        } else {
          if (colF.slot === 0) SE.SFX.heal();
          colF.addMeter(35); spawnText(colF.x, colF.y - 120, '+35 ENERGY', '#e879f9', 15);
        }
        break;
      }
    }
    if (pk.life <= 0) pk.active = false;
  }

  updateDynamicCamera();
  if (Game.tick % (isMobile ? 5 : 3) === 0) SE.UI.updateFightHUD(false);
}

function updateDynamicCamera() {
  // Keep the player's hero in the middle of the screen (both axes).
  const p = Game.p1;
  const baseScale = Math.min(vw / 960, vh / VIEW_H);
  let targetZoom = 0.85;
  if (Game.mode === 'CAMPAIGN' && Game.enemies[0]) {
    // zoom out as the opponent moves away, so they stay in view while the hero stays centred
    const reach = Math.abs(p.x - Game.enemies[0].x) + 110;
    const rise = Math.abs(p.y - Game.enemies[0].y) + 90;
    targetZoom = Math.min(1.00, Math.max(0.68, Math.min(vw / (2 * reach * baseScale), vh / (2 * rise * baseScale))));
  }
  const blend = 1 - Math.exp(-8.5 / 60);
  Camera.zoom += (targetZoom - Camera.zoom) * blend;
  const worldScale = baseScale * Camera.zoom;
  const floorScreenY = (vh > vw * 1.08) ? (vh * 0.65) : (vh * 0.84);
  const targetY = (p.y - 48 - FLOOR_Y) - (vh * 0.5 - floorScreenY) / worldScale;
  Camera.x += (p.x - Camera.x) * (1 - Math.exp(-14 / 60));
  Camera.y += (targetY - Camera.y) * (1 - Math.exp(-12 / 60));
}

/* ============================================================================
   8. TALL 2D ARENA RENDERER, HALF-FIELD TRANSFORMATION VFX & MINIMAP
   ============================================================================ */
function drawWorldBackdrop(map, worldScale, floorScreenY) {
  if (window.Maps2D) { window.Maps2D.drawBackdrop(ctx, vw, vh, map, worldScale, floorScreenY, Camera, Game, ENV_PARTICLES, FLOOR_Y); return; }
  const skyKey = `${map.id}_${Math.round(floorScreenY)}`;
  if (cachedSkyKey !== skyKey) {
    cachedSkyKey = skyKey;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(120, floorScreenY));
    grad.addColorStop(0, map.sky[0]); grad.addColorStop(0.56, map.sky[1]); grad.addColorStop(1, map.sky[2]);
    cachedSkyGrad = grad;
  }
  ctx.fillStyle = cachedSkyGrad; ctx.fillRect(0, 0, vw, vh);

  if (Game.p1?.transformed && Game.mode !== 'LOBBY') {
    ctx.fillStyle = Game.p1.char.tfAccent; ctx.globalAlpha = 0.08 + Math.sin(Game.tick * 0.08) * 0.03;
    ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1;
  }
  if (Game.stasisTimer > 0) { ctx.fillStyle = 'rgba(88,28,135,0.24)'; ctx.fillRect(0, 0, vw, vh); }

  const moonX = vw * 0.5 - ((Camera.x - Game.stageW * 0.5) * 0.008) % (vw * 0.4);
  const moonR = Math.min(vw, vh) * 0.13;
  const moonY = Math.max(moonR + 20, floorScreenY * 0.34 - Camera.y * 0.12);
  ctx.save(); ctx.fillStyle = map.orb; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2); ctx.fill();
  if (map.arch === 'astral' || map.arch === 'eternity') { ctx.fillStyle = map.sky[0]; ctx.beginPath(); ctx.arc(moonX, moonY, moonR * 0.84, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = map.orb;
  for (let i = 0; i < Game.clouds.length; i++) {
    const cl = Game.clouds[i], cx = cl.x - ((Camera.x * 0.08) % vw), cy = floorScreenY - 260 + cl.y * 0.45 - Camera.y * 0.32;
    ctx.globalAlpha = cl.alpha;
    ctx.beginPath(); ctx.ellipse(cx, cy, cl.w * 0.5, cl.h * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - cl.w * 0.28, cy + 5, cl.w * 0.34, cl.h * 0.36, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cl.w * 0.28, cy + 6, cl.w * 0.36, cl.h * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  const realFloorY = floorScreenY - Camera.y * worldScale;
  const mOff = -((Camera.x * 0.18) % vw);
  ctx.fillStyle = map.fg; ctx.globalAlpha = 0.42;
  for (let rep = -1; rep <= 1; rep++) {
    const bx = mOff + rep * vw;
    if (map.arch === 'buildings') {
      for (let b = 0; b < 9; b++) {
        const bw = vw / 9, bh = 110 + ((b * 73) % 190);
        ctx.fillRect(bx + b * bw + 4, realFloorY - bh, bw - 8, bh);
      }
    } else if (map.arch === 'jungle') {
      for (let t = 0; t < 7; t++) {
        const tx = bx + t * (vw / 7) + 40, th = 140 + ((t * 53) % 110);
        ctx.fillRect(tx - 10, realFloorY - th, 20, th);
        ctx.beginPath(); ctx.arc(tx, realFloorY - th, 55 + (t % 3) * 16, 0, Math.PI * 2); ctx.fill();
      }
    } else if (map.arch === 'clouds') {
      for (let c = 0; c < 6; c++) {
        const cx = bx + c * (vw / 6) + 60, cy = realFloorY - 40 - (c % 3) * 55;
        ctx.beginPath(); ctx.ellipse(cx, cy, 95, 34, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (map.arch === 'seasand') {
      ctx.beginPath(); ctx.moveTo(bx, realFloorY);
      ctx.quadraticCurveTo(bx + vw * 0.25, realFloorY - 90, bx + vw * 0.5, realFloorY - 28);
      ctx.quadraticCurveTo(bx + vw * 0.75, realFloorY - 110, bx + vw, realFloorY); ctx.closePath(); ctx.fill();
    } else if (map.arch === 'desert') {
      for (let p = 0; p < 3; p++) {
        const px = bx + p * (vw / 3) + 40;
        ctx.beginPath(); ctx.moveTo(px, realFloorY); ctx.lineTo(px + 115, realFloorY - 190 - (p % 2) * 45); ctx.lineTo(px + 230, realFloorY); ctx.closePath(); ctx.fill();
      }
    } else if (map.arch === 'heaven') {
      for (let p = 0; p < 6; p++) {
        const px = bx + p * (vw / 6) + 30;
        ctx.fillRect(px, realFloorY - 220, 26, 220);
        ctx.fillRect(px - 10, realFloorY - 230, 46, 12);
      }
    } else {
      ctx.beginPath(); ctx.moveTo(bx, realFloorY);
      ctx.lineTo(bx + vw*0.18, realFloorY - 210); ctx.lineTo(bx + vw*0.38, realFloorY - 110);
      ctx.lineTo(bx + vw*0.58, realFloorY - 255); ctx.lineTo(bx + vw*0.80, realFloorY - 135);
      ctx.lineTo(bx + vw, realFloorY); ctx.closePath(); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(vw * 0.5, floorScreenY); ctx.scale(worldScale, worldScale); ctx.translate(-Camera.x, -FLOOR_Y - Camera.y);
  const startA = Math.max(0, Math.floor((Camera.x - 1200) / 480) * 480), endA = Math.min(Game.stageW, Camera.x + 1200);
  for (let x = startA; x <= endA; x += 480) {
    ctx.fillStyle = map.fg; ctx.globalAlpha = 0.65;
    if (map.arch === 'buildings') { ctx.fillRect(x, 120, 108, 336); ctx.fillStyle = map.particle; ctx.globalAlpha = 0.6; ctx.fillRect(x+14, 148, 80, 6); ctx.fillRect(x+14, 178, 56, 6); ctx.fillRect(x+14, 208, 72, 6); }
    else if (map.arch === 'ice' || map.arch === 'crystal') { ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x+32, 175); ctx.lineTo(x+72, 240); ctx.lineTo(x+96, 190); ctx.lineTo(x+126, FLOOR_Y); ctx.fill(); }
    else if (map.arch === 'lava' || map.arch === 'hell') { ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x+20, 190); ctx.lineTo(x+52, 260); ctx.lineTo(x+90, 160); ctx.lineTo(x+120, FLOOR_Y); ctx.fill(); }
    else if (map.arch === 'jungle') { ctx.fillRect(x+44, 180, 22, 276); ctx.beginPath(); ctx.arc(x+55, 180, 68, 0, Math.PI*2); ctx.fill(); }
    else if (map.arch === 'seasand') { ctx.fillRect(x+48, 210, 14, 246); ctx.beginPath(); ctx.ellipse(x+55, 206, 62, 16, -0.25, 0, Math.PI*2); ctx.fill(); }
    else if (map.arch === 'heaven') { ctx.fillRect(x+20, 160, 20, 296); ctx.fillRect(x+86, 160, 20, 296); ctx.beginPath(); ctx.arc(x+63, 165, 44, Math.PI, 0); ctx.lineWidth = 14; ctx.strokeStyle = map.fg; ctx.stroke(); }
    else if (map.arch === 'crypt') { ctx.beginPath(); ctx.moveTo(x+20, FLOOR_Y); ctx.lineTo(x+20, 280); ctx.arc(x+56, 280, 36, Math.PI, 0); ctx.lineTo(x+92, FLOOR_Y); ctx.fill(); }
    else { ctx.fillRect(x, 215, 14, 241); ctx.fillRect(x+104, 215, 14, 241); ctx.fillRect(x-22, 212, 162, 14); ctx.fillRect(x-8, 240, 134, 9); }
  }
  ctx.restore();

  ctx.fillStyle = map.particle; ctx.globalAlpha = 0.42;
  for (let i = 0; i < ENV_PARTICLES.length; i++) { const ep = ENV_PARTICLES[i]; ctx.fillRect(ep.nx * vw, ep.ny * vh, ep.s, ep.s); }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#090c14'; ctx.fillRect(0, realFloorY, vw, Math.max(0, vh - realFloorY + 60));
  ctx.fillStyle = map.sky[2]; ctx.globalAlpha = 0.52; ctx.fillRect(0, realFloorY, vw, 3);
  ctx.globalAlpha = 1;
}

function drawVisiblePlatformsAndCrates(map) {
  const c0 = Math.max(0, Math.floor((Camera.x - 1150) / CHUNK_SIZE));
  const c1 = Math.min(Game.chunks.length - 1, Math.floor((Camera.x + 1150) / CHUNK_SIZE));
  const tk = Game.tick;
  for (let c = c0; c <= c1; c++) {
    const arr = Game.chunks[c];
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i]; if (p._drawTick === tk) continue; p._drawTick = tk;
      const x = p.x, y = p.y, w = p.w, h = p.h, cx = x + w * 0.5;
      ctx.save();
      if (p.kind === 'jumpPad') {
        MapGimmicks.draw(ctx, p, tk);

      } else if (p.kind === 'treeCanopy' || p.kind === 'vineBranch') {
        // JUNGLE: Walkable giant tree trunk + lush emerald canopy + hanging vines
        if (y > FLOOR_Y - 560) {
          ctx.fillStyle = '#4a2e16';
          ctx.fillRect(cx - 16, y + 10, 32, Math.max(0, FLOOR_Y - y - 10));
          ctx.fillStyle = '#2d1a0b';
          ctx.fillRect(cx - 5, y + 14, 9, Math.max(0, FLOOR_Y - y - 14));
        }
        // Thick branch under canopy
        ctx.fillStyle = '#5c3818';
        ctx.fillRect(x + 12, y + 10, w - 24, 12);
        // Layered leafy canopy puffs you walk on top of
        ctx.fillStyle = '#14532d';
        ctx.beginPath(); ctx.roundRect(x, y + 2, w, 20, 10); ctx.fill();
        ctx.fillStyle = '#16a34a';
        for (let k = 0; k < 5; k++) {
          const lx = x + 22 + k * ((w - 44) / 4);
          ctx.beginPath(); ctx.arc(lx, y + 7, 16 + (k % 2) * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#4ade80'; ctx.globalAlpha = 0.75;
        ctx.fillRect(x + 10, y, w - 20, 4);
        // Hanging jungle vines
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
        for (let v = 0; v < 3; v++) {
          const vx = x + 26 + v * ((w - 52) / 2), sway = Math.sin(tk * 0.04 + v + x * 0.01) * 6;
          ctx.beginPath(); ctx.moveTo(vx, y + 18); ctx.quadraticCurveTo(vx + sway, y + 44, vx + sway * 1.4, y + 66); ctx.stroke();
        }

      } else if (p.kind === 'mossLog') {
        // JUNGLE: Walkable mossy fallen tree trunk
        ctx.fillStyle = '#5c3818';
        ctx.beginPath(); ctx.roundRect(x, y + 4, w, 22, 10); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.roundRect(x + 6, y, w - 12, 9, 5); ctx.fill();
        ctx.fillStyle = '#86efac'; ctx.globalAlpha = 0.7; ctx.fillRect(x + 12, y + 1, w - 24, 3);

      } else if (p.kind === 'cloudBank') {
        // SKY CLOUDS: Soft fluffy multi-puff cloud platforms (zero iron racks!)
        ctx.fillStyle = 'rgba(186,230,253,0.45)';
        ctx.beginPath(); ctx.roundRect(x + 8, y + 10, w - 16, 20, 12); ctx.fill();
        ctx.fillStyle = '#f8fafc';
        const puffs = 6;
        for (let k = 0; k < puffs; k++) {
          const px = x + 22 + k * ((w - 44) / (puffs - 1));
          const pr = (k === 0 || k === puffs - 1) ? 16 : (20 + (k % 2) * 5);
          ctx.beginPath(); ctx.arc(px, y + 12, pr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#fef08a'; ctx.globalAlpha = 0.65;
        ctx.fillRect(x + 18, y + 1, w - 36, 3);

      } else if (p.kind === 'haloDisc' || p.kind === 'marbleArch') {
        // HEAVEN: Radiant golden halo rings & fluted white marble platforms
        if (p.kind === 'marbleArch' && y > FLOOR_Y - 400) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x + 16, y + 16, 18, Math.max(0, FLOOR_Y - y - 16));
          ctx.fillRect(x + w - 34, y + 16, 18, Math.max(0, FLOOR_Y - y - 16));
        }
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.roundRect(x, y + 2, w, 16, 8); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(x + 2, y + 2, w - 4, 15, 7); ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.globalAlpha = 0.32 + Math.sin(tk * 0.08 + x) * 0.14;
        ctx.beginPath(); ctx.ellipse(cx, y + 10, w * 0.52, 13, 0, 0, Math.PI * 2); ctx.fill();

      } else if (p.kind === 'voidShard' || p.kind === 'riftRing') {
        // VOID: Shattered floating obsidian reality shards & neon-violet rift rings
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.moveTo(x, y + 4); ctx.lineTo(x + 18, y); ctx.lineTo(x + w - 18, y); ctx.lineTo(x + w, y + 6);
        ctx.lineTo(x + w * 0.75, y + 28); ctx.lineTo(cx, y + 36); ctx.lineTo(x + w * 0.24, y + 24);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = p.kind === 'riftRing' ? '#e879f9' : '#818cf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + w - 8, y + 2); ctx.stroke();
        if (p.kind === 'riftRing') {
          ctx.globalAlpha = 0.55; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx, y + 12, w * 0.52, 8, 0, 0, Math.PI * 2); ctx.stroke();
        }

      } else if (p.kind === 'bambooBridge' || p.kind === 'pagodaRoof') {
        // BAMBOO: Lashed green bamboo stalk walkways & curved crimson pagoda eaves
        if (p.kind === 'pagodaRoof') {
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath(); ctx.moveTo(x - 18, y + 18); ctx.quadraticCurveTo(cx, y - 10, x + w + 18, y + 18);
          ctx.lineTo(x + w, y + 22); ctx.lineTo(x, y + 22); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fde047'; ctx.fillRect(x + 4, y + 1, w - 8, 3);
        } else {
          if (y > FLOOR_Y - 380) {
            ctx.fillStyle = '#15803d';
            ctx.fillRect(x + 14, y + 10, 9, Math.max(0, FLOOR_Y - y - 10));
            ctx.fillRect(x + w - 23, y + 10, 9, Math.max(0, FLOOR_Y - y - 10));
          }
          ctx.fillStyle = '#22c55e';
          ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
          ctx.fillStyle = '#14532d';
          for (let n = x + 28; n < x + w - 16; n += 32) ctx.fillRect(n, y, 3, 13);
          ctx.fillStyle = '#bbf7d0'; ctx.globalAlpha = 0.7; ctx.fillRect(x + 6, y + 1, w - 12, 3);
        }

      } else if (p.kind === 'iceShelf' || p.kind === 'glacierArch') {
        // ICE: Translucent glacier shelves with hanging crystalline icicles
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath(); ctx.roundRect(x, y, w, 16, 6); ctx.fill();
        ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x + 6, y, w - 12, 4);
        ctx.fillStyle = '#7dd3fc';
        for (let ic = x + 16; ic < x + w - 16; ic += 26) {
          const ih = 14 + ((ic * 7) % 18);
          ctx.beginPath(); ctx.moveTo(ic - 5, y + 15); ctx.lineTo(ic + 5, y + 15); ctx.lineTo(ic, y + 15 + ih); ctx.closePath(); ctx.fill();
        }

      } else if (p.kind === 'magmaSlab' || p.kind === 'obsidianSpire') {
        // LAVA: Cracked volcanic basalt slabs with glowing molten magma underside
        ctx.fillStyle = '#1c1917';
        ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 12, y); ctx.lineTo(x + w - 12, y); ctx.lineTo(x + w, y + 6);
        ctx.lineTo(x + w - 16, y + 24); ctx.lineTo(x + 16, y + 24); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + 14, y + 22); ctx.lineTo(x + w - 14, y + 22); ctx.stroke();
        ctx.fillStyle = '#fb923c'; ctx.globalAlpha = 0.8; ctx.fillRect(x + 10, y, w - 20, 3);

      } else if (p.kind === 'boneBridge' || p.kind === 'demonAltar') {
        // HELL: Brimstone demon altars & chained bone-rib walkways
        ctx.fillStyle = '#450a0a';
        ctx.beginPath(); ctx.roundRect(x, y + 2, w, 18, 5); ctx.fill();
        ctx.fillStyle = '#e7e5e4';
        for (let r = x + 14; r < x + w - 14; r += 24) ctx.fillRect(r, y + 4, 8, 12);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(x + 4, y, w - 8, 3);

      } else if (p.kind === 'palmCanopy' || p.kind === 'oasisPalm') {
        // SEASAND / DESERT: Walkable curved palm tree trunks & sweeping green frond canopies
        if (y > FLOOR_Y - 520) {
          ctx.strokeStyle = '#92400e'; ctx.lineWidth = 18; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cx, FLOOR_Y); ctx.quadraticCurveTo(cx - 24, (FLOOR_Y + y) * 0.5, cx, y + 10); ctx.stroke();
        }
        ctx.fillStyle = '#15803d';
        ctx.beginPath(); ctx.ellipse(cx, y + 8, w * 0.52, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.ellipse(cx, y + 4, w * 0.46, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.beginPath(); ctx.arc(cx - 8, y + 14, 6, 0, Math.PI * 2); ctx.arc(cx + 8, y + 14, 6, 0, Math.PI * 2); ctx.fill();

      } else if (p.kind === 'woodDock') {
        // SEASAND: Weathered coastal wooden pier
        if (y > FLOOR_Y - 300) {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(x + 16, y + 12, 12, Math.max(0, FLOOR_Y - y - 12));
          ctx.fillRect(x + w - 28, y + 12, 12, Math.max(0, FLOOR_Y - y - 12));
        }
        ctx.fillStyle = '#b45309'; ctx.fillRect(x, y, w, 13);
        ctx.fillStyle = '#fde68a'; ctx.globalAlpha = 0.65; ctx.fillRect(x, y, w, 3);

      } else if (p.kind === 'neonCatwalk' || p.kind === 'holoSign' || p.kind === 'rooftop') {
        // BUILDINGS (OVERDRIVE): Sleek cyber neon catwalks & holographic billboards
        ctx.fillStyle = '#0f172a'; ctx.fillRect(x, y, w, 15);
        ctx.strokeStyle = p.kind === 'holoSign' ? '#f43f5e' : '#22d3ee';
        ctx.lineWidth = 2.5; ctx.strokeRect(x + 1, y + 1, w - 2, 13);
        ctx.fillStyle = p.kind === 'holoSign' ? '#fda4af' : '#67e8f9';
        ctx.fillRect(x + 6, y, w - 12, 3);

      } else if (p.kind === 'toriiBeam' || p.kind === 'cliffLedge' || p.kind === 'pineCanopy') {
        // MOUNTAINS: Crimson Torii gate beams, alpine cliff shelves & snow-dusted pines
        if (p.kind === 'toriiBeam') {
          if (y > FLOOR_Y - 400) {
            ctx.fillStyle = '#991b1b';
            ctx.fillRect(x + 22, y + 14, 14, Math.max(0, FLOOR_Y - y - 14));
            ctx.fillRect(x + w - 36, y + 14, 14, Math.max(0, FLOOR_Y - y - 14));
          }
          ctx.fillStyle = '#dc2626'; ctx.fillRect(x - 10, y, w + 20, 12);
          ctx.fillStyle = '#1c1917'; ctx.fillRect(x - 12, y - 3, w + 24, 4);
        } else if (p.kind === 'pineCanopy') {
          if (y > FLOOR_Y - 520) { ctx.fillStyle = '#451a03'; ctx.fillRect(cx - 10, y + 12, 20, Math.max(0, FLOOR_Y - y - 12)); }
          ctx.fillStyle = '#065f46';
          ctx.beginPath(); ctx.moveTo(x - 8, y + 22); ctx.lineTo(cx, y - 8); ctx.lineTo(x + w + 8, y + 22); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(x + 12, y, w - 24, 4);
        } else {
          ctx.fillStyle = '#334155';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 18, y + 26); ctx.lineTo(x + 18, y + 26); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#94a3b8'; ctx.fillRect(x, y, w, 4);
        }

      } else if (p.kind === 'crystalCluster' || p.kind === 'prismBridge') {
        // CRYSTAL: Shimmering faceted amethyst & cyan crystal ledges
        ctx.fillStyle = '#581c87';
        ctx.beginPath(); ctx.moveTo(x, y + 5); ctx.lineTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.lineTo(x + w, y + 6);
        ctx.lineTo(x + w - 20, y + 22); ctx.lineTo(cx, y + 30); ctx.lineTo(x + 20, y + 22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e879f9'; ctx.globalAlpha = 0.85; ctx.fillRect(x + 10, y, w - 20, 4);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();

      } else if (p.kind === 'sandRuin') {
        // DESERT: Carved golden sandstone temple lintels
        ctx.fillStyle = '#a16207'; ctx.fillRect(x, y, w, 18);
        ctx.fillStyle = '#eab308'; ctx.fillRect(x + 4, y, w - 8, 4);
        ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.5;
        for (let b = x + 36; b < x + w - 12; b += 36) { ctx.beginPath(); ctx.moveTo(b, y); ctx.lineTo(b, y + 18); ctx.stroke(); }

      } else if (p.kind === 'cryptTomb' || p.kind === 'spectralLedge') {
        // CRYPT: Gothic carved stone tombs & ghostly emerald spectral ledges
        ctx.fillStyle = p.kind === 'spectralLedge' ? 'rgba(16,185,129,0.34)' : '#1f2937';
        ctx.beginPath(); ctx.roundRect(x, y, w, 18, 6); ctx.fill();
        ctx.strokeStyle = p.kind === 'spectralLedge' ? '#34d399' : '#6b7280';
        ctx.lineWidth = 2.2; ctx.stroke();
        ctx.fillStyle = p.kind === 'spectralLedge' ? '#a7f3d0' : '#9ca3af';
        ctx.fillRect(x + 8, y, w - 16, 3);

      } else {
        // Fallback clean ledge
        ctx.fillStyle = map.rock || '#334155'; ctx.fillRect(x, y, w, 14);
        ctx.fillStyle = map.particle || '#38bdf8'; ctx.fillRect(x, y, w, 3);
      }
      ctx.restore();
    }

    const crates = Game.crateChunks[c] || [];
    for (let i = 0; i < crates.length; i++) {
      const cr = crates[i]; if (!cr.alive) continue;
      ctx.fillStyle = '#451a03'; ctx.fillRect(cr.x, cr.y - cr.h, cr.w, cr.h);
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.strokeRect(cr.x + 1, cr.y - cr.h + 1, cr.w - 2, cr.h - 2);
    }
  }
}

function getFighterPose(f) {
  const t = Game.tick * 0.10 * f.getCadenceScale();
  let torsoLean = 0.12, headTilt = 0, lArm = 0.7, lFore = -1.2, rArm = -0.35, rFore = -0.9;
  let lLeg = 0.32, lKnee = 0.15, rLeg = -0.36, rKnee = 0.25, bob = Math.sin(t) * 3;
  if (f.transformed && f.char.tfStyle === 'float') bob -= 18 + Math.sin(t * 1.4) * 5;
  if (f.state === STATES.WALK) { const s = Math.sin(t * (f.runFrames > 20 ? 3.0 : 2.2)); torsoLean = f.runFrames > 20 ? 0.44 : 0.22; lLeg = s*0.72; rLeg = -s*0.72; lKnee = Math.max(0.1,-s*0.6); rKnee = Math.max(0.1,s*0.6); lArm = 0.5-s*0.5; rArm = -0.5+s*0.5; bob = Math.abs(s)*-5; }
  else if (f.state === STATES.JUMP) { torsoLean = 0.28; lLeg = 0.65; lKnee = 0.95; rLeg = -0.45; rKnee = 0.85; rArm = -1.3; }
  else if (f.state === STATES.DASH) { torsoLean = 0.78; lArm = 1.35; rArm = -1.25; lLeg = 0.95; rLeg = -0.75; bob = 12; }
  else if (f.state === STATES.BLOCK) { torsoLean = -0.05; rArm = -1.25; rFore = -1.3; lArm = -0.8; lFore = -1.2; bob = 8; }
  else if (f.state === STATES.HITSTUN) { torsoLean = -0.48; headTilt = -0.35; rArm = 0.6; lArm = 0.9; lLeg = 0.4; rLeg = -0.5; }
  else if (f.state === STATES.TRANSFORM) { torsoLean = -0.18; rArm = -2.1; rFore = -0.2; lArm = 2.1; lFore = 0.2; bob = -12; }
  else if (f.state === STATES.KO) { torsoLean = -1.45; lLeg = 0.2; rLeg = -0.2; rArm = 1.2; lArm = 1.4; bob = 54; }
  else if (f.state === STATES.ATTACK && f.moveKey) {
    const m = f.moves[f.moveKey], sc = f.getCadenceScale();
    const st = Math.max(2, Math.round(m.st / sc)), ac = Math.max(3, Math.round(m.ac / sc));
    if (f.stateFrame < st) { torsoLean = -0.22; rArm = -2.35; rFore = -0.5; lArm = 0.8; }
    else if (f.stateFrame < st + ac) { const p = (f.stateFrame - st) / ac; torsoLean = 0.48; rArm = f.moveKey === 'light2' ? (0.9 - p*2.2) : (-2.2 + p*3.1); rFore = -0.15; lArm = 1.1; lLeg = 0.55; rLeg = -0.55; }
    else { torsoLean = 0.34; rArm = 0.85; rFore = -0.2; }
  }
  return { torsoLean, headTilt, lArm, lFore, rArm, rFore, lLeg, lKnee, rLeg, rKnee, bob };
}

function drawWeapon(f, hx, hy, angle, accent) {
  const sc = f.scale * (f.transformed ? 1.22 : 1.0), wType = f.char.weapon;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(angle); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    if (wType === 'katana' || wType === 'odachi') { const l = (wType === 'odachi' ? 105 : 76)*sc; ctx.moveTo(-10*sc,0); ctx.lineTo(l,-5*sc); ctx.lineTo(l-8*sc,4*sc); ctx.lineTo(-10*sc,3*sc); ctx.closePath(); }
    else if (wType === 'kanabo') { ctx.moveTo(-8*sc,0); ctx.lineTo(74*sc,-9*sc); ctx.lineTo(78*sc,9*sc); ctx.lineTo(-8*sc,3*sc); ctx.closePath(); }
    else if (wType === 'staff') { ctx.moveTo(-48*sc,-3*sc); ctx.lineTo(78*sc,-3*sc); ctx.lineTo(78*sc,3*sc); ctx.lineTo(-48*sc,3*sc); ctx.closePath(); }
    else if (wType === 'naginata') { ctx.moveTo(-36*sc,-2*sc); ctx.lineTo(72*sc,-2*sc); ctx.lineTo(98*sc,-8*sc); ctx.lineTo(74*sc,5*sc); ctx.lineTo(-36*sc,2*sc); ctx.closePath(); }
    else if (wType === 'scythe') { ctx.moveTo(-34*sc,0); ctx.lineTo(76*sc,0); ctx.quadraticCurveTo(96*sc,34*sc,44*sc,46*sc); ctx.quadraticCurveTo(72*sc,24*sc,64*sc,4*sc); ctx.lineTo(-34*sc,4*sc); ctx.closePath(); }
    else if (wType === 'fans') { ctx.moveTo(0,0); ctx.arc(0,0,38*sc,-0.75,0.75); ctx.closePath(); }
    else if (wType === 'kusarigama') { ctx.moveTo(-6*sc,0); ctx.lineTo(54*sc,0); ctx.lineTo(72*sc,20*sc); ctx.lineTo(48*sc,8*sc); ctx.closePath(); }
    else if (wType === 'claws') { for (let i=-1;i<=1;i++) { ctx.moveTo(0,i*6*sc); ctx.lineTo(40*sc,i*9*sc); ctx.lineTo(14*sc,i*5*sc+3); } }
    else if (wType === 'gauntlets') { ctx.arc(10*sc,0,14*sc,0,Math.PI*2); }
    else { const l = (wType === 'sabers' ? 68 : 42)*sc; ctx.moveTo(-6*sc,0); ctx.lineTo(l,-3*sc); ctx.lineTo(l-5*sc,4*sc); ctx.lineTo(-6*sc,3*sc); ctx.closePath(); }
  };
  if (f.transformed) { path(); ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.globalAlpha = 0.42; ctx.stroke(); ctx.globalAlpha = 1; }
  path(); ctx.fillStyle = '#06070c'; ctx.fill(); ctx.strokeStyle = accent; ctx.lineWidth = f.transformed ? 2.4 : 1.4; ctx.stroke();
  ctx.restore();
  const td = (wType === 'odachi' ? 105 : (wType === 'naginata' || wType === 'scythe' ? 92 : 70)) * sc;
  return { x: hx + Math.cos(angle) * td, y: hy + Math.sin(angle) * td };
}

function drawFighter(f) {
  const pose = getFighterPose(f), sc = f.scale, dir = f.facing;
  const accent = f.transformed ? f.char.tfAccent : f.char.accent;
  const fill = f.flashFrames > 0 ? '#ffffff' : (f.freezeTimer > 0 ? '#38bdf8' : '#06070c');
  ctx.save();
  if (f.stealthTimer > 0 || (f.transformed && f.char.id === 'vex' && f.state === STATES.DASH)) ctx.globalAlpha = f.slot === 0 ? 0.92 : 0.65;

  if (!f._skipShadow) {
    const shadowY = getGroundBelow(f.x, f.y);
    const elevScale = Math.max(0.38, 1 - (shadowY - f.y) / 420);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath(); ctx.ellipse(f.x, shadowY + 3, 30 * sc * elevScale, 6.5 * sc * elevScale, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (!window.SEShields && (f.shieldHp > 0 || f.parryImmuneTimer > 0)) {
    ctx.strokeStyle = f.parryImmuneTimer > 0 ? '#a3e635' : '#38bdf8'; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.58;
    ctx.beginPath(); ctx.arc(f.x, f.y - 68 * sc, 56 * sc, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (f.slot === 0 && f.stats.fx?.fireAura && Game.mode !== 'LOBBY') {
    ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2; ctx.globalAlpha = 0.30 + Math.sin(Game.tick * 0.14) * 0.12;
    ctx.beginPath(); ctx.ellipse(f.x, f.y - 4, 155, 20, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (!window.SEShields && f.parryWindow > 0 && (f.state === STATES.BLOCK || f.parryActiveTimer > 0)) {
    ctx.save(); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4; ctx.globalAlpha = 0.92;
    ctx.beginPath(); ctx.arc(f.x + dir * 20 * sc, f.y - 68 * sc, 44 * sc, -Math.PI * 0.46, Math.PI * 0.46, dir < 0); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(f.x + dir * 24 * sc, f.y - 68 * sc, 35 * sc, -Math.PI * 0.40, Math.PI * 0.40, dir < 0); ctx.stroke(); ctx.restore();
  }

  const _sprRes = SE.Sprites.drawFighterSprite(ctx, f, pose, sc, dir, accent, fill, Game.tick, drawWeapon);
  const tip = (_sprRes && _sprRes.tip) ? _sprRes.tip : { x: f.x + dir * 56 * sc, y: f.y - 72 * sc };
  if (!f._fastCrowd && f.state === STATES.ATTACK && f.moveKey && f.moves[f.moveKey].trail) { f.trail.push({ x: tip.x, y: tip.y }); if (f.trail.length > 7) f.trail.shift(); }
  else if (f.trail.length) f.trail.shift();

  if (f.trail.length >= 3) {
    const wKind = getWeaponVfxKind(f);
    const lastPt = f.trail[f.trail.length - 1];
    ctx.save();
    if (wKind === 'blunt') {
      // Kinetic punch / hammer impact shockwave rings (NO sword slice!)
      const r = (f.transformed ? 32 : 22) * sc;
      ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
      // Directional kinetic punch lines
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(lastPt.x - dir * 18 * sc, lastPt.y + k * 9 * sc);
        ctx.lineTo(lastPt.x + dir * 24 * sc, lastPt.y + k * 14 * sc); ctx.stroke();
      }
    } else if (wKind === 'magic') {
      // Glowing energy orb + arcane rune halo (NO sword slice!)
      const r = (f.transformed ? 24 : 16) * sc;
      ctx.fillStyle = accent; ctx.globalAlpha = 0.42;
      ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, r * 1.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.88;
      ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.78;
      ctx.beginPath(); ctx.ellipse(lastPt.x, lastPt.y, r * 1.75, r * 0.65, dir * 0.25, 0, Math.PI * 2); ctx.stroke();
    } else if (wKind === 'claw') {
      // 3 parallel curved claw scratch marks (NO single katana slice!)
      for (let c = -1; c <= 1; c++) {
        const off = c * 8 * sc;
        ctx.beginPath(); ctx.moveTo(f.trail[0].x, f.trail[0].y + off);
        for (let i = 1; i < f.trail.length - 1; i++) {
          ctx.quadraticCurveTo(f.trail[i].x, f.trail[i].y + off, (f.trail[i].x + f.trail[i + 1].x) * 0.5, (f.trail[i].y + f.trail[i + 1].y) * 0.5 + off);
        }
        ctx.strokeStyle = accent; ctx.lineWidth = f.transformed ? 5 : 3.5; ctx.globalAlpha = 0.72; ctx.lineCap = 'round'; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.88; ctx.stroke();
      }
    } else {
      // Genuine blade/sword/scythe slash arc!
      ctx.beginPath(); ctx.moveTo(f.trail[0].x, f.trail[0].y);
      for (let i = 1; i < f.trail.length - 1; i++) ctx.quadraticCurveTo(f.trail[i].x, f.trail[i].y, (f.trail[i].x+f.trail[i+1].x)*0.5, (f.trail[i].y+f.trail[i+1].y)*0.5);
      ctx.strokeStyle = accent; ctx.lineWidth = f.transformed ? 12 : 8; ctx.globalAlpha = 0.55; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.stroke();
    }
    ctx.restore();
  }
  if (f.chainFX) { ctx.strokeStyle = '#a3e635'; ctx.lineWidth = 3; ctx.setLineDash([6,4]); ctx.beginPath(); ctx.moveTo(f.chainFX.x1, f.chainFX.y1); ctx.lineTo(f.chainFX.x2, f.chainFX.y2); ctx.stroke(); ctx.setLineDash([]); }

  if ((Game.mode === 'SURVIVAL' || Game.mode === 'RAID' || Game.mode === 'PRACTICE' || Game.mode === 'SAVAGE') && f.isAI && f.state !== STATES.KO) {
    const bw = f.role === 'boss' ? 76 : 50, bh = 5, bx = f.x - bw * 0.5, by = f.y - 144 * sc;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = f.role === 'boss' ? '#f43f5e' : '#fb923c'; ctx.fillRect(bx, by, bw * Math.max(0, f.hp / f.maxHp), bh);
  }
  if (Game.mode !== 'LOBBY' && SE.save.settings.showHitbox) {
    const hurt = f.getHurtbox(); ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);
    const hit = f.getActiveHitbox(); if (hit) { ctx.fillStyle = 'rgba(239,68,68,0.28)'; ctx.fillRect(hit.x, hit.y, hit.w, hit.h); ctx.strokeStyle = '#ef4444'; ctx.strokeRect(hit.x, hit.y, hit.w, hit.h); }
  }
  ctx.restore();
}

function renderMinimap() {
  if (!mmCtx || Game.mode === 'LOBBY' || !Game.p1) return;
  const mw = mmCanvas.width, mh = mmCanvas.height;
  mmCtx.fillStyle = '#070b14'; mmCtx.fillRect(0, 0, mw, mh);
  const winW = Game.stageW > 5000 ? 5200 : Game.stageW;
  const x0 = Math.max(0, Math.min(Game.stageW - winW, Game.p1.x - winW * 0.5));
  const mapX = wx => ((wx - x0) / winW) * mw;
  const mapY = wy => Math.max(4, mh - 6 - ((FLOOR_Y - wy) / 760) * (mh - 10));

  mmCtx.fillStyle = 'rgba(255,255,255,0.14)'; mmCtx.fillRect(0, mh - 5, mw, 2);
  for (let i = 0; i < POOL_PICKUPS.length; i++) {
    const pk = POOL_PICKUPS[i]; if (!pk.active) continue;
    const px = mapX(pk.x); if (px < 0 || px > mw) continue;
    mmCtx.fillStyle = pk.kind === 'hp' ? '#34d399' : '#e879f9'; mmCtx.fillRect(px - 1.5, mapY(pk.y) - 2, 3, 3);
  }
  for (let i = 0; i < Game.enemies.length; i++) {
    const e = Game.enemies[i]; if (e.state === STATES.KO || !isOnCurrentMap(e)) continue;
    const ex = Math.max(3, Math.min(mw - 3, mapX(e.x)));
    mmCtx.fillStyle = e.role === 'boss' ? '#f43f5e' : '#fb923c';
    mmCtx.beginPath(); mmCtx.arc(ex, mapY(e.y), e.role === 'boss' ? 4.2 : 2.6, 0, Math.PI * 2); mmCtx.fill();
  }
  const p1x = mapX(Game.p1.x);
  mmCtx.fillStyle = '#10b981';
  mmCtx.beginPath(); mmCtx.arc(p1x, mapY(Game.p1.y), 3.6, 0, Math.PI * 2); mmCtx.fill();
  mmCtx.strokeStyle = '#fff'; mmCtx.lineWidth = 1; mmCtx.stroke();
  mmCtx.fillStyle = 'rgba(56,189,248,0.5)'; mmCtx.fillRect(0, mh - 2, (Game.p1.x / Game.stageW) * mw, 2);
}

function renderScene() {
  if (Game.is3D) return;
  const baseScale = Math.min(vw / 960, vh / VIEW_H);
  const worldScale = baseScale * (Game.mode === 'LOBBY' ? 1.0 : Camera.zoom);
  const floorScreenY = (vh > vw * 1.08) ? (vh * 0.65) : (vh * 0.84);

  ctx.save();
  if (Game.mode !== 'LOBBY' && !SE.save.settings.reduceMotion && Game.trauma > 0) {
    const mag = Game.trauma * Game.trauma * 15;
    ctx.translate((Math.random()*2-1)*mag, (Math.random()*2-1)*mag);
  }

  if ((Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE') && Game.p1) {
    const nb = getWorldNeighbors(Game.mapObj.id);
    const borderL = vw * 0.5 + (0 - Camera.x) * worldScale;
    const borderR = vw * 0.5 + (Game.stageW - Camera.x) * worldScale;
    const ceilScreenY = floorScreenY + (SKY_CEILING - FLOOR_Y - Camera.y) * worldScale;

    // Horizontal pasted neighbor maps: draw current map + neighbor side-by-side at the exact world border!
    if (borderR < vw && nb.right) {
      const rx = Math.max(0, Math.min(vw, borderR));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, rx, vh); ctx.clip();
      drawWorldBackdrop(Game.mapObj, worldScale, floorScreenY);
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(rx, 0, vw - rx, vh); ctx.clip();
      drawWorldBackdrop(getMapById(nb.right), worldScale, floorScreenY);
      ctx.restore();
      const seam = ctx.createLinearGradient(rx - 48, 0, rx + 48, 0);
      seam.addColorStop(0, 'rgba(15,23,42,0)');
      seam.addColorStop(0.5, 'rgba(148,163,184,0.16)');
      seam.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = seam; ctx.fillRect(rx - 48, 0, 96, vh);
    } else if (borderL > 0 && nb.left) {
      const lx = Math.max(0, Math.min(vw, borderL));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, lx, vh); ctx.clip();
      drawWorldBackdrop(getMapById(nb.left), worldScale, floorScreenY);
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(lx, 0, vw - lx, vh); ctx.clip();
      drawWorldBackdrop(Game.mapObj, worldScale, floorScreenY);
      ctx.restore();
      const seam = ctx.createLinearGradient(lx - 48, 0, lx + 48, 0);
      seam.addColorStop(0, 'rgba(15,23,42,0)');
      seam.addColorStop(0.5, 'rgba(148,163,184,0.16)');
      seam.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = seam; ctx.fillRect(lx - 48, 0, 96, vh);
    } else {
      drawWorldBackdrop(Game.mapObj, worldScale, floorScreenY);
    }

    // Vertical pasted upper realm: as you climb toward SKY_CEILING, see the upper map pasted right above!
    if (ceilScreenY > 0 && nb.up) {
      const cy = Math.min(vh, ceilScreenY);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, vw, cy); ctx.clip();
      drawWorldBackdrop(getMapById(nb.up), worldScale, floorScreenY);
      ctx.restore();
      const vSeam = ctx.createLinearGradient(0, cy - 42, 0, cy + 42);
      vSeam.addColorStop(0, 'rgba(226,232,240,0)');
      vSeam.addColorStop(0.5, 'rgba(226,232,240,0.22)');
      vSeam.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = vSeam; ctx.fillRect(0, cy - 42, vw, 84);
    }
  } else {
    drawWorldBackdrop(Game.mapObj, worldScale, floorScreenY);
  }

  if (Game.fieldFlash > 0) {
    ctx.fillStyle = `rgba(3, 5, 12, ${(Game.fieldFlash / 24) * 0.60})`;
    ctx.fillRect(0, 0, vw, vh);
  }
  if (Game.biomeFlash > 0) {
    ctx.fillStyle = Game.mapObj.particle || '#fff';
    ctx.globalAlpha = (Game.biomeFlash / 28) * 0.35;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(vw * 0.5, floorScreenY);
  ctx.scale(worldScale, worldScale);
  ctx.translate(-Camera.x, -FLOOR_Y - Camera.y);

  drawVisiblePlatformsAndCrates(Game.mapObj);
  if (window.MapGimmicks && MapGimmicks.drawEffects) MapGimmicks.drawEffects(ctx, Game.tick);
  if ((Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE') && Game.phase === 'FIGHT' && Game.p1 && Game.downRift) {
    // Draw Destructible Underworld Floor Rift in world space (fast GPU-friendly ellipses, no per-frame gradient alloc)
    const rf = Game.downRift, tgtM = getMapById(rf.target), pulse = 0.65 + Math.sin(Game.tick * 0.14) * 0.3;
    ctx.save();
    ctx.fillStyle = tgtM.sky ? tgtM.sky[1] : '#991b1b';
    ctx.globalAlpha = (rf.open ? 0.85 : 0.45) * pulse;
    ctx.beginPath(); ctx.ellipse(rf.x, FLOOR_Y + 4, rf.w * (rf.open ? 0.72 : 0.56), rf.open ? 20 : 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rf.open ? '#000000' : (tgtM.particle || '#ef4444');
    ctx.globalAlpha = rf.open ? 0.96 : 0.72 * pulse;
    ctx.beginPath(); ctx.ellipse(rf.x, FLOOR_Y + 4, rf.w * (rf.open ? 0.48 : 0.32), rf.open ? 12 : 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = tgtM.particle || '#f97316'; ctx.lineWidth = 2.5; ctx.globalAlpha = pulse;
    ctx.beginPath(); ctx.moveTo(rf.x - rf.w * 0.45, FLOOR_Y + 2);
    ctx.lineTo(rf.x - 16, FLOOR_Y - 5); ctx.lineTo(rf.x, FLOOR_Y + 4);
    ctx.lineTo(rf.x + 18, FLOOR_Y - 4); ctx.lineTo(rf.x + rf.w * 0.45, FLOOR_Y + 2); ctx.stroke();
    ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a'; ctx.globalAlpha = 0.92;
    ctx.fillText(`↓ ${tgtM.icon} ${tgtM.name.toUpperCase()} (${rf.open ? 'OPEN!' : 'HIT/DOWN'})`, rf.x, FLOOR_Y - 22);
    ctx.restore();
  }

  if (Game.fieldFX) {
    const fx = Game.fieldFX, a = fx.life / fx.maxLife;
    ctx.save();
    ctx.fillStyle = fx.color; ctx.globalAlpha = a * 0.22;
    ctx.fillRect(fx.x1, SKY_CEILING, fx.x2 - fx.x1, FLOOR_Y - SKY_CEILING + 10);
    ctx.strokeStyle = fx.color; ctx.lineWidth = 4; ctx.globalAlpha = a * 0.85;
    ctx.strokeRect(fx.x1, FLOOR_Y - 380, fx.x2 - fx.x1, 380);
    ctx.restore();
  }

  for (let i = 0; i < POOL_RINGS.length; i++) {
    const r = POOL_RINGS[i]; if (!r.active) continue;
    ctx.save(); ctx.strokeStyle = r.color; ctx.lineWidth = 3; ctx.globalAlpha = r.life / r.maxLife;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  for (let i = 0; i < POOL_GHOSTS.length; i++) {
    const g = POOL_GHOSTS[i]; if (!g.active) continue;
    ctx.save(); ctx.globalAlpha = (g.life / g.maxLife) * 0.40; ctx.fillStyle = g.color;
    ctx.beginPath(); ctx.ellipse(g.x, g.y - 60 * g.scale, 18 * g.scale, 46 * g.scale, g.facing * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  for (let i = 0; i < POOL_ZONES.length; i++) {
    const z = POOL_ZONES[i]; if (!z.active) continue;
    ctx.save();
    const alpha = Math.min(0.48, (z.life / z.maxLife) + 0.14);
    ctx.fillStyle = z.color; ctx.strokeStyle = z.color; ctx.globalAlpha = alpha;
    if (z.kind === 'spikes' || z.kind === 'geyser') { ctx.beginPath(); ctx.moveTo(z.x - z.r*0.6, z.y); ctx.lineTo(z.x, z.y - (z.kind==='geyser'?175:120)); ctx.lineTo(z.x + z.r*0.6, z.y); ctx.fill(); }
    else if (z.kind === 'shockwave') { ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, 16, 0, 0, Math.PI*2); ctx.stroke(); }
    else {
      // flattened aura with a ground ring and rising motes instead of a solid disc
      const rr = z.r * (0.85 + Math.sin(Game.tick * 0.2) * 0.1), base = ctx.globalAlpha;
      ctx.save(); ctx.translate(z.x, z.y + 24); ctx.scale(1, 0.34);
      ctx.globalAlpha = base * 0.55; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = Math.min(1, base + 0.3); ctx.lineWidth = 7; ctx.setLineDash([26, 18]); ctx.lineDashOffset = -Game.tick * 2; ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      ctx.globalAlpha = Math.min(1, base + 0.35);
      for (let n = 0; n < 9; n++) {
        const t = (Game.tick * 1.3 + n * 29) % 90, mx = z.x + Math.sin(n * 2.4) * rr * 0.82;
        ctx.beginPath(); ctx.arc(mx, z.y + 24 - t, 4.5 * (1 - t / 90) + 1, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  for (let i = 0; i < POOL_PICKUPS.length; i++) {
    const pk = POOL_PICKUPS[i]; if (!pk.active) continue;
    const bob = Math.sin(Game.tick * 0.14 + i) * 5;
    const py = pk.y + bob;
    ctx.save();
    ctx.fillStyle = pk.color || '#10b981'; ctx.globalAlpha = 0.26;
    ctx.beginPath(); ctx.arc(pk.x, py, 20, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#090d18'; ctx.strokeStyle = pk.color || '#10b981'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(pk.x, py, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pk.icon || '⚡', pk.x, py + 1);
    ctx.font = '800 9px system-ui, sans-serif'; ctx.fillStyle = pk.color || '#fff';
    ctx.fillText(pk.label || 'BUFF', pk.x, py - 21);
    ctx.restore();
  }

  if (Game.mode === 'LOBBY') { if (Game.lobbyHero) { Game.lobbyHero._fastCrowd = false; Game.lobbyHero._skipShadow = false; drawFighter(Game.lobbyHero); } }
  else {
    // v9.6 MULTI-LANE RENDERING PIPELINE (smooth 60 FPS even in Savage Tier 6+!)
    const visHalfW = Math.max(580, (vw / Math.max(0.25, worldScale)) * 0.54 + 140);
    const visibleFoes = [];
    for (let i = 0; i < Game.enemies.length; i++) {
      const e = Game.enemies[i];
      if (!isOnCurrentMap(e)) continue;
      if (Math.abs(e.x - Camera.x) <= visHalfW) visibleFoes.push(e);
    }
    if (Game.mode === 'SAVAGE' && visibleFoes.length > 4) {
      // Sort on-screen bots by proximity to player: nearest 5 get Full-Detail Lane, rest get Fast Crowd Lane!
      const px = Game.p1 ? Game.p1.x : Camera.x;
      visibleFoes.sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
      // LANE 1: Batched Ground Shadows (single fillStyle pass for all visible fighters!)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      for (let i = 0; i < visibleFoes.length; i++) {
        const e = visibleFoes[i];
        ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, 30 * e.scale, 6.5 * e.scale, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (Game.p1) {
        ctx.beginPath(); ctx.ellipse(Game.p1.x, Game.p1.y + 2, 32 * Game.p1.scale, 7 * Game.p1.scale, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      // LANE 2: Background Crowd Bots (fast crisp sprite + HP bar, zero heavy glow/ghosts/trails)
      for (let i = visibleFoes.length - 1; i >= 5; i--) {
        const e = visibleFoes[i];
        e._fastCrowd = true; e._skipShadow = true;
        drawFighter(e);
      }
      // LANE 3: Active Duelists (nearest 5 combatants) + Player at full 60fps fidelity
      const activeEnd = Math.min(5, visibleFoes.length);
      for (let i = activeEnd - 1; i >= 0; i--) {
        const e = visibleFoes[i];
        e._fastCrowd = false; e._skipShadow = true;
        drawFighter(e);
      }
      Game.p1._fastCrowd = false; Game.p1._skipShadow = true;
      drawFighter(Game.p1);
    } else {
      for (let i = 0; i < visibleFoes.length; i++) {
        visibleFoes[i]._fastCrowd = false; visibleFoes[i]._skipShadow = false;
        drawFighter(visibleFoes[i]);
      }
      Game.p1._fastCrowd = false; Game.p1._skipShadow = false;
      drawFighter(Game.p1);
    }

    for (let i = 0; i < POOL_SLASHES.length; i++) {
      const s = POOL_SLASHES[i]; if (!s.active) continue;
      const a = s.life / s.maxLife;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w * a + 2; ctx.globalAlpha = a * 0.9;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, s.w * 0.35 * a);
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < POOL_ARCS.length; i++) {
      const a = POOL_ARCS[i]; if (!a.active) continue;
      ctx.save(); ctx.strokeStyle = a.color; ctx.lineWidth = 3; ctx.globalAlpha = a.life / 12;
      ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo((a.x1+a.x2)*0.5, (a.y1+a.y2)*0.5 - 24 + Math.random()*48); ctx.lineTo(a.x2, a.y2); ctx.stroke(); ctx.restore();
    }

    for (let i = 0; i < POOL_PROJ.length; i++) {
      const pr = POOL_PROJ[i]; if (!pr.active) continue;
      ctx.save(); ctx.fillStyle = pr.color; ctx.strokeStyle = pr.color; ctx.beginPath();
      if (pr.kind === 'wave' || pr.kind === 'echo') { ctx.arc(pr.x, pr.y, pr.r, -Math.PI*0.45, Math.PI*0.45, pr.vx < 0); ctx.lineWidth = pr.kind==='echo'?10:6; ctx.stroke(); }
      else if (pr.kind === 'bolt') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.moveTo(pr.x, SKY_CEILING); ctx.lineTo(pr.x-10, pr.y*0.45); ctx.lineTo(pr.x+12, pr.y*0.75); ctx.lineTo(pr.x, pr.y); ctx.stroke(); }
      else if (pr.kind === 'fan') { ctx.translate(pr.x, pr.y); ctx.rotate(Game.tick*0.45); ctx.arc(0, 0, pr.r, -0.9, 0.9); ctx.lineTo(0, 0); ctx.fill(); }
      else if (pr.kind === 'kunai') {
        ctx.translate(pr.x, pr.y); ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.moveTo(14, 0); ctx.lineTo(-10, -5); ctx.lineTo(-6, 0); ctx.lineTo(-10, 5); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
      } else { ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    }

    drawFieldStorms();
    if (SE.Sprites && SE.Sprites.stepAndDrawVFX) SE.Sprites.stepAndDrawVFX(ctx, Game.tick);

    ctx.textAlign = 'center';
    for (let i = 0; i < POOL_TEXTS.length; i++) {
      const t = POOL_TEXTS[i]; if (!t.active) continue;
      ctx.globalAlpha = Math.min(1, t.life / 14); ctx.font = `900 ${t.size}px system-ui, sans-serif`;
      ctx.fillStyle = '#000'; ctx.fillText(t.text, t.x + 2, t.y + 2);
      ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < POOL_PARTICLES.length; i++) {
    const p = POOL_PARTICLES[i]; if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
  }
  // Savage Final Arena shrinking storm walls in world space
  if (Game.mode === 'SAVAGE' && Game.savageCollapse && Game.savageCollapse.currentHalf !== undefined) {
    const sc = Game.savageCollapse;
    const lx = sc.center - sc.currentHalf, rx = sc.center + sc.currentHalf;
    const pulse = 0.22 + Math.sin(Game.tick * 0.12) * 0.08;
    ctx.save();
    ctx.fillStyle = `rgba(225,29,72,${pulse.toFixed(2)})`;
    if (lx > -400) ctx.fillRect(-400, SKY_CEILING - 200, lx + 400, FLOOR_Y - SKY_CEILING + 400);
    if (rx < Game.stageW + 400) ctx.fillRect(rx, SKY_CEILING - 200, (Game.stageW + 400) - rx, FLOOR_Y - SKY_CEILING + 400);
    ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 4; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(lx, SKY_CEILING); ctx.lineTo(lx, FLOOR_Y + 30);
    ctx.moveTo(rx, SKY_CEILING); ctx.lineTo(rx, FLOOR_Y + 30); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  /* v5.1: combo counter moved to combat.js DOM HUD */
  ctx.restore();

  if ((Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE') && Game.phase === 'FIGHT' && Game.p1) {
    const sw = Game.mode === 'SAVAGE' ? Game.savageWorld : null;
    const curId = Game.mapObj.id;
    const isDest = sw && sw.destroyedMaps && sw.destroyedMaps.has(curId);
    const isWarn = sw && sw.warningMapId === curId;
    if (isDest || isWarn) {
      const p = 0.14 + Math.sin(Game.tick * 0.18) * 0.08;
      ctx.save();
      ctx.strokeStyle = isDest ? `rgba(244,63,94,${(p + 0.35).toFixed(2)})` : `rgba(251,191,36,${(p + 0.25).toFixed(2)})`;
      ctx.lineWidth = isDest ? 12 : 7;
      ctx.strokeRect(4, 4, vw - 8, vh - 8);
      if (isDest) {
        ctx.fillStyle = `rgba(159,18,57,${p.toFixed(2)})`;
        ctx.fillRect(0, 0, vw, vh);
      }
      ctx.font = '900 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = isDest ? '#fecdd3' : '#fef08a';
      ctx.fillText(isDest
        ? '☠ MAP DESTROYED! ESCAPE LEFT / RIGHT / UP OR FLOOR RIFT!'
        : `⚠️ THIS MAP COLLAPSES IN ${Math.max(1, Math.ceil(sw.warnLeft))}s — MOVE TO A SAFE MAP!`, vw * 0.5, 92);
      ctx.restore();
    }
    const nb = getWorldNeighbors(curId);
    const radar = (Game.mode === 'SAVAGE' && SE.getSavageRadarInfo) ? SE.getSavageRadarInfo() : null;
    const tagMap = (id) => {
      const m = getMapById(id);
      if (sw && sw.destroyedMaps.has(id)) return `☠ ${m.name} (DESTROYED)`;
      const cnt = radar ? (radar.counts[id] || 0) : 0;
      return radar ? `${m.icon} ${m.name} (${cnt} bots)` : `${m.icon} ${m.name}`;
    };
    ctx.save();
    if (radar && radar.totalAlive > 0) {
      let compassTxt = '';
      if (radar.nearestLocal) {
        const dirArr = radar.nearestLocal.x >= Game.p1.x ? '→' : '←';
        const distM = Math.max(1, Math.round(radar.bestLocalDist / 16));
        compassTxt = `🎯 ${radar.nearestLocal.displayName} (${distM}m ${dirArr}) • ${radar.localCount} here`;
      } else if (radar.nearestRemote) {
        const r = radar.nearestRemote;
        compassTxt = `🧭 ${r.count} bots in ${r.map.icon} ${r.map.name} • Go ${r.firstDir} (${r.steps} map${r.steps > 1 ? 's' : ''})`;
      }
      if (compassTxt) {
        ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        const tw = Math.min(vw - 24, ctx.measureText(compassTxt).width + 26);
        ctx.fillStyle = 'rgba(9,13,24,0.78)';
        ctx.fillRect(vw * 0.5 - tw * 0.5, 64, tw, 22);
        ctx.strokeStyle = radar.nearestLocal ? 'rgba(56,189,248,0.65)' : 'rgba(251,191,36,0.72)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(vw * 0.5 - tw * 0.5, 64, tw, 22);
        ctx.fillStyle = radar.nearestLocal ? '#e0f2fe' : '#fef08a';
        ctx.fillText(compassTxt, vw * 0.5, 79);
      }
    }
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = 'rgba(226,232,240,0.88)';
    if (nb.up && Game.p1.y < SKY_CEILING + 260) {
      ctx.textAlign = 'center'; ctx.fillText(`↑ ${tagMap(nb.up)}`, vw * 0.5, 58);
    }
    if (nb.down) {
      ctx.textAlign = 'center';
      const dTxt = curId === 'clouds'
        ? `↓ Drop to ${tagMap(nb.down)}`
        : `↓ Rift to ${tagMap(nb.down)}`;
      ctx.fillText(dTxt, vw * 0.5, vh - 22);
    }
    if (Game.p1.x < 340 && nb.left) {
      ctx.textAlign = 'left'; ctx.fillText(`← ${tagMap(nb.left)}`, 16, vh * 0.5);
    }
    if (Game.p1.x > Game.stageW - 340 && nb.right) {
      ctx.textAlign = 'right'; ctx.fillText(`${tagMap(nb.right)} →`, vw - 16, vh * 0.5);
    }
    ctx.restore();
  }

  if (Game.tick % (isMobile ? 6 : 2) === 0) renderMinimap();
}

/* ============================================================================
   9. ANTI-FREEZE 60 HZ LOOP (MAX 2 STEPS/FRAME + ERROR GUARD)
   ============================================================================ */
const FIXED_STEP = 1 / 60;
let rafId = null, lastTs = 0, acc = 0;
SE.startLoop = function() {
  if (rafId !== null) return;
  rafId = requestAnimationFrame(ts => { lastTs = ts; rafId = requestAnimationFrame(loop); });
};
SE.stopLoop = function() {
  if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
};
function loop(ts) {
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt < 0 || dt > 0.05) dt = 0.05;
  acc += dt;
  let steps = 0;
  try {
    while (acc >= FIXED_STEP && steps < 2) {
      stepSimulation();
      acc -= FIXED_STEP;
      steps++;
    }
    if (steps >= 2) acc = 0;
    renderScene();
  } catch (err) {
    console.error('Shadow Eclipse loop error:', err);
  }
  rafId = requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (Game.mode !== 'LOBBY' && !Game.paused) SE.UI.openPause(); SE.stopLoop(); } else SE.startLoop();
});
window.addEventListener('resize', scheduleResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);


/* ============================================================================
   10. SAVAGE MODE (24-MAP CHAINED BATTLE ROYALE) & SERVERLESS MULTIPLAYER
   ============================================================================ */
SE.SAVAGE_MAX_BET = 10000;
SE.calcSavagePrizePool = function(tier, bet) {
  const t = Math.max(1, Math.floor(tier || 1));
  const b = Math.max(0, Math.min(SE.SAVAGE_MAX_BET, Math.floor(bet || 0)));
  // Balanced, anti-inflation prize pool with diminishing returns on large bids
  const mult = Number(Math.min(1.65, 1.20 + (t - 1) * 0.045).toFixed(2));
  const baseBonus = 120 + Math.min(280, (t - 1) * 28);
  let betReturn = 0;
  if (b > 0) {
    const tier1 = Math.min(b, 1000);
    const tier2 = Math.min(Math.max(0, b - 1000), 3000);
    const tier3 = Math.max(0, b - 4000);
    const m2 = 1 + (mult - 1) * 0.65;
    const m3 = 1 + (mult - 1) * 0.40;
    betReturn = Math.round(tier1 * mult + tier2 * m2 + tier3 * m3);
  }
  const pool = betReturn + SE.coin(baseBonus);
  const effMult = b > 0 ? Number((betReturn / b).toFixed(2)) : mult;
  // Bid-scaled difficulty curve [0.0 .. 1.0]
  const betRisk = Math.min(1, Math.log10(1 + b / 150) / Math.log10(1 + SE.SAVAGE_MAX_BET / 150));
  const threatLabel = betRisk >= 0.82 ? 'NIGHTMARE'
                    : betRisk >= 0.60 ? 'BRUTAL'
                    : betRisk >= 0.36 ? 'HARD'
                    : betRisk >= 0.14 ? 'ELEVATED'
                    : 'NORMAL';
  const powerPct = Math.round(betRisk * 42);
  const fighters = 101;
  return { tier: t, bet: b, mult: effMult, baseMult: mult, baseBonus, pool, fighters, betRisk, threatLabel, powerPct, maxBet: SE.SAVAGE_MAX_BET };
};

SE.startSavageMode = function(tierOverride, betOverride) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const tier = Math.max(1, tierOverride || (SE.save.savageTier || 1));
  SE.save.savageTier = tier;

  // Validate & deduct Entry Bet (0 = Free Entry; capped at SAVAGE_MAX_BET!)
  const maxAvail = Math.max(0, Math.min(SE.SAVAGE_MAX_BET, Math.floor(SE.save.gold || 0)));
  const bet = Math.max(0, Math.min(maxAvail, Math.floor(betOverride || 0)));
  if (bet > 0) {
    SE.save.gold = Math.max(0, (SE.save.gold || 0) - bet);
    SE.SaveManager.save(SE.save);
  }
  const poolInfo = SE.calcSavagePrizePool(tier, bet);
  Game.savageBet = bet;
  Game.savageBetRisk = poolInfo.betRisk;
  Game.savagePrizePool = poolInfo.pool;
  if (SE.BotLearningAI) SE.BotLearningAI.startMatch(tier * 8);

  const allMaps = SE.MAPS.slice();
  const startMap = allMaps[Math.floor(Math.random() * allMaps.length)];
  // Build shuffled map-destruction queue (last map becomes the Final Safe Arena!)
  const shuffled = allMaps.map(m => m.id).sort(() => Math.random() - 0.5);
  const finalMapId = shuffled.pop();
  Game.savageWorld = {
    destroyedMaps: new Set(),
    destroyQueue: shuffled,
    destroyIdx: 0,
    finalMapId,
    elapsed: 0,
    startDelay: 22,
    warnDuration: 10,
    interval: 14,
    nextTimer: 2,
    warningMapId: null,
    warnLeft: 0
  };

  Game.mode = 'SAVAGE'; Game.phase = 'FIGHT'; Game.kills = 0; Game.wave = tier; Game.lastSavageTier = tier;
  Game.timer = 0; Game.timerAcc = 0; Game.mapShiftCd = 0;
  Game.savagePursuers = [];
  Game.savageCollapse = { active: false, elapsed: 0, startAfter: 240, duration: 95, center: 2400, startHalf: 2400, endHalf: 380, currentHalf: undefined };
  Game.survBuffs = { atk: 0, def: 0, spd: 0, crit: 0, hp: 0, skill: 0 };
  if (window.AudioEngine) window.AudioEngine.startBGM('battle', startMap.id);
  initCombatShell(startMap, 4800, 2400);
  Game.p1.mapId = startMap.id;
  spawnDownRift(startMap.id, 2400);

  // Keep the arena durable without turning every fight into a damage sponge.
  const rawBaseHp = Game.p1.maxHp;
  Game.p1.maxHp = Math.round(rawBaseHp * 1.75);
  Game.p1.hp = Game.p1.maxHp;
  Game.p1.stats.hp = Game.p1.maxHp;
  Game.p1.stats.dr = Math.max(Game.p1.stats.dr || 0, 0.12);

  // Scatter 100 bots evenly across ALL 24 maps (4 on startMap for immediate action + 96 across the other 23 maps!)
  const count = 100;
  const otherMaps = allMaps.filter(m => m.id !== startMap.id);
  const rosterPool = SE.ROSTER.filter(c => c.id !== Game.p1.char.id);
  const risk = poolInfo.betRisk || 0;
  for (let i = 0; i < count; i++) {
    const ch = rosterPool[i % rosterPool.length];
    const arch = SE.getHeroArchetype ? SE.getHeroArchetype(ch) : { moveBias: 1, hpMult: 1, drBonus: 0, lsBonus: 0.04, regenBonus: 0, dashMult: 1, critBonus: 0 };
    const hpScale = (1 + Math.min(0.45, (tier - 1) * 0.035)) * (1 + risk * 0.42) * arch.hpMult;
    const atkScale = (1 + Math.min(0.35, (tier - 1) * 0.035)) * (1 + risk * 0.38);
    const baseHp = Math.round(rawBaseHp * (1.05 + Math.random() * 0.25) * hpScale);
    const baseAtk = Math.round(Game.p1.stats.atk * (0.50 + Math.random() * 0.12) * atkScale);
    const eStats = {
      hp: baseHp, atk: baseAtk, def: Math.round((11 + risk * 10) * hpScale), dr: Math.min(0.34, 0.08 + risk * 0.10 + arch.drBonus),
      spdMult: ch.spd * (0.95 + Math.min(0.16, tier * 0.02) + risk * 0.10),
      moveSpdMult: Math.max(0.80, Math.min(1.22, arch.moveBias * (0.95 + risk * 0.08))),
      archetype: arch,
      critChance: Math.min(0.35, ch.crit + risk * 0.10 + arch.critBonus), critMult: 1.4,
      awakenDur: ch.tfDur, awakenMult: Math.min(1.36, (ch.tfAtk || 1.25) + risk * 0.08),
      lifesteal: 0.03 + arch.lsBonus + risk * 0.04, regenPct: 0.003 + arch.regenBonus,
      parryWindow: 10, parryHeal: 0.05, parryMult: 0.9,
      cdMult: Math.max(0.84, 1.06 - tier * 0.012 - risk * 0.12), dashMult: arch.dashMult, dashIfr: 0, jumpMult: 1,
      basicMult: 1, s1Mult: 1, s2Mult: 1, s3Mult: 1, tfFieldMult: 0.52, fx: {}
    };
    const assignedMapId = (i < 4) ? startMap.id : otherMaps[(i - 4) % otherMaps.length].id;
    const sx = (i < 4)
      ? (600 + i * 1150 + Math.floor((Math.random() - 0.5) * 260))
      : (180 + Math.floor(Math.random() * 4440));
    const bot = new Fighter(i + 1, ch, eStats, 1.0, true, 'savage', ch.name);
    bot.mapId = assignedMapId;
    bot.aiCfg = {
      reactMs: Math.max(125, Math.round(235 - tier * 4 - risk * 75)),
      blockProb: Math.min(0.26, 0.12 + risk * 0.12),
      dashProb: Math.min(0.36, 0.20 + risk * 0.14),
      comboProb: Math.min(0.76, 0.48 + risk * 0.24),
      skillProb: Math.min(0.46, 0.26 + risk * 0.18),
      antiAirProb: Math.min(0.78, 0.54 + risk * 0.20)
    };
    bot.resetRound(Math.max(120, Math.min(4680, sx)), sx > 2400 ? -1 : 1, false);
    Game.enemies.push(bot);
  }
  // Scatter initial buffs & heals across the start map
  for (let k = 0; k < 6; k++) {
    const px = 420 + k * 780;
    if (k % 2 === 0) spawnRandomStatDrop(px, FLOOR_Y - 120);
    else spawnPickup(px, FLOOR_Y - 120, 'hp');
  }
  const poolTag = `🏆 POOL: ${poolInfo.pool.toLocaleString()} G • ${poolInfo.threatLabel}`;
  SE.showBanner(`☠️ SAVAGE TIER ${tier} — 100 BOTS ACROSS 24 MAPS • ${poolTag}!`, 88);
  SE.UI.updateFightHUD(true);
};

function finishSavageMode(playerWon) {
  if (Game.paused) return;
  Game.paused = true;
  const tier = SE.save.savageTier || 1;
  const bet = Game.savageBet || 0;
  const poolInfo = SE.calcSavagePrizePool(tier, bet);
  const prizePool = Game.savagePrizePool || poolInfo.pool;
  if (SE.BotLearningAI) SE.BotLearningAI.recordMatchResult(playerWon, tier * 8);
  if (window.AudioEngine) window.AudioEngine.stinger(playerWon ? 'victory' : 'defeat');
  const unl = document.getElementById('resUnlock'); unl.style.display = 'none';

  // Winner claims the full Prize Pool via Claim Popup! If eliminated, bet is forfeited (small consolation if free entry)
  const gGain = playerWon ? prizePool : (bet > 0 ? 0 : SE.coin(100 + tier * 35));
  const oGain = playerWon ? (12 + tier * 5) : (2 + tier);
  let spGain = 0;

  let prizeMsg = '';
  if (playerWon) {
    SE.save.savageWins = (SE.save.savageWins || 0) + 1;
    // Unlock a locked character if any remain!
    const unlockedIds = SE.save.savageUnlocked || [];
    const locked = SE.ROSTER.find(c => c.unlock > (SE.save.maxCleared || 0) && !unlockedIds.includes(c.id));
    if (locked) {
      SE.save.savageUnlocked = [...unlockedIds, locked.id];
      locked.unlock = 1;
      prizeMsg = `🏆 SAVAGE PRIZE UNLOCKED NEW WARRIOR: ${locked.name} (${locked.title})!`;
      unl.style.display = 'block'; unl.textContent = prizeMsg;
    } else {
      spGain = 2;
      prizeMsg = '🏆 SAVAGE CHAMPION PRIZE: +2 Bonus SP!';
      unl.style.display = 'block'; unl.textContent = prizeMsg;
    }
  }
  // Escalate Savage Tier on Victory; keep current Tier on Defeat so Rematch lets you conquer it cleanly!
  if (playerWon) SE.save.savageTier = tier + 1;
  SE.SaveManager.save(SE.save);

  if (SE.Scoreboard) {
    SE.Scoreboard.record({
      mode: 'SAVAGE', hero: Game.p1?.char?.id,
      score: (playerWon ? 1200 : 250) + tier * 300 + Game.kills * 120 + Math.round(bet * 0.25),
      kos: Game.kills, stage: 'Savage Tier ' + tier, won: playerWon
    });
  }

  const netProfit = gGain - bet;
  const betLine = bet > 0
    ? `<div><b>Entry Bet:</b> <span style="color:#fbbf24">${bet.toLocaleString()} G</span> &bull; <b>${playerWon ? 'Prize Pool Won' : 'Bet Status'}:</b> <span style="color:${playerWon ? '#34d399' : '#fb7185'}">${playerWon ? '+' + gGain.toLocaleString() + ' G (Net +' + netProfit.toLocaleString() + ' G)' : 'Forfeited (-' + bet.toLocaleString() + ' G)'}</span></div>`
    : `<div><b>Entry:</b> Free Arena &bull; <b>KOs Scored:</b> ${Game.kills}</div>`;

  document.getElementById('resTitle').textContent = playerWon ? `☠️ SAVAGE TIER ${tier} CHAMPION!` : `Eliminated in Savage Tier ${tier}`;
  document.getElementById('resBody').innerHTML = `
    <div><b>KOs Scored:</b> ${Game.kills}</div>
    ${betLine}
    <div style="margin-top:6px;color:#fb7185;font-weight:700;">Next Battle escalates to Savage Tier ${SE.save.savageTier} (${SE.calcSavagePrizePool(SE.save.savageTier, 0).mult}x Bet Multiplier)!</div>`;
  SE.setupRewardClaimPopup({
    badge: `SAVAGE TIER ${tier}`,
    gold: gGain,
    orbs: oGain,
    sp: spGain,
    goldLabel: playerWon ? 'Prize Pool' : 'Spoils Gold'
  });
  const nextBtn = document.getElementById('resNext');
  if (nextBtn) {
    nextBtn.style.display = 'inline-block';
    nextBtn.textContent = `Bet & Next Savage (Tier ${SE.save.savageTier}) ▶`;
    nextBtn.onclick = () => {
      SE.claimPendingRewards(true);
      document.getElementById('modalResult').classList.remove('open');
      if (SE.openSavageBetModal) SE.openSavageBetModal(SE.save.savageTier);
      else SE.startSavageMode(SE.save.savageTier, 0);
    };
  }
  SE.UI.refreshMenus();
  document.getElementById('modalResult').classList.add('open');
}

SE.Engine = SE.Engine || {};
SE.Engine.startSavageMode = SE.startSavageMode;
SE.Engine.startMultiplayerMatch = function(opts) {
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.stop();
  Game.is3D = false;
  const mapObj = (opts && opts.mapId && getMapById(opts.mapId)) || SE.MAPS[Math.floor(Math.random() * SE.MAPS.length)];
  Game.mode = 'MULTIPLAYER'; Game.phase = 'FIGHT'; Game.kills = 0; Game.timer = 99; Game.timerAcc = 0;
  if (window.AudioEngine) window.AudioEngine.startBGM('battle', mapObj.id);
  initCombatShell(mapObj, 1800, 620);

  const p2Char = SE.ROSTER.find(c => c.id === (opts && opts.peerCharId)) || SE.ROSTER[1] || SE.ROSTER[0];
  const p2Stats = SE.computePlayerStats(p2Char, SE.save);
  const p2 = new Fighter(1, p2Char, p2Stats, 1.0, false, 'player2', (opts && opts.mode === 'local2p') ? 'PLAYER 2' : 'P2P RIVAL');
  p2.resetRound(1180, -1, false);
  Game.enemies.push(p2);
  SE.showBanner(`🌐 MULTIPLAYER — ${Game.p1.char.name.toUpperCase()} VS ${p2Char.name.toUpperCase()}`, 64);
  SE.UI.updateFightHUD(true);
};

function finishMultiplayerMatch(p1Won) {
  if (Game.paused) return;
  Game.paused = true;
  if (window.AudioEngine) window.AudioEngine.stinger(p1Won ? 'victory' : 'defeat');
  if (SE.Scoreboard) {
    SE.Scoreboard.record({
      mode: 'MULTIPLAYER', hero: Game.p1?.char?.id,
      score: p1Won ? 900 : 250, kos: p1Won ? 1 : 0,
      stage: (SE.Multiplayer && SE.Multiplayer.mode) || 'P2P', won: p1Won
    });
  }
  document.getElementById('resUnlock').style.display = 'none';
  document.getElementById('resNext').style.display = 'none';
  document.getElementById('resTitle').textContent = p1Won ? '🌐 MULTIPLAYER VICTORY!' : '🌐 PLAYER 2 / RIVAL WINS!';
  document.getElementById('resBody').innerHTML = `<div><b>Mode:</b> ${(SE.Multiplayer && SE.Multiplayer.mode || 'P2P').toUpperCase()} &bull; <b>Ping:</b> ${SE.Multiplayer ? SE.Multiplayer.pingMs : 0}ms</div>`;
  document.getElementById('modalResult').classList.add('open');
}
