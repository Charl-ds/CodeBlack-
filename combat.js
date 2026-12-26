/* ============================================================================
   SHADOW ECLIPSE v5.1 — COMBAT OVERHAUL  (combat.js)
   Loaded right after engine.js. Wraps the core combat functions so the feel of
   every fight changes without touching the 12 hero kits.

   STEP 1  Hit feel ........ weighted hit-stop, weighted knockback, hit-stun decay,
                             combo damage scaling, juggle limit + knockdown, camera punch,
                             defender shake, impact rings / slash sparks, combo HUD
   STEP 2  Handling ........ attack magnetism (aim assist + lunge), longer input buffer that
                             survives hit-stop, Combo Breaker (Dash while stunned),
                             Shadow Step (perfect dodge = slow-mo + damage bonus)
   STEP 3  Readability ..... guard meter + guard break, enemy telegraphs (wind-ups you can
                             interrupt), stronger parry / KO moments
   Biome tie-in: low-friction biomes (Ice) send enemies sliding further.
   Tunables live in SE.Combat.CFG.
   ============================================================================ */
(function () {
  'use strict';
  const C = SE.Combat = { version: '5.1' };

  const CFG = C.CFG = {
    // hit-stop frames per move kind (engine ran a flat 2-7 before)
    hitstop: { light1: 3, light2: 3, light3: 6, air: 4, skill: 6, other: 2 },
    hitstopCap: 11, critBonus: 2, gbBonus: 1,
    // [knockback vx, hit-stun frames, launch vy (0 = none)]
    react: {
      light1: { vx: 2.6, stun: 16, vy: 0,    hold: -2.2 },
      light2: { vx: 3.0, stun: 17, vy: 0,    hold: -2.2 },
      light3: { vx: 11,  stun: 26, vy: -5.6, launch: true },
      air:    { vx: 4.6, stun: 20, vy: -6.2, launch: false },
    },
    weight: { light1: 1, light2: 1, light3: 1.8, air: 1.1, skill: 2.4, other: 0.8 },
    comboStep: 0.09, skillComboStep: 0.045, comboFloor: 0.45,   // damage scaling per extra hit
    stunDecay: 0.06, stunFloor: 0.6,                            // hit-stun shrinks every hit after the 2nd
    juggleLimit: 9, juggleArmor: 70,                            // after N hits: forced launch + brief armor
    knockdownLock: 16,                                          // invulnerable frames while lying down
    guardGainBase: 11, guardGainPerWeight: 7, guardBreakStun: 52, guardRegenDelay: 45,
    windup: { s1: 11, s2: 15, s3: 22 }, bossWindupMul: 0.9,
    dodgeBuff: 150, dodgeBonus: 1.25, dodgeSlowMo: 34,
    breakerCd: 420,
    magnet: { range: 260, dy: 150, contact: 58, maxTravel: 115 },
    bufferTicks: 13,
  };

  const allF = () => { const a = []; if (Game.p1) a.push(Game.p1); for (let i = 0; i < Game.enemies.length; i++) a.push(Game.enemies[i]); return a; };
  const inFight = () => Game.mode !== 'LOBBY' && !Game.is3D && Game.p1;
  const reduceMotion = () => !!(SE.save && SE.save.settings && SE.save.settings.reduceMotion);

  function ensure(f) {
    if (!f.cb) f.cb = { hits: 0, dmg: 0, gap: 99, armor: 0, guard: 0, guardIdle: 0, windup: null, dodgeBuff: 0, pdCd: 0,
                        shake: 0, launched: false, lastHit: -99, breakerCd: 0, warnTick: -99 };
    return f.cb;
  }
  function classify(att, meta) {
    if (meta && meta.isSkill) return 'skill';
    if (att.state === STATES.ATTACK && att.moveKey && CFG.react[att.moveKey]) return att.moveKey;
    return 'other';
  }
  const dirOf = (att, def) => (def.x >= att.x ? 1 : -1);
  function punch(zoom, dir, kick) {
    if (reduceMotion()) return;
    Camera.zoom = Math.min(1.12, Camera.zoom + zoom);
    Camera.x += dir * kick;
  }

  /* ---------- STEP 2a: input buffer that survives hit-stop ---------------- */
  Fighter.prototype.pushInput = function (act, tick) { this.buffer.push({ act, tick }); if (this.buffer.length > 10) this.buffer.shift(); };
  Fighter.prototype.popBuffered = function (tick) {
    while (this.buffer.length && tick - this.buffer[0].tick > CFG.bufferTicks) this.buffer.shift();
    return this.buffer.length ? this.buffer.shift().act : null;
  };

  /* ---------- Combo HUD (DOM) --------------------------------------------- */
  const S = C.stream = { dmg: 0, scale: 1, over: false, overHits: 0, shown: 0 };
  let hudEl = null, hudN, hudRank, hudDmg, hudBar, hudScale;
  function ensureHud() {
    if (hudEl || !document.body) return;
    const st = document.createElement('style');
    st.textContent = `
#comboHud{position:fixed;left:22px;top:178px;z-index:8;pointer-events:none;text-align:left;font-family:system-ui,sans-serif;opacity:0;transition:opacity .22s;text-shadow:0 2px 0 #000,0 0 18px rgba(253,224,71,.45)}
#comboHud.on{opacity:1}
#comboHud .n{font-weight:900;font-size:62px;line-height:.9;font-style:italic;color:#fde047}
#comboHud .n.pop{animation:cbPop .15s ease-out}
@keyframes cbPop{0%{transform:scale(1.5)}100%{transform:scale(1)}}
#comboHud .t{font-weight:800;font-size:14px;letter-spacing:.32em;color:#fff}
#comboHud .rank{font-weight:900;font-size:21px;margin-top:3px;color:#fb923c;min-height:24px}
#comboHud .d{font-size:13px;color:#e2e8f0;font-weight:700}
#comboHud .sc{font-size:11px;color:#94a3b8;font-weight:700;min-height:14px}
#comboHud .bar{height:4px;background:rgba(255,255,255,.18);margin-top:5px;border-radius:2px;overflow:hidden}
#comboHud .bar i{display:block;height:100%;background:#fde047;width:100%}
@media (max-width:700px){#comboHud{left:10px;top:150px}#comboHud .n{font-size:38px}#comboHud .rank{font-size:15px}}`;
    document.head.appendChild(st);
    hudEl = document.createElement('div'); hudEl.id = 'comboHud';
    hudEl.innerHTML = '<div class="n">0</div><div class="t">HITS</div><div class="rank"></div><div class="d"></div><div class="sc"></div><div class="bar"><i></i></div>';
    document.body.appendChild(hudEl);
    hudN = hudEl.querySelector('.n'); hudRank = hudEl.querySelector('.rank'); hudDmg = hudEl.querySelector('.d');
    hudScale = hudEl.querySelector('.sc'); hudBar = hudEl.querySelector('.bar i');
  }
  const RANKS = [[20, 'ECLIPSE!', '#f43f5e'], [14, 'BRUTAL', '#fb7185'], [10, 'AWESOME', '#f97316'], [7, 'GREAT', '#fbbf24'], [4, 'NICE', '#a3e635']];
  function updateHud() {
    ensureHud(); if (!hudEl) return;
    const p = Game.p1;
    if (!inFight() || Game.paused) { hudEl.classList.remove('on'); return; }
    if (p.comboHits === 0) { S.dmg = 0; S.scale = 1; S.over = false; }
    const live = p.comboHits >= 2 && !(S.over && p.comboHits <= S.overHits);
    hudEl.classList.toggle('on', live);
    if (!live) return;
    if (S.shown !== p.comboHits) {
      S.shown = p.comboHits; hudN.textContent = p.comboHits;
      hudN.classList.remove('pop'); void hudN.offsetWidth; hudN.classList.add('pop');
      let r = ['', '#fb923c']; for (const x of RANKS) if (p.comboHits >= x[0]) { r = [x[1], x[2]]; break; }
      hudRank.textContent = r[0]; hudRank.style.color = r[1];
      hudDmg.textContent = Math.round(S.dmg) + ' DMG';
      hudScale.textContent = S.scale < 0.98 ? 'DAMAGE SCALING ' + Math.round(S.scale * 100) + '%' : '';
    }
    const maxT = (p.char.id === 'jin' && p.stats.tree && p.stats.tree.branch === 'a') ? 190 : 105;
    hudBar.style.width = Math.max(0, Math.min(100, (p.comboTimer / maxT) * 100)) + '%';
  }

  /* ---------- STEP 2b: Shadow Step (perfect dodge) ------------------------ */
  function dodgeCheck(att, def) {
    if (!att || def.slot !== 0 || def.state !== STATES.DASH || att.slot === def.slot) return;
    const D = ensure(def); if (D.pdCd > 0) return;
    D.pdCd = 50; D.dodgeBuff = CFG.dodgeBuff;
    def.cds.dash = 0; def.invulnFrames += 8; def.addMeter(10);
    Game.slowMo = Math.max(Game.slowMo, CFG.dodgeSlowMo);
    spawnText(def.x, def.y - 150, 'SHADOW STEP!', '#c084fc', 20);
    spawnText(def.x, def.y - 124, '+25% DMG', '#e9d5ff', 13);
    spawnRing(def.x, def.y - 68, 84, '#c084fc', 18);
    spawnGhost(def.x, def.y, def.facing, def.scale, '#c084fc');
    punch(0.03, 0, 0);
    if (att.cb) att.cb.windup = null;
  }

  // v9.7 Savage Mode Smoothness Gate: bot-vs-bot actions in Savage NEVER freeze/slow/shake the player's screen!
  function isPlayerCombat(a, b) {
    return Game.mode !== 'SAVAGE' || (a && a.slot === 0) || (b && b.slot === 0);
  }

  /* ---------- STEP 1/3: applyDamage wrapper ------------------------------- */
  const _applyDamage = applyDamage;
  applyDamage = function (att, def, raw, gb, isLow, label, meta) {
    if (!att || !def || !inFight()) return _applyDamage(att, def, raw, gb, isLow, label, meta);
    if (def.state === STATES.KO) return;
    ensure(att); const D = ensure(def), A = att.cb;
    if (def.invulnFrames > 0) { dodgeCheck(att, def); return; }

    const kind = classify(att, meta);
    const parrying = def.parryWindow > 0 && (def.state === STATES.BLOCK || def.parryActiveTimer > 0);
    const wasBlock = !parrying && def.state === STATES.BLOCK && !isLow && !gb && (att.x - def.x) * def.facing >= -14;

    let mult = 1;
    if (!wasBlock && !parrying) {
      const step = kind === 'skill' ? CFG.skillComboStep : CFG.comboStep;
      mult = Math.max(CFG.comboFloor, 1 - step * Math.max(0, D.hits - 1));
      if (A.dodgeBuff > 0) mult *= CFG.dodgeBonus;
    }
    const armorSaved = def.armorBuffTimer;
    if (D.armor > 0 && !wasBlock) def.armorBuffTimer = Math.max(def.armorBuffTimer, 2);
    const hp0 = def.hp, ff0 = def.flashFrames; def.flashFrames = 0;

    _applyDamage(att, def, raw * mult, gb, isLow, label, meta);

    def.armorBuffTimer = armorSaved;
    const landed = def.flashFrames === 6;
    if (!landed) def.flashFrames = ff0;
    if (wasBlock && def.state === STATES.BLOCK) { onBlocked(att, def, kind); return; }
    if (!landed) return;
    onHit(att, def, kind, !!gb, !!isLow, meta, Math.max(0, hp0 - def.hp), mult);
  };

  function onBlocked(att, def, kind) {
    const D = def.cb, dir = dirOf(att, def), w = CFG.weight[kind] || 1;
    D.guardIdle = 0; D.guard += CFG.guardGainBase + w * CFG.guardGainPerWeight;
    def.vx = dir * (4.6 + w * 1.6);
    if (att.state === STATES.ATTACK) att.vx = -dir * 2.0;
    if (isPlayerCombat(att, def)) {
      Game.hitstop = Game.mode === 'SAVAGE' ? 0 : Math.max(Game.hitstop, w >= 1.8 ? 5 : 3);
      D.shake = Game.mode === 'SAVAGE' ? 3 : (Game.hitstop + 1);
    } else {
      D.shake = 2;
    }
    spawnRing((att.x + def.x) / 2, def.y - 74 * def.scale, 30 + w * 9, '#93c5fd', 10);
    if (D.guard >= 100) { guardBreak(att, def); return; }
    if (D.guard >= 70 && Game.tick - D.warnTick > 50) { D.warnTick = Game.tick; spawnText(def.x, def.y - 150, 'GUARD LOW!', '#f87171', 14); }
  }
  function guardBreak(att, def) {
    const D = def.cb, dir = dirOf(att, def);
    D.guard = 0; D.armor = 0;
    def.state = STATES.HITSTUN; def.stateFrame = 0; def.stunFrames = CFG.guardBreakStun;
    def.parryActiveTimer = 0; def.parryWindow = 0; def.vx = dir * 9; def.buffer.length = 0;
    if (D.windup) D.windup = null;
    spawnText(def.x, def.y - 160, 'GUARD BREAK!', '#f43f5e', 22);
    if (isPlayerCombat(att, def) && window.AudioEngine) window.AudioEngine.play('guardBreak');
    spawnRing(def.x, def.y - 72, 96, '#f43f5e', 16);
    spawnHitSparks(def.x, def.y - 72, '#fecaca', 16);
    if (isPlayerCombat(att, def)) {
      Game.hitstop = Game.mode === 'SAVAGE' ? 2 : 10;
      Game.trauma = Math.max(Game.trauma, Game.mode === 'SAVAGE' ? 0.25 : 0.55);
      punch(0.045, dir, 10);
    }
    D.shake = 12;
  }

  function onHit(att, def, kind, gb, isLow, meta, dealt, mult) {
    const D = def.cb, A = att.cb, dir = dirOf(att, def), w = CFG.weight[kind] || 1;
    const isCrit = Game.hitstop === 5;                       // engine sets exactly 5 for crits
    D.hits++; D.gap = 0; D.dmg += dealt;
    const rapid = (Game.tick - A.lastHit) < 12; A.lastHit = Game.tick;
    const dead = def.hp <= 0;

    // --- hit-stop (gated in Savage so bot-vs-bot fights NEVER freeze the player!) ---
    const plInv = isPlayerCombat(att, def);
    if (plInv && kind !== 'other') {
      if (Game.mode === 'SAVAGE') {
        Game.hitstop = Math.max(Game.hitstop, isCrit ? 2 : 0);
      } else {
        let hs = CFG.hitstop[kind] + (isCrit ? CFG.critBonus : 0) + (gb ? CFG.gbBonus : 0);
        if (rapid && kind === 'skill') hs = 2;
        Game.hitstop = Math.min(CFG.hitstopCap, hs);
      }
    }
    D.shake = plInv ? (Game.hitstop + 2) : 3;

    // --- reaction (knockback / stun / launch) ---
    const stunned = !dead && def.state === STATES.HITSTUN && def.stateFrame === 0;
    if (stunned) {
      const fx = (Game.mapObj && Game.mapObj.fx) || {};
      const kbMul = fx.frictionMult ? 1 + Math.max(0, fx.frictionMult - 0.44) * 1.5 : 1;   // ice = slidier
      const R = CFG.react[kind], custom = meta && (meta.extraStun || meta.launch);
      const decay = Math.max(CFG.stunFloor, 1 - CFG.stunDecay * Math.max(0, D.hits - 2));
      if (R && !gb && !custom && !isLow) {
        def.vx = dir * R.vx * kbMul * (isCrit ? 1.15 : 1);
        def.stunFrames = Math.round((R.stun + (isCrit ? 3 : 0)) * decay);
        if (R.vy) { def.vy = R.vy; def.grounded = false; D.launched = !!R.launch; }
        else if (R.hold && !def.grounded) def.vy = Math.min(def.vy, R.hold);          // air juggles hover
      } else {
        def.stunFrames = Math.max(10, Math.round(def.stunFrames * decay));
        def.vx *= kbMul;
        if (def.vy < -3) D.launched = true;
      }
      // juggle limit: forced launch, then a short window of hyper-armor
      if (D.hits >= CFG.juggleLimit && D.armor <= 0) {
        def.vx = dir * 13; def.vy = -7; def.grounded = false; def.stunFrames = 30; D.launched = true; D.armor = CFG.juggleArmor;
        spawnText(def.x, def.y - 168, 'LAUNCHED!', '#38bdf8', 17);
      }
      if (D.windup) {                                         // interrupt enemy wind-ups
        const bossResist = def.role === 'boss' && (kind === 'light1' || kind === 'light2' || kind === 'other');
        if (!bossResist) { D.windup = null; spawnText(def.x, def.y - 168, 'INTERRUPTED!', '#fde047', 14); }
      }
    }

    // --- impact VFX ---
    const mx = (att.x + def.x) * 0.5 + dir * 8, my = def.y - 76 * def.scale;
    const col = isCrit ? '#fde047' : (att.transformed ? att.char.tfAccent : (att.char.accent || '#ffffff'));
    spawnRing(mx, my, 24 + w * 15, isCrit ? '#fde047' : '#ffffff', 8 + Math.round(w * 2));
    spawnHitSparks(mx, my, col, 3 + Math.round(w * 4));
    if (w >= 1.8 || isCrit) spawnSlashLine(def.x - dir * 36, my - 24, def.x + dir * 36, my + 24, col, 5 + w * 2, 10);
    if (plInv) {
      Game.trauma = Math.max(Game.trauma, Game.mode === 'SAVAGE' ? Math.min(0.24, 0.06 + w * 0.05) : Math.min(0.62, 0.14 + w * 0.09 + (isCrit ? 0.12 : 0)));
      if (w >= 1.8 || isCrit) punch(0.012 + w * 0.008, dir, 3 + w * 2);
    }

    // --- combo HUD bookkeeping ---
    if (att === Game.p1) { S.dmg += dealt; S.scale = mult; S.shown = -1; }
    else if (def === Game.p1) { S.over = true; S.overHits = Game.p1.comboHits; }
  }

  /* ---------- per-fighter ticking ----------------------------------------- */
  function preTick(f, isPlayer) {
    const D = ensure(f);
    if (f.state === STATES.KO) return;
    if (D.pdCd > 0) D.pdCd--; if (D.dodgeBuff > 0) D.dodgeBuff--; if (D.breakerCd > 0) D.breakerCd--;
    if (f.state !== STATES.HITSTUN) { D.gap++; if (D.gap > 20 && D.armor <= 0) { D.hits = 0; D.dmg = 0; } } else D.gap = 0;
    if (D.armor > 0) { D.armor--; if (D.armor === 0) { D.hits = 0; D.dmg = 0; } }
    if (f.state === STATES.BLOCK) { D.guardIdle = 0; D.guard = Math.max(0, D.guard - 0.1); }
    else { D.guardIdle++; if (D.guardIdle > CFG.guardRegenDelay) D.guard = Math.max(0, D.guard - 1.0); }

    // enemy wind-up (telegraphed skill)
    if (D.windup) {
      const w = D.windup;
      if (f.state === STATES.HITSTUN || f.state === STATES.TRANSFORM) D.windup = null;
      else {
        f.vx *= 0.6;
        const _wt = (Game.mode === 'SAVAGE' && typeof getNearestTargetFor === 'function') ? getNearestTargetFor(f) : Game.p1;
        if (_wt) f.facing = _wt.x >= f.x ? 1 : -1;
        if (--w.t <= 0) { D.windup = null; _castHeroSkill(f, w.key); }
      }
    }

    // Combo Breaker: tap Dash while stuck in hit-stun
    if (f.slot === 0 && !f.isAI && f.state === STATES.HITSTUN && f.stateFrame >= 7 && D.breakerCd <= 0 && f.hp > 0 && !(f.parryStun > 0)) {
      const i = f.buffer.findIndex(b => b.act === 'dash' && Game.tick - b.tick <= CFG.bufferTicks);
      if (i >= 0) { f.buffer.length = 0; comboBreaker(f); }
    }
  }
  function comboBreaker(f) {
    const D = f.cb, dir = f.facing; D.breakerCd = CFG.breakerCd; D.hits = 0; D.dmg = 0; D.launched = false;
    f.state = STATES.IDLE; f.stateFrame = 0; f.invulnFrames = Math.max(f.invulnFrames, 26);
    spawnText(f.x, f.y - 160, 'COMBO BREAKER!', '#38bdf8', 21);
    if (window.AudioEngine) window.AudioEngine.play('comboBreaker');
    spawnRing(f.x, f.y - 68, 120, '#38bdf8', 18); spawnRing(f.x, f.y - 68, 70, '#ffffff', 12);
    spawnHitSparks(f.x, f.y - 68, '#7dd3fc', 14);
    const foes = (typeof getValidTargetsFor === 'function') ? getValidTargetsFor(f) : getAliveEnemies();
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      if (Math.abs(e.x - f.x) < 175 && Math.abs(e.y - f.y) < 125) {
        e.vx = (e.x >= f.x ? 1 : -1) * 12; e.state = STATES.HITSTUN; e.stateFrame = 0; e.stunFrames = 20; e.buffer.length = 0;
        if (e.cb) e.cb.windup = null;
      }
    }
    Game.hitstop = 6; Game.trauma = Math.max(Game.trauma, 0.35); punch(0.03, dir, 0);
  }
  function postTick(f) {
    const D = f.cb; if (!D) return;
    // knockdown bounce: launched fighters bounce once on landing then lie briefly invulnerable
    if (D.launched && f.state === STATES.HITSTUN && f.grounded && f.stateFrame > 3 && f.vy >= 0) {
      D.launched = false; f.vy = -4.2; f.grounded = false; f.vx *= 0.5;
      f.stunFrames = Math.max(f.stunFrames, f.stateFrame + 20); f.invulnFrames = Math.max(f.invulnFrames, CFG.knockdownLock);
      D.hits = 0; D.dmg = 0;
      for (let i = 0; i < 6; i++) spawnParticle(f.x + (Math.random() - 0.5) * 30, f.y - 3, (Math.random() - 0.5) * 5, -1.2 - Math.random() * 1.6, 16, 3.2, '#94a3b8', 0.1);
      spawnRing(f.x, f.y - 2, 54, '#cbd5e1', 10);
      if (isPlayerCombat(f)) { Game.trauma = Math.max(Game.trauma, 0.26); punch(0.01, 0, 0); }
    } else if (f.state !== STATES.HITSTUN && D.launched && f.grounded) D.launched = false;
  }
  const _updateFighter = updateFighter;
  updateFighter = function (f, isPlayer) {
    if (!inFight()) return _updateFighter(f, isPlayer);
    preTick(f, isPlayer);
    _updateFighter(f, isPlayer);
    postTick(f);
  };

  /* ---------- STEP 3: enemy skill wind-ups -------------------------------- */
  const _castHeroSkill = castHeroSkill;
  castHeroSkill = function (f, slotKey) {
    if (!f.isAI || !inFight()) return _castHeroSkill(f, slotKey);
    const D = ensure(f);
    if (D.windup) return true;
    if (f.cds[slotKey] > 0 || f.state === STATES.KO) return false;
    let t = CFG.windup[slotKey] || 12; if (f.role === 'boss') t = Math.round(t * CFG.bossWindupMul);
    D.windup = { key: slotKey, t, max: t };
    f.vx *= 0.3;
    return true;
  };
  const _updateDefensiveAI = updateDefensiveAI;
  updateDefensiveAI = function (ai, pl, stepTicks) {
    if (ai.cb && ai.cb.windup) return;                         // committed to the wind-up
    return _updateDefensiveAI(ai, pl, stepTicks);
  };

  /* ---------- STEP 2c: attack magnetism ----------------------------------- */
  const _startBasicAttack = startBasicAttack;
  startBasicAttack = function (f, moveKey) {
    _startBasicAttack(f, moveKey);
    if (f.slot === 0 && !f.isAI && inFight()) magnet(f, moveKey);
  };
  function magnet(f, moveKey) {
    const M = CFG.magnet, foes = (typeof getValidTargetsFor === 'function') ? getValidTargetsFor(f) : getAliveEnemies();
    const moveL = keys.KeyA || keys.ArrowLeft || joy.nx < -0.22, moveR = keys.KeyD || keys.ArrowRight || joy.nx > 0.22;
    let best = null, bd = 1e9;
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i], dx = (e.x + (e.state === STATES.HITSTUN ? e.vx * 4 : 0)) - f.x;   // lead a sliding target
      if (Math.abs(dx) > M.range || Math.abs(e.y - f.y) > M.dy) continue;
      if ((moveL && dx > 20) || (moveR && dx < -20)) continue;           // respect an intentional direction
      const score = Math.abs(dx) + (dx * f.facing < 0 ? 60 : 0);
      if (score < bd) { bd = score; best = e; }
    }
    if (!best) return;
    const bx = best.x + (best.state === STATES.HITSTUN ? best.vx * 4 : 0);
    const side = bx >= f.x ? 1 : -1; f.facing = side;
    const gap = Math.abs(bx - f.x) - M.contact;
    if (gap <= 6) return;
    const travel = Math.min(gap, M.maxTravel) * (moveKey === 'light3' ? 1.0 : 0.9);
    const v = f.grounded ? Math.min(16, travel * 0.30 + 2) : Math.min(9, travel * 0.06 + 3);
    f.vx = side * Math.max(Math.abs(f.vx), v);
    if (f.grounded && gap > 40 && Game.tick % 2 === 0) spawnGhost(f.x, f.y, side, f.scale, f.char.accent);
  }

  /* ---------- stronger parry / KO moments --------------------------------- */
  const _triggerPerfectParry = triggerPerfectParry;
  triggerPerfectParry = function (def, att, fromCounter) {
    _triggerPerfectParry(def, att, fromCounter);
    if (!inFight()) return;
    ensure(def).guard = 0;
    if (att && att.cb) att.cb.windup = null;
    if (isPlayerCombat(def, att)) {
      Game.hitstop = Game.mode === 'SAVAGE' ? 3 : 11;
      Game.slowMo = Game.mode === 'SAVAGE' ? 0 : Math.max(Game.slowMo, 20);
      Game.trauma = Math.max(Game.trauma, Game.mode === 'SAVAGE' ? 0.28 : 0.5);
      punch(0.05, def.facing, 6);
    }
    spawnRing(def.x + def.facing * 24, def.y - 72, 100, '#fde047', 16); spawnRing(def.x + def.facing * 24, def.y - 72, 60, '#ffffff', 11);
  };
  const _handleKO = handleKO;
  handleKO = function (att, def) {
    _handleKO(att, def);
    if (!inFight() || !def || def.slot === 0) return;
    const boss = def.role === 'boss', dir = att ? dirOf(att, def) : 1;
    const plKo = isPlayerCombat(att, def);
    if (plKo && window.AudioEngine) window.AudioEngine.play(boss ? 'koBoss' : 'ko');
    if (plKo) {
      if (Game.mode === 'SAVAGE') {
        Game.hitstop = Math.max(Game.hitstop, 2);
        Game.trauma = Math.max(Game.trauma, 0.26);
        punch(0.03, dir, 6);
      } else {
        Game.hitstop = Math.max(Game.hitstop, boss ? 15 : 8);
        Game.slowMo = Math.max(Game.slowMo, boss ? 38 : 14);
        Game.trauma = Math.max(Game.trauma, boss ? 0.8 : 0.5);
        punch(boss ? 0.09 : 0.05, dir, 14);
      }
    }
    spawnRing(def.x, def.y - 72, boss ? 190 : 120, '#fde047', 20); spawnRing(def.x, def.y - 72, boss ? 110 : 70, '#ffffff', 14);
    spawnHitSparks(def.x, def.y - 72, '#fde047', boss ? 30 : 16);
    spawnSlashLine(def.x - dir * 70, def.y - 100, def.x + dir * 70, def.y - 40, '#ffffff', 9, 14);
  };

  /* ---------- per-frame hook + render overlays ---------------------------- */
  const _stepSimulation = stepSimulation;
  stepSimulation = function () {
    if (inFight() && !Game.paused) {
      if (Game.hitstop > 0) { const b = Game.p1.buffer; for (let i = 0; i < b.length; i++) b[i].tick++; }   // buffer doesn't age while frozen
      const fs = allF(); for (let i = 0; i < fs.length; i++) if (fs[i].cb && fs[i].cb.shake > 0) fs[i].cb.shake--;
    }
    _stepSimulation();
    updateHud();
  };

  const _drawFighter = drawFighter;
  drawFighter = function (f) {
    const D = f.cb;
    if (!D || Game.mode === 'LOBBY') return _drawFighter(f);
    const sh = (D.shake > 0 && !reduceMotion()) ? Math.min(4.5, D.shake * 0.7) : 0;
    ctx.save();
    if (sh) ctx.translate((Math.random() * 2 - 1) * sh, (Math.random() * 2 - 1) * sh * 0.5);
    _drawFighter(f);
    overlays(f, D);
    ctx.restore();
  };
  function overlays(f, D) {
    if (f.state === STATES.KO) return;
    const sc = f.scale, cx = f.x, top = f.y - 150 * sc;
    if (D.armor > 0) {                                           // juggle-armor shimmer
      ctx.save(); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.35 + 0.3 * Math.sin(Game.tick * 0.5);
      ctx.beginPath(); ctx.ellipse(cx, f.y - 66 * sc, 36 * sc, 70 * sc, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (D.guard > 3) {                                           // guard meter
      const bw = 46, bx = cx - bw / 2, by = top - 10, g = Math.min(1, D.guard / 100);
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = g > 0.7 ? '#f43f5e' : (g > 0.4 ? '#fb923c' : '#60a5fa'); ctx.fillRect(bx, by, bw * g, 4); ctx.restore();
    }
    if (f.isAI) {                                                // enemy telegraphs
      let tele = false, heavy = false, p = 0, ring = false;
      if (D.windup) { tele = true; ring = true; p = 1 - D.windup.t / D.windup.max; heavy = D.windup.key !== 's1'; }
      else if (f.state === STATES.ATTACK && f.moveKey && !f.activeSkillMeta && f.moves[f.moveKey]) {
        const m = f.moves[f.moveKey], st = Math.max(2, Math.round(m.st / f.getCadenceScale()));
        if (f.stateFrame < st) { tele = true; p = f.stateFrame / st; heavy = m.dmg >= 1.3 || !!m.gb || !!m.unbreak; }
      }
      if (tele) {
        const col = heavy ? '#f43f5e' : '#fb923c', pulse = 0.55 + 0.45 * Math.sin(Game.tick * 0.9);
        ctx.save(); ctx.textAlign = 'center'; ctx.font = `900 ${heavy ? 30 : 22}px system-ui, sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = col; ctx.globalAlpha = 0.55 + 0.45 * pulse;
        const ty = top - 26 - (D.guard > 3 ? 8 : 0);
        ctx.strokeText(heavy ? '!!' : '!', cx, ty); ctx.fillText(heavy ? '!!' : '!', cx, ty);
        if (ring) {
          ctx.globalAlpha = 0.25 + 0.6 * p; ctx.strokeStyle = col; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, f.y - 66 * sc, (88 - 56 * p) * sc, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 0.12 + 0.25 * p; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, f.y - 66 * sc, 30 * sc * (0.6 + p), 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  C.reset = function () { const fs = allF(); for (let i = 0; i < fs.length; i++) delete fs[i].cb; S.dmg = 0; S.scale = 1; S.over = false; S.shown = 0; };
})();
