'use strict';
/* ============================================================================
   SHADOW ECLIPSE v9.0 — MLBB-STYLE IN-MATCH ITEM SHOP & BOUNTY ECONOMY
   - Players cannot pre-buy match gear in lobby; all items are bought mid-match
     using Match Gold earned from KOs, Bounties, and Gold Drops.
   - Match Gold & Match Items reset cleanly at the start/end of every match.
   ============================================================================ */
(function () {
  window.SE = window.SE || {};

  const MATCH_ITEMS = [
    // ATTACK
    { id: 'ms_dagger',   cat: 'atk', icon: '🗡️', name: 'Shinobi Dagger',   cost: 150, desc: '+14% ATK',                  fx: { atkPct: 0.14 } },
    { id: 'ms_katana',   cat: 'atk', icon: '⚔️', name: 'Eclipse Katana',   cost: 340, desc: '+26% ATK, +8% Crit',        fx: { atkPct: 0.26, crit: 0.08 } },
    { id: 'ms_despair',  cat: 'atk', icon: '🔥', name: 'Blade of Despair', cost: 680, desc: '+48% ATK, +12% Crit',       fx: { atkPct: 0.48, crit: 0.12 } },
    { id: 'ms_hunter',   cat: 'atk', icon: '🏹', name: 'Hunter Strike',    cost: 460, desc: '+30% ATK, -14% Skill CD',   fx: { atkPct: 0.30, cdRed: 0.14 } },
    // DEFENSE
    { id: 'ms_vest',     cat: 'def', icon: '🦺', name: 'Iron Cuirass',     cost: 160, desc: '+140 HP, +6 DEF',           fx: { hp: 140, def: 6 } },
    { id: 'ms_aegis',    cat: 'def', icon: '🛡️', name: 'Antique Aegis',    cost: 380, desc: '+320 HP, +14 DEF',          fx: { hp: 320, def: 14 } },
    { id: 'ms_immortal', cat: 'def', icon: '💠', name: 'Immortal Mail',    cost: 720, desc: '+560 HP, +22 DEF, +10% DR', fx: { hp: 560, def: 22, dr: 0.10 } },
    { id: 'ms_oracle',   cat: 'def', icon: '🌿', name: 'Oracle Mantle',    cost: 480, desc: '+380 HP, +12% Lifesteal',   fx: { hp: 380, ls: 0.12 } },
    // SPEED / CRIT
    { id: 'ms_boots',    cat: 'spd', icon: '👢', name: 'Swift Boots',      cost: 150, desc: '+14% Move Speed',           fx: { spdPct: 0.14 } },
    { id: 'ms_windtalk', cat: 'spd', icon: '🌪️', name: 'Windtalker',       cost: 360, desc: '+22% SPD, +15% Crit',       fx: { spdPct: 0.22, crit: 0.15 } },
    { id: 'ms_berserk',  cat: 'spd', icon: '⚡', name: 'Berserker Fury',   cost: 640, desc: '+28% ATK, +28% Crit',       fx: { atkPct: 0.28, crit: 0.28 } },
    { id: 'ms_phantom',  cat: 'spd', icon: '👻', name: 'Scarlet Phantom',  cost: 520, desc: '+20% ATK, +24% SPD, +15% Crit', fx: { atkPct: 0.20, spdPct: 0.24, crit: 0.15 } },
    // LIFESTEAL / SKILL
    { id: 'ms_claw',     cat: 'mag', icon: '🩸', name: 'Haas Claws',       cost: 320, desc: '+16% ATK, +18% Lifesteal',  fx: { atkPct: 0.16, ls: 0.18 } },
    { id: 'ms_talisman', cat: 'mag', icon: '📜', name: 'Enchanted Scroll', cost: 280, desc: '-20% Skill CD, +14% ATK',   fx: { cdRed: 0.20, atkPct: 0.14 } },
    { id: 'ms_bloodaxe', cat: 'mag', icon: '🪓', name: 'Bloodlust Axe',    cost: 580, desc: '+32% ATK, +22% LS, -16% CD',fx: { atkPct: 0.32, ls: 0.22, cdRed: 0.16 } },
    { id: 'ms_divine',   cat: 'mag', icon: '✨', name: 'Holy Crystal',     cost: 760, desc: '+52% Skill DMG, -22% CD',   fx: { skillPct: 0.52, cdRed: 0.22 } }
,
    { id: 'ms_ember',   cat: 'atk', icon: '🏮', name: 'Ember Brand',     cost: 420, desc: '+20% ATK. Hits set foes on fire', fx: { atkPct: 0.20, burn: 1 } },
    { id: 'ms_reaper',  cat: 'atk', icon: '💀', name: 'Reaper Sigil',    cost: 560, desc: '+22% ATK. Finishes foes below 12% HP (not bosses)', fx: { atkPct: 0.22, execute: 0.12 } },
    { id: 'ms_gauntlet',cat: 'atk', icon: '🥊', name: 'War Knuckles',    cost: 240, desc: '+18% ATK, +80 HP', fx: { atkPct: 0.18, hp: 80 } },
    { id: 'ms_lance',   cat: 'atk', icon: '🔱', name: 'Sky Piercer',     cost: 600, desc: '+36% ATK, +18% Skill DMG', fx: { atkPct: 0.36, skillPct: 0.18 } },
    { id: 'ms_thorn',   cat: 'def', icon: '🌵', name: 'Thorn Plate',     cost: 420, desc: '+220 HP, +10 DEF. Returns 18% of damage', fx: { hp: 220, def: 10, thorns: 0.18 } },
    { id: 'ms_helm',    cat: 'def', icon: '⛑️', name: 'Guardian Helm',   cost: 260, desc: '+260 HP', fx: { hp: 260 } },
    { id: 'ms_obsidian',cat: 'def', icon: '🪨', name: 'Obsidian Shell',  cost: 620, desc: '+300 HP, +16% damage reduction', fx: { hp: 300, dr: 0.16 } },
    { id: 'ms_bulwark', cat: 'def', icon: '🏰', name: 'Fortress Bulwark',cost: 340, desc: '+180 HP, +18 DEF', fx: { hp: 180, def: 18 } },
    { id: 'ms_frost',   cat: 'spd', icon: '❄️', name: 'Frost Edge',      cost: 380, desc: '+14% ATK. Hits slow foes', fx: { atkPct: 0.14, chill: 1 } },
    { id: 'ms_feather', cat: 'spd', icon: '🪶', name: 'Falcon Feather',  cost: 230, desc: '+10% Speed, +10% Crit', fx: { spdPct: 0.10, crit: 0.10 } },
    { id: 'ms_clock',   cat: 'spd', icon: '⏳', name: 'Chrono Band',     cost: 400, desc: '-18% Skill CD, +12% Speed', fx: { cdRed: 0.18, spdPct: 0.12 } },
    { id: 'ms_fang',    cat: 'spd', icon: '🐺', name: 'Wolf Fang',       cost: 500, desc: '+22% Crit, +10% Lifesteal', fx: { crit: 0.22, ls: 0.10 } },
    { id: 'ms_orb',     cat: 'mag', icon: '🔮', name: 'Arcane Orb',      cost: 260, desc: '+22% Skill DMG', fx: { skillPct: 0.22 } },
    { id: 'ms_grail',   cat: 'mag', icon: '🏆', name: 'Life Grail',      cost: 440, desc: '+240 HP. Each hit heals 9', fx: { hp: 240, hitheal: 9 } },
    { id: 'ms_tome',    cat: 'mag', icon: '📕', name: 'Forbidden Tome',  cost: 640, desc: '+40% Skill DMG, +200 HP', fx: { skillPct: 0.40, hp: 200 } },
    { id: 'ms_rune',    cat: 'mag', icon: '🧿', name: 'Rune Amulet',     cost: 360, desc: '-16% Skill CD, +16% Skill DMG', fx: { cdRed: 0.16, skillPct: 0.16 } }
  ];

  const state = {
    sold: new Set(),
    gold: 0,
    items: [],       // max 6 items per match
    killStreak: 0,
    activeCat: 'all',
    wasPausedBeforeShop: false
  };

  function getPlayer() {
    return (SE.Game && SE.Game.p1) || null;
  }

  function applyItemToPlayer(item) {
    const p = getPlayer();
    if (!p || !p.stats || !item || !item.fx) return;
    const fx = item.fx;
    if (fx.atkPct) p.stats.atk = Math.round(p.stats.atk * (1 + fx.atkPct));
    if (fx.def) p.stats.def = (p.stats.def || 10) + fx.def;
    if (fx.dr) p.stats.dr = Math.min(0.65, (p.stats.dr || 0) + fx.dr);
    if (fx.hp) { p.maxHp += fx.hp; p.hp = Math.min(p.maxHp, p.hp + fx.hp); }
    if (fx.spdPct) p.stats.spdMult = (p.stats.spdMult || 1) * (1 + fx.spdPct);
    if (fx.crit) p.stats.critChance = Math.min(0.85, (p.stats.critChance || 0.1) + fx.crit);
    if (fx.ls) p.stats.lifesteal = Math.min(0.60, (p.stats.lifesteal || 0) + fx.ls);
    if (fx.cdRed) {
      const m = Math.max(0.45, 1 - fx.cdRed);
      p.stats.s1CdMult = Math.max(0.42, (p.stats.s1CdMult || 1) * m);
      p.stats.s2CdMult = Math.max(0.42, (p.stats.s2CdMult || 1) * m);
      p.stats.s3CdMult = Math.max(0.42, (p.stats.s3CdMult || 1) * m);
    }
    if (fx.skillPct) {
      p.stats.s1Mult = (p.stats.s1Mult || 1) * (1 + fx.skillPct);
      p.stats.s2Mult = (p.stats.s2Mult || 1) * (1 + fx.skillPct);
      p.stats.s3Mult = (p.stats.s3Mult || 1) * (1 + fx.skillPct);
    }
  }

  const STAT_KEYS = ['atk', 'def', 'dr', 'spdMult', 'critChance', 'lifesteal', 's1CdMult', 's2CdMult', 's3CdMult', 's1Mult', 's2Mult', 's3Mult'];
  const SELL_RATE = 0.6;
  let deltas = {}, detailId = null;
  const DEF_VAL = { def: 10, spdMult: 1, critChance: 0.1, s1CdMult: 1, s2CdMult: 1, s3CdMult: 1, s1Mult: 1, s2Mult: 1, s3Mult: 1 };
  const val = (p, k) => p.stats[k] || DEF_VAL[k] || 0;

  function sellItem(itemId) {
    const i = state.items.findIndex(x => x.id === itemId), p = getPlayer();
    if (i < 0 || !p) return false;
    const item = state.items[i], d = deltas[itemId] || {};
    STAT_KEYS.forEach(k => { if (d[k]) p.stats[k] = val(p, k) - d[k]; });
    if (d.maxHp) { p.maxHp -= d.maxHp; p.hp = Math.max(1, Math.min(p.hp, p.maxHp)); }
    state.items.splice(i, 1);
    delete deltas[itemId];
    state.gold += Math.round(item.cost * SELL_RATE);
    state.sold.add(itemId);
    if (SE.SFX && SE.SFX.click) SE.SFX.click();
    renderQuickBar(); renderBuildStrip(); renderModalGrid();
    return true;
  }

  function has(key) {
    let v = 0;
    for (const it of state.items) if (it.fx[key] && it.fx[key] > v) v = it.fx[key];
    return v;
  }

  /* Builds are chosen in the lobby and saved per hero */
  function loadBuilds() { try { return JSON.parse(localStorage.getItem('se_builds_v1')) || {}; } catch (e) { return {}; } }
  let builds = loadBuilds();
  function saveBuilds() { try { localStorage.setItem('se_builds_v1', JSON.stringify(builds)); } catch (e) {} }
  const heroId = () => (SE.save && SE.save.selectedId) || 'kuro';
  const getBuild = () => (builds[heroId()] || []).filter(id => MATCH_ITEMS.some(x => x.id === id));
  function nextInBuild() {
    const owned = new Set(state.items.map(x => x.id));
    const id = getBuild().find(x => !owned.has(x) && !state.sold.has(x));
    return id ? MATCH_ITEMS.find(x => x.id === id) : null;
  }
  function autoBuyStep() {
    if (!builds.auto) return;
    const it = nextInBuild();
    if (it && state.gold >= it.cost && state.items.length < 6) buyItem(it.id);
  }

  const tile = (it, cls) => `<button class="it-tile ${cls}" data-it="${it.id}"><span>${it.icon}</span><small>${it.cost}</small></button>`;
  const tiles = (cat, cls) => (cat === 'all' ? MATCH_ITEMS : MATCH_ITEMS.filter(x => x.cat === cat)).map(it => tile(it, cls(it))).join('');

  function openBuildScreen() {
    let box = document.getElementById('buildScreen');
    if (!box) { box = document.createElement('div'); box.id = 'buildScreen'; document.body.appendChild(box); }
    let pick = null, cat = 'all';
    const draw = () => {
      const b = getBuild(), it = MATCH_ITEMS.find(x => x.id === pick);
      const slots = Array.from({ length: 6 }, (_, i) => { const x = MATCH_ITEMS.find(m => m.id === b[i]); return `<button class="it-tile slot" data-rm="${x ? x.id : ''}"><span>${x ? x.icon : i + 1}</span></button>`; }).join('');
      const name = ((SE.ROSTER || []).find(c => c.id === heroId()) || {}).name || '';
      box.innerHTML = `<div class="bs-card">
        <div class="bs-hd"><b>Item build · ${name}</b><button data-x>✕</button></div>
        <div class="bs-slots">${slots}</div>
        <label class="bs-auto"><input type="checkbox" data-auto ${builds.auto ? 'checked' : ''}> Buy this build automatically in matches</label>
        <div class="bs-tabs">${[['all', 'All'], ['atk', 'Attack'], ['def', 'Defense'], ['spd', 'Speed'], ['mag', 'Skill']].map(c => `<button class="${c[0] === cat ? 'active' : ''}" data-c="${c[0]}">${c[1]}</button>`).join('')}</div>
        <div class="it-grid">${tiles(cat, x => (b.includes(x.id) ? 'owned ' : '') + (x.id === pick ? 'sel' : ''))}</div>
        <div class="it-info">${it ? `<div><b>${it.icon} ${it.name}</b><p>${it.desc} · ${it.cost} G</p></div><button data-add="${it.id}" ${!b.includes(it.id) && b.length >= 6 ? 'disabled' : ''}>${b.includes(it.id) ? 'Remove' : 'Add'}</button>` : '<p>Tap an item to see its details.</p>'}</div>
      </div>`;
    };
    box.onclick = e => {
      const t = e.target.closest('button, input') || e.target;
      if (t === box || t.hasAttribute('data-x')) { box.classList.remove('open'); return; }
      const d = t.dataset || {};
      let b = getBuild();
      if (d.it) pick = d.it;
      else if (d.c) cat = d.c;
      else if (d.add) b = b.includes(d.add) ? b.filter(x => x !== d.add) : b.concat(d.add).slice(0, 6);
      else if (d.rm) b = b.filter(x => x !== d.rm);
      else if (t.hasAttribute('data-auto')) builds.auto = t.checked;
      else return;
      builds[heroId()] = b; saveBuilds(); draw();
    };
    box.classList.add('open');
    draw();
  }

  function renderBuildStrip() {
    const strip = document.getElementById('hudBuildStrip');
    if (!strip) return;
    if (!state.items.length) {
      strip.innerHTML = '<span class="hud-b-ic" style="opacity:0.45;font-size:0.62rem;" title="Buy items in-match with Gold!">🛒</span>';
      return;
    }
    strip.innerHTML = state.items.map(it => `<span class="hud-b-ic" title="${it.name}: ${it.desc}">${it.icon}</span>`).join('');
  }

  function renderQuickBar() {
    const wrap = document.getElementById('matchShopHud');
    const goldEl = document.getElementById('msGoldVal');
    const pillsEl = document.getElementById('msQuickPills');
    if (!wrap || !goldEl || !pillsEl) return;

    const inFight = SE.Game && SE.Game.phase === 'FIGHT';
    wrap.style.display = inFight ? 'flex' : 'none';
    goldEl.textContent = state.gold + ' G';

    if (state.items.length >= 6) {
      pillsEl.innerHTML = '<span class="ms-full">FULL 6/6</span>';
      return;
    }
    // Suggest up to 2 affordable items not already owned (preferring highest affordable tier)
    const owned = new Set(state.items.map(x => x.id));
    const affordable = MATCH_ITEMS
      .filter(it => !owned.has(it.id) && state.gold >= it.cost)
      .sort((a, b) => (getBuild().includes(b.id) - getBuild().includes(a.id)) || (b.cost - a.cost))
      .slice(0, 2);

    pillsEl.innerHTML = affordable.map(it =>
      `<button class="ms-qpill" data-ms-buy="${it.id}" title="${it.name} (${it.desc})">${it.icon} <span>${it.cost}G</span></button>`
    ).join('');

    pillsEl.querySelectorAll('[data-ms-buy]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        buyItem(btn.getAttribute('data-ms-buy'));
      };
    });
  }

  function renderModalGrid() {
    const grid = document.getElementById('msItemGrid');
    const gTxt = document.getElementById('msModalGold');
    const slotsEl = document.getElementById('msOwnedSlots');
    if (!grid) return;
    if (gTxt) gTxt.textContent = state.gold + ' G';
    if (slotsEl) {
      let html = '';
      for (let i = 0; i < 6; i++) {
        const it = state.items[i];
        html += it
          ? `<div class="ms-slot filled" title="${it.name}: ${it.desc}">${it.icon}</div>`
          : `<div class="ms-slot empty">+</div>`;
      }
      slotsEl.innerHTML = html;
    }

    const owned = new Set(state.items.map(x => x.id)), build = getBuild();
    grid.innerHTML = tiles(state.activeCat, it => [owned.has(it.id) ? 'owned' : (state.gold >= it.cost ? 'can' : 'poor'), build.includes(it.id) ? 'inbuild' : '', it.id === detailId ? 'sel' : ''].join(' '));
    grid.querySelectorAll('[data-it]').forEach(btn => {
      btn.onclick = () => { detailId = btn.dataset.it; renderModalGrid(); };
    });
    if (slotsEl) slotsEl.querySelectorAll('.ms-slot.filled').forEach((el, i) => {
      el.onclick = () => { detailId = state.items[i].id; renderModalGrid(); };
    });
    let info = document.getElementById('msDetail');
    if (!info) { info = document.createElement('div'); info.id = 'msDetail'; info.className = 'it-info'; grid.after(info); }
    const it = MATCH_ITEMS.find(x => x.id === detailId) || nextInBuild();
    if (!it) { info.innerHTML = '<p>Tap an item to see its details.</p>'; return; }
    const mine = owned.has(it.id), can = !mine && state.items.length < 6 && state.gold >= it.cost;
    info.innerHTML = `<div><b>${it.icon} ${it.name}</b><p>${it.desc}</p></div>
      <button class="${mine ? 'sell' : ''}" ${mine || can ? '' : 'disabled'}>${mine ? 'Sell ' + Math.round(it.cost * SELL_RATE) : (state.items.length >= 6 ? 'Full' : 'Buy ' + it.cost)}</button>`;
    info.querySelector('button').onclick = () => { if (mine) sellItem(it.id); else buyItem(it.id); };
  }

  function buyItem(itemId) {
    const p0 = getPlayer();
    const item = MATCH_ITEMS.find(x => x.id === itemId);
    if (!item) return false;
    if (state.items.length >= 6 || state.items.some(x => x.id === itemId)) return false;
    if (state.gold < item.cost) return false;

    state.gold -= item.cost;
    state.items.push(item);
    const before = p0 && p0.stats ? STAT_KEYS.map(k => val(p0, k)) : null, hp0 = p0 ? p0.maxHp : 0;
    applyItemToPlayer(item);
    if (before) {
      const d = { maxHp: p0.maxHp - hp0 };
      STAT_KEYS.forEach((k, i) => { d[k] = val(p0, k) - before[i]; });
      deltas[itemId] = d;
    }
    state.sold.delete(itemId);
    if (SE.SFX && SE.SFX.pickup) SE.SFX.pickup();
    if (SE.toast) SE.toast(`${item.icon} Bought ${item.name} (${item.desc})!`);
    renderQuickBar();
    renderBuildStrip();
    renderModalGrid();
    return true;
  }

  function earnGold(amount, label) {
    const amt = Math.max(1, Math.round(amount || 0));
    state.gold += amt;
    renderQuickBar();
    if (document.getElementById('modalMatchShop')?.classList.contains('open')) renderModalGrid();
    return amt;
  }

  function onEnemyKO(victim, killer) {
    if (!killer || killer.slot !== 0) return 0;
    state.killStreak++;
    const isBoss = victim && (victim.role === 'boss' || victim.role === 'savage');
    const base = isBoss ? 150 : 65;
    const bounty = state.killStreak >= 2 ? Math.min(100, state.killStreak * 18) : 0;
    const total = base + bounty;
    earnGold(total, bounty > 0 ? 'BOUNTY' : 'KO');
    return total;
  }

  function resetMatch() {
    state.gold = 0;
    state.items = [];
    state.killStreak = 0;
    state.sold.clear(); deltas = {}; detailId = null;
    closeModal(true);
    renderQuickBar();
    renderBuildStrip();
  }

  function openModal() {
    const m = document.getElementById('modalMatchShop');
    if (!m) return;
    if (SE.Game) {
      state.wasPausedBeforeShop = !!SE.Game.paused;
      SE.Game.paused = true;
    }
    m.classList.add('open');
    renderModalGrid();
  }

  function closeModal(forceNoResume) {
    const m = document.getElementById('modalMatchShop');
    if (m) m.classList.remove('open');
    if (!forceNoResume && SE.Game && !state.wasPausedBeforeShop) {
      SE.Game.paused = false;
    }
  }

  function bindUI() {
    const btnOpen = document.getElementById('btnOpenMatchShop');
    const btnClose = document.getElementById('btnCloseMatchShop');
    if (btnOpen) btnOpen.onclick = (e) => { e.stopPropagation(); openModal(); };
    if (btnClose) btnClose.onclick = () => closeModal(false);
    document.querySelectorAll('[data-ms-cat]').forEach(tab => {
      tab.onclick = () => {
        document.querySelectorAll('[data-ms-cat]').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        state.activeCat = tab.getAttribute('data-ms-cat') || 'all';
        renderModalGrid();
      };
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindUI);
  } else {
    bindUI();
  }

  SE.MatchShop = {
    ITEMS: MATCH_ITEMS,
    state,
    resetMatch,
    earnGold,
    onEnemyKO,
    buyItem,
    sellItem,
    has,
    autoBuyStep,
    openBuildScreen,
    openModal,
    closeModal,
    renderQuickBar,
    renderBuildStrip,
    bindUI
  };
})();
