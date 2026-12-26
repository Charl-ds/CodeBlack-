'use strict';
/* v15: every hero has their own dash and their own instinct; Jin counters on parry and blasts on jump.
   Nothing here replaces the old moves: each effect is added on top. */
(function () {
  const jobs = [];
  const later = (n, fn) => jobs.push({ at: Game.tick + n, fn });
  const foesOf = f => (f.slot === 0 ? getAliveEnemies() : [Game.p1]).filter(o => o && o.state !== STATES.KO);
  const near = (f, x, y, r) => foesOf(f).filter(o => Math.abs(o.x - x) < r && Math.abs(o.y - y) < 130);
  const nearest = f => foesOf(f).reduce((b, o) => (!b || Math.abs(o.x - f.x) < Math.abs(b.x - f.x)) ? o : b, null);
  const hit = (f, o, m, label) => applyDamage(f, o, f.stats.atk * m, false, false, label, { isSkill: true });
  const area = (f, x, y, r, m, label) => near(f, x, y, r).forEach(o => hit(f, o, m, label));
  const heal = (f, p) => { f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * p)); };
  const clampX = x => Math.max(54, Math.min(Game.stageW - 54, x));
  const ring = (x, y, r, c) => spawnRing(x, y, r, c, 18);
  const spark = (x, y, c, n = 10) => spawnHitSparks(x, y, c, n);
  const line = (x1, y1, x2, y2, c, w = 6) => spawnSlashLine(x1, y1, x2, y2, c, w, 16);
  const ghost = (f, x, c) => spawnGhost(x, f.y, f.facing, f.scale, c);
  const zone = (f, x, y, r, m, c, life = 45) => spawnZone(f, x, y, r, f.stats.atk * m, c, 'shockwave', life, 20, 0, false);
  const shot = (f, x, y, vx, vy, r, m, c, kind = 'bolt') => spawnProjectile(f, x, y, vx, vy, r, f.stats.atk * m, c, kind, true);
  const trail = (n, fn) => { for (let i = 1; i <= n; i++) later(i * 2, () => fn(i)); };

  /* ---------------- unique dashes ---------------- */
  const DASH = {
    kuro: (f, d, c) => later(8, () => { line(f.x - d * 210, f.y - 70, f.x + d * 30, f.y - 56, '#ffffff', 3); area(f, f.x - d * 90, f.y, 130, 0.4, 'DELAYED CUT'); }),
    akane: (f, d, c) => { heal(f, 0.02); trail(4, () => { ghost(f, f.x, '#fb7185'); spark(f.x, f.y - 40, '#be123c', 4); }); },
    goro: (f, d, c) => later(9, () => { ring(f.x, f.y - 8, 150, '#f97316'); spark(f.x, f.y - 6, '#78350f', 16); area(f, f.x, f.y, 150, 0.55, 'LANDSLIDE'); Game.trauma = Math.max(Game.trauma, 0.35); }),
    ren: (f, d, c) => { f.vy = -9; f.grounded = false; shot(f, f.x, f.y - 60, d * 13, 0, 20, 0.45, '#6ee7b7', 'kunai'); },
    kage: (f, d, c) => { const x = f.x; spark(x, f.y - 50, '#a16207', 18); ring(x, f.y - 50, 60, '#a3e635'); later(16, () => { zone(f, x, f.y - 30, 90, 0.2, '#65a30d', 90); spark(x, f.y - 40, '#bef264', 14); }); },
    sora: (f, d, c) => trail(5, i => { if (i % 2) zone(f, f.x, f.y - 12, 60, 0.16, '#93c5fd', 70); spark(f.x, f.y - 6, '#e0f2fe', 4); }),
    jin: (f, d, c) => later(8, () => { ring(f.x + d * 40, f.y - 60, 110, '#fde047'); spark(f.x + d * 50, f.y - 60, '#fbbf24', 18); area(f, f.x + d * 45, f.y, 110, 0.5, 'SHOCK FIST'); }),
    vex: (f, d, c) => { const t = nearest(f); if (t && Math.abs(t.x - f.x) < 330) { ghost(f, f.x, '#c084fc'); f.x = clampX(t.x + d * 62); f.vx = 0; f.facing = -d; spark(f.x, f.y - 60, '#c084fc', 14); heal(f, 0.015); } },
    raijin: (f, d, c) => { const x = f.x; later(6, () => { if (window.SEBolt) { /* bolt drawn by sparks */ } line(x, f.y - 90, (x + f.x) / 2, f.y - 30, '#67e8f9', 4); line((x + f.x) / 2, f.y - 30, f.x, f.y - 80, '#ffffff', 3); area(f, (x + f.x) / 2, f.y, Math.abs(f.x - x) / 2 + 60, 0.4, 'ARC'); }); },
    carmilla: (f, d, c) => trail(4, () => { spark(f.x, f.y - 70, '#f43f5e', 6); if (near(f, f.x, f.y, 90).length) heal(f, 0.008); }),
    kurogane: (f, d, c) => trail(5, i => { if (i % 2) zone(f, f.x, f.y - 24, 62, 0.2, '#ef4444', 55); spark(f.x, f.y - 30, '#fb923c', 5); }),
    umbra: (f, d, c) => { const x = f.x; later(12, () => { ghost(f, x, '#e879f9'); line(x, f.y - 60, x + d * 200, f.y - 60, '#e879f9', 9); area(f, x + d * 100, f.y, 120, 0.45, 'SHADOW SOLDIER'); }); },
    fenrir: (f, d, c) => { f.vy = -12; f.grounded = false; later(20, () => { ring(f.x, f.y - 20, 110, '#bae6fd'); area(f, f.x, f.y, 110, 0.4, 'FANG DROP'); }); },
    ignis: (f, d, c) => { shot(f, f.x + d * 30, f.y - 64, d * 11, 0, 24, 0.5, '#fb923c'); f.invulnFrames += 4; },
    valkor: (f, d, c) => { f.vy = -14; f.grounded = false; [-1, 0, 1].forEach(k => shot(f, f.x, f.y - 70, d * 10, 4 + k * 3, 12, 0.18, '#67e8f9', 'kunai')); },
    mantis: (f, d, c) => { later(7, () => { line(f.x - 70, f.y - 110, f.x + 70, f.y - 20, '#4ade80', 7); line(f.x + 70, f.y - 110, f.x - 70, f.y - 20, '#bbf7d0', 7); area(f, f.x, f.y, 100, 0.45, 'CROSS SCYTHE'); }); },
    kraken: (f, d, c) => later(8, () => { ring(f.x, f.y - 30, 170, '#0ea5e9'); near(f, f.x, f.y, 220).forEach(o => { o.vx += Math.sign(f.x - o.x) * 11; hit(f, o, 0.3, 'UNDERTOW'); }); }),
    anubis: (f, d, c) => { const x = f.x; later(18, () => { spark(x, f.y - 50, '#fde68a', 22); ring(x, f.y - 50, 100, '#fbbf24'); if (near(f, x, f.y, 100).length) heal(f, 0.02); area(f, x, f.y, 100, 0.35, 'SOUL SAND'); }); },
    kodiak: (f, d, c) => { f.invulnFrames += 8; trail(3, () => { ring(f.x, f.y - 6, 60, '#d6d3d1'); area(f, f.x, f.y, 70, 0.16, 'STOMP'); }); },
    nyx: (f, d, c) => { [-60, 60].forEach(o => ghost(f, clampX(f.x + o), '#c084fc')); later(10, () => { ghost(f, f.x, '#7c3aed'); const t = nearest(f); if (t && Math.abs(t.x - f.x) < 120) hit(f, t, 0.4, 'TWIN SHADE'); }); },
    arachna: (f, d, c) => { const x = f.x; later(8, () => { line(x, f.y - 40, f.x, f.y - 100, '#f9a8d4', 2); line(x, f.y - 100, f.x, f.y - 40, '#f9a8d4', 2); near(f, (x + f.x) / 2, f.y, 130).forEach(o => { o.chillTimer = Math.max(o.chillTimer, 90); hit(f, o, 0.25, 'WEBBED'); }); }); },
    aurelion: (f, d, c) => { later(9, () => { [-1, 1].forEach(k => shot(f, f.x, f.y - 64, k * 9, 0, 16, 0.28, '#fde047')); ring(f.x, f.y - 60, 90, '#fef08a'); }); }
  };
  const origDash = trigger2xDash;
  trigger2xDash = function (f) {
    const out = origDash.apply(this, arguments);
    const k = DASH[f.char.id];
    if (k && Game.mode !== 'MULTIPLAYER' && Game.mode !== 'LOBBY') k(f, f.facing, f.char.accent);
    return out;
  };

  /* ---------------- unique instincts: [name, colour, dodges, seconds, on-dodge, on-start, line] ---------------- */
  const stepAway = 'step', hold = 'hold', behind = 'behind';
  const K = (name, color, charges, secs, style, onDodge, onStart, desc) => ({ name, color, charges, secs, style, onDodge, onStart, desc });
  const INSTINCT = {
    kuro: K('Still Water', '#38bdf8', 4, 10, stepAway, (p, a) => { line(p.x, p.y - 70, a.x, a.y - 60, '#ffffff', 4); hit(p, a, 0.8, 'COUNTER DRAW'); }, null, 'Calm swordsman: every dodge answers with a draw cut.'),
    akane: K('Blood Scent', '#fb7185', 5, 9, stepAway, p => { heal(p, 0.035); p.rageBuffTimer = Math.max(p.rageBuffTimer, 120); }, null, 'Every dodge heals her and feeds her rage.'),
    goro: K('Iron Oni', '#f97316', 6, 11, hold, (p, a) => { ring(p.x, p.y - 60, 130, '#f97316'); area(p, p.x, p.y, 140, 0.4, 'ONI ROAR'); }, p => { p.armorBuffTimer = Math.max(p.armorBuffTimer, 660); }, 'Too proud to step back: he takes it and roars.'),
    ren: K('Quiet Breeze', '#34d399', 5, 12, stepAway, p => heal(p, 0.045), null, 'Gentle healer: dodging restores his health.'),
    kage: K('Substitution', '#a3e635', 4, 10, behind, (p, a) => { zone(p, p.x, p.y - 30, 80, 0.2, '#65a30d', 80); spark(p.x, p.y - 50, '#a16207', 14); }, null, 'Leaves a log and poison, then appears behind.'),
    sora: K('Frozen Heart', '#93c5fd', 4, 10, stepAway, (p, a) => { a.freezeTimer = Math.max(a.freezeTimer || 0, 45); a.chillTimer = Math.max(a.chillTimer, 120); spark(a.x, a.y - 60, '#e0f2fe', 14); }, null, 'Cold and exact: the attacker is frozen.'),
    jin: K('Unbroken Fist', '#fbbf24', 5, 10, hold, (p, a) => jinCounter(p, a), p => { p.meter = 100; }, 'Never retreats: blocks and punches back.'),
    vex: K('Predator', '#c084fc', 4, 9, behind, (p, a) => { hit(p, a, 0.55, 'RIP'); heal(p, 0.03); }, p => { p.stealthTimer = Math.max(p.stealthTimer, 120); }, 'Hunts from behind and drains.'),
    raijin: K('Storm Sense', '#22d3ee', 5, 9, stepAway, (p, a) => { line(a.x, a.y - 340, a.x, a.y - 40, '#67e8f9', 8); hit(p, a, 0.65, 'SKY BOLT'); }, null, 'Proud storm: lightning punishes each attack.'),
    carmilla: K('Rose Waltz', '#f43f5e', 6, 11, behind, (p, a) => { spark(a.x, a.y - 70, '#f43f5e', 16); heal(p, 0.025); hit(p, a, 0.25, 'THORN'); }, null, 'Dances around the foe, taking a little blood.'),
    kurogane: K('Forge Spirit', '#ef4444', 4, 10, hold, (p, a) => { zone(p, a.x, a.y - 30, 70, 0.3, '#ef4444', 60); hit(p, a, 0.4, 'TEMPERED'); }, p => { p.rageBuffTimer = Math.max(p.rageBuffTimer, 600); }, 'Stands in the fire: blocks and burns.'),
    umbra: K('Monarch Arise', '#a855f7', 5, 12, stepAway, (p, a) => { ghost(p, a.x - 60, '#a855f7'); ghost(p, a.x + 60, '#a855f7'); later(8, () => hit(p, a, 0.7, 'SHADOW ARMY')); }, null, 'Commands shadows to strike whoever dares.'),
    fenrir: K('Pack Howl', '#7dd3fc', 5, 10, stepAway, (p, a) => { ring(p.x, p.y - 60, 140, '#bae6fd'); near(p, p.x, p.y, 160).forEach(o => { o.chillTimer = Math.max(o.chillTimer, 100); }); hit(p, a, 0.3, 'HOWL'); }, null, 'A howl chills everyone close.'),
    ignis: K('Drake Scales', '#fb923c', 4, 10, hold, (p, a) => shot(p, p.x, p.y - 70, Math.sign(a.x - p.x) * 12, 0, 22, 0.55, '#fb923c'), p => { p.shieldHp = Math.max(p.shieldHp || 0, Math.round(p.maxHp * 0.12)); }, 'Armoured and stubborn: spits fire back.'),
    valkor: K('Sky Eye', '#67e8f9', 5, 9, stepAway, p => { p.vy = -15; p.grounded = false; p.cds.dash = 0; }, null, 'Takes to the air after every dodge.'),
    mantis: K('Hundred Eyes', '#4ade80', 7, 8, stepAway, (p, a) => { hit(p, a, 0.3, 'SNIP'); }, null, 'Sees everything: many quick dodges.'),
    kraken: K('Deep Calm', '#0ea5e9', 5, 11, hold, (p, a) => { a.vx += Math.sign(a.x - p.x) * 18; ring(p.x, p.y - 60, 150, '#0ea5e9'); hit(p, a, 0.35, 'TIDE PUSH'); }, null, 'Does not move; the tide throws them away.'),
    anubis: K('Judgement Scales', '#fbbf24', 4, 11, stepAway, (p, a) => { hit(p, a, 0.5 + 0.5 * (1 - a.hp / a.maxHp), 'JUDGED'); }, null, 'The weaker the guilty, the harder the verdict.'),
    kodiak: K('Old Bear', '#d6d3d1', 6, 12, hold, p => heal(p, 0.025), p => { p.armorBuffTimer = Math.max(p.armorBuffTimer, 720); }, 'Patient and huge: shrugs blows off and recovers.'),
    nyx: K('Night Mirage', '#8b5cf6', 5, 9, behind, p => { p.stealthTimer = Math.max(p.stealthTimer, 100); }, p => { p.stealthTimer = Math.max(p.stealthTimer, 150); }, 'Vanishes, and the next strike is critical.'),
    arachna: K('Silk Sense', '#ec4899', 5, 10, stepAway, (p, a) => { a.chillTimer = Math.max(a.chillTimer, 150); line(p.x, p.y - 70, a.x, a.y - 70, '#f9a8d4', 2); hit(p, a, 0.25, 'SNARED'); }, null, 'Feels every thread: attackers get snared.'),
    aurelion: K('Dawn Halo', '#fde047', 4, 10, stepAway, (p, a) => { shot(p, p.x, p.y - 80, Math.sign(a.x - p.x) * 14, 0, 18, 0.55, '#fde047'); heal(p, 0.02); }, null, 'Noble light returns every blow.')
  };
  SE.InstinctKit = INSTINCT;

  /* ---------------- Jin: block and counter punch, energy blast on jump ---------------- */
  function jinCounter(p, a) {
    if (!a || a.state === STATES.KO) return;
    p.facing = a.x >= p.x ? 1 : -1;
    later(5, () => {
      if (p.state === STATES.KO || a.state === STATES.KO) return;
      if (Math.abs(a.x - p.x) < 260) { p.x = clampX(a.x - p.facing * 62); if (p.state !== STATES.ATTACK) startBasicAttack(p, 'light1'); }
      ring(a.x, a.y - 70, 90, '#fde047'); spark(a.x, a.y - 70, '#ffffff', 16);
      a.vx += p.facing * 13; a.invulnFrames = 0; a.parryImmuneTimer = 0;
      hit(p, a, 1.1, 'COUNTER PUNCH');
    });
  }
  const origParry = triggerPerfectParry;
  triggerPerfectParry = function (def, att) {
    const out = origParry.apply(this, arguments);
    if (def && att && def.char.id === 'jin' && Game.mode !== 'MULTIPLAYER') jinCounter(def, att);
    return out;
  };
  function jinBlast(f) {
    f._blastAt = Game.tick + 75;
    const t = nearest(f);
    let dx = f.facing, dy = 0.25;
    if (t && Math.abs(t.x - f.x) < 620) { f.facing = t.x >= f.x ? 1 : -1; dx = t.x - f.x; dy = (t.y - 60) - (f.y - 70); }
    const len = Math.hypot(dx, dy) || 1;
    ring(f.x + f.facing * 34, f.y - 70, 46, '#7dd3fc');
    shot(f, f.x + f.facing * 36, f.y - 70, dx / len * 13, dy / len * 13, 24, 0.75, '#7dd3fc');
    if (window.SEVoice && f === Game.p1) SEVoice.play('blast', 200);
  }

  const origStep = stepSimulation;
  stepSimulation = function () {
    const out = origStep.apply(this, arguments);
    if (Game.paused || Game.phase !== 'FIGHT') return out;
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i];
      if (j.at > Game.tick + 120) jobs.splice(i, 1);            // left over from an earlier match
      else if (Game.tick >= j.at) { jobs.splice(i, 1); j.fn(); }
    }
    const p = Game.p1;
    if (p && p.char.id === 'jin' && p.state !== STATES.KO && Game.mode !== 'MULTIPLAYER') {
      const jumped = !p.grounded && p.vy < -6 && (p._wasGround || (p._lastVy !== undefined && p.vy < p._lastVy - 6));
      if (jumped && p.state !== STATES.HITSTUN && !(Game.tick < p._blastAt && p._blastAt - Game.tick <= 75)) jinBlast(p);
      p._wasGround = p.grounded; p._lastVy = p.vy;
    }
    return out;
  };
})();
