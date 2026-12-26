'use strict';
/* v14: element types, standing obstacles, gunships, sea maps, hex shields. */
(function () {
  const TAU = Math.PI * 2, R = Math.random;
  const units = () => [Game.p1].concat(Game.enemies).filter(u => u && u.state !== STATES.KO);
  const live = () => Game.mode !== 'LOBBY' && !Game.is3D && Game.p1;
  const mapId = () => (Game.mapObj && Game.mapObj.id) || '';
  const sfx = (n, g) => window.SEVoice && SEVoice.play(n, g);

  /* ---------------- element cycle ---------------- */
  const TYPES = {
    fire:    ['🔥', 'Fire', '#fb923c', 'nature'],   nature: ['🌿', 'Nature', '#4ade80', 'earth'],
    earth:   ['⛰️', 'Earth', '#d6a15c', 'volt'],    volt:   ['⚡', 'Volt', '#fde047', 'water'],
    water:   ['💧', 'Water', '#38bdf8', 'fire'],    shadow: ['🌑', 'Shadow', '#a78bfa', 'light'],
    light:   ['✨', 'Light', '#fef9c3', 'shadow']
  };
  const HERO = { kuro: 'shadow', akane: 'fire', goro: 'earth', ren: 'nature', kage: 'nature', sora: 'water', jin: 'light', vex: 'shadow',
    raijin: 'volt', carmilla: 'fire', kurogane: 'fire', umbra: 'shadow', fenrir: 'water', ignis: 'fire', valkor: 'volt', mantis: 'nature',
    kraken: 'water', anubis: 'earth', kodiak: 'earth', nyx: 'shadow', arachna: 'nature', aurelion: 'light' };
  const typeOf = f => HERO[f.char.id] || 'earth';
  const factor = (a, d) => (TYPES[a][3] === d ? 1.25 : (TYPES[d][3] === a ? 0.8 : 1));   // shadow and light are strong both ways
  SE.Types = { TYPES, HERO, factor, label: id => { const t = TYPES[HERO[id] || 'earth']; return `${t[0]} ${t[1]} (strong vs ${TYPES[t[3]][1]})`; } };

  let said = 0;
  const origDamage = applyDamage;
  applyDamage = function (att, def) {
    const hp = def.hp;
    const out = origDamage.apply(this, arguments);
    const d = hp - def.hp;
    if (d <= 0 || !att || !att.char || !def.char || def.hp <= 0) return out;
    const k = factor(typeOf(att), typeOf(def));
    if (k === 1) return out;
    def.hp = Math.max(1, Math.min(def.maxHp, def.hp - Math.round(d * (k - 1))));
    if ((att === Game.p1 || def === Game.p1) && Game.tick > said) {
      said = Game.tick + 100;
      spawnText(def.x, def.y - 190, k > 1 ? 'SUPER EFFECTIVE' : 'RESISTED', k > 1 ? TYPES[typeOf(att)][2] : '#94a3b8', 15);
    }
    return out;
  };

  /* ---------------- obstacles: one material per arena ---------------- */
  const KIND = { space_belt: 'pylon', ice: 'iceblock', avalanche_peak: 'iceblock', lava: 'obsidian', obsidian_forge: 'obsidian', hell: 'obsidian',
    desert: 'ruin', mirage_oasis: 'ruin', heaven: 'ruin', aether_temple: 'ruin', crypt: 'tomb', metro_city: 'wreck', buildings: 'wreck',
    crystal: 'crystal', void: 'crystal', navy_ocean: 'crate', seasand: 'crate', mag_forge: 'pylon', bio_abyss: 'pylon',
    mountains: 'rock', bamboo: 'rock', abyss_sea: 'coral' };
  let obstacles = [], ships = [], key = null;

  function plat(x, y, w) {
    const p = { x, y, w, h: 14, g: 'branch' };
    Game.platforms.push(p);
    for (let c = Math.floor(x / CHUNK_SIZE); c <= Math.floor((x + w) / CHUNK_SIZE); c++) if (Game.chunks[c]) Game.chunks[c].push(p);
    return p;
  }
  function setup() {
    obstacles = []; ships = [];
    if (Game.mode === 'MULTIPLAYER') return;
    const kind = KIND[mapId()], from = Math.max(250, Game.p1.x - 1500), to = Math.min(Game.stageW - 150, Game.p1.x + 1500);
    if (kind) for (let x = from, i = 0; x < to; x += 520, i++) {
      if (Math.abs(x - Game.p1.x) < 190) continue;
      const h = 70 + (i % 3) * 35, w = 62 + (i % 2) * 24;
      obstacles.push({ x, w, h, kind, hp: 4, hitAt: 0, regrow: 0, p: plat(x - w / 2, FLOOR_Y - h, w) });
    }
    if (mapId() === 'space_belt') for (let i = 0; i < 2; i++) ships.push({ x: Game.p1.x + (i ? 380 : -420), y: FLOOR_Y - 215 - i * 55, v: i ? -1.6 : 1.9, hp: 6, hitAt: 0, dead: 0, fall: 0 });
    if (mapId() === 'tidal_isles') for (let x = 0; x < Game.stageW; x += 1100) plat(x + 30, FLOOR_Y - SEA, 480);
  }
  const attacking = (u, x, y, rx, ry) => ((u.state === STATES.ATTACK && u.stateFrame >= 3) || (u._act && u._act.t < 30)) && Math.abs(u.x - x) < rx && Math.abs(u.y - 60 - y) < ry;
  function blast(x, y, color) {
    spawnRing(x, y, 130, color, 20); spawnHitSparks(x, y, color, 20); Game.trauma = Math.max(Game.trauma, 0.4); sfx('boom', 120);
  }
  function stepObstacles() {
    for (const o of obstacles) {
      if (o.regrow) { if (--o.regrow === 0) { o.hp = 4; o.p.y = FLOOR_Y - o.h; } continue; }
      const top = FLOOR_Y - o.h;
      for (const u of units()) {
        const gap = o.w / 2 + 20, dx = u.x - o.x;
        if (u.y > top + 8 && Math.abs(dx) < gap) {
          u.x = o.x + (dx < 0 ? -gap : gap);
          if (u !== Game.p1 && u.grounded) { u.vy = -17; u.grounded = false; }
        }
        if (u === Game.p1 && Game.tick >= o.hitAt && attacking(u, o.x, FLOOR_Y - o.h / 2, o.w / 2 + 90, 110)) {
          o.hitAt = Game.tick + 22; o.hp--; spawnHitSparks(o.x, u.y - 55, '#e2e8f0', 9); sfx('chop', 90);
          if (o.hp <= 0) { blast(o.x, FLOOR_Y - o.h / 2, '#cbd5e1'); o.p.y = -99999; o.regrow = 900; break; }
        }
      }
    }
  }
  function stepShips() {
    for (const s of ships) {
      if (s.dead) { if (--s.dead === 0) Object.assign(s, { hp: 6, fall: 0, y: FLOOR_Y - 230, x: Game.p1.x - 700 * Math.sign(s.v) }); continue; }
      if (s.hp <= 0) {
        s.fall += 0.45; s.y += s.fall; s.x += s.v * 2;
        if (Game.tick % 3 === 0) spawnParticle(s.x, s.y, R() * 2 - 1, -2, 24, 8, '#f97316', 0);
        if (s.y >= FLOOR_Y - 20) {
          blast(s.x, FLOOR_Y - 20, '#fb923c'); s.dead = 700;
          Game.enemies.forEach(e => { if (e.state !== STATES.KO && Math.abs(e.x - s.x) < 180) { e.hp = Math.max(1, e.hp - Math.round(e.maxHp * 0.12)); spawnText(e.x, e.y - 130, 'CRASH!', '#fb923c', 16); } });
          if (SE.MatchShop) SE.MatchShop.state.gold += 40;
        }
        continue;
      }
      s.x += s.v;
      if (Math.abs(s.x - Game.p1.x) > 620) s.v = Math.abs(s.v) * Math.sign(Game.p1.x - s.x);
      if (Game.tick >= s.hitAt && attacking(Game.p1, s.x, s.y, 140, 150)) {
        s.hitAt = Game.tick + 20; s.hp--; spawnHitSparks(s.x, s.y, '#fde047', 12); sfx('chop', 90);
        if (s.hp <= 0) spawnText(s.x, s.y - 50, 'GUNSHIP DOWN!', '#fb923c', 18);
      }
    }
  }

  /* ---------------- sea maps ---------------- */
  const SEA = 150;
  (function addMaps() {
    const base = SE.MAPS.find(m => m.id === 'seasand') || SE.MAPS[0];
    const add = o => { if (!SE.MAPS.some(m => m.id === o.id)) SE.MAPS.push(Object.assign({}, base, o, { fx: Object.assign({}, base.fx, { hazard: o.gimmick }) })); };
    add({ id: 'abyss_sea', icon: '🐙', name: 'Deep Ocean Dive', gimmick: 'deep_sea', sky: ['#020617', '#0c3b5e', '#0e7490'], padName: 'Deep Water', padDesc: 'Fight underwater: jump to swim up', fxName: 'Underwater', fxDesc: 'Slow, floating combat with coral and sharks' });
    add({ id: 'tidal_isles', icon: '🏝️', name: 'Tidal Isles', gimmick: 'isles', sky: ['#0c4a6e', '#38bdf8', '#fde68a'], padName: 'Islands & Sea', padDesc: 'Fight on land or dive into the sea', fxName: 'Land & Ocean', fxDesc: 'Islands above, diving water between them' });
  })();
  const inSea = u => mapId() === 'abyss_sea' ? true : (mapId() === 'tidal_isles' && (u.x % 1100) > 540 && u.y > FLOOR_Y - SEA + 12) || (mapId() === 'tidal_isles' && u.y > FLOOR_Y - SEA + 30);
  let shark = null;
  function stepSea() {
    for (const u of units()) {
      if (!inSea(u)) continue;
      if (!u.grounded) { u.vy = Math.min(u.vy - 0.6, 2.4); if (u.vy < -13) u.vy = -13; }
      if (u.state !== STATES.DASH) u.x = Math.max(54, Math.min(Game.stageW - 54, u.x - u.vx * 0.3));
      if (Game.tick % 24 === 0) spawnParticle(u.x, u.y - 100, R() - 0.5, -1.8, 40, 4, '#bae6fd', -0.02);
    }
    if (mapId() !== 'abyss_sea') return;
    if (!shark && Game.tick % 420 === 100) { const d = R() < 0.5 ? 1 : -1; shark = { x: Game.p1.x - d * 800, y: FLOOR_Y - 70 - R() * 120, d, hit: new Set() }; spawnText(Game.p1.x, Game.p1.y - 190, 'SHARK!', '#f87171', 20); }
    if (shark) {
      shark.x += shark.d * 8;
      for (const u of units()) if (!shark.hit.has(u) && Math.abs(u.x - shark.x) < 70 && Math.abs(u.y - 55 - shark.y) < 70) {
        shark.hit.add(u); u.hp = Math.max(1, u.hp - Math.round(u.maxHp * 0.07)); u.vx = shark.d * 14; spawnText(u.x, u.y - 130, 'BITE!', '#f87171', 16); sfx('heavy', 100);
      }
      if (Math.abs(shark.x - Game.p1.x) > 900) shark = null;
    }
  }

  const origStep = stepSimulation;
  stepSimulation = function () {
    const out = origStep.apply(this, arguments);
    if (!live() || Game.phase !== 'FIGHT' || Game.paused) return out;
    if (key !== Game.platforms) { key = Game.platforms; shark = null; setup(); }
    stepObstacles(); stepShips(); stepSea();
    return out;
  };

  /* ---------------- drawing ---------------- */
  const poly = (color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); };
  const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  function drawObstacle(o) {
    const w = o.w, h = o.h, l = -w / 2;
    ctx.save(); ctx.translate(o.x + (Game.tick < o.hitAt - 14 ? Math.sin(Game.tick * 2) * 4 : 0), FLOOR_Y);
    if (o.kind === 'pylon') { box('#334155', -10, -h, 20, h); box('#64748b', l, -h, w, 12); box('#1e293b', -w * 0.4, -14, w * 0.8, 14); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3; ctx.beginPath(); for (let y = 0; y < h - 20; y += 24) { ctx.moveTo(-10, -y); ctx.lineTo(10, -y - 24); } ctx.stroke(); box(Game.tick % 50 < 25 ? '#f87171' : '#7f1d1d', -4, -h - 8, 8, 8); }
    else if (o.kind === 'iceblock') { poly('rgba(186,230,253,.85)', [[l, 0], [l + 8, -h], [w / 4, -h - 6], [-l, -h * 0.7], [-l - 4, 0]]); poly('rgba(255,255,255,.6)', [[l + 12, -8], [l + 18, -h + 10], [l + 28, -h + 14]]); }
    else if (o.kind === 'obsidian') { poly('#18181b', [[l, 0], [l + 10, -h], [0, -h * 0.8], [w / 3, -h], [-l, 0]]); ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-8, -h * 0.75); ctx.lineTo(4, -h * 0.45); ctx.lineTo(-6, -6); ctx.stroke(); }
    else if (o.kind === 'ruin') { box('#a8a29e', l + 10, -h, w - 20, h); box('#d6d3d1', l, -h, w, 12); box('#d6d3d1', l, -12, w, 12); box('#78716c', -8, -h + 16, 5, h - 34); box('#78716c', 9, -h + 16, 5, h - 34); }
    else if (o.kind === 'tomb') { ctx.fillStyle = '#57534e'; ctx.beginPath(); ctx.moveTo(l, 0); ctx.lineTo(l, -h + w / 2); ctx.arc(0, -h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(-l, 0); ctx.fill(); box('#c084fc', -3, -h + 22, 6, 30); box('#c084fc', -12, -h + 30, 24, 6); }
    else if (o.kind === 'wreck') { box('#991b1b', l - 14, -h * 0.55, w + 28, h * 0.4); poly('#1f2937', [[l + 6, -h * 0.55], [l + 18, -h], [w / 2 - 14, -h], [-l, -h * 0.55]]); [l, -l].forEach(x => { ctx.fillStyle = '#09090b'; ctx.beginPath(); ctx.arc(x, -13, 15, 0, TAU); ctx.fill(); }); }
    else if (o.kind === 'crystal') { [[-0.3, 0.7, '#0891b2'], [0.3, 0.6, '#7c3aed'], [0, 1, '#67e8f9']].forEach(([dx, k, c]) => poly(c, [[dx * w - 15, 0], [dx * w - 10, -h * k + 18], [dx * w, -h * k], [dx * w + 11, -h * k + 18], [dx * w + 15, 0]])); }
    else if (o.kind === 'crate') { for (let y = 0; y < h; y += 36) { const hh = Math.min(36, h - y); box('#92400e', l, -y - hh, w, hh); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.strokeRect(l + 2, -y - hh + 2, w - 4, hh - 4); ctx.beginPath(); ctx.moveTo(l, -y); ctx.lineTo(-l, -y - hh); ctx.stroke(); } }
    else if (o.kind === 'coral') { ctx.strokeStyle = '#fb7185'; ctx.lineCap = 'round'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.moveTo(0, -h * 0.4); ctx.lineTo(l, -h * 0.75); ctx.moveTo(0, -h * 0.55); ctx.lineTo(-l, -h * 0.9); ctx.stroke(); }
    else poly('#64748b', [[l - 8, 0], [l, -h * 0.7], [-10, -h], [w / 3, -h * 0.85], [-l + 8, 0]]);
    for (let i = 0; i < 4 - o.hp; i++) { ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(l + 8 + i * 14, -h + 8); ctx.lineTo(l + 20 + i * 10, -h * 0.55); ctx.lineTo(l + 10 + i * 14, -h * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  function drawShip(s) {
    if (s.dead) return;
    const d = Math.sign(s.v);
    ctx.save(); ctx.translate(s.x, s.y + (s.hp > 0 ? Math.sin(Game.tick * 0.05 + s.v) * 6 : 0)); ctx.scale(d, 1); if (s.hp <= 0) ctx.rotate(0.5);
    poly('#475569', [[95, 4], [30, -26], [-70, -20], [-88, 0], [-62, 18], [40, 18]]);
    poly('#1e293b', [[-20, 10], [-78, 38], [-48, 10]]); poly('#94a3b8', [[35, -22], [70, -6], [30, -6]]);
    ctx.fillStyle = '#67e8f9'; for (let i = 0; i < 4; i++) ctx.fillRect(-50 + i * 20, -4, 9, 6);
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.ellipse(-96 - R() * 10, 0, 16 + R() * 8, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-40, -38, 72, 7); ctx.fillStyle = '#4ade80'; ctx.fillRect(-40, -38, 12 * Math.max(0, s.hp), 7);
    ctx.restore();
  }
  function drawScene() {
    if (mapId() === 'tidal_isles') for (let x = 0; x < Game.stageW; x += 1100) {
      if (Math.abs(x + 270 - Camera.x) > 1500) continue;
      const y = FLOOR_Y - SEA;
      poly('#a16207', [[x + 30, y], [x + 510, y], [x + 480, FLOOR_Y + 10], [x + 70, FLOOR_Y + 10]]); box('#fde68a', x + 30, y, 480, 16);
      ctx.strokeStyle = '#166534'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(x + 120, y); ctx.quadraticCurveTo(x + 105, y - 80, x + 135, y - 135); ctx.stroke();
      for (let i = 0; i < 5; i++) { ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(x + 135 + Math.cos(i * 1.26) * 40, y - 138 + Math.sin(i * 1.26) * 18, 44, 10, i * 1.26, 0, TAU); ctx.fill(); }
    }
    obstacles.forEach(o => { if (!o.regrow) drawObstacle(o); });
    ships.forEach(drawShip);
  }

  let sceneDone = false;
  const jinSpirit = new Image();
  if (window.SE_USER_PACK) jinSpirit.src = SE_USER_PACK.heroes.jin.tf;
  const HEX = (r, a) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const x = Math.cos(a + i * TAU / 6) * r, y = Math.sin(a + i * TAU / 6) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
  window.SEShields = true;
  const origFighter = drawFighter;
  drawFighter = function (f) {
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';   // no effect may leave fighters faded
    if (!sceneDone && Game.mode !== 'LOBBY') {
      sceneDone = true; drawScene();
      // water, light and shade are painted now, behind every fighter
      if (base) { ctx.save(); ctx.setTransform(base); drawWater(); if (window.SEAtmos) SEAtmos(); ctx.restore(); }
    }
    const sc = f.scale || 1, cy = f.y - 68 * sc;
    if (f.char.id === 'jin' && f.transformed && (f.state === STATES.ATTACK || f._act) && jinSpirit.complete && jinSpirit.naturalWidth) {
      const h = 250 * sc, w = h * jinSpirit.naturalWidth / jinSpirit.naturalHeight, punch = f.state === STATES.ATTACK ? f.facing * 34 : 0;
      ctx.save(); ctx.globalAlpha = 0.5 + 0.1 * Math.sin(Game.tick * 0.1);
      ctx.drawImage(jinSpirit, f.x - w / 2 + punch - f.facing * 24, f.y - h - 12, w, h); ctx.restore();
    }
    const out = origFighter.apply(this, arguments);
    if (f.state !== STATES.KO && (f.shieldHp > 0 || f.parryImmuneTimer > 0)) {
      const col = f.parryImmuneTimer > 0 ? '#a3e635' : '#38bdf8';
      ctx.save(); ctx.translate(f.x, cy); ctx.scale(0.82 * sc, 1.12 * sc);
      const g = ctx.createRadialGradient(0, 0, 30, 0, 0, 72); g.addColorStop(0, col + '00'); g.addColorStop(1, col + '66');
      ctx.fillStyle = g; HEX(72, TAU / 12); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
      ctx.lineWidth = 1; ctx.globalAlpha = 0.45; for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate(i * TAU / 6 + Game.tick * 0.02); ctx.translate(46, 0); HEX(14, 0); ctx.stroke(); ctx.restore(); }
      ctx.restore();
    }
    if (f.parryWindow > 0 && (f.state === STATES.BLOCK || f.parryActiveTimer > 0)) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x + f.facing * 42 * sc, cy); ctx.scale(f.facing * sc, sc);
      [[14, '#b45309', 0.5], [7, '#fbbf24', 0.85], [2.5, '#ffffff', 1]].forEach(([w, c, a]) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(-14, -62); ctx.quadraticCurveTo(34, 0, -14, 62); ctx.stroke();
      });
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#fde68a'; ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff';
      const t = (Game.tick % 12) / 12; ctx.beginPath(); ctx.moveTo(-14 + 48 * t * (1 - t) * 2, -62 + 124 * t); ctx.lineTo(8 + 48 * t * (1 - t) * 2, -62 + 124 * t); ctx.stroke();
      ctx.restore();
    }
    return out;
  };

  let base = null;
  function drawWater() {
    if (!live()) return;
    const sea = mapId() === 'abyss_sea', isles = mapId() === 'tidal_isles';
    const ws = Math.min(vw / 960, vh / VIEW_H) * Camera.zoom, floor = (vh > vw * 1.08) ? vh * 0.65 : vh * 0.84;
    const sx = x => vw / 2 + (x - Camera.x) * ws, sy = y => floor + (y - FLOOR_Y - Camera.y) * ws;
    ctx.save();
    if (shark) {
      ctx.translate(sx(shark.x), sy(shark.y)); ctx.scale(shark.d * ws, ws);
      poly('#64748b', [[80, 0], [30, -26], [8, -26], [-6, -52], [-18, -24], [-64, -8], [-92, -30], [-82, 2], [-92, 26], [-62, 8], [10, 24], [52, 16]]);
      poly('#e2e8f0', [[74, 4], [40, 18], [0, 20], [30, 6]]); box('#0f172a', 48, -10, 6, 6);
      ctx.restore(); ctx.save();
    }
    if (sea || isles) {
      const top = sea ? 0 : sy(FLOOR_Y - SEA);
      const wave = x => top + (sea ? 0 : Math.sin((x + Camera.x * ws) * 0.025 + Game.tick * 0.06) * 5);
      const ranges = [];
      if (sea) ranges.push([0, vw]);
      else for (let x = -1100; x < Game.stageW + 1100; x += 1100) { const a = Math.max(0, sx(x + 510)), b = Math.min(vw, sx(x + 1130)); if (b > a) ranges.push([a, b]); }
      for (const [a, b] of ranges) {
        const g = ctx.createLinearGradient(0, top, 0, vh); g.addColorStop(0, 'rgba(56,189,248,.22)'); g.addColorStop(1, 'rgba(3,37,92,.55)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a, vh); for (let x = a; x <= b; x += 20) ctx.lineTo(x, wave(x)); ctx.lineTo(b, wave(b)); ctx.lineTo(b, vh); ctx.fill();
        if (!sea) { ctx.strokeStyle = 'rgba(224,242,254,.85)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = a; x <= b; x += 20) ctx.lineTo(x, wave(x)); ctx.stroke(); }
      }
      if (sea) {
        ctx.fillStyle = 'rgba(186,230,253,.07)';
        for (let i = 0; i < 5; i++) { const x = ((i * 0.23 * vw + Game.tick * 0.3 - Camera.x * 0.1) % (vw + 200) + vw + 200) % (vw + 200) - 100; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 34, 0); ctx.lineTo(x - 60, vh); ctx.lineTo(x - 130, vh); ctx.fill(); }
      }
    }
    ctx.restore();
  }
  const origRender = renderScene;
  renderScene = function () {
    sceneDone = false; ctx.globalAlpha = 1; base = ctx.getTransform();
    return origRender.apply(this, arguments);
  };

  /* show your element when a match starts */
  let shownFor = null;
  setInterval(() => {
    if (!live()) { shownFor = null; return; }
    if (shownFor === Game.platforms || Game.phase !== 'FIGHT') return;
    shownFor = Game.platforms;
    const foe = Game.enemies[0];
    spawnText(Game.p1.x, Game.p1.y - 170, TYPES[typeOf(Game.p1)][0] + ' ' + TYPES[typeOf(Game.p1)][1] + (foe ? '  vs  ' + TYPES[typeOf(foe)][0] + ' ' + TYPES[typeOf(foe)][1] : ''), '#f8fafc', 16);
  }, 900);
  SE.Arena14 = { obstacles: () => obstacles, ships: () => ships, inSea };
})();
