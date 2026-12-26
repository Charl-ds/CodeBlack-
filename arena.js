'use strict';
/* v13: tap-to-buy item strip with auto buy, match gold that flows, skill & item book, Instinct mode. */
(function () {
  const shop = SE.MatchShop, $ = id => document.getElementById(id);
  const inMatch = () => Game.mode !== 'LOBBY' && Game.p1 && !Game.is3D;
  const make = (id, tag = 'div') => { let e = $(id); if (!e) { e = document.createElement(tag); e.id = id; document.body.appendChild(e); } return e; };
  let auto = true;
  try { auto = localStorage.getItem('se_auto_v13') !== '0'; } catch (e) {}

  /* ---------------- which item comes next ---------------- */
  const DEFAULT = ['ms_boots', 'ms_gauntlet', 'ms_katana', 'ms_aegis', 'ms_despair', 'ms_immortal'];
  function plan() {
    let b = [];
    try { b = (JSON.parse(localStorage.getItem('se_builds_v1')) || {})[SE.save.selectedId] || []; } catch (e) {}
    return (b.length ? b : DEFAULT).map(i => shop.ITEMS.find(x => x.id === i)).filter(Boolean);
  }
  function choices() {
    const own = new Set(shop.state.items.map(x => x.id)), free = x => !own.has(x.id) && !shop.state.sold.has(x.id);
    const list = plan().filter(free);
    shop.ITEMS.filter(x => free(x) && !list.includes(x)).sort((a, b) => a.cost - b.cost).forEach(x => list.push(x));
    return list.slice(0, 2);
  }
  let shown = '';
  function renderStrip() {
    const el = make('xBuy');
    if (!inMatch() || shop.state.items.length >= 6) { el.classList.remove('on'); shown = ''; return; }
    const list = choices(), gold = Math.floor(shop.state.gold);
    const sig = list.map(i => i.id + (gold >= i.cost)).join() + gold + auto;
    el.classList.add('on');
    if (sig === shown) return;
    shown = sig;
    el.innerHTML = `<span class="xb-g">🪙 ${gold}</span>` + list.map(i => `<button data-i="${i.id}" class="${gold >= i.cost ? 'can' : ''}"><b>${i.icon}</b><i>${i.name}</i><small>${gold >= i.cost ? 'TAP TO BUY ' : ''}${i.cost}</small></button>`).join('')
      + `<button class="xb-auto ${auto ? 'can' : ''}">AUTO ${auto ? 'ON' : 'OFF'}</button>`;
  }
  make('xBuy').addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.classList.contains('xb-auto')) { auto = !auto; try { localStorage.setItem('se_auto_v13', auto ? '1' : '0'); } catch (x) {} }
    else buy(b.dataset.i);
    shown = ''; renderStrip();
  });
  function buy(itemId) {
    const it = shop.ITEMS.find(x => x.id === itemId);
    if (!it || !shop.buyItem(itemId)) return false;
    spawnText(Game.p1.x, Game.p1.y - 185, it.icon + ' ' + it.passive.name, '#fde047', 17);
    return true;
  }

  /* ---------------- Instinct (observation): dodge the next hits and read enemy attacks ---------------- */
  const I = SE.Instinct = { on: 0, charges: 0, readyAt: 0, max: 5 };
  function activate() {
    if (!inMatch() || Game.paused || I.on || Game.tick < I.readyAt || Game.p1.state === STATES.KO) return false;
    const kit = (SE.InstinctKit || {})[Game.p1.char.id] || { name: 'Instinct', color: '#f43f5e', charges: 5, secs: 10, style: 'step' };
    I.kit = kit; I.max = kit.charges; I.on = kit.secs * 60; I.charges = I.max;
    spawnRing(Game.p1.x, Game.p1.y - 60, 420, kit.color, 26);
    spawnText(Game.p1.x, Game.p1.y - 200, kit.name.toUpperCase(), kit.color, 24);
    if (kit.onStart) kit.onStart(Game.p1);
    if (window.SEVoice) SEVoice.play('dodge');
    return true;
  }
  const end = () => { I.on = 0; I.readyAt = Game.tick + 900; };
  const iBtn = make('xInstinct', 'button');
  iBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); activate(); });
  window.addEventListener('keydown', e => { if (e.code === 'KeyG') activate(); });

  let autoI = false;
  try { autoI = localStorage.getItem('se_auto_instinct') === '1'; } catch (e) {}
  const opt = $('optAutoInstinct');
  if (opt) { opt.checked = autoI; opt.addEventListener('change', () => { autoI = opt.checked; try { localStorage.setItem('se_auto_instinct', autoI ? '1' : '0'); } catch (e) {} }); }
  const origDamage = applyDamage;
  applyDamage = function (att, def) {
    const p = Game.p1;
    if (autoI && def === p && att && att !== p && !I.on) activate();
    if (def === p && att && att !== p && I.on > 0 && I.charges > 0 && p.state !== STATES.KO) {
      if (Game.tick < (I.dodged || 0)) return;
      I.dodged = Game.tick + 24; I.charges--;
      const kit = I.kit || {}, side = att.x > p.x ? 1 : -1;
      spawnGhost(p.x, p.y, p.facing, p.scale, kit.color || '#fb7185');
      if (kit.style !== 'hold') p.x = Math.max(54, Math.min(Game.stageW - 54, kit.style === 'behind' ? att.x + side * 74 : p.x - side * 78));
      p.facing = att.x > p.x ? 1 : -1;
      spawnText(p.x, p.y - 150, (kit.style === 'hold' ? 'GUARD ' : 'DODGE ') + I.charges, '#fecdd3', 17);
      if (kit.onDodge && !I.answering) { I.answering = true; try { kit.onDodge(p, att); } finally { I.answering = false; } }
      if (window.SEVoice) SEVoice.play('dodge');
      if (!I.charges) end();
      return;
    }
    const out = origDamage.apply(this, arguments);
    if (att === p && def.hp >= 0 && out !== false) shop.state.gold += 3;
    return out;
  };

  const origStep = stepSimulation;
  stepSimulation = function () {
    const out = origStep.apply(this, arguments);
    if (!inMatch() || Game.phase !== 'FIGHT' || Game.paused) return out;
    if (I.on > 0 && --I.on === 0) end();
    if (I.readyAt > Game.tick + 900) I.readyAt = 0;
    if (Game.tick % 30 === 0) shop.state.gold += 5;                   // steady match income
    if (auto && Game.tick % 30 === 15) { const n = plan().find(x => !shop.state.items.some(o => o.id === x.id) && !shop.state.sold.has(x.id)); if (n && shop.state.gold >= n.cost && shop.state.items.length < 6) buy(n.id); }
    return out;
  };

  const origFighter = drawFighter;
  drawFighter = function (f) {
    const see = I.on > 0 && f !== Game.p1 && f.state !== STATES.KO;
    if (see) {
      ctx.save(); ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 4;
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(Game.tick * 0.25);
      ctx.beginPath(); ctx.ellipse(f.x, f.y - 68, 52, 84, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const out = origFighter.apply(this, arguments);
    if (see && f.state === STATES.ATTACK) {
      ctx.save(); ctx.font = '900 38px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fde047';
      ctx.strokeText('!', f.x, f.y - 165); ctx.fillText('!', f.x, f.y - 165); ctx.restore();
    }
    return out;
  };
  const origRender = renderScene;
  renderScene = function () {
    const out = origRender.apply(this, arguments);
    if (inMatch() && I.on > 0) {
      const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.65);
      g.addColorStop(0, 'rgba(76,5,25,0)'); g.addColorStop(1, 'rgba(159,18,57,0.5)');
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh); ctx.restore();
    }
    return out;
  };

  setInterval(() => {
    renderStrip();
    iBtn.classList.toggle('on', Boolean(inMatch()));
    const wait = Math.ceil((I.readyAt - Game.tick) / 60);
    iBtn.textContent = I.on > 0 ? `👁 ${I.charges}` : (wait > 0 && wait <= 15 ? `👁 ${wait}s` : '👁 INSTINCT');
    iBtn.classList.toggle('live', I.on > 0);
  }, 200);

  /* ---------------- skill and item book with damage numbers ---------------- */
  const hit = (atk, mult) => Math.round(atk * (mult || 0));
  function book(tab, heroId) {
    const hero = SE.ROSTER.find(c => c.id === heroId) || SE.ROSTER.find(c => c.id === SE.save.selectedId) || SE.ROSTER[0];
    const st = SE.computePlayerStats(hero, SE.save), atk = st.atk;
    const row = (icon, name, meta, text) => `<div class="xk-row"><b>${icon} ${name}</b><em>${meta}</em><p>${text}</p></div>`;
    const skill = (s, slot, icon) => row(icon || s.icon || '✦', s.name, `${slot.toUpperCase()} • ${hit(atk * (st[slot + 'Mult'] || 1), s.dmg)} damage${s.hits ? ' over ' + s.hits + ' hits' : ''} • ${(s.cd / 60).toFixed(1)}s cooldown`, s.desc);
    let body = '';
    if (tab === 'hero') {
      body = row('◆', hero.passiveName, 'PASSIVE', hero.passiveDesc) + ((SE.InstinctKit || {})[hero.id] ? row('👁', SE.InstinctKit[hero.id].name, 'INSTINCT', SE.InstinctKit[hero.id].desc) : '') + (SE.Types ? row('🔁', SE.Types.label(hero.id), 'ELEMENT', 'Strong hits +25%, weak hits -20%. Cycle: Fire > Nature > Earth > Volt > Water > Fire. Shadow and Light are both strong against each other.') : '') + ['s1', 's2', 's3'].map(k => skill(hero[k], k, k === 's3' ? '★' : '✦')).join('')
        + (hero.paths || []).map(p => row('🌿', p.name, 'SKILL TREE PATH', p.desc)).join('');
    } else if (tab === 'vault') {
      body = SE.EXTRA_SKILLS.map(s => skill(s, s.slot)).join('');
    } else {
      body = shop.ITEMS.map(i => {
        const p = i.passive, dmg = /nth|chain|riposte/.test(p.type) ? ` (${hit(atk, p.val)} damage)` : '';
        return row(i.icon, i.name, `${i.cost} match gold • ${i.desc.split(' • ')[0]}`, `<u>Passive ${p.name}</u>: ${p.desc}${dmg}`);
      }).join('');
    }
    const o = make('xBook');
    o.innerHTML = `<div class="xk-box"><div class="xk-top"><select>${SE.ROSTER.map(c => `<option value="${c.id}" ${c.id === hero.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
      ${[['hero', 'Hero'], ['vault', '75 Skills'], ['items', 'Items']].map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'can' : ''}">${n}</button>`).join('')}<button data-t="x">✕</button></div>
      <small>Damage is before the target's defence, crits and combo bonuses (your ATK: ${atk}).</small><div class="xk-list">${body}</div></div>`;
    o.classList.add('on');
    o.querySelector('select').onchange = e => book(tab, e.target.value);
    o.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => (b.dataset.t === 'x' ? o.classList.remove('on') : book(b.dataset.t, hero.id)); });
  }
  SE.Book = { open: book };
  const actions = document.querySelector('.hero-quick-actions');
  if (actions) { const b = document.createElement('button'); b.className = 'btn-soft-amber'; b.id = 'btnBook'; b.textContent = '📘 Skills & Items'; b.onclick = () => book('hero'); actions.appendChild(b); }
})();
