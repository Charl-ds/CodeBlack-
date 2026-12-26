'use strict';
/* SHADOW ECLIPSE v12 extras: item passives, hero passive card, story mode, battle interaction, 2D depth.
   Loaded last; it only wraps existing functions. */
(function () {
  const hasHero = () => Game.p1 && Game.mode !== 'LOBBY' && !Game.is3D;

  /* ------------------------------------------------------------ item passives */
  // [passive name, description, type, value]
  const P = {
    ms_dagger:   ['Opening Cut', 'Hits on foes above 80% HP deal +12% damage', 'high', 0.12],
    ms_katana:   ['Third Moon', 'Every 3rd hit deals an extra 45% ATK', 'nth3', 0.45],
    ms_despair:  ['Despair', '+22% damage to foes below 40% HP', 'low', 0.22],
    ms_hunter:   ['Pursuit', 'Every 4th hit takes 0.5s off S1 and S2', 'cdr', 30],
    ms_vest:     ['Brace', 'Take 10% less damage while below 40% HP', 'guard', 0.10],
    ms_aegis:    ['Last Ward', 'Below 30% HP gain a 15% HP shield (every 25s)', 'ward', 0.15],
    ms_immortal: ['Second Wind', 'Below 30% HP heal 20% (once a match)', 'wind', 0.20],
    ms_oracle:   ['Blessing', 'Recover 1.5% HP every 2s', 'regen', 0.015],
    ms_boots:    ['Momentum', 'A KO gives a 3s haste', 'kohaste', 180],
    ms_windtalk: ['Gale Spark', 'Every 5th hit sparks all nearby foes for 40% ATK', 'chain', 0.40],
    ms_berserk:  ['Bloodrage', '+18% damage while below 50% HP', 'rage', 0.18],
    ms_phantom:  ['Afterimage', 'A perfect parry hits back for 90% ATK', 'riposte', 0.90],
    ms_claw:     ['Feast', 'A KO heals 12% HP', 'koheal', 0.12],
    ms_talisman: ['Focus', 'Hits build +2 Form energy', 'meter', 2],
    ms_bloodaxe: ['Red Edge', 'Every 6th hit heals 5% HP', 'nthheal', 0.05],
    ms_divine:   ['Radiance', 'Every 5th hit deals an extra 90% ATK', 'nth5', 0.90],
    ms_ember:    ['Kindle', 'Hits set foes on fire', null, 0],
    ms_reaper:   ['Harvest', 'Finishes non-boss foes below 12% HP', null, 0],
    ms_gauntlet: ['Iron Fist', 'Every 4th hit deals an extra 35% ATK', 'nth4', 0.35],
    ms_lance:    ['Skyfall', '+25% damage to airborne foes', 'air', 0.25],
    ms_thorn:    ['Bramble', 'Returns 18% of the damage you take', null, 0],
    ms_helm:     ['Steady', 'Recover 1% HP every 2s', 'regen', 0.01],
    ms_obsidian: ['Bedrock', 'Take 14% less damage while below 40% HP', 'guard', 0.14],
    ms_bulwark:  ['Rampart', 'A perfect parry gives an 8% HP shield', 'parryshield', 0.08],
    ms_frost:    ['Rime', 'Hits slow foes', null, 0],
    ms_feather:  ['Light Step', 'A perfect parry gives a 3s haste', 'parryhaste', 180],
    ms_clock:    ['Rewind', 'Every 3rd hit takes 0.3s off S1 and S2', 'cdr3', 18],
    ms_fang:     ['Pack Hunter', '+10% damage for each extra foe nearby (max +30%)', 'crowd', 0.10],
    ms_orb:      ['Surge', 'Hits build +3 Form energy', 'meter', 3],
    ms_grail:    ['Overflow', 'Each hit heals a little', null, 0],
    ms_tome:     ['Forbidden', 'Every 4th hit deals an extra 60% ATK', 'nth4', 0.60],
    ms_rune:     ['Ward Rune', 'A KO gives a 10% HP shield', 'koshield', 0.10]
  };
  const shop = SE.MatchShop;
  shop.ITEMS.forEach(it => {
    const p = P[it.id];
    if (!p) return;
    it.passive = { name: p[0], desc: p[1], type: p[2], val: p[3] };
    it.desc = it.desc.split('. ')[0] + ' • Passive ◆ ' + p[0] + ': ' + p[1];
  });
  const mine = type => shop.state.items.filter(i => i.passive && i.passive.type === type);
  const sum = type => mine(type).reduce((a, i) => a + i.passive.val, 0);

  const S = { hits: 0, wardAt: 0, windUsed: false };
  const label = (f, t, c) => spawnText(f.x, f.y - 165, t, c, 14);
  const heal = (f, pct) => { const h = Math.round(f.maxHp * pct); if (h > 0) f.hp = Math.min(f.maxHp, f.hp + h); };
  const shield = (f, pct) => { f.shieldHp = Math.min(f.maxHp, (f.shieldHp || 0) + Math.round(f.maxHp * pct)); };
  const bonus = (att, def, amount) => {
    if (def.hp <= 0 || def.state === STATES.KO) return;
    const d = Math.max(1, Math.round(amount));
    def.hp = Math.max(0, def.hp - d);
    spawnText(def.x + 18, def.y - 150, '-' + d, '#f0abfc', 15);
    if (def.hp <= 0) handleKO(att, def);
  };

  /* ------------------------------------------------------------ battle interaction FX */
  const FX = [];
  const burst = (x, y, color, r) => { if (FX.length < 24) FX.push({ x, y, color, r, t: 0, life: 14, a: Math.random() * 6 }); };
  let slowmo = 0, slowTick = 0;

  const origDamage = applyDamage;
  applyDamage = function (att, def) {
    const hp = def.hp, wasKO = def.state === STATES.KO, st = def.state;
    const out = origDamage.apply(this, arguments);
    const dealt = Math.max(0, hp - def.hp);
    if (!dealt || Game.is3D) return out;
    const p = Game.p1;
    if (att === p) {
      S.hits++;
      const t = def;
      let pct = 0;
      if (t.hp / t.maxHp > 0.8) pct += sum('high');
      if (t.hp / t.maxHp < 0.4) pct += sum('low');
      if (p.hp / p.maxHp < 0.5) pct += sum('rage');
      if (!t.grounded) pct += sum('air');
      if (mine('crowd').length) pct += sum('crowd') * Math.min(3, getValidTargetsFor(p).filter(o => Math.abs(o.x - p.x) < 300).length - 1);
      if (pct > 0) bonus(att, def, dealt * pct);
      [3, 4, 5].forEach(n => mine('nth' + n).forEach(i => {
        if (S.hits % n === 0) { bonus(att, def, p.stats.atk * i.passive.val); label(def, i.passive.name.toUpperCase(), '#f0abfc'); }
      }));
      if (S.hits % 5 === 0) mine('chain').forEach(i => {
        getValidTargetsFor(p).filter(o => Math.abs(o.x - def.x) < 260).forEach(o => { burst(o.x, o.y - 70, '#67e8f9', 46); bonus(att, o, p.stats.atk * i.passive.val); });
      });
      const cdr = (S.hits % 4 === 0 ? sum('cdr') : 0) + (S.hits % 3 === 0 ? sum('cdr3') : 0);
      if (cdr) { p.cds.s1 = Math.max(0, p.cds.s1 - cdr); p.cds.s2 = Math.max(0, p.cds.s2 - cdr); }
      if (sum('meter') && !p.transformed) p.addMeter(sum('meter'));
      if (S.hits % 6 === 0 && sum('nthheal')) { heal(p, sum('nthheal')); label(p, 'RED EDGE', '#fb7185'); }
      if (!wasKO && def.hp <= 0) {
        if (sum('koheal')) heal(p, sum('koheal'));
        if (sum('koshield')) shield(p, sum('koshield'));
        if (sum('kohaste')) p.rageTimer = Math.max(p.rageTimer || 0, sum('kohaste'));
        if (Game.mode === 'CAMPAIGN' || Game.mode === 'PRACTICE') slowmo = 40;
      }
    } else if (def === p) {
      const hpPct = p.hp / p.maxHp;
      if (hpPct < 0.4 && sum('guard') && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + Math.round(dealt * Math.min(0.3, sum('guard'))));
      if (hpPct < 0.3 && p.hp > 0) {
        if (sum('ward') && Game.tick > S.wardAt) { S.wardAt = Game.tick + 1500; shield(p, sum('ward')); label(p, 'LAST WARD', '#38bdf8'); }
        if (sum('wind') && !S.windUsed) { S.windUsed = true; heal(p, sum('wind')); label(p, 'SECOND WIND', '#34d399'); }
      }
    }
    // impact star and ground dust on meaningful hits
    if (isPlayerInvolved(att, def) && dealt > def.maxHp * 0.025) {
      const heavy = dealt > def.maxHp * 0.07;
      burst(def.x, def.y - 72, heavy ? '#fde047' : '#ffffff', heavy ? 66 : 40);
      if (heavy && def.grounded) spawnRing(def.x, def.y - 6, 70, '#e2e8f0', 12);
      // punish callout: caught the foe in the middle of their own attack
      if (att === p && st === STATES.ATTACK) label(def, 'COUNTER!', '#fb923c');
    }
    return out;
  };

  const origParry = triggerPerfectParry;
  triggerPerfectParry = function (def, att) {
    const out = origParry.apply(this, arguments);
    const p = Game.p1;
    if (def === p) {
      burst(p.x + p.facing * 40, p.y - 74, '#fde047', 90);
      if (sum('parryshield')) shield(p, sum('parryshield'));
      if (sum('parryhaste')) p.rageTimer = Math.max(p.rageTimer || 0, sum('parryhaste'));
      if (att && sum('riposte')) bonus(p, att, p.stats.atk * sum('riposte'));
    }
    return out;
  };

  /* Weapon clash: both fighters swinging at each other at the same moment bounce apart */
  let clashAt = 0;
  function checkClash() {
    const p = Game.p1;
    if (!hasHero() || p.state !== STATES.ATTACK || p.activeSkillMeta || Game.tick < clashAt || p.stateFrame > 6) return;
    for (const e of Game.enemies) {
      if (e.state !== STATES.ATTACK || e.activeSkillMeta || e.stateFrame > 8 || e.role === 'boss') continue;
      const dx = e.x - p.x;
      if (Math.abs(dx) > 130 || Math.abs(e.y - p.y) > 60 || Math.sign(dx) !== p.facing || e.facing === p.facing) continue;
      clashAt = Game.tick + 90;
      const mx = (p.x + e.x) / 2, my = p.y - 72;
      p.vx = -p.facing * 9; e.vx = -e.facing * 9;
      p.state = e.state = STATES.IDLE; p.stateFrame = e.stateFrame = 0; p._act = e._act = null;
      burst(mx, my, '#fde047', 100); spawnHitSparks(mx, my, '#fef08a', 16); spawnText(mx, my - 80, 'CLASH!', '#fde047', 22);
      SE.SFX.clang(0.85); Game.hitstop = 7; Game.trauma = Math.max(Game.trauma, 0.3);
      return;
    }
  }

  const origStep = stepSimulation;
  stepSimulation = function () {
    // short slow motion after a duel KO
    if (slowmo > 0) { slowmo--; if (slowTick++ % 3) return; }
    const out = origStep.apply(this, arguments);
    checkClash();
    for (let i = FX.length - 1; i >= 0; i--) if (++FX[i].t >= FX[i].life) FX.splice(i, 1);
    const p = Game.p1;
    if (hasHero() && sum('regen') && Game.tick % 120 === 0 && p.hp > 0) heal(p, sum('regen'));
    return out;
  };

  const origReset = shop.resetMatch;
  const resetState = () => { S.hits = 0; S.wardAt = 0; S.windUsed = false; FX.length = 0; slowmo = 0; introFor = null; };
  shop.resetMatch = function () { resetState(); return origReset.apply(this, arguments); };

  /* ------------------------------------------------------------ smoother bodies and soft light */
  const origFighter = drawFighter;
  drawFighter = function (f) {
    const cheap = Game.mode === 'SAVAGE' || Game.enemies.length > 5;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (!cheap && f.state !== STATES.KO && (f === Game.p1 || Game.mode === 'CAMPAIGN')) {
      // coloured pool of light on the ground, fading with jump height
      const air = Math.max(0, Math.min(1, (FLOOR_Y - f.y) / 260));
      const col = (f.transformed ? f.char.tfAccent : f.char.accent) || '#ffffff';
      ctx.save(); ctx.translate(f.x, f.grounded ? f.y : FLOOR_Y); ctx.scale(1, 0.22);
      const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 92);
      g.addColorStop(0, col + '70'); g.addColorStop(1, col + '00');
      ctx.globalAlpha = 1 - air * 0.8; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // lean into movement and squash on landing, pivoting at the feet
    if (f._wasAir && f.grounded) f._land = 8;
    f._wasAir = !f.grounded;
    if (f._land > 0) f._land -= 0.6;
    const want = f.state === STATES.KO || f.skillMotion ? 0 : Math.max(-0.07, Math.min(0.07, (f.vx || 0) * 0.008));
    f._lean = (f._lean || 0) + (want - (f._lean || 0)) * 0.18;
    const sq = f._land > 0 ? f._land / 8 * 0.09 : 0;
    ctx.save();
    ctx.translate(f.x, f.y); ctx.transform(1 + sq, 0, -f._lean, 1 - sq, 0, 0); ctx.translate(-f.x, -f.y);
    origFighter.apply(this, arguments);
    ctx.restore();
  };

  /* ------------------------------------------------------------ 2D depth: parallax, atmosphere, vignette */
  const MOTES = Array.from({ length: 34 }, (_, i) => ({ x: (i * 0.6180339) % 1, y: (i * 0.3819661) % 1, d: 0.3 + (i % 5) * 0.2 }));
  let vig = null, vigKey = '';
  function theme() {
    const id = (Game.mapObj && Game.mapObj.id) || '';
    if (/ice|snow|frost|glacier/.test(id)) return ['#e0f2fe', 1];
    if (/lava|volc|inferno|forge|ember/.test(id)) return ['#fb923c', -1];
    if (/forest|jungle|bamboo|swamp|sakura|garden/.test(id)) return ['#bbf7d0', 0.5];
    if (/void|eclipse|crystal|shadow|astral/.test(id)) return ['#d8b4fe', -0.4];
    return ['#fef3c7', 0.25];
  }
  function atmosphere() {
    const calm = SE.save.settings.reduceMotion;
    const [col, fall] = theme(), cam = Camera.x, t = Game.tick;
    ctx.save();
    if (!calm) {
      // slanted light shafts
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const x = ((i * 0.37 * vw - cam * 0.08) % (vw * 1.3) + vw * 1.3) % (vw * 1.3) - vw * 0.15;
        const g = ctx.createLinearGradient(0, 0, 0, vh * 0.75);
        g.addColorStop(0, col + '1c'); g.addColorStop(1, col + '00');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 50 + Math.sin(t * 0.01 + i) * 14, 0); ctx.lineTo(x - 70, vh * 0.75); ctx.lineTo(x - 170, vh * 0.75); ctx.fill();
      }
      // drifting motes at several depths
      ctx.fillStyle = col;
      for (const m of MOTES) {
        const x = ((m.x * vw - cam * m.d * 0.25 + Math.sin(t * 0.02 + m.y * 9) * 12) % vw + vw) % vw;
        const y = ((m.y * vh + t * fall * m.d) % vh + vh) % vh;
        ctx.globalAlpha = 0.16 + m.d * 0.22; ctx.beginPath(); ctx.arc(x, y, 0.7 + m.d * 1.9, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // near-camera silhouettes along the bottom edge move faster than the stage (parallax)
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#020617';
    const span = 340, off = ((cam * 0.55) % span + span) % span;
    for (let x = -off - span; x < vw + span; x += span) {
      ctx.beginPath(); ctx.moveTo(x, vh); ctx.quadraticCurveTo(x + 40, vh - 34, x + 78, vh - 12);
      ctx.quadraticCurveTo(x + 104, vh - 46, x + 128, vh - 8); ctx.quadraticCurveTo(x + 150, vh - 20, x + 190, vh); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const key = vw + 'x' + vh;
    if (key !== vigKey) {
      vigKey = key;
      vig = ctx.createRadialGradient(vw / 2, vh * 0.55, Math.min(vw, vh) * 0.45, vw / 2, vh * 0.55, Math.max(vw, vh) * 0.72);
      vig.addColorStop(0, 'rgba(2,6,23,0)'); vig.addColorStop(1, 'rgba(2,6,23,0.55)');
    }
    ctx.fillStyle = vig; ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }
  function drawBursts() {
    if (!FX.length) return;
    const ws = Math.min(vw / 960, vh / VIEW_H) * Camera.zoom;
    const floorY = (vh > vw * 1.08) ? vh * 0.65 : vh * 0.84;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const b of FX) {
      const k = b.t / b.life, x = vw / 2 + (b.x - Camera.x) * ws, y = floorY + (b.y - FLOOR_Y - Camera.y) * ws, r = b.r * ws * (0.35 + k * 0.9);
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = b.color; ctx.fillStyle = b.color;
      for (let i = 0; i < 8; i++) {
        const a = b.a + i * Math.PI / 4, len = i % 2 ? r : r * 0.6;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a - 0.09) * r * 0.2, y + Math.sin(a - 0.09) * r * 0.2);
        ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.lineTo(x + Math.cos(a + 0.09) * r * 0.2, y + Math.sin(a + 0.09) * r * 0.2); ctx.fill();
      }
      ctx.lineWidth = 2.5 * (1 - k) + 0.5; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  /* drawn behind the fighters (called by fx.js) so no light or shade ever covers them */
  window.SEAtmos = atmosphere;
  const origRender = renderScene;
  renderScene = function () {
    const out = origRender.apply(this, arguments);
    if (!Game.is3D && Game.mode !== 'LOBBY') { drawBursts(); passiveCard(); }
    return out;
  };

  /* ------------------------------------------------------------ hero passive card at match start */
  let introFor = null;
  function passiveCard() {
    const p = Game.p1;
    if (!p || introFor === p.char.id || !p.char.passiveName) return;
    introFor = p.char.id;
    let el = document.getElementById('xPassive');
    if (!el) { el = document.createElement('div'); el.id = 'xPassive'; document.body.appendChild(el); }
    el.innerHTML = `<b>◆ PASSIVE: ${p.char.passiveName}</b><span>${p.char.passiveDesc}</span>`;
    el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 4200);
  }

  /* ------------------------------------------------------------ story mode */
  const hero = id => SE.ROSTER.find(c => c.id === id);
  // hero unlocked, map, trial strength of the three fights, two rivals, opening, taunt, closing
  const STORY = [
    ['vex', 0, 2, ['akane', 'kage'], 'Claw marks cross the village gate. Someone is hunting the hunters.', 'You followed me this far? Then bleed.', 'The one who trained me is gone. I hunt with you now.'],
    ['kodiak', 1, 4, ['goro', 'jin'], 'The mountain shakes each night. Miners say a bear walks like a man.', 'My den. My stone. Leave.', 'You fought without hatred. The mountain will walk beside you.'],
    ['raijin', 2, 7, ['ren', 'sora'], 'A storm has not moved from the shrine in forty days.', 'The sky answers only to me.', 'Ha! Forty years alone, and a child of the road makes me laugh.'],
    ['nyx', 3, 9, ['vex', 'kage'], 'Lanterns die one by one in the night market.', 'You cannot strike what you cannot see.', 'You saw me. No one has, for a long time.'],
    ['carmilla', 4, 13, ['akane', 'nyx'], 'An invitation arrives, sealed in red.', 'Dance with me, and do not tire.', 'My court is dust. Yours will do.'],
    ['arachna', 5, 16, ['carmilla', 'kage'], 'Silk covers the bridge, and the travellers inside it are still breathing.', 'Struggle. It tightens.', 'Cut the threads, then. I will weave for your side.'],
    ['kurogane', 6, 20, ['goro', 'raijin'], 'The old forge burns again, though no smith lives there.', 'A blade is proven in fire. So are you.', 'You did not break. My sword is yours.'],
    ['aurelion', 7, 24, ['valkor', 'sora'], 'At dawn a second sun rises over the peaks.', 'Show me you are worth the light.', 'Then fly. I will carry the dawn with you.'],
    ['umbra', 8, 28, ['kurogane', 'aurelion'], 'The eclipse you were warned about has a face.', 'Every road you walked ends in my shadow.', 'Defeated... and not destroyed. Very well. I will see where you lead.']
  ];
  STORY.push(
    ['fenrir', 9, 32, ['nyx', 'vex'], 'Frost on the road, in the middle of summer. Something old is awake.', 'The pack does not take strays.', 'You stood alone and did not run. You are pack now.'],
    ['ignis', 10, 36, ['kurogane', 'goro'], 'The mountain that slept a thousand years is breathing smoke.', 'Little flame. Come and be swallowed.', 'A spark that will not die. I will follow it.'],
    ['anubis', 11, 40, ['umbra', 'aurelion'], 'Every warrior you defeated has been summoned to be weighed.', 'Now your own heart goes on the scales.', 'Lighter than the feather. Walk on, champion.']
  );
  const FIGHTS = 5;
  const DONE_KEY = 'se_story_v2';
  let prog = {};
  try {
    prog = JSON.parse(localStorage.getItem(DONE_KEY));
    if (!prog) {                                   // keep chapters finished in the shorter story
      prog = JSON.parse(localStorage.getItem('se_story_v1')) || {};
      Object.keys(prog).forEach(k => { if (prog[k] >= 3) prog[k] = FIGHTS; });
    }
  } catch (e) { prog = {}; }
  /* fight order: two rivals, both again but stronger, the warrior, then the warrior unleashed */
  const foeAt = (s, step) => hero(step < 4 ? s[3][step % 2] : s[0]);
  const saveProg = () => { try { localStorage.setItem(DONE_KEY, JSON.stringify(prog)); } catch (e) {} };
  const unlocked = c => c.unlock === 1 || SE.save.maxCleared >= c.unlock || (SE.save.savageUnlocked || []).includes(c.id);

  function overlay(html) {
    let o = document.getElementById('xStory');
    if (!o) { o = document.createElement('div'); o.id = 'xStory'; document.body.appendChild(o); }
    o.innerHTML = '<div class="xs-box">' + html + '</div>';
    o.classList.add('on');
    return o;
  }
  const close = () => { const o = document.getElementById('xStory'); if (o) o.classList.remove('on'); };

  function chapterList() {
    const rows = STORY.map((s, i) => {
      const c = hero(s[0]), step = prog[s[0]] || 0, open = i === 0 || (prog[STORY[i - 1][0]] || 0) >= FIGHTS || unlocked(c);
      const tag = step >= FIGHTS ? '✅ Complete' : open ? `Fight ${step + 1} of ${FIGHTS}` : '🔒 Finish the chapter above';
      return `<button class="xs-ch" data-i="${i}" ${open ? '' : 'disabled'} style="border-color:${c.accent}">
        <b>Chapter ${i + 1}: ${c.name}</b><small>${c.title} • ${unlocked(c) ? 'Hero unlocked' : 'Reward: unlock ' + c.name}</small><em>${tag}</em></button>`;
    }).join('');
    const o = overlay(`<h3>Story Mode</h3><p>Play as your selected hero. Win ${FIGHTS} fights to recruit each warrior. The last one is a boss.</p><div class="xs-list">${rows}</div><button class="xs-x">Close</button>`);
    o.querySelector('.xs-x').onclick = close;
    o.querySelectorAll('.xs-ch').forEach(b => { b.onclick = () => scene(+b.dataset.i); });
  }

  function scene(i) {
    const s = STORY[i], step = (prog[s[0]] || 0) % FIGHTS, foe = foeAt(s, step);
    const line = [s[4], 'The trail goes on. Another stands in the way.', `${hero(s[3][0]).name} returns, stronger than before.`, `${foe.name}: “${s[5]}”`, `${foe.name} unleashes everything. There is no holding back now.`][step];
    const o = overlay(`<h3>Chapter ${i + 1} • Fight ${step + 1}/${FIGHTS}${step === 4 ? ' • BOSS' : ''}</h3><p class="xs-line">${line}</p>
      <p>Opponent: <b style="color:${foe.accent}">${foe.name}</b> — ${foe.passiveName}</p>
      <button class="xs-go">⚔ Fight</button><button class="xs-x">Back</button>`);
    o.querySelector('.xs-x').onclick = chapterList;
    o.querySelector('.xs-go').onclick = () => { close(); fight(i, step, foe); };
  }

  function fight(i, step, foe) {
    const lv = Math.min(99, STORY[i][2] + step * 3), real = SE.getLevelConfig;
    SE.getLevelConfig = function () {
      const c = real.call(this, lv);
      return Object.assign({}, c, {
        story: { i, step }, charTemplate: foe, enemyName: foe.name, isBoss: step === 4, isElite: step >= 2 && step < 4,
        hp: Math.round(c.hp * [1, 1.15, 1.35, 1.6, 2.2][step]), atk: Math.round(c.atk * [1, 1.05, 1.12, 1.18, 1.3][step]),
        blockProb: Math.min(0.75, c.blockProb + step * 0.04), comboProb: Math.min(0.75, c.comboProb + step * 0.05),
        mapObj: SE.MAPS[STORY[i][1] % SE.MAPS.length], scale: step === 4 ? 1.16 : (step === 3 ? 1.08 : 1.0)
      });
    };
    try { SE.startLevel(lv); } finally { SE.getLevelConfig = real; }
  }

  const origFinish = finishCampaignMatch;
  finishCampaignMatch = function (won) {
    const st = Game.levelCfg && Game.levelCfg.story;
    if (!st) return origFinish.apply(this, arguments);
    Game.paused = true;
    const s = STORY[st.i], c = hero(s[0]);
    let text = `${Game.enemies[0].char.name} stands over you. Train, buy upgrades and try again.`, reward = '';
    if (won) {
      prog[s[0]] = Math.max(prog[s[0]] || 0, st.step + 1); saveProg();
      const gold = Math.round(Game.levelCfg.gold * (1 + st.step * 0.25)); SE.save.gold += gold; SE.SaveManager.save(SE.save); reward = `<p>+${gold} G added</p>`;
      text = st.step === FIGHTS - 1 ? `${c.name}: “${s[6]}”` : 'Victory. The trail leads onward.';
      if (st.step === FIGHTS - 1 && !unlocked(c)) {
        SE.save.savageUnlocked.push(c.id); c.unlock = 1; SE.SaveManager.save(SE.save);
        reward += `<p class="xs-reward">NEW WARRIOR: ${c.name} (${c.title})</p>`;
      }
      SE.SFX.victory && SE.SFX.victory();
    } else { SE.SFX.defeat && SE.SFX.defeat(); }
    const o = overlay(`<h3>${won ? (st.step === FIGHTS - 1 ? 'Chapter complete' : 'Fight won') : 'Defeated'}</h3><p class="xs-line">${text}</p>${reward}
      <button class="xs-go">${won && st.step === FIGHTS - 1 ? 'Chapters' : won ? 'Next fight' : 'Try again'}</button><button class="xs-x">Lobby</button>`);
    const home = () => { close(); SE.enterLobby(); if (SE.UI.refreshMenus) SE.UI.refreshMenus(); };
    o.querySelector('.xs-x').onclick = home;
    o.querySelector('.xs-go').onclick = () => { home(); if (won && st.step === FIGHTS - 1) chapterList(); else scene(st.i); };
  };

  SE.Story = { open: chapterList, chapters: STORY };
  const after = document.getElementById('btnBuild');
  if (after) {
    const b = document.createElement('button');
    b.id = 'btnStory'; b.className = 'btn-soft-violet'; b.textContent = '📖 Story Mode';
    b.onclick = chapterList;
    after.parentNode.appendChild(b);
  }
})();
