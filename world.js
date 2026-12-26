'use strict';
/* v13: a distinct look and rule for every arena, fractal lightning, trees, fading clouds, time rift. */
(function () {
  const R = Math.random, TAU = Math.PI * 2;
  const chunkOf = x => Math.max(0, Math.floor(x / CHUNK_SIZE));

  /* ---------------- lightning: branching, re-jagged every few frames, with glow and ground flash ---- */
  let flash = 0;
  function branch(x0, y0, x1, y1, rough) {
    let pts = [[x0, y0], [x1, y1]];
    for (let d = 0; d < 5; d++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        next.push([(a[0] + b[0]) / 2 + (R() - 0.5) * rough, (a[1] + b[1]) / 2 + (R() - 0.5) * rough * 0.25], b);
      }
      pts = next; rough *= 0.55;
    }
    return pts;
  }
  function stroke(c, pts, color, w, alpha) {
    c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
    c.lineJoin = 'round'; c.lineCap = 'round';
    [[w * 6, 0.12, color], [w * 2.6, 0.45, color], [w, 1, '#ffffff']].forEach(([lw, al, col]) => {
      c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = al * alpha; c.stroke();
    });
  }
  const SEBolt = window.SEBolt = function (c, x, top, floor, color, life) {
    const a = Math.max(0.25, Math.min(1, life)), main = branch(x + (R() - 0.5) * 140, top, x, floor, 150);
    c.save(); c.globalCompositeOperation = 'lighter';
    stroke(c, main, color, 4.5, a);
    for (let k = 0; k < 4; k++) {
      const p = main[4 + Math.floor(R() * (main.length - 10))];
      stroke(c, branch(p[0], p[1], p[0] + (R() - 0.5) * 320, p[1] + 60 + R() * 170, 70), color, 1.6, a * 0.8);
    }
    const g = c.createRadialGradient(x, floor, 4, x, floor, 150);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, color); g.addColorStop(1, color + '00');
    c.globalAlpha = a * 0.8; c.fillStyle = g; c.beginPath(); c.ellipse(x, floor, 150, 40, 0, 0, TAU); c.fill();
    for (let i = 0; i < 10; i++) { const an = -R() * Math.PI, r = 30 + R() * 90; stroke(c, [[x, floor], [x + Math.cos(an) * r, floor + Math.sin(an) * r * 0.5]], color, 1.2, a); }
    c.restore();
    flash = Math.max(flash, 0.45 * a);
  };

  /* ---------------- arena identity: [name, rule line, ambient particle, colour] ---------------- */
  const THEME = {
    ice:            ['Ice Wind', 'Gusts push and chill everyone', 'snow', '#e0f2fe'],
    lava:           ['Volcano', 'Meteors fall from the sky', 'ember', '#fb923c'],
    hell:           ['Crushing Hellfire', 'Gravity slams airborne fighters', 'ember', '#ef4444'],
    heaven:         ['Judgement Light', 'Beams heal you and smite foes', 'feather', '#fef9c3'],
    clouds:         ['Breaking Clouds', 'Clouds vanish after you land', 'mist', '#ffffff'],
    seasand:        ['Tsunami Shore', 'Giant waves sweep the beach', 'bubble', '#7dd3fc'],
    buildings:      ['Neon Grid', 'Laser sweeps cross the roofs', 'rain', '#f0abfc'],
    jungle:         ['Living Jungle', 'Climb the trees or cut them down', 'leaf', '#4ade80'],
    mountains:      ['Thunder Peak', 'Lightning hunts the fighters', 'rain', '#bae6fd'],
    bamboo:         ['Petal Gale', 'Blade winds slice the grove', 'petal', '#fb7185'],
    crystal:        ['Crystal Fall', 'Lances drop from the ceiling', 'spark', '#67e8f9'],
    desert:         ['Sandstorm', 'Tornadoes roam the ruins', 'sand', '#fcd34d'],
    crypt:          ['Wraith Night', 'Spirits swoop and drain', 'wisp', '#c084fc'],
    void:           ['Zero Gravity', 'Pulses lift everyone', 'star', '#e879f9'],
    space_belt:     ['Space War', 'Fleets fire on the arena', 'star', '#ffffff'],
    time_rift:      ['Time Rift', 'Freeze, slow, fast-forward and rewind', 'spark', '#5eead4'],
    metro_city:     ['Falling City', 'Towers collapse', 'ash', '#cbd5e1'],
    navy_ocean:     ['Naval Battle', 'Warships shell the deck', 'bubble', '#93c5fd'],
    bio_abyss:      ['Reactor Leak', 'Vents erupt with acid', 'bubble', '#a3e635'],
    mag_forge:      ['Magnet Pulse', 'Fields drag fighters around', 'spark', '#f472b6'],
    mirage_oasis:   ['Mirage', 'Hot gusts bend the air', 'sand', '#fdba74'],
    obsidian_forge: ['Slag Foundry', 'Molten metal pours down', 'ember', '#f59e0b'],
    aether_temple:  ['Aether Lift', 'Updrafts carry you high', 'wisp', '#a5b4fc'],
    avalanche_peak: ['Avalanche', 'Snow walls roll downhill', 'snow', '#ffffff']
  };
  const id = () => (Game.mapObj && Game.mapObj.id) || 'ice';
  const live = () => Game.mode !== 'LOBBY' && !Game.is3D && Game.p1;
  const units = () => [Game.p1].concat(Game.enemies).filter(u => u && u.state !== STATES.KO);

  /* ---------------- per match state ---------------- */
  let key = null, trees = [], broken = [], ships = [], shots = [], wind = { t: 260, left: 0, dir: 1 };
  const time = { mode: 'normal', left: 0, next: 300, n: 0, history: [] };

  function addPlat(x, y, w) {
    const p = { x, y, w, h: 14, g: 'branch' };
    Game.platforms.push(p);
    for (let c = chunkOf(x); c <= chunkOf(x + w); c++) if (Game.chunks[c]) Game.chunks[c].push(p);
    return p;
  }
  function setup() {
    trees = []; broken = []; ships = []; shots = []; wind = { t: 260, left: 0, dir: 1 };
    Object.assign(time, { mode: 'normal', left: 0, next: 300, n: 0, history: [] });
    if (id() === 'jungle' && Game.mode !== 'MULTIPLAYER') {
      const x0 = Math.max(300, Game.p1.x - 1100), x1 = Math.min(Game.stageW - 200, Game.p1.x + 1100);
      for (let x = x0; x < x1; x += 430) {
        if (Math.abs(x - Game.p1.x) < 150) continue;
        const t = { x, hp: 5, fall: 0, dir: 1, hitAt: 0, regrow: 0 };
        t.plats = [addPlat(x - 125, FLOOR_Y - 105, 110), addPlat(x + 15, FLOOR_Y - 205, 110), addPlat(x - 80, FLOOR_Y - 310, 160)];
        t.ys = t.plats.map(p => p.y);
        trees.push(t);
      }
    }
    if (id() === 'space_belt') for (let i = 0; i < 6; i++) ships.push({ x: R(), y: 0.08 + R() * 0.3, v: (i % 2 ? 1 : -1) * (0.0006 + R() * 0.001), side: i % 2 });
    const t = THEME[id()];
    if (t && SE.showBanner) setTimeout(() => { if (live()) spawnText(Game.p1.x, Game.p1.y - 215, t[0] + ': ' + t[1], t[3], 17); }, 1500);
  }

  /* ---------------- rules ---------------- */
  function stepTrees() {
    for (const t of trees) {
      if (t.regrow > 0) { if (--t.regrow === 0) { t.hp = 5; t.fall = 0; t.plats.forEach((p, i) => { p.y = t.ys[i]; }); } continue; }
      if (t.hp <= 0) {
        t.fall = Math.min(1.5, t.fall + 0.012 + t.fall * 0.045);
        if (t.fall >= 1.5) {
          const ix = t.x + t.dir * 230;
          units().forEach(u => { if (Math.abs(u.x - ix) < 170 && u.y > FLOOR_Y - 90) { u.hp = Math.max(1, u.hp - Math.round(u.maxHp * 0.08)); u.vy = -9; u.grounded = false; spawnText(u.x, u.y - 130, 'TIMBER!', '#a3e635', 16); } });
          spawnRing(ix, FLOOR_Y - 6, 170, '#a3e635', 22); spawnHitSparks(ix, FLOOR_Y - 20, '#4ade80', 22); Game.trauma = Math.max(Game.trauma, 0.5);
          t.regrow = 900;
        }
        continue;
      }
      for (const u of units()) {
        if (u.state !== STATES.ATTACK || u.stateFrame < 3 || Game.tick < t.hitAt || Math.abs(u.x - t.x) > 105 || u.y < FLOOR_Y - 140) continue;
        t.hitAt = Game.tick + 24; t.hp--; t.dir = u.x < t.x ? 1 : -1;
        spawnHitSparks(t.x, u.y - 60, '#d6a15c', 9);
        if (window.SEVoice) SEVoice.play('chop');
        if (t.hp <= 0) { t.plats.forEach(p => { p.y = -99999; }); spawnText(t.x, FLOOR_Y - 250, 'TREE DOWN!', '#a3e635', 18); }
      }
    }
  }
  function stepClouds() {
    for (const u of units()) {
      const p = u.grounded && u.groundPlat;
      if (p && !p._fade && p.y > -9000 && p.g !== 'wind') { p._fade = 75; broken.push({ p, y: p.y, t: 0 }); }
    }
    for (let i = broken.length - 1; i >= 0; i--) {
      const b = broken[i]; b.t++;
      if (b.t < 75 && b.t % 6 === 0) spawnParticle(b.p.x + R() * b.p.w, b.y + 6, (R() - 0.5) * 2, 1.5, 24, 6, '#ffffff', 0.05);
      if (b.t === 75) { spawnHitSparks(b.p.x + b.p.w / 2, b.y, '#ffffff', 18); b.p.y = -99999; }
      if (b.t > 330) { b.p.y = b.y; b.p._fade = 0; broken.splice(i, 1); }
    }
  }
  function stepWind() {
    if (wind.left > 0) {
      wind.left--;
      units().forEach(u => {
        if (u.state !== STATES.DASH) u.x = Math.max(54, Math.min(Game.stageW - 54, u.x + wind.dir * (u.grounded ? 1.7 : 3.2)));
        u.chillTimer = Math.max(u.chillTimer || 0, 20);
      });
    } else if (--wind.t <= 0) {
      wind.left = 150; wind.t = 420; wind.dir = R() < 0.5 ? -1 : 1;
      spawnText(Game.p1.x, Game.p1.y - 190, wind.dir > 0 ? 'ICE WIND >>>' : '<<< ICE WIND', '#bae6fd', 20);
    }
  }
  function stepWar() {
    if (Game.tick % 110 === 0) shots.push({ x: Game.p1.x + (R() - 0.5) * 700, warn: 55, fire: 16, side: R() < 0.5 ? -1 : 1, hit: new Set() });
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.warn > 0) { s.warn--; continue; }
      if (s.fire === 16) { spawnRing(s.x, FLOOR_Y - 6, 120, '#f87171', 20); Game.trauma = Math.max(Game.trauma, 0.3); if (window.SEVoice) SEVoice.play('boom'); }
      units().forEach(u => {
        if (s.hit.has(u) || Math.abs(u.x - s.x) > 62 || u.invulnFrames > 0) return;
        s.hit.add(u); u.hp = Math.max(1, u.hp - Math.round(u.maxHp * 0.06)); u.vy = -8; u.grounded = false;
        spawnText(u.x, u.y - 130, 'ORBITAL STRIKE', '#f87171', 14);
      });
      if (--s.fire <= 0) shots.splice(i, 1);
    }
  }

  /* Time rift: returns how many simulation steps to run this frame */
  const CYCLE = [['freeze', 'TIME FREEZE', '#a855f7', 150], ['fast', 'FAST-FORWARD x2', '#fbbf24', 260], ['slow', 'SLOW MOTION', '#38bdf8', 260], ['rewind', 'TIME REWIND', '#5eead4', 70]];
  function timeRate() {
    const solo = Game.mode !== 'MULTIPLAYER' && Game.phase === 'FIGHT';
    if (!live() || id() !== 'time_rift' || !solo || Game.paused) return 1;
    if (SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.timeState.mode = time.mode;
    time.n++;
    if (time.mode === 'normal') {
      if (time.n % 4 === 0) { time.history.push(units().map(u => [u, u.x, u.y])); if (time.history.length > 30) time.history.shift(); }
      if (--time.next <= 0) {
        const c = CYCLE[time.turn = ((time.turn == null ? -1 : time.turn) + 1) % CYCLE.length];
        time.mode = c[0]; time.left = c[3]; time.label = c[1]; time.color = c[2];
        spawnText(Game.p1.x, Game.p1.y - 200, c[1] + '!', c[2], 24);
      }
      return 1;
    }
    if (--time.left <= 0) { time.mode = 'normal'; time.next = 330; return 1; }
    if (time.mode === 'freeze') Game.enemies.forEach(e => { e.freezeTimer = Math.max(e.freezeTimer || 0, 2); });
    if (time.mode === 'rewind') {
      const snap = time.history.pop();
      if (snap) snap.forEach(([u, x, y]) => { if (u.state !== STATES.KO) { if (time.n % 3 === 0) spawnGhost(u.x, u.y, u.facing, u.scale, '#5eead4'); u.x = x; u.y = y; u.vx = u.vy = 0; } });
    }
    if (time.mode === 'fast') return 2;
    if (time.mode === 'slow') return time.n % 3 === 0 ? 1 : 0;
    return 1;
  }

  const origStep = stepSimulation;
  stepSimulation = function () {
    const n = timeRate();
    let out;
    for (let i = 0; i < n; i++) out = origStep.apply(this, arguments);
    if (!n || !live() || Game.phase !== 'FIGHT' || Game.paused) return out;
    if (key !== Game.platforms) { key = Game.platforms; setup(); }
    const m = id();
    if (Game.mode !== 'MULTIPLAYER') {
      if (m === 'jungle') stepTrees();
      if (m === 'clouds') stepClouds();
      if (m === 'ice') stepWind();
      if (m === 'space_belt') stepWar();
    }
    return out;
  };

  /* ---------------- world-space scenery behind the fighters ---------------- */
  function drawTrees() {
    for (const t of trees) {
      if (t.regrow > 0) { ctx.fillStyle = '#713f12'; ctx.fillRect(t.x - 17, FLOOR_Y - 26, 34, 26); continue; }
      ctx.save(); ctx.translate(t.x + Math.sin(Game.tick * 0.9) * (Game.tick < t.hitAt - 12 ? 5 : 0), FLOOR_Y); ctx.rotate(t.fall * t.dir);
      ctx.fillStyle = '#5b3716'; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-11, -350); ctx.lineTo(11, -350); ctx.lineTo(22, 0); ctx.fill();
      ctx.strokeStyle = '#7c4a1e'; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -80); ctx.lineTo(-70, -105); ctx.moveTo(0, -180); ctx.lineTo(70, -205); ctx.moveTo(0, -285); ctx.lineTo(-40, -310); ctx.lineTo(40, -310); ctx.stroke();
      [[-60, -370, 62, '#14532d'], [55, -365, 66, '#166534'], [0, -420, 80, '#15803d'], [-14, -440, 42, '#22c55e']].forEach(([x, y, r, c], i) => {
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.sin(Game.tick * 0.02 + i) * 6, y, r, 0, TAU); ctx.fill();
      });
      for (let i = 0; i < 5 - t.hp; i++) { ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-14, -40 - i * 11); ctx.lineTo(12, -50 - i * 11); ctx.stroke(); }
      ctx.restore();
    }
  }
  let sceneDone = false;
  const origFighter = drawFighter;
  drawFighter = function (f) {
    if (!sceneDone && Game.mode !== 'LOBBY') { sceneDone = true; drawTrees(); }
    return origFighter.apply(this, arguments);
  };
  const origFx = MapGimmicks.drawEffects;
  MapGimmicks.drawEffects = function (c, tk) {
    origFx.apply(this, arguments);
    for (const s of shots) {
      c.save();
      if (s.warn > 0) {
        c.strokeStyle = '#f87171'; c.lineWidth = 3; c.globalAlpha = 0.5 + Math.abs(Math.sin(tk * 0.3)) * 0.5;
        c.beginPath(); c.ellipse(s.x, FLOOR_Y - 2, 62 * (1 + s.warn / 55), 13, 0, 0, TAU); c.stroke();
        c.setLineDash([5, 12]); c.beginPath(); c.moveTo(s.x + s.side * 380, FLOOR_Y - 700); c.lineTo(s.x, FLOOR_Y); c.stroke();
      } else {
        c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
        [[70, '#7f1d1d', 0.5], [34, '#ef4444', 0.8], [12, '#ffffff', 1]].forEach(([w, col, a]) => {
          c.strokeStyle = col; c.lineWidth = w * (s.fire / 16); c.globalAlpha = a;
          c.beginPath(); c.moveTo(s.x + s.side * 380, FLOOR_Y - 700); c.lineTo(s.x, FLOOR_Y); c.stroke();
        });
      }
      c.restore();
    }
  };

  /* ---------------- screen-space sky, particles, time tint ---------------- */
  const P = Array.from({ length: 70 }, () => [R(), R(), 0.4 + R()]);
  const wrap = (v, m) => ((v % m) + m) % m;
  function ambient() {
    const t = THEME[id()];
    if (!t || SE.save.settings.reduceMotion) return;
    const [, , kind, color] = t, k = Game.tick, cam = Camera.x;
    const fall = { snow: 1.3, rain: 16, ember: -1.2, bubble: -0.8, leaf: 1, petal: 1.1, feather: 0.6, ash: 0.7, sand: 0.3, wisp: -0.5, mist: 0, spark: -0.3, star: 0 }[kind];
    const drift = (kind === 'sand' ? 7 : kind === 'mist' ? 0.6 : 0) + (wind.left > 0 ? wind.dir * 13 : 0);
    ctx.save(); ctx.fillStyle = ctx.strokeStyle = color;
    for (let i = 0; i < P.length; i++) {
      const [px, py, d] = P[i];
      const x = wrap(px * vw + k * drift * d - cam * d * 0.2 + Math.sin(k * 0.02 + i) * 14, vw), y = wrap(py * vh + k * fall * d, vh);
      ctx.globalAlpha = kind === 'star' ? 0.3 + 0.7 * Math.abs(Math.sin(k * 0.03 + i)) : 0.55;
      ctx.beginPath();
      if (kind === 'rain') { ctx.lineWidth = 1.2; ctx.moveTo(x, y); ctx.lineTo(x - 4 + drift, y + 18 * d); ctx.stroke(); continue; }
      if (kind === 'leaf' || kind === 'petal' || kind === 'feather') ctx.ellipse(x, y, 6 * d, 2.6 * d, k * 0.04 + i, 0, TAU);
      else if (kind === 'mist') { ctx.globalAlpha = 0.05; ctx.ellipse(x, y, 90 * d, 26 * d, 0, 0, TAU); }
      else if (kind === 'bubble') { ctx.arc(x, y, 3 * d, 0, TAU); ctx.lineWidth = 1; ctx.stroke(); continue; }
      else if (kind === 'wisp') { ctx.arc(x, y, 7 * d, 0, TAU); ctx.globalAlpha = 0.18; }
      else ctx.arc(x, y, (kind === 'star' ? 1.1 : 2.1) * d, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  function war() {
    for (const s of ships) {
      s.x = wrap(s.x + s.v, 1.2);
      const x = s.x * vw - vw * 0.1, y = s.y * vh, d = Math.sign(s.v);
      ctx.fillStyle = s.side ? '#475569' : '#7f1d1d';
      ctx.beginPath(); ctx.moveTo(x + d * 46, y); ctx.lineTo(x - d * 24, y - 13); ctx.lineTo(x - d * 14, y); ctx.lineTo(x - d * 24, y + 13); ctx.fill();
      ctx.fillStyle = '#67e8f9'; ctx.fillRect(x - d * 28 - 4, y - 3, 8, 6);
      const beam = (Game.tick + s.side * 40 + Math.floor(s.y * 500)) % 95;
      if (beam < 22) { ctx.strokeStyle = s.side ? '#38bdf8' : '#f87171'; ctx.lineWidth = 3; const bx = x + d * (50 + beam * 16); ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(bx + d * 34, y); ctx.stroke(); }
      if (beam === 30) s.boom = { x: x + d * 420, y, t: 14 };
      if (s.boom && s.boom.t > 0) { s.boom.t--; ctx.globalAlpha = s.boom.t / 14; ctx.fillStyle = '#fdba74'; ctx.beginPath(); ctx.arc(s.boom.x, s.boom.y, 24 - s.boom.t, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    }
  }
  const origRender = renderScene;
  renderScene = function () {
    sceneDone = false;
    const out = origRender.apply(this, arguments);
    if (!live()) return out;
    ctx.save();
    if (id() === 'space_belt') war();
    ambient();
    if (id() === 'mountains' && Game.tick % 240 < 2) flash = Math.max(flash, 0.3);
    if (flash > 0.01) { ctx.globalAlpha = flash; ctx.fillStyle = '#e0f2fe'; ctx.fillRect(0, 0, vw, vh); flash *= 0.78; }
    if (id() === 'time_rift' && time.mode !== 'normal') {
      ctx.globalAlpha = 0.14; ctx.fillStyle = time.color; ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.font = '900 18px sans-serif'; ctx.fillStyle = time.color;
      ctx.fillText(time.label + '  ' + Math.ceil(time.left / 60) + 's', vw / 2, vh * 0.3);
    }
    ctx.restore();
    return out;
  };
  SE.World = { THEME, time, trees: () => trees };
})();
