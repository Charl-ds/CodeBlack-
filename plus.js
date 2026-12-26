'use strict';
/* ============================================================================
   SHADOW ECLIPSE v10 "PLUS" LAYER
   Loaded last. Adds on top of the existing game without rewriting it:
   class-based skill effects, turn animation, combat sounds, survival/savage
   poise, item passives, 75 skill signatures, hold-for-details, AI details.
   ============================================================================ */
(function () {
  const Plus = SE.Plus = {};
  const FX = [];
  const LATER = [];               // delayed combat actions {t, fn}
  let CUR = null;                 // fighter whose code is running (decides effect style)

  /* ---------------- 1. fighting style per hero ---------------- */
  const BY_WEAPON = {
    gauntlets: 'fist', kanabo: 'smash', seismic_mauls: 'smash', flame_halberd: 'smash',
    staff: 'magic', fans: 'magic', trident_anchor: 'magic', sun_lance: 'magic', lunar_whip: 'magic', web_needles: 'magic',
    claws: 'claw', fang_blades: 'claw', kusarigama: 'chain', naginata: 'pierce'
  };
  function styleOf(f) {
    if (!f || !f.char) return 'blade';
    if (f.char.isBeastHero && f.transformed && f.tfStage === 1) {
      const k = getWeaponVfxKind(f);
      return k === 'blunt' ? 'smash' : k === 'magic' ? 'magic' : k === 'claw' ? 'claw' : (f.char.id === 'ignis' ? 'magic' : 'claw');
    }
    return BY_WEAPON[f.char.weapon] || 'blade';
  }
  Plus.styleOf = styleOf;

  function add(type, x, y, color, r, life, extra) {
    if (FX.length > 46) FX.shift();
    if (isSavageOffscreen(x, 760)) return;
    FX.push(Object.assign({ type, x, y, color: color || '#fff', r, life, max: life, seed: Math.random() * 6.28 }, extra));
  }

  function styleHit(style, x, y, color, big, dir) {
    const k = big ? 1.45 : 1;
    if (style === 'fist') add('fist', x, y, color, 34 * k, 16, { dir });
    else if (style === 'smash') { add('smash', x, y + 58, color, 62 * k, 26, { dir }); add('fist', x, y, color, 22 * k, 10, { dir }); }

    else if (style === 'claw') add('claw', x, y, color, 46 * k, 16, { dir });
    else if (style === 'pierce') add('pierce', x, y, color, 90 * k, 14, { dir });
  }

  /* ---------------- 2. drawing ---------------- */
  function drawFx(c) {
    for (const e of FX) {
      const p = 1 - e.life / e.max, a = Math.min(1, e.life / e.max * 1.6);
      c.save();
      c.translate(e.x, e.y);
      c.globalAlpha = a; c.strokeStyle = e.color; c.fillStyle = e.color; c.lineCap = 'round';
      if (e.type === 'circle') {
        const r = e.r * (0.55 + 0.45 * Math.min(1, p * 3));
        c.scale(1, e.squash);
        c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.stroke();
        c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, r * 0.74, 0, 6.2832); c.stroke();
        c.rotate(e.seed + p * 3);
        for (let tri = 0; tri < 2; tri++) {
          c.beginPath();
          for (let i = 0; i <= 3; i++) { const t = i * 2.0944 + tri * 1.0472; c[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r * 0.74, Math.sin(t) * r * 0.74); }
          c.stroke();
        }
        c.rotate(-p * 6);
        for (let i = 0; i < 8; i++) { const t = i * 0.7854; c.fillRect(Math.cos(t) * r * 0.87 - 2.5, Math.sin(t) * r * 0.87 - 2.5, 5, 5); }
      } else if (e.type === 'fist') {
        const r = e.r * (0.4 + p);
        c.lineWidth = 6 * (1 - p) + 1; c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.stroke();
        c.fillStyle = '#ffffff';
        c.beginPath();
        for (let i = 0; i < 16; i++) { const t = e.seed + i * 0.3927, d = (i % 2 ? 0.32 : 0.95) * e.r * (1 - p * 0.6); c[i ? 'lineTo' : 'moveTo'](Math.cos(t) * d, Math.sin(t) * d); }
        c.closePath(); c.fill(); c.lineWidth = 2; c.stroke();
      } else if (e.type === 'smash') {
        c.lineWidth = 3.5;
        for (let i = 0; i < 7; i++) {
          const side = i % 2 ? 1 : -1, len = e.r * (0.5 + ((i * 37) % 10) / 14) * Math.min(1, p * 3 + 0.3);
          c.beginPath(); c.moveTo(0, 0); c.lineTo(side * len * 0.5, ((i * 13) % 9) - 4); c.lineTo(side * len, ((i * 29) % 13) - 4); c.stroke();
        }
        for (let i = 0; i < 9; i++) {
          const vx = (i - 4) * e.r * 0.22, h = e.r * (0.7 + (i % 3) * 0.35), y = -h * 4 * p * (1 - p), s = 5 + (i % 3) * 3;
          c.save(); c.translate(vx * p * 1.6, y); c.rotate(e.seed + p * 6 + i);
          c.fillStyle = i % 3 ? '#57534e' : e.color; c.fillRect(-s / 2, -s / 2, s, s); c.restore();
        }
        c.beginPath(); c.ellipse(0, 0, e.r * (0.3 + p), e.r * 0.22 * (0.3 + p), 0, 0, 6.2832); c.stroke();
      } else if (e.type === 'claw') {
        c.scale(e.dir || 1, 1);
        for (let i = -1; i <= 1; i++) {
          const g = Math.min(1, p * 2.4);
          c.lineWidth = 7 * (1 - p) + 1.5;
          c.beginPath(); c.moveTo(-e.r * 0.6, -e.r * 0.6 + i * 15);
          c.quadraticCurveTo(e.r * 0.25 * g, -e.r * 0.2 + i * 15, -e.r * 0.6 + e.r * 1.1 * g, -e.r * 0.6 + e.r * 1.2 * g + i * 15); c.stroke();
        }
      } else if (e.type === 'chain') {
        const dx = e.x2 - e.x, dy = e.y2 - e.y, n = Math.min(22, Math.max(4, Math.hypot(dx, dy) / 17 | 0)), g = Math.min(1, p * 3);
        const ang = Math.atan2(dy, dx);
        c.lineWidth = 2.6;
        for (let i = 0; i < n * g; i++) {
          const t = i / n, sag = Math.sin(t * 3.14) * 22 * (1 - p);
          c.beginPath(); c.ellipse(dx * t, dy * t + sag, 9, i % 2 ? 2.5 : 5.5, ang, 0, 6.2832); c.stroke();
        }
      } else if (e.type === 'pierce') {
        c.scale(e.dir || 1, 1);
        for (let i = -1; i <= 1; i++) {
          const len = e.r * (i ? 0.7 : 1), x = -len * 0.5 + len * p;
          c.beginPath(); c.moveTo(x - len * 0.55, i * 17 - 3); c.lineTo(x + len * 0.55, i * 17); c.lineTo(x - len * 0.55, i * 17 + 3); c.closePath(); c.fill();
        }
      }
      c.restore();
    }
  }
  const origStorms = drawFieldStorms;
  drawFieldStorms = function () {
    origStorms();
    const c = Plus.ctx || (Plus.ctx = document.getElementById('gameCanvas').getContext('2d'));
    drawFx(c);
  };

  /* ---------------- 3. route "slash" effects by style ---------------- */
  const origSlash = spawnSlashLine;
  const lastAt = {};
  spawnSlashLine = function (x1, y1, x2, y2, color, w, life) {
    const style = CUR ? styleOf(CUR) : 'blade';
    if (style === 'blade') return origSlash(x1, y1, x2, y2, color, w, life);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (style === 'chain') return add('chain', CUR.x, CUR.y - 68, color, 0, 18, { x2: x2, y2: (y1 + y2) / 2 });
    const key = style + (Math.round(mx / 70)) + ':' + (Math.round(my / 60));
    if (lastAt[key] > Game.tick - 8) return;
    lastAt[key] = Game.tick;
    styleHit(style, mx, my, color, (w || 7) > 12, CUR.facing);
  };

  if (SE.Sprites && SE.Sprites.spawnSkillVFX) {
    const origVfx = SE.Sprites.spawnSkillVFX;
    SE.Sprites.spawnSkillVFX = function (x, y, dir, sk, isUlt, targets) {
      const style = CUR ? styleOf(CUR) : 'blade';
      const kind = sk && sk.kind;
      // storms, meteors and vortexes already look right for every class
      if (sk && sk.motion === 'spin_whirl') return;
      if (style === 'blade' || kind === 'meteor' || kind === 'storm' || kind === 'vortex') return origVfx(x, y, dir, sk, isUlt, targets);
      const col = (sk && sk.color) || (CUR.char.accent || '#fff');
      styleHit(style, x + dir * 90, y - 66, col, isUlt, dir);
      if (isUlt) styleHit(style, x + dir * 190, y - 66, col, true, dir);
    };
  }

  /* ---------------- 4. cast presentation ---------------- */
  function castFlourish(f, sk, slot) {
    const style = styleOf(f), ult = slot === 's3';
    const col = sk.color || (f.transformed ? f.char.tfAccent : f.char.accent) || '#e2e8f0';
    if (style === 'magic') {
      if (ult) add('circle', f.x, f.y - 4, col, 110, 40, { squash: 0.28 });
    } else if (style === 'fist') {
      for (let i = 0; i < (ult ? 3 : 1); i++) LATER.push({ t: i * 7, fn: () => styleHit('fist', f.x + f.facing * (70 + i * 45), f.y - 62 - (i % 2) * 22, col, ult, f.facing) });
      if (ult) styleHit('smash', f.x, f.y - 58, col, true, f.facing);
    } else if (style === 'smash') {
      for (let i = 0; i < (ult ? 4 : 2); i++) LATER.push({ t: 8 + i * 6, fn: () => add('smash', f.x + f.facing * (60 + i * 85), f.y, col, ult ? 90 : 60, 30) });
      if (ult) Game.shake = Math.max(Game.shake, 18);
    } else if (ult) {
      for (let i = 0; i < 3; i++) LATER.push({ t: 6 + i * 8, fn: () => styleHit(style === 'blade' ? 'claw' : style, f.x + f.facing * (90 + i * 60), f.y - 70, col, true, f.facing) });
    }
  }

  const origCast = castHeroSkill;
  castHeroSkill = function (f, slot) {
    const prevCur = CUR, before = f && f._act;
    CUR = f;
    try {
      const out = origCast.apply(this, arguments);
      if (f && f._act && f._act !== before) {
        const sk = SE.getBeastStageSkill(f, slot);
        if (sk) {
          if (isPlayerInvolved(f) || Game.mode !== 'SAVAGE') castFlourish(f, sk, slot);
          signature(f, sk, slot);
        }
      }
      return out;
    } finally { CUR = prevCur; }
  };

  const origBarrage = stepBarrageQueue;
  stepBarrageQueue = function (f) { const p = CUR; CUR = f; try { return origBarrage(f); } finally { CUR = p; } };

  const origUpdate = updateFighter;
  updateFighter = function (f) {
    const p = CUR; CUR = f;
    try {
      const out = origUpdate.apply(this, arguments);
      const style = styleOf(f);
      if (style !== 'blade' && f.trail && (style === 'magic' || style === 'fist')) f.trail.length = 0;
      // basic attacks get a matching impact on their active frame
      if (f.state === STATES.ATTACK && f.moveKey && f.moveKey !== 'skill' && f.stateFrame === 5 && isPlayerInvolved(f) && style !== 'blade') {
        styleHit(style, f.x + f.facing * 64, f.y - 66, f.char.accent, f.moveKey === 'light3', f.facing);
      }
      if (f._face !== undefined && f._face !== f.facing) f._turn = 7;
      else if (f._turn > 0) f._turn--;
      f._face = f.facing;
      return out;
    } finally { CUR = p; }
  };

  // quick body turn instead of an instant mirror flip
  const origDrawFighter = drawFighter;
  drawFighter = function (f) {
    if (!f || !(f._turn > 0)) return origDrawFighter(f);
    const c = Plus.ctx || (Plus.ctx = document.getElementById('gameCanvas').getContext('2d'));
    c.save(); c.translate(f.x, 0); c.scale(1 - 0.55 * (f._turn / 7), 1); c.translate(-f.x, 0);
    origDrawFighter(f);
    c.restore();
  };

  /* ---------------- 5. per-frame upkeep ---------------- */
  const origStep = stepSimulation;
  stepSimulation = function () {
    const out = origStep.apply(this, arguments);
    if (Game.paused || Game.phase !== 'FIGHT') return out;
    for (let i = FX.length - 1; i >= 0; i--) if (--FX[i].life <= 0) FX.splice(i, 1);
    for (let i = LATER.length - 1; i >= 0; i--) if (--LATER[i].t <= 0) { const job = LATER.splice(i, 1)[0]; job.fn(); }
    if (Game.tick % 20 === 0 && SE.MatchShop && SE.MatchShop.autoBuyStep) SE.MatchShop.autoBuyStep();
    return out;
  };
  Plus.clear = () => { FX.length = 0; LATER.length = 0; };
  const origClear = clearPools;
  clearPools = function () { Plus.clear(); return origClear.apply(this, arguments); };

  /* ---------------- 6. damage: sounds, poise, item passives ---------------- */
  const origDamage = applyDamage;
  applyDamage = function (att, def) {
    const hp = def.hp, sh = def.shieldHp || 0, wasStun = def.state === STATES.HITSTUN;
    const prevState = def.state, prevFrame = def.stateFrame, prevStun = def.stunFrames;
    const out = origDamage.apply(this, arguments);
    const dealt = Math.max(0, hp - def.hp);
    if (!dealt && sh === (def.shieldHp || 0)) return out;
    const horde = Game.mode === 'SURVIVAL' || Game.mode === 'SAVAGE';
    const newStun = !wasStun && def.state === STATES.HITSTUN;
    if (def === Game.p1) {
      if (dealt && !(Plus.hurtAt > Game.tick - 10)) { Plus.hurtAt = Game.tick; if (SE.SFX.hurt) SE.SFX.hurt(); }
      // crowd modes: after one stagger you get a short window in which hits cannot lock you again
      if (horde && newStun) {
        if (def._poise > Game.tick) { def.state = prevState === STATES.HITSTUN ? STATES.IDLE : prevState; def.stateFrame = prevFrame; def.stunFrames = prevStun; }
        else { def.stunFrames = Math.round(def.stunFrames * 0.7); def._poise = Game.tick + 75; }
      }
    }
    if (def.state === STATES.HITSTUN && newStun && isPlayerInvolved(att, def) && (def.stunFrames >= 20 || def.stunTimer > 0) && !(Plus.stunAt > Game.tick - 30)) {
      Plus.stunAt = Game.tick; if (SE.SFX.stun) SE.SFX.stun();
    }
    const shop = SE.MatchShop;
    if (!shop || !dealt) return out;
    if (att === Game.p1 && def.state !== STATES.KO) {
      if (shop.has('burn')) def.burnTimer = Math.max(def.burnTimer || 0, 150);
      if (shop.has('chill')) def.chillTimer = Math.max(def.chillTimer || 0, 90);
      const ex = shop.has('execute');
      if (ex && def.role !== 'boss' && def.hp > 0 && def.hp < def.maxHp * ex) { def.hp = 0; spawnText(def.x, def.y - 160, 'EXECUTE!', '#f43f5e', 20); handleKO(att, def); }
      const regen = shop.has('hitheal');
      if (regen) att.hp = Math.min(att.maxHp, att.hp + regen);
    } else if (def === Game.p1 && att && att.state !== STATES.KO) {
      const th = shop.has('thorns');
      if (th && att.hp > 1) att.hp = Math.max(1, att.hp - Math.round(dealt * th));
    }
    return out;
  };

  const origParry = triggerPerfectParry;
  triggerPerfectParry = function (def, att) {
    const out = origParry.apply(this, arguments);
    if (isPlayerInvolved(def, att)) {
      SE.SFX.clang && SE.SFX.clang(1.5);
    }
    return out;
  };

  /* ---------------- 7. a distinct signature for each of the 75 vault skills ---------------- */
  const enemiesNear = (f, range) => getValidTargetsFor(f).filter(o => o.state !== STATES.KO && Math.abs(o.x - f.x) < range && Math.abs(o.y - f.y) < 190);
  const dmgTo = (f, o, mult, extra) => applyDamage(f, o, f.stats.atk * mult, true, false, null, Object.assign({ isSkill: true }, extra));
  const later = (t, fn) => LATER.push({ t, fn: () => fn() });
  const heal = (f, pct) => { const h = Math.round(f.maxHp * pct); f.hp = Math.min(f.maxHp, f.hp + h); spawnText(f.x, f.y - 150, '+' + h, '#34d399', 15); };
  const zone = (f, x, col, kind, dmg, delay, life) => spawnZone(f, x, f.y, 70, f.stats.atk * dmg, col, kind, delay, life, 0, false);

  // [name, what it does, effect(f, power, colour)]  - 25 entries, scaled by slot
  const SIG = [
    ['Afterburn', 'a second blast follows the hit', (f, k) => later(24, () => enemiesNear(f, 230).forEach(o => dmgTo(f, o, 0.45 * k)))],
    ['Rising Pillar', 'a pillar erupts ahead', (f, k, c) => zone(f, f.x + f.facing * 180, c, 'geyser', 0.6 * k, 18, 30)],
    ['Split Shot', 'fires a three-way spread', (f, k, c) => [-3, 0, 3].forEach(vy => spawnProjectile(f, f.x + f.facing * 40, f.y - 66, f.facing * 15, vy, 18, f.stats.atk * 0.25 * k, c, 'wave', true))],
    ['Deep Chill', 'slows every nearby foe', (f, k) => enemiesNear(f, 200 + 80 * k).forEach(o => { o.chillTimer = Math.max(o.chillTimer || 0, 90 * k); })],
    ['Frost Spikes', 'ice spikes march forward', (f, k, c) => [90, 180, 270].forEach((d, i) => zone(f, f.x + f.facing * d, c, 'spikes', 0.22 * k, 10 + i * 9, 24))],
    ['Ward', 'grants a shield', (f, k) => { f.shieldHp = Math.min(f.maxHp, (f.shieldHp || 0) + Math.round(f.maxHp * 0.08 * k)); spawnText(f.x, f.y - 150, 'WARD', '#38bdf8', 15); }],
    ['Arc Jump', 'lightning leaps to 2 more foes', (f, k, c) => later(12, () => enemiesNear(f, 520).slice(0, 2).forEach(o => { spawnSlashLine(f.x, f.y - 70, o.x, o.y - 70, c, 6, 14); dmgTo(f, o, 0.4 * k); }))],
    ['Thunder Mark', 'the closest foe is stunned late', (f, k) => later(36, () => { const o = enemiesNear(f, 460)[0]; if (o) dmgTo(f, o, 0.35 * k, { extraStun: 30 }); })],
    ['Overclock', 'refunds part of your other cooldowns', (f, k) => { f.cds.s1 = Math.round((f.cds.s1 || 0) * (1 - 0.15 * k)); f.cds.s2 = Math.round((f.cds.s2 || 0) * (1 - 0.15 * k)); }],
    ['Shadow Crit', 'ends with a guaranteed critical', (f, k) => later(30, () => enemiesNear(f, 200).forEach(o => dmgTo(f, o, 0.3 * k, { trueCrit: true })))],
    ['Event Pull', 'drags foes toward you', (f, k) => enemiesNear(f, 300 + 90 * k).forEach(o => { o.x += (f.x + f.facing * 80 - o.x) * 0.6; })],
    ['Venom Pool', 'leaves a poison pool', (f, k, c) => { spawnZone(f, f.x + f.facing * 130, f.y, 90, f.stats.atk * 0.12 * k, c, 'poison', 180, 22, 0, false); }],
    ['Lifeline', 'heals you', (f, k) => heal(f, 0.04 * k)],
    ['Solar Lance', 'a long beam pierces the lane', (f, k, c) => spawnProjectile(f, f.x + f.facing * 46, f.y - 68, f.facing * 26, 0, 26, f.stats.atk * 0.65 * k, c, 'wave', true)],
    ['Bulwark', 'briefly makes you untouchable', (f, k) => { f.invulnFrames = Math.max(f.invulnFrames, Math.round(30 * k)); add('circle', f.x, f.y - 66, '#fde68a', 62, Math.round(30 * k), { squash: 1 }); }],
    ['Blood Price', 'steals life from nearby foes', (f, k) => { const l = enemiesNear(f, 260); l.forEach(o => dmgTo(f, o, 0.2 * k, { drain: 0.6 })); }],
    ['Open Wound', 'makes foes bleed', (f, k) => enemiesNear(f, 260).forEach(o => { o.bleedTimer = Math.max(o.bleedTimer || 0, 150 * k); })],
    ['Reaper', 'extra damage to weakened foes', (f, k) => later(20, () => enemiesNear(f, 320).filter(o => o.hp < o.maxHp * 0.4).forEach(o => dmgTo(f, o, 0.8 * k, { trueCrit: true })))],
    ['Tailwind', 'speeds you up', (f, k) => { f.rageTimer = Math.max(f.rageTimer || 0, Math.round(90 * k)); spawnText(f.x, f.y - 150, 'HASTE', '#22d3ee', 14); }],
    ['Updraft', 'throws foes into the air', (f, k) => later(10, () => enemiesNear(f, 240).forEach(o => dmgTo(f, o, 0.25 * k, { launch: -12 })))],
    ['Twin Cyclone', 'strikes both sides', (f, k, c) => [-1, 1].forEach(s => spawnProjectile(f, f.x + s * 40, f.y - 50, s * 13, 0, 24, f.stats.atk * 0.35 * k, c, 'wave', true))],
    ['Aftershock', 'the ground cracks twice', (f, k) => [16, 40].forEach(t => later(t, () => { add('smash', f.x, f.y, '#d97706', 80, 26); enemiesNear(f, 220).forEach(o => dmgTo(f, o, 0.25 * k)); }))],
    ['Stone Skin', 'armour that absorbs hits', (f, k) => { f.armorBuffTimer = Math.max(f.armorBuffTimer || 0, Math.round(100 * k)); spawnText(f.x, f.y - 150, 'ARMOUR', '#fb923c', 14); }],
    ['Crystal Rain', 'shards fall on up to 3 foes', (f, k, c) => enemiesNear(f, 500).slice(0, 3).forEach((o, i) => zone(f, o.x, c, 'spikes', 0.4 * k, 20 + i * 8, 24))],
    ['Finisher', 'a delayed heavy finishing blow', (f, k, c) => later(48, () => { add('circle', f.x + f.facing * 90, f.y - 60, c, 90, 22, { squash: 1 }); enemiesNear(f, 250).forEach(o => dmgTo(f, o, 0.7 * k, { launch: -8 })); })]
  ];
  const SLOT_POWER = { s1: 0.7, s2: 1, s3: 1.7 };
  const SIG_OFFSET = { s1: 0, s2: 0, s3: 0 };
  const sigOf = {};
  (SE.EXTRA_SKILLS || []).forEach(s => {
    const i = (SIG_OFFSET[s.slot]++) % SIG.length;
    sigOf[s.id] = SIG[i];
    s.signature = SIG[i][0];
    s.desc += ' ✦ ' + SIG[i][0] + ': ' + SIG[i][1] + '.';
  });
  function signature(f, sk, slot) {
    const s = sigOf[sk.id];
    if (s) s[2](f, SLOT_POWER[slot] || 1, sk.color || '#e2e8f0');
  }

  /* ---------------- 8. hold (or tap) a card for details ---------------- */
  function showDetails(card) {
    let box = document.getElementById('plusDetail');
    if (!box) {
      box = document.createElement('div'); box.id = 'plusDetail';
      box.addEventListener('click', e => { if (e.target === box || e.target.closest('button')) box.classList.remove('open'); });
      document.body.appendChild(box);
    }
    box.innerHTML = '<div class="pd-card">' + card.innerHTML + '<button class="pd-x">Close</button></div>';
    box.classList.add('open');
  }
  document.addEventListener('click', e => {
    const card = e.target.closest('.skv-card');
    if (card && !e.target.closest('button') && !e.target.closest('#plusDetail')) showDetails(card);
  });

  /* ---------------- 9. AI details in Settings ---------------- */
  function showAI() {
    const b = SE.BotLearningAI.getBrain(), pc = v => Math.round(v * 100) + '%';
    const bar = (n, v, t) => `<div class="ai-row"><span>${n}<small>${t}</small></span><i><b style="width:${pc(v)}"></b></i><em>${pc(v)}</em></div>`;
    const w = b.weights, h = b.playerHabits;
    const card = document.createElement('div');
    card.innerHTML = `<h3>🧠 Bot AI details</h3>
      <p>Generation ${b.generation} · ${b.matchesAnalyzed} matches studied · you won ${b.playerWins}, bot won ${b.botWins} · ${b.enabled ? 'learning is ON' : 'learning is OFF'}</p>
      <p>It learns in <b>Trials</b> only. After each match it averages your habits, then adjusts how the bots fight. The data stays on this device.</p>
      <h4>What it saw in your play</h4>
      ${bar('Air time', h.airRate, 'how often you are airborne')}${bar('Dashing', h.dashRate, 'dash frequency')}${bar('Skill use', h.skillRate, 'skill frequency')}${bar('Aggression', h.aggressionRate, 'time spent attacking')}
      <h4>How it answers</h4>
      ${bar('Anti-air', w.antiAir, 'chasing you into the air')}${bar('Dash punish', w.dashPunish, 'countering dashes')}${bar('Parry sense', w.parrySense, 'guarding your skills')}${bar('Skill timing', w.skillTiming, 'choosing skills')}${bar('Pressure', w.aggression, 'attack vs retreat')}${bar('Combos', w.comboExtend, 'follow-up hits')}`;
    showDetails(card);
  }
  function addAiButton() {
    const pane = document.getElementById('setPaneGeneral');
    if (!pane || !SE.BotLearningAI || document.getElementById('btnAiDetails')) return;
    const btn = document.createElement('button');
    btn.id = 'btnAiDetails'; btn.className = 'btn-cyan'; btn.textContent = '🧠 AI details';
    btn.onclick = showAI;
    pane.prepend(btn);
  }
  addAiButton();
  Plus.showAI = showAI;
  Plus.showDetails = showDetails;
  Plus.fxCount = () => FX.length;
})();
