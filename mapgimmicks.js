'use strict';
/* mapgimmicks.js — v5.4 Environmental Arena Effects & Hazards
   - ONLY Sky Clouds ('clouds') keeps the upthrowing Wind Boost pad!
   - All other 13 maps replace the floor upthrowing box with live, visible, interactive
     environmental phenomena that damage/affect units they hit:
       lava      -> Meteor Shower (diagonal blazing meteors with impact warning rings)
       seasand   -> Tsunami Wave (giant rolling ocean wall sweeping across the stage)
       mountains -> Thunderbolts (sky lock-on beams + crackling lightning strikes)
       void      -> Low Gravity Rift (0.58x low gravity + anti-gravity float pulses)
       hell      -> High Gravity Crush (1.42x high gravity + hellfire crush shockwaves)
       ice       -> Blizzard Hailstorm (falling razor ice shards that chill & damage)
       heaven    -> Solar Beams (divine light pillars: heal player, smite enemies)
       buildings -> Orbital Cyber Lasers (telegraphed vertical neon laser sweeps)
       jungle    -> Toxic Spore Pods (falling acid pods bursting into poison clouds)
       bamboo    -> Petal Blade Gale (horizontal razor wind waves slicing the stage)
       crystal   -> Crystal Stalactites (falling crystal lances shattering on impact)
       desert    -> Sandstorm Tornadoes (roaming dust devils tossing & damaging units)
       crypt     -> Soul Wraiths (swooping spectral reapers draining HP + energy)
*/
window.MapGimmicks = (function () {
  const CFG = {
    wind:      { mode: 'launch', noPad: false, w: 56,  icon: '🌀', name: 'Wind Boost',       color: '#22d3ee' },
    slide:     { mode: 'env',    noPad: true,  w: 0,   icon: '❄️', name: 'Blizzard Hail',    color: '#7dd3fc' },
    vent:      { mode: 'env',    noPad: true,  w: 0,   icon: '☄️', name: 'Meteor Shower',    color: '#f97316' },
    brimstone: { mode: 'env',    noPad: true,  w: 0,   icon: '🔥', name: 'High-G Hellfire',  color: '#ef4444' },
    halo:      { mode: 'env',    noPad: true,  w: 0,   icon: '✨', name: 'Solar Beams',      color: '#fde047' },
    tide:      { mode: 'env',    noPad: true,  w: 0,   icon: '🌊', name: 'Tsunami Wave',     color: '#38bdf8' },
    spring:    { mode: 'env',    noPad: true,  w: 0,   icon: '⚡', name: 'Orbital Lasers',   color: '#f0abfc' },
    shroom:    { mode: 'env',    noPad: true,  w: 0,   icon: '🍄', name: 'Toxic Spore Rain', color: '#4ade80' },
    rod:       { mode: 'env',    noPad: true,  w: 0,   icon: '⛈️', name: 'Thunderbolts',     color: '#38bdf8' },
    smoke:     { mode: 'env',    noPad: true,  w: 0,   icon: '🌸', name: 'Petal Blade Gale', color: '#fb7185' },
    prism:     { mode: 'env',    noPad: true,  w: 0,   icon: '💎', name: 'Crystal Fall',     color: '#67e8f9' },
    spikes:    { mode: 'env',    noPad: true,  w: 0,   icon: '🌪️', name: 'Sand Tornadoes',   color: '#fbbf24' },
    soulwell:  { mode: 'env',    noPad: true,  w: 0,   icon: '👻', name: 'Soul Wraiths',     color: '#c084fc' },
    gravwell:  { mode: 'env',    noPad: true,  w: 0,   icon: '🌌', name: 'Low-G Rift',       color: '#e879f9' }
  };

  const A = () => window.AudioEngine;
  const snd = (n) => { try { A() && A().play(n); } catch (e) {} };
  let envItems = [];
  let spawnTimer = 95;

  function cfg(g) { return CFG[g] || CFG.wind; }
  function reset() { envItems = []; spawnTimer = 95; if (window.SE && SE.ExtraMapGimmicks && typeof Game !== 'undefined') SE.ExtraMapGimmicks.reset(Game.mapObj, Game.stageW, typeof FLOOR_Y !== 'undefined' ? FLOOR_Y : 560); }
  function register(p) { p.ph = Math.floor((p.x * 0.37) % 240); }

  function allFighters() {
    const out = [];
    if (Game.p1 && Game.mode !== 'LOBBY') out.push(Game.p1);
    for (let i = 0; i < Game.enemies.length; i++) out.push(Game.enemies[i]);
    return out;
  }

  function hurtUnit(f, pct, color, label, kbX, kbY, stun) {
    if (!f || f.state === STATES.KO || f.invulnFrames > 0 || Game.mode === 'LOBBY') return;
    // Allow parrying environmental hazards for style!
    if (f.parryWindow > 0 && (f.state === STATES.BLOCK || f.parryActiveTimer > 0)) {
      spawnText(f.x, f.y - 135, 'ENV PARRY!', '#fde047', 15);
      snd('parry');
      f.addMeter(10);
      return;
    }
    const d = Math.max(4, Math.round(f.maxHp * pct));
    f.hp = Math.max(1, f.hp - d);
    if (kbX) f.vx += kbX;
    if (kbY) { f.vy = kbY; f.grounded = false; f.groundPlat = null; }
    if (stun && f.state !== STATES.TRANSFORM) {
      f.state = STATES.HITSTUN; f.stateFrame = 0; f.stunFrames = Math.max(f.stunFrames, stun);
    }
    spawnHitSparks(f.x, f.y - 54, color, 8);
    if (label && (f.slot === 0 || Game.tick % 2 === 0)) spawnText(f.x, f.y - 130, label + ' -' + d, color, 14);
  }

  function launch(f, vy) {
    f.vy = vy; f.grounded = false; f.groundPlat = null;
    if (f.state !== STATES.HITSTUN && f.state !== STATES.ATTACK && f.state !== STATES.KO) f.state = STATES.JUMP;
  }

  /* ----- ONLY Sky Clouds ('wind') spawns an upthrowing pad ----- */
  function touch(f, p) {
    if ((p.g || 'wind') !== 'wind') return false;
    const cx = p.x + p.w * 0.5;
    f.airJumpCount = 0;
    launch(f, -29.5); SE.SFX.jump(true); snd('padWind');
    spawnRing(cx, p.y, 75, '#22d3ee', 18);
    spawnText(f.x, f.y - 95, 'WIND BOOST!', '#67e8f9', 15);
    return true;
  }

  function spawnEnvEvent(g) {
    const cx = Camera.x || (Game.p1 ? Game.p1.x : 900);
    const left = Math.max(90, cx - 540), right = Math.min(Game.stageW - 90, cx + 540);
    const randX = () => left + Math.random() * Math.max(120, right - left);

    if (g === 'vent') {
      // METEOR SHOWER (Lava Caldera): 2-3 blazing meteors streak diagonally from sky
      const count = 2 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const tx = randX();
        envItems.push({ kind: 'meteor', x: tx - 260, y: FLOOR_Y - 760 - i * 110, tx, ty: FLOOR_Y, vx: 6.5, vy: 16.5, r: 34, hitSet: new Set(), life: 95 });
      }
    } else if (g === 'tide') {
      // TSUNAMI WAVE (Sea & Sand): massive ocean wall sweeps across the camera view
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = dir > 0 ? Math.max(40, cx - 720) : Math.min(Game.stageW - 40, cx + 720);
      envItems.push({ kind: 'tsunami', x: sx, y: FLOOR_Y, dir, vx: dir * 10.5, w: 135, h: 175, hitSet: new Set(), life: 155 });
      snd('fxTsunami');
      spawnText(cx, FLOOR_Y - 210, '🌊 TSUNAMI INCOMING!', '#38bdf8', 18);
    } else if (g === 'rod') {
      // THUNDERBOLTS (Stormy Mountains): 2-3 telegraphed sky lightning strikes
      const count = 2 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        envItems.push({ kind: 'thunder', x: randX(), warn: 46 + i * 10, active: 14, hitSet: new Set() });
      }
    } else if (g === 'gravwell') {
      // LOW GRAVITY PULSE (Cosmic Void): expanding zero-G wave floats everyone + energy
      envItems.push({ kind: 'lowg', x: cx, y: FLOOR_Y - 40, r: 30, maxR: 560, life: 48, maxLife: 48, hitSet: new Set() });
      snd('fxGravity');
      spawnText(cx, FLOOR_Y - 190, '🌌 ZERO-G PULSE!', '#e879f9', 17);
    } else if (g === 'brimstone') {
      // HIGH GRAVITY CRUSH (Infernal Hell): crimson crush wave slams aerial units + hellfire orb
      envItems.push({ kind: 'highg', x: cx, y: FLOOR_Y - 20, r: 40, maxR: 560, life: 44, maxLife: 44, hitSet: new Set() });
      const tx = randX();
      envItems.push({ kind: 'meteor', x: tx - 140, y: FLOOR_Y - 720, tx, ty: FLOOR_Y, vx: 3.5, vy: 18.5, r: 32, color: '#ef4444', hitSet: new Set(), life: 90 });
      snd('fxGravity');
      spawnText(cx, FLOOR_Y - 190, '🔥 HIGH-G CRUSH!', '#ef4444', 17);
    } else if (g === 'slide') {
      // BLIZZARD HAILSTORM (Ice Field): 4 razor hailstones fall fast and chill units
      for (let i = 0; i < 4; i++) {
        const tx = randX();
        envItems.push({ kind: 'hail', x: tx - 120, y: FLOOR_Y - 680 - i * 80, tx, vx: 3.5, vy: 15.5, r: 22, hitSet: new Set(), life: 90 });
      }
    } else if (g === 'halo') {
      // SOLAR BEAMS (Celestial Heaven): golden sky beam heals player, smites enemies
      envItems.push({ kind: 'solar', x: randX(), warn: 38, active: 55, w: 88, hitTick: 0 });
    } else if (g === 'spring') {
      // ORBITAL CYBER LASERS (Neon Buildings): 2 telegraphed neon vertical laser beams
      for (let i = 0; i < 2; i++) {
        envItems.push({ kind: 'laser', x: randX(), warn: 44 + i * 12, active: 20, w: 46, hitSet: new Set() });
      }
    } else if (g === 'shroom') {
      // TOXIC SPORE PODS (Emerald Jungle): acid pods drop and burst into poison clouds
      for (let i = 0; i < 2; i++) {
        const tx = randX();
        envItems.push({ kind: 'spore', x: tx, y: FLOOR_Y - 620 - i * 90, vx: (Math.random() - 0.5) * 2, vy: 9.5, r: 24, life: 95 });
      }
    } else if (g === 'smoke') {
      // PETAL BLADE GALE (Shadow Bamboo): fast horizontal razor-petal wind blades
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = dir > 0 ? Math.max(40, cx - 680) : Math.min(Game.stageW - 40, cx + 680);
      envItems.push({ kind: 'blade', x: sx, y: FLOOR_Y - 52, dir, vx: dir * 15, w: 96, h: 48, hitSet: new Set(), life: 110 });
      snd('fxBladeWind');
    } else if (g === 'prism') {
      // CRYSTAL STALACTITES (Crystal Cavern): 3 glowing crystal lances fall straight down
      for (let i = 0; i < 3; i++) {
        envItems.push({ kind: 'crystal', x: randX(), y: FLOOR_Y - 680, warn: 34 + i * 10, vy: 21, r: 24, hitSet: new Set(), life: 95 });
      }
    } else if (g === 'spikes') {
      // SANDSTORM TORNADO (Desert Ruins): swirling dust devil roams across stage
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = dir > 0 ? Math.max(60, cx - 600) : Math.min(Game.stageW - 60, cx + 600);
      envItems.push({ kind: 'tornado', x: sx, y: FLOOR_Y, vx: dir * 5.2, w: 74, h: 210, life: 190, hitTick: 0 });
      snd('fxTornado');
    } else if (g === 'soulwell') {
      // SOUL WRAITHS (Eclipse Crypt): spectral purple scythe-wisps swoop across
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = dir > 0 ? Math.max(40, cx - 660) : Math.min(Game.stageW - 40, cx + 660);
      envItems.push({ kind: 'wraith', x: sx, y: FLOOR_Y - 95, baseY: FLOOR_Y - 95, vx: dir * 9.5, dir, ph: Math.random() * 6.28, r: 34, hitSet: new Set(), life: 145 });
      snd('padSoul');
    }
  }

  /* ----- simulation step: update live environmental effects ----- */
  function step() {
    if (window.SE && SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.step();
    if (Game.phase !== 'FIGHT') return;
    const g = (Game.mapObj && Game.mapObj.gimmick) || 'wind';
    const fs = allFighters();

    for (let i = 0; i < fs.length; i++) {
      if (fs[i].floatT > 0) fs[i].floatT--;
    }

    if (g !== 'wind') {
      spawnTimer--;
      if (spawnTimer <= 0) {
        spawnEnvEvent(g);
        spawnTimer = g === 'tide' || g === 'spikes' ? 235 : 175;
      }
    }

    for (let i = envItems.length - 1; i >= 0; i--) {
      const e = envItems[i];
      if (e.kind === 'meteor') {
        e.x += e.vx; e.y += e.vy; e.life--;
        if (Game.tick % 2 === 0) spawnParticle(e.x, e.y, -e.vx * 0.25, -e.vy * 0.2, 16, 4.5, e.color || '#fb923c', 0);
        // Check unit collision in flight
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.r + 24 && Math.abs((f.y - 54) - e.y) < e.r + 48) {
            e.hitSet.add(f);
            hurtUnit(f, 0.065, e.color || '#f97316', '☄️ METEOR', (e.vx > 0 ? 1 : -1) * 7, -9, 14);
          }
        }
        if (e.y >= FLOOR_Y - 8 || e.life <= 0) {
          // Ground impact explosion
          snd('fxMeteor');
          spawnRing(e.x, FLOOR_Y - 6, 115, e.color || '#f97316', 20);
          spawnHitSparks(e.x, FLOOR_Y - 12, '#fde047', 12);
          Game.trauma = Math.max(Game.trauma, 0.28);
          for (let k = 0; k < fs.length; k++) {
            const f = fs[k]; if (e.hitSet.has(f)) continue;
            if (Math.abs(f.x - e.x) < 105 && f.y > FLOOR_Y - 110) {
              e.hitSet.add(f);
              hurtUnit(f, 0.055, e.color || '#f97316', '☄️ BLAST', (f.x >= e.x ? 1 : -1) * 8, -10, 12);
            }
          }
          envItems.splice(i, 1);
        }
      } else if (e.kind === 'tsunami') {
        e.x += e.vx; e.life--;
        if (Game.tick % 3 === 0) spawnParticle(e.x + e.dir * 35, FLOOR_Y - 40 - Math.random() * 110, e.dir * 3, -3, 20, 4, '#bae6fd', 0.14);
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.w * 0.55 && f.y > FLOOR_Y - e.h) {
            e.hitSet.add(f);
            hurtUnit(f, 0.05, '#38bdf8', '🌊 TSUNAMI', e.dir * 16, -8, 12);
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      } else if (e.kind === 'thunder') {
        if (e.warn > 0) {
          e.warn--;
          if (e.warn === 0) {
            snd('fxThunder');
            spawnRing(e.x, FLOOR_Y - 6, 95, '#38bdf8', 18);
            Game.trauma = Math.max(Game.trauma, 0.25);
          }
        } else {
          e.active--;
          for (let k = 0; k < fs.length; k++) {
            const f = fs[k]; if (e.hitSet.has(f)) continue;
            if (Math.abs(f.x - e.x) < 58 && f.y > FLOOR_Y - 420) {
              e.hitSet.add(f);
              hurtUnit(f, 0.06, '#38bdf8', '⚡ THUNDER', (f.x >= e.x ? 1 : -1) * 6, -7, 18);
            }
          }
          if (e.active <= 0) envItems.splice(i, 1);
        }
      } else if (e.kind === 'lowg') {
        e.life--;
        e.r = e.maxR * (1 - e.life / e.maxLife);
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.r) {
            e.hitSet.add(f);
            f.floatT = Math.max(f.floatT || 0, 140);
            f.vy = Math.min(f.vy, -8); f.grounded = false;
            if (f.slot === 0) f.addMeter(8);
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      } else if (e.kind === 'highg') {
        e.life--;
        e.r = e.maxR * (1 - e.life / e.maxLife);
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.r) {
            e.hitSet.add(f);
            if (!f.grounded) { f.vy = Math.max(f.vy, 18); hurtUnit(f, 0.04, '#ef4444', '🔥 GRAV SLAM', 0, 18, 10); }
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      } else if (e.kind === 'hail') {
        e.x += e.vx; e.y += e.vy; e.life--;
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.r + 20 && Math.abs((f.y - 54) - e.y) < e.r + 42) {
            e.hitSet.add(f); f.chillTimer = Math.max(f.chillTimer || 0, 120);
            hurtUnit(f, 0.04, '#7dd3fc', '❄️ HAIL', e.vx, -4, 8);
          }
        }
        if (e.y >= FLOOR_Y - 6 || e.life <= 0) {
          snd('fxIceFall');
          spawnHitSparks(e.x, FLOOR_Y - 8, '#bae6fd', 6);
          envItems.splice(i, 1);
        }
      } else if (e.kind === 'solar') {
        if (e.warn > 0) e.warn--;
        else {
          e.active--; e.hitTick++;
          if (e.hitTick % 18 === 1) {
            for (let k = 0; k < fs.length; k++) {
              const f = fs[k];
              if (Math.abs(f.x - e.x) < e.w * 0.55) {
                if (f.slot === 0) {
                  const h = Math.round(f.maxHp * 0.025); f.hp = Math.min(f.maxHp, f.hp + h); f.addMeter(6);
                  spawnText(f.x, f.y - 125, '✨ SOLAR +' + h, '#fef08a', 13);
                } else {
                  hurtUnit(f, 0.04, '#fde047', '✨ SMITE', 0, -4, 6);
                }
              }
            }
          }
          if (e.active <= 0) envItems.splice(i, 1);
        }
      } else if (e.kind === 'laser') {
        if (e.warn > 0) {
          e.warn--;
          if (e.warn === 0) snd('fxLaser');
        } else {
          e.active--;
          for (let k = 0; k < fs.length; k++) {
            const f = fs[k]; if (e.hitSet.has(f)) continue;
            if (Math.abs(f.x - e.x) < e.w * 0.65) {
              e.hitSet.add(f);
              hurtUnit(f, 0.055, '#f0abfc', '⚡ LASER', (f.x >= e.x ? 1 : -1) * 7, -6, 12);
            }
          }
          if (e.active <= 0) envItems.splice(i, 1);
        }
      } else if (e.kind === 'spore') {
        e.x += e.vx; e.y += e.vy; e.life--;
        if (e.y >= FLOOR_Y - 12 || e.life <= 0) {
          snd('padShroom');
          spawnRing(e.x, FLOOR_Y - 10, 85, '#4ade80', 18);
          if (Game.p1) spawnZone(Game.p1, e.x, FLOOR_Y - 30, 105, Game.p1.stats.atk * 0.4, '#4ade80', 'poison', 130, 26, 0, false);
          envItems.splice(i, 1);
        }
      } else if (e.kind === 'blade') {
        e.x += e.vx; e.life--;
        if (Game.tick % 2 === 0) spawnParticle(e.x, e.y + (Math.random() - 0.5) * 30, -e.vx * 0.2, -1, 14, 3.5, '#fb7185', 0);
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.w * 0.5 && Math.abs((f.y - 50) - e.y) < 46) {
            e.hitSet.add(f);
            hurtUnit(f, 0.045, '#fb7185', '🌸 BLADE GALE', e.dir * 9, -5, 10);
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      } else if (e.kind === 'crystal') {
        if (e.warn > 0) e.warn--;
        else {
          e.y += e.vy; e.life--;
          for (let k = 0; k < fs.length; k++) {
            const f = fs[k]; if (e.hitSet.has(f)) continue;
            if (Math.abs(f.x - e.x) < e.r + 18 && Math.abs((f.y - 54) - e.y) < e.r + 44) {
              e.hitSet.add(f);
              hurtUnit(f, 0.055, '#67e8f9', '💎 SHARD', (f.x >= e.x ? 1 : -1) * 5, -7, 12);
            }
          }
          if (e.y >= FLOOR_Y - 8 || e.life <= 0) {
            snd('fxIceFall');
            spawnRing(e.x, FLOOR_Y - 8, 70, '#67e8f9', 14);
            envItems.splice(i, 1);
          }
        }
      } else if (e.kind === 'tornado') {
        e.x += e.vx; e.life--; e.hitTick++;
        if (Game.tick % 3 === 0) spawnParticle(e.x + (Math.random() - 0.5) * 54, FLOOR_Y - Math.random() * 170, (Math.random() - 0.5) * 3, -3.5, 18, 3.5, '#fcd34d', 0);
        if (e.hitTick % 16 === 1) {
          for (let k = 0; k < fs.length; k++) {
            const f = fs[k];
            if (Math.abs(f.x - e.x) < e.w * 0.65 && f.y > FLOOR_Y - e.h) {
              hurtUnit(f, 0.03, '#fbbf24', '🌪️ TORNADO', (e.vx > 0 ? 1 : -1) * 6, -11, 8);
            }
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      } else if (e.kind === 'wraith') {
        e.x += e.vx; e.life--;
        e.y = e.baseY + Math.sin(Game.tick * 0.12 + e.ph) * 55;
        for (let k = 0; k < fs.length; k++) {
          const f = fs[k]; if (e.hitSet.has(f)) continue;
          if (Math.abs(f.x - e.x) < e.r + 20 && Math.abs((f.y - 54) - e.y) < e.r + 42) {
            e.hitSet.add(f);
            hurtUnit(f, 0.04, '#c084fc', '👻 WRAITH', e.dir * 6, -5, 10);
            if (f.slot === 0) f.addMeter(12);
          }
        }
        if (e.life <= 0) envItems.splice(i, 1);
      }
    }
  }

  /* ----- draw Sky Clouds Wind Boost pad ----- */
  function draw(ctx, p, tk) {
    if ((p.g || 'wind') !== 'wind') return;
    const x = p.x, y = p.y, w = p.w, cx = x + w * 0.5;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0e7490'; ctx.fillRect(x, y + 4, w, 10);
    ctx.fillStyle = '#22d3ee'; ctx.fillRect(x + 4, y, w - 8, 5);
    ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 2; ctx.globalAlpha = 0.55 + Math.sin(tk * 0.16) * 0.35;
    const lift = (tk * 1.4) % 28;
    ctx.beginPath(); ctx.moveTo(x + 12, y - lift); ctx.lineTo(cx, y - 10 - lift); ctx.lineTo(x + w - 12, y - lift); ctx.stroke();
    ctx.globalAlpha = 0.9; ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText('🌀', cx, y - 20 + Math.sin(tk * 0.06) * 2);
    ctx.globalAlpha = 1;
  }

  /* ----- draw live environmental effects in world space ----- */
  function drawEffects(ctx, tk) {
    if (window.SE && SE.ExtraMapGimmicks) SE.ExtraMapGimmicks.draw(ctx);
    if (!envItems.length) return;
    ctx.save();
    for (let i = 0; i < envItems.length; i++) {
      const e = envItems[i];
      if (e.kind === 'meteor') {
        // Ground target warning ring
        ctx.strokeStyle = e.color || '#f97316'; ctx.lineWidth = 3;
        ctx.globalAlpha = 0.45 + Math.abs(Math.sin(tk * 0.35)) * 0.45;
        ctx.beginPath(); ctx.ellipse(e.tx, FLOOR_Y - 2, 48, 11, 0, 0, Math.PI * 2); ctx.stroke();
        // Blazing meteor + tail
        ctx.globalAlpha = 1;
        const gr = ctx.createLinearGradient(e.x, e.y, e.x - e.vx * 9, e.y - e.vy * 9);
        gr.addColorStop(0, '#fef08a'); gr.addColorStop(0.45, e.color || '#f97316'); gr.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = e.r * 1.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 8, e.y - e.vy * 8); ctx.stroke();
        ctx.fillStyle = '#fff7ed'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.55, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === 'tsunami') {
        const gr = ctx.createLinearGradient(e.x, FLOOR_Y - e.h, e.x, FLOOR_Y);
        gr.addColorStop(0, 'rgba(186,230,253,0.92)'); gr.addColorStop(0.4, 'rgba(14,165,233,0.85)'); gr.addColorStop(1, 'rgba(3,105,161,0.95)');
        ctx.fillStyle = gr; ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(e.x - e.dir * e.w * 0.65, FLOOR_Y);
        ctx.quadraticCurveTo(e.x - e.dir * e.w * 0.2, FLOOR_Y - e.h * 1.15, e.x + e.dir * e.w * 0.55, FLOOR_Y - e.h * 0.82);
        ctx.quadraticCurveTo(e.x + e.dir * e.w * 0.15, FLOOR_Y - e.h * 0.48, e.x + e.dir * e.w * 0.45, FLOOR_Y);
        ctx.closePath(); ctx.fill();
        // Foam crest
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(e.x - e.dir * e.w * 0.1, FLOOR_Y - e.h * 0.95);
        ctx.quadraticCurveTo(e.x + e.dir * e.w * 0.35, FLOOR_Y - e.h * 1.0, e.x + e.dir * e.w * 0.55, FLOOR_Y - e.h * 0.78);
        ctx.stroke();
      } else if (e.kind === 'thunder') {
        if (e.warn > 0) {
          ctx.fillStyle = '#38bdf8'; ctx.globalAlpha = 0.18 + Math.abs(Math.sin(tk * 0.5)) * 0.25;
          ctx.fillRect(e.x - 18, FLOOR_Y - 520, 36, 520);
          ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.ellipse(e.x, FLOOR_Y - 2, 40, 10, 0, 0, Math.PI * 2); ctx.stroke();
        } else {
          if (window.SEBolt) SEBolt(ctx, e.x, FLOOR_Y - 640, FLOOR_Y, '#7dd3fc', e.active / 14);
        }
      } else if (e.kind === 'lowg' || e.kind === 'highg') {
        ctx.strokeStyle = e.kind === 'lowg' ? '#e879f9' : '#ef4444';
        ctx.lineWidth = 5; ctx.globalAlpha = (e.life / e.maxLife) * 0.8;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, Math.PI, 0); ctx.stroke();
      } else if (e.kind === 'hail') {
        ctx.fillStyle = '#e0f2fe'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y + 18); ctx.lineTo(e.x - 10, e.y - 12); ctx.lineTo(e.x + 8, e.y - 16); ctx.closePath();
        ctx.fill(); ctx.stroke();
      } else if (e.kind === 'solar') {
        ctx.fillStyle = '#fef08a';
        ctx.globalAlpha = e.warn > 0 ? 0.14 + Math.abs(Math.sin(tk * 0.35)) * 0.16 : 0.34;
        ctx.fillRect(e.x - e.w * 0.5, FLOOR_Y - 600, e.w, 600);
        if (e.warn <= 0) {
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.55;
          ctx.fillRect(e.x - e.w * 0.18, FLOOR_Y - 600, e.w * 0.36, 600);
        }
      } else if (e.kind === 'laser') {
        if (e.warn > 0) {
          ctx.strokeStyle = '#f0abfc'; ctx.lineWidth = 2; ctx.globalAlpha = 0.65;
          ctx.setLineDash([8, 8]);
          ctx.beginPath(); ctx.moveTo(e.x, FLOOR_Y - 620); ctx.lineTo(e.x, FLOOR_Y); ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = '#ec4899'; ctx.globalAlpha = 0.55;
          ctx.fillRect(e.x - e.w * 0.5, FLOOR_Y - 620, e.w, 620);
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.92;
          ctx.fillRect(e.x - e.w * 0.18, FLOOR_Y - 620, e.w * 0.36, 620);
        }
      } else if (e.kind === 'spore') {
        ctx.fillStyle = '#4ade80'; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(e.x, e.y, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#dcfce7'; ctx.beginPath(); ctx.arc(e.x - 4, e.y - 4, 5, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === 'blade') {
        ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 5; ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 34, e.dir > 0 ? -0.9 : Math.PI - 0.9, e.dir > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
        ctx.strokeStyle = '#ffe4e6'; ctx.lineWidth = 2; ctx.stroke();
      } else if (e.kind === 'crystal') {
        if (e.warn > 0) {
          ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
          ctx.beginPath(); ctx.ellipse(e.x, FLOOR_Y - 2, 26, 7, 0, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.fillStyle = '#67e8f9'; ctx.globalAlpha = 0.95;
          ctx.beginPath(); ctx.moveTo(e.x, e.y + 26); ctx.lineTo(e.x - 11, e.y - 20); ctx.lineTo(e.x + 11, e.y - 20); ctx.closePath(); ctx.fill();
        }
      } else if (e.kind === 'tornado') {
        ctx.strokeStyle = '#fcd34d'; ctx.lineWidth = 3; ctx.globalAlpha = 0.68;
        for (let h = 0; h < 9; h++) {
          const yy = FLOOR_Y - h * 22, rw = 14 + h * 5.2, sw = Math.sin(tk * 0.22 + h * 0.7) * 8;
          ctx.beginPath(); ctx.ellipse(e.x + sw, yy, rw, 7, 0, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (e.kind === 'wraith') {
        ctx.fillStyle = '#a855f7'; ctx.globalAlpha = 0.82;
        ctx.beginPath(); ctx.arc(e.x, e.y, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f3e8ff'; ctx.beginPath(); ctx.arc(e.x + e.dir * 6, e.y - 3, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  return { CFG, cfg, reset, register, touch, step, draw, drawEffects };
})();
