'use strict';
window.SE = window.SE || {};

const UI = SE.UI = {};
let selectedActTab = Math.min(10, Math.floor(SE.save.maxCleared / 10) + 1);
let selectedTreeHeroId = SE.save.selectedId;
let selectedTreeNode = 'passive';
let selectedItemSlot = 'all';
let selectedSkillHeroId = SE.save.selectedId;
let selectedSkillSlot = 's1';
let selectedSkillSchool = 'all';
let skillSearchQuery = '';
let isEditingHud = false;
let selectedWidgetId = 'basic';
let activeCustomSlot = 1;

const ctrlOverlay = document.getElementById('controlsOverlay');
const hudCache = {};
function setTxt(id, val) {
  if (hudCache[id] !== val) {
    hudCache[id] = val;
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }
}

/* ============================================================================
   0. TOAST NOTIFICATIONS & IN-PAGE CONFIRMATION MODAL (SANDBOX-SAFE)
   ============================================================================ */
UI.toast = function(msg, tone) {
  const box = document.getElementById('toastBox');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast-item' + (tone ? ' ' + tone : '');
  el.textContent = msg;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 260);
  }, 2800);
};

let confirmCallback = null;
UI.confirm = function(title, msg, onOk) {
  const modal = document.getElementById('modalConfirm');
  if (!modal) { if (onOk) onOk(); return; }
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMsg').textContent = msg;
  confirmCallback = onOk;
  modal.classList.add('open');
};

function isInBattle() {
  return SE.Game.mode !== 'LOBBY' || (SE.Game3D && SE.Game3D.active);
}
function isBattlePaused() {
  return (SE.Game3D && SE.Game3D.active) ? SE.Game3D.state.paused : SE.Game.paused;
}
function setBattlePaused(val) {
  if (window.AudioEngine) window.AudioEngine.setPaused(!!val);
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.state.paused = val;
  SE.Game.paused = val;
}

/* ============================================================================
   1. PER-BUTTON CUSTOMIZABLE HUD ENGINE (DRAG, SCALE, OPACITY, SLOTS)
   ============================================================================ */
UI.applyCustomUI = function() {
  const u = SE.save.ui;
  const gScale = (u.globalScale || 100) / 100;
  SE.WIDGET_IDS.forEach(wid => {
    const el = document.getElementById('wid_' + wid);
    const cfg = u.widgets[wid];
    if (!el || !cfg) return;
    el.style.left = cfg.x.toFixed(2) + '%';
    el.style.top = cfg.y.toFixed(2) + '%';
    el.style.transform = `translate(-50%, -50%) scale(${((cfg.s / 100) * gScale).toFixed(3)})`;
    el.style.opacity = (cfg.o / 100).toFixed(2);
    el.classList.toggle('ed-sel', isEditingHud && selectedWidgetId === wid);
  });
  const jdU = document.getElementById('jdU');
  if (jdU) jdU.style.opacity = u.joyUpJump ? '0.72' : '0.16';
};

function syncEditorSliders() {
  const u = SE.save.ui, cfg = u.widgets[selectedWidgetId];
  const el = document.getElementById('wid_' + selectedWidgetId);
  const name = el ? el.dataset.name : selectedWidgetId;
  document.getElementById('edSelectedLbl').textContent = `Drag any button! Selected: ${name} (${Math.round(cfg.x)}%, ${Math.round(cfg.y)}%)`;
  document.getElementById('rngWidScale').value = cfg.s;
  document.getElementById('valWidScale').textContent = cfg.s + '%';
  document.getElementById('rngWidOp').value = cfg.o;
  document.getElementById('valWidOp').textContent = cfg.o + '%';
  document.getElementById('rngGlobalScale').value = u.globalScale;
  document.getElementById('valGlobalScale').textContent = u.globalScale + '%';
  document.getElementById('chkJoyJump').checked = u.joyUpJump;
  document.getElementById('btnSlot1').textContent = u.slots[1] ? 'Load S1' : 'Slot 1';
  document.getElementById('btnSlot2').textContent = u.slots[2] ? 'Load S2' : 'Slot 2';
  UI.applyCustomUI();
}

UI.openHudEditor = function() {
  document.getElementById('modalSettings').classList.remove('open');
  document.getElementById('modalPause').classList.remove('open');
  isEditingHud = true;
  if (isInBattle()) setBattlePaused(true);
  ctrlOverlay.classList.add('active', 'editing');
  document.getElementById('hudEditorBar').classList.add('open');
  syncEditorSliders();
};

UI.closeHudEditor = function() {
  isEditingHud = false;
  SE.SaveManager.save(SE.save);
  ctrlOverlay.classList.remove('editing');
  document.getElementById('hudEditorBar').classList.remove('open');
  UI.applyCustomUI();
  if (!isInBattle()) {
    ctrlOverlay.classList.remove('active');
  } else {
    ctrlOverlay.classList.toggle('active', SE.save.settings.showControls);
    setBattlePaused(false);
    document.getElementById('gameCanvas').focus();
  }
};

document.querySelectorAll('.hud-widget').forEach(el => {
  const wid = el.dataset.wid;
  let dragId = null, startX = 0, startY = 0, initX = 0, initY = 0;
  el.addEventListener('pointerdown', e => {
    if (!isEditingHud) return;
    e.preventDefault(); e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    selectedWidgetId = wid;
    dragId = e.pointerId; startX = e.clientX; startY = e.clientY;
    initX = SE.save.ui.widgets[wid].x; initY = SE.save.ui.widgets[wid].y;
    syncEditorSliders();
  });
  el.addEventListener('pointermove', e => {
    if (!isEditingHud || e.pointerId !== dragId) return;
    e.preventDefault();
    const w = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const nx = Math.max(3, Math.min(97, initX + ((e.clientX - startX) / w) * 100));
    const ny = Math.max(5, Math.min(96, initY + ((e.clientY - startY) / h) * 100));
    SE.save.ui.widgets[wid].x = nx; SE.save.ui.widgets[wid].y = ny;
    UI.applyCustomUI();
    document.getElementById('edSelectedLbl').textContent = `Dragging: ${el.dataset.name} (${Math.round(nx)}%, ${Math.round(ny)}%)`;
  });
  const end = e => { if (e.pointerId === dragId) dragId = null; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
});

/* ============================================================================
   2. MULTI-TOUCH JOYSTICK, SKILL BUTTONS & KEYBOARD CONTROLS (2D + 3D)
   ============================================================================ */
const joyBase = document.getElementById('joyBase'), joyKnob = document.getElementById('joyKnob');
const jdU = document.getElementById('jdU'), jdD = document.getElementById('jdD'), jdL = document.getElementById('jdL'), jdR = document.getElementById('jdR');

function updateJoy(e) {
  const r = joyBase.getBoundingClientRect(), cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5, maxR = r.width * 0.36;
  let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  SE.joy.nx = Math.abs(dx) < 6 ? 0 : dx / maxR;
  SE.joy.ny = Math.abs(dy) < 6 ? 0 : dy / maxR;
  // Top 40% upward jump zone (wider & responsive while keeping pure left/right clean)
  SE.joy.inJumpZone = (SE.joy.ny <= -0.42);
  jdL.classList.toggle('on', SE.joy.nx < -0.22);
  jdR.classList.toggle('on', SE.joy.nx > 0.22);
  jdU.classList.toggle('on', SE.joy.inJumpZone);
  jdD.classList.toggle('on', SE.joy.ny > 0.55);
}
function resetJoy(e) {
  if (!SE.joy.active || (e && e.pointerId !== SE.joy.pointerId)) return;
  SE.joy.active = false; SE.joy.pointerId = null; SE.joy.nx = 0; SE.joy.ny = 0; SE.joy.jumpConsumed = false; SE.joy.inJumpZone = false; SE.joy.jumpHoldCd = 0;
  joyBase.classList.remove('engaged'); joyKnob.style.transform = 'translate3d(0,0,0)';
  jdL.classList.remove('on'); jdR.classList.remove('on'); jdU.classList.remove('on'); jdD.classList.remove('on');
}
joyBase.addEventListener('pointerdown', e => {
  if (isEditingHud) return;
  e.preventDefault();
  if (SE.joy.active) return;
  joyBase.setPointerCapture(e.pointerId);
  SE.joy.active = true; SE.joy.pointerId = e.pointerId; SE.joy.jumpConsumed = false; SE.joy.jumpHoldCd = 0;
  joyBase.classList.add('engaged');
  updateJoy(e);
});
joyBase.addEventListener('pointermove', e => { if (SE.joy.active && e.pointerId === SE.joy.pointerId) { e.preventDefault(); updateJoy(e); } });
joyBase.addEventListener('pointerup', resetJoy); joyBase.addEventListener('pointercancel', resetJoy); joyBase.addEventListener('lostpointercapture', resetJoy);

function dispatchAction(act) {
  if (!isInBattle() || isBattlePaused()) return;
  if (SE.Game3D && SE.Game3D.active) {
    SE.Game3D.pushInput(act);
  } else if (SE.Game.p1) {
    SE.Game.p1.pushInput(act, SE.Game.tick);
  }
}

function dispatchPotion(kind) {
  if (!isInBattle() || isBattlePaused()) return;
  if (SE.Game3D && SE.Game3D.active) SE.Game3D.usePotion3D(kind);
  else SE.usePotion(kind);
}

const skPointers = new Map();
document.querySelectorAll('.sk-btn').forEach(btn => {
  const act = btn.dataset.act;
  const release = e => {
    if (skPointers.get(e.pointerId) === btn) {
      skPointers.delete(e.pointerId); btn.classList.remove('pressed');
      if (act === 'parry') SE.parryBtnHeld = false;
    }
  };
  btn.addEventListener('pointerdown', e => {
    if (isEditingHud) return;
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    skPointers.set(e.pointerId, btn);
    btn.classList.add('pressed');
    if (act === 'parry') SE.parryBtnHeld = true;
    dispatchAction(act);
  });
  btn.addEventListener('pointerup', release); btn.addEventListener('pointercancel', release); btn.addEventListener('lostpointercapture', release);
});

const KEY_ACT = {
  KeyJ:'light', KeyF:'parry', Space:'jump',
  ShiftLeft:'dash', ShiftRight:'dash',
  KeyQ:'s1', KeyK:'s1', Digit1:'s1',
  KeyE:'s2', KeyL:'s2', Digit2:'s2',
  KeyR:'s3', KeyU:'s3', Digit3:'s3',
  KeyT:'transform', Digit4:'transform'
};
window.addEventListener('keydown', e => {
  if (!isInBattle()) return;
  if (e.code === 'Escape') {
    if (isEditingHud) UI.closeHudEditor();
    else isBattlePaused() ? UI.closePause() : UI.openPause();
    return;
  }
  if (isBattlePaused() || isEditingHud) return;
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if (!SE.keys[e.code]) {
    SE.keys[e.code] = true;
    if (e.code === 'KeyH') { dispatchPotion('blood'); return; }
    if (e.code === 'KeyG') { dispatchPotion('shadow'); return; }
    if (e.code === 'KeyB') { dispatchPotion('rage'); return; }
    if (e.code === 'KeyV') { dispatchPotion('chrono'); return; }
    // In 2D mode, W / ArrowUp also jumps; in 3D mode, W / ArrowUp moves forward (Space jumps)
    if (!(SE.Game3D && SE.Game3D.active) && (e.code === 'KeyW' || e.code === 'ArrowUp')) {
      dispatchAction('jump');
      return;
    }
    const act = KEY_ACT[e.code];
    if (act) dispatchAction(act);
  }
});
window.addEventListener('keyup', e => { SE.keys[e.code] = false; });

/* ============================================================================
   3. IN-COMBAT HUD SYNCHRONIZATION (2D + 3D + BIOME SHIFT BAR + STAT BUFFS)
   ============================================================================ */
function renderAvatarAndBuild(char, transformed, tfStage) {
  const stage = (char && char.isBeastHero && transformed) ? (tfStage === 2 ? 2 : 1) : 0;
  const fakeF = { char, transformed: !!transformed, tfStage: stage };
  const a1 = (stage > 0 && SE.getBeastStageSkill) ? SE.getBeastStageSkill(fakeF, 's1') : (SE.getActiveSkill ? SE.getActiveSkill(char.id, 's1', SE.save) : char.s1);
  const a2 = (stage > 0 && SE.getBeastStageSkill) ? SE.getBeastStageSkill(fakeF, 's2') : (SE.getActiveSkill ? SE.getActiveSkill(char.id, 's2', SE.save) : char.s2);
  const a3 = (stage > 0 && SE.getBeastStageSkill) ? SE.getBeastStageSkill(fakeF, 's3') : (SE.getActiveSkill ? SE.getActiveSkill(char.id, 's3', SE.save) : char.s3);
  const l1 = document.getElementById('lblS1'), l2 = document.getElementById('lblS2'), l3 = document.getElementById('lblS3');
  if (l1) l1.textContent = a1.short;
  if (l2) l2.textContent = a2.short;
  if (l3) l3.textContent = a3.short;
  const stageCol = stage === 1 ? (char.tfAccent || '#fbbf24') : (stage === 2 ? (char.hybridAccent || '#38bdf8') : char.accent);
  const av = document.getElementById('hudP1Avatar');
  if (av) {
    av.style.background = `radial-gradient(circle at 35% 30%, ${stageCol}66, #0b1120)`;
    if (char && char.isBeastHero && SE.BeastSprites && SE.BeastSprites.makePortraitSVG) {
      av.innerHTML = SE.BeastSprites.makePortraitSVG(char, !!transformed, stage);
    } else {
      av.innerHTML = SE.Sprites ? SE.Sprites.getHeroPortraitSVG(char.id, !!transformed) : char.name[0];
    }
  }
  const pb = document.getElementById('hudPassiveBadge');
  if (pb) {
    if (stage === 1) { pb.textContent = '🐺 BEAST: ' + (char.tfName || 'UNLEASHED'); pb.style.color = stageCol; }
    else if (stage === 2) { pb.textContent = '⚡ HYBRID: ' + (char.hybridName || 'SAGE'); pb.style.color = stageCol; }
    else { pb.textContent = char.passiveName; pb.style.color = ''; }
  }
  if (SE.MatchShop && SE.MatchShop.renderBuildStrip) SE.MatchShop.renderBuildStrip();
}

UI.syncHeroSkillButtons = function() {
  const p = SE.Game.p1; if (!p) return;
  renderAvatarAndBuild(p.char, p.transformed, p.tfStage || 0);
};

UI.syncHeroSkillButtons3D = function() {
  const p = SE.Game3D && SE.Game3D.state.player; if (!p) return;
  renderAvatarAndBuild(p.char, p.transformed, p.tfStage || 0);
};

function renderSurvBuffStrip(buffs, show) {
  const el = document.getElementById('hudSurvBuffs');
  if (!el) return;
  if (!show || !buffs) { el.innerHTML = ''; el.style.display = 'none'; return; }
  const chips = [];
  if (buffs.atk > 0) chips.push(`<span class="sb-chip" style="border-color:#f97316;color:#fed7aa">⚔️ +${buffs.atk * 10}%</span>`);
  if (buffs.def > 0) chips.push(`<span class="sb-chip" style="border-color:#38bdf8;color:#bae6fd">🛡️ +${buffs.def * 12}%</span>`);
  if (buffs.spd > 0) chips.push(`<span class="sb-chip" style="border-color:#22d3ee;color:#cffafe">⚡ +${buffs.spd * 7}%</span>`);
  if (buffs.crit > 0) chips.push(`<span class="sb-chip" style="border-color:#facc15;color:#fef08a">🎯 +${buffs.crit * 6}%</span>`);
  if (buffs.hp > 0) chips.push(`<span class="sb-chip" style="border-color:#34d399;color:#bbf7d0">❤️ +${buffs.hp * 150}</span>`);
  if (buffs.skill > 0) chips.push(`<span class="sb-chip" style="border-color:#c084fc;color:#f3e8ff">✨ -${buffs.skill * 6}% CD</span>`);
  el.style.display = chips.length ? 'flex' : 'none';
  el.innerHTML = chips.join('');
}

function updateBiomeBar(mapObj, isSurvival, dist, nextDist, scaleDiv) {
  const bar = document.getElementById('hudBiomeBar');
  if (!bar || !mapObj) return;
  bar.style.display = 'flex';
  const rem = Math.max(0, Math.round((nextDist - dist) / scaleDiv));
  const stepSpan = isSurvival ? (scaleDiv === 10 ? 2200 : 150) : 1;
  const pct = isSurvival ? Math.min(100, Math.max(0, ((stepSpan - Math.max(0, nextDist - dist)) / stepSpan) * 100)) : 100;
  const lbl = isSurvival
    ? `${mapObj.icon || '🗺️'} ${mapObj.name} • ${mapObj.fxName || 'Active'} • Next Map: ${rem}m`
    : `${mapObj.icon || '🗺️'} ${mapObj.name} • ${mapObj.fxName || 'Arena'}: ${mapObj.fxDesc || ''}`;
  setTxt('hudBiomeLabel', lbl);
  const prog = document.getElementById('hudBiomeProg');
  if (prog) {
    prog.style.width = pct.toFixed(1) + '%';
    prog.style.background = mapObj.particle || '#38bdf8';
  }
}

UI.updateFightHUD = function(force) {
  const G = SE.Game, p1 = G.p1; if (!p1) return;
  if (force) Object.keys(hudCache).forEach(k => delete hudCache[k]);

  setTxt('mmBiome', `${G.mapObj.icon || ''} ${G.mapObj.name.split(' ')[0]}`);
  setTxt('mmCoord', `${Math.round(p1.x / 100)}m / ${Math.round(G.stageW / 100)}m`);
  setTxt('hudP1Name', p1.char.name);
  setTxt('hudP1Tag', p1.transformed ? p1.char.tfName : p1.char.weaponLabel);
  setTxt('hudP1HpTxt', `${Math.ceil(p1.hp)}/${p1.maxHp}`);
  setTxt('hudBloodCnt', String(SE.save.potions.blood));
  setTxt('hudElixirCnt', String(SE.save.potions.shadow));
  setTxt('hudRageCnt', String(SE.save.potions.rage));
  setTxt('hudChronoCnt', String(SE.save.potions.chrono));

  const p1p = Math.max(0, (p1.hp / p1.maxHp) * 100).toFixed(1) + '%';
  document.getElementById('hudP1Hp').style.width = p1p;
  document.getElementById('hudP1Ghost').style.width = p1p;
  document.getElementById('hudP1Shield').style.width = Math.min(100, (p1.shieldHp / p1.maxHp) * 100).toFixed(1) + '%';
  document.getElementById('hudP1En').style.width = Math.min(100, p1.meter).toFixed(1) + '%';
  document.getElementById('hudP1EnWrap').classList.toggle('ready', p1.meter >= 100 || p1.transformed);

  updateBiomeBar(G.mapObj, G.mode === 'SURVIVAL', G.distTraveled || 0, G.nextMapDist || 2200, 10);
  renderSurvBuffStrip(G.survBuffs, G.mode === 'SURVIVAL');

  const rightCol = document.getElementById('hudRightCol');
  const aliveFoes = G.enemies.filter(e => e.state !== SE.STATES.KO);

  if ((G.mode === 'CAMPAIGN' || G.mode === 'PRACTICE') && G.enemies[0]) {
    rightCol.style.visibility = 'visible';
    const p2 = G.mode === 'PRACTICE' && aliveFoes.length
      ? aliveFoes.reduce((a, b) => Math.abs(b.x - p1.x) < Math.abs(a.x - p1.x) ? b : a, aliveFoes[0])
      : G.enemies[0];
    setTxt('hudP2Name', G.mode === 'PRACTICE' ? p2.displayName : G.levelCfg.enemyName);
    setTxt('hudP2Tag', G.mode === 'PRACTICE' ? 'SPARRING' : (p2.transformed ? 'FORM' : G.levelCfg.type));
    setTxt('hudP2HpTxt', `${Math.ceil(p2.hp)}/${p2.maxHp}`);
    const p2p = Math.max(0, (p2.hp / p2.maxHp) * 100).toFixed(1) + '%';
    document.getElementById('hudP2Hp').style.width = p2p;
    document.getElementById('hudP2Ghost').style.width = p2p;
    document.getElementById('hudP2En').style.width = Math.min(100, p2.meter).toFixed(1) + '%';
    setTxt('hudTimer', G.mode === 'PRACTICE' ? '∞' : String(G.timer).padStart(2, '0'));
    setTxt('hudModeSub', G.mode === 'PRACTICE' ? 'PRACTICE' : `LV ${G.levelCfg.lv} • ACT ${G.levelCfg.act}`);
    setTxt('hudScoreSub', G.mode === 'PRACTICE' ? 'Free Training • Field Form Ready' : '');
    if (force) {
      const pips = n => [0, 1].map(i => `<span class="pip ${i < n ? 'won' : ''}"></span>`).join('');
      document.getElementById('hudP1Pips').innerHTML = G.mode === 'PRACTICE' ? '' : pips(p1.roundsWon);
      document.getElementById('hudP2Pips').innerHTML = G.mode === 'PRACTICE' ? '' : pips(p2.roundsWon);
    }
  } else if (G.mode === 'RAID' && G.targetBoss) {
    rightCol.style.visibility = 'visible';
    const b = G.targetBoss;
    setTxt('hudP2Name', b.displayName); setTxt('hudP2Tag', b.transformed ? 'ENRAGED' : 'RAID BOSS');
    setTxt('hudP2HpTxt', `${Math.ceil(b.hp)}/${b.maxHp}`);
    const bp = Math.max(0, (b.hp / b.maxHp) * 100).toFixed(1) + '%';
    document.getElementById('hudP2Hp').style.width = bp;
    document.getElementById('hudP2Ghost').style.width = bp;
    document.getElementById('hudP2En').style.width = Math.min(100, b.meter).toFixed(1) + '%';
    setTxt('hudTimer', String(G.timer)); setTxt('hudModeSub', 'BOSS RAID');
    setTxt('hudScoreSub', `Guards: ${aliveFoes.filter(e => e !== b).length} • KOs: ${G.kills}`);
    const mapBtn = document.getElementById('btnHudMap');
    if (mapBtn) mapBtn.style.display = (G.mode === 'SAVAGE') ? 'inline-flex' : 'none';
    if (force) { document.getElementById('hudP1Pips').innerHTML = ''; document.getElementById('hudP2Pips').innerHTML = ''; }
  } else {
    rightCol.style.visibility = aliveFoes.length ? 'visible' : 'hidden';
    if (aliveFoes.length) {
      const curMapId = G.mapObj && G.mapObj.id;
      let near = null;
      let p2TagTxt = '';
      if (G.mode === 'SAVAGE' && SE.getSavageRadarInfo) {
        const radar = SE.getSavageRadarInfo();
        if (radar.nearestLocal) {
          near = radar.nearestLocal;
          const mObj = G.mapObj || SE.MAPS[0];
          const arrow = near.x >= p1.x ? '→' : '←';
          const distM = Math.max(1, Math.round(radar.bestLocalDist / 16));
          p2TagTxt = `${mObj.icon} ${mObj.name} • ${distM}m ${arrow}`;
        } else if (radar.nearestRemote && radar.nearestRemote.targetBot) {
          near = radar.nearestRemote.targetBot;
          const nr = radar.nearestRemote;
          p2TagTxt = `${nr.map.icon} ${nr.map.name} • ${nr.firstDir} (${nr.steps}m)`;
        }
      }
      if (!near) {
        near = aliveFoes.reduce((a, b) => Math.abs(b.x - p1.x) < Math.abs(a.x - p1.x) ? b : a, aliveFoes[0]);
        p2TagTxt = near.role.toUpperCase();
      }
      setTxt('hudP2Name', near.displayName); setTxt('hudP2Tag', p2TagTxt);
      setTxt('hudP2HpTxt', `${Math.ceil(near.hp)}/${near.maxHp}`);
      const np = Math.max(0, (near.hp / near.maxHp) * 100).toFixed(1) + '%';
      document.getElementById('hudP2Hp').style.width = np;
      document.getElementById('hudP2Ghost').style.width = np;
      document.getElementById('hudP2En').style.width = Math.min(100, near.meter).toFixed(1) + '%';
    }
    setTxt('hudTimer', G.mode === 'SAVAGE' ? `TIER ${G.wave}` : `WAVE ${G.wave}`);
    setTxt('hudModeSub', G.mode === 'SAVAGE' ? 'SAVAGE ROYALE' : (G.waveState === 'INTERMISSION' ? 'NEXT WAVE...' : '2D SURVIVAL'));
    if (G.mode === 'SAVAGE') {
      const curMapId = G.mapObj && G.mapObj.id;
      const hereCnt = aliveFoes.filter(f => !f.mapId || f.mapId === curMapId).length;
      const sw = G.savageWorld;
      const safeMaps = sw ? Math.max(1, SE.MAPS.length - sw.destroyedMaps.size) : SE.MAPS.length;
      const warnTag = (sw && sw.warningMapId) ? ` • ⚠️ ${Math.max(1, Math.ceil(sw.warnLeft))}s` : '';
      setTxt('hudScoreSub', `Left: ${aliveFoes.length} (Here: ${hereCnt}) • Maps: ${safeMaps}/${SE.MAPS.length}${warnTag} • 🏆 ${(G.savagePrizePool || 0).toLocaleString()} G`);
    } else {
      setTxt('hudScoreSub', `Left: ${aliveFoes.length + G.waveQueue} • KOs: ${G.kills}`);
    }
    if (force) { document.getElementById('hudP1Pips').innerHTML = ''; document.getElementById('hudP2Pips').innerHTML = ''; }
  }

  const _mapBtn = document.getElementById('btnHudMap');
  if (_mapBtn) _mapBtn.style.display = (G.mode === 'SAVAGE') ? 'inline-flex' : 'none';
  const updCd = (id, fr) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('on', fr > 0);
    if (fr > 0) setTxt(id, (fr / 60).toFixed(fr < 60 ? 1 : 0));
  };
  updCd('cdS1', p1.cds.s1); updCd('cdS2', p1.cds.s2); updCd('cdS3', p1.cds.s3); updCd('cdDash', p1.cds.dash);
  const tfReady = p1.meter >= 100 && !p1.transformed;
  document.getElementById('skTf').classList.toggle('ready', tfReady);
  setTxt('tfPct', p1.transformed ? Math.ceil(p1.tfTimer) + 's' : (tfReady ? 'READY!' : Math.floor(p1.meter) + '%'));
};

UI.update3DHUD = function(force) {
  const S = SE.Game3D && SE.Game3D.state;
  if (!S || !S.player) return;
  const p = S.player;
  if (force) Object.keys(hudCache).forEach(k => delete hudCache[k]);

  setTxt('mmBiome', `${S.mapObj.icon || '🧊'} 3D`);
  setTxt('mmCoord', `Dist ${Math.round(S.distTraveled)}m`);
  setTxt('hudP1Name', p.char.name);
  setTxt('hudP1Tag', p.transformed ? p.char.tfName : '3D WARRIOR');
  setTxt('hudP1HpTxt', `${Math.ceil(p.hp)}/${p.maxHp}`);
  setTxt('hudBloodCnt', String(SE.save.potions.blood));
  setTxt('hudElixirCnt', String(SE.save.potions.shadow));
  setTxt('hudRageCnt', String(SE.save.potions.rage));
  setTxt('hudChronoCnt', String(SE.save.potions.chrono));

  const p1p = Math.max(0, (p.hp / p.maxHp) * 100).toFixed(1) + '%';
  document.getElementById('hudP1Hp').style.width = p1p;
  document.getElementById('hudP1Ghost').style.width = p1p;
  document.getElementById('hudP1Shield').style.width = Math.min(100, (p.shieldHp / p.maxHp) * 100).toFixed(1) + '%';
  document.getElementById('hudP1En').style.width = Math.min(100, p.meter).toFixed(1) + '%';
  document.getElementById('hudP1EnWrap').classList.toggle('ready', p.meter >= 100 || p.transformed);

  updateBiomeBar(S.mapObj, S.mode === '3D_SURVIVAL', S.distTraveled, S.nextMapDist, 1);
  renderSurvBuffStrip(S.survBuffs, S.mode === '3D_SURVIVAL');

  const rightCol = document.getElementById('hudRightCol');
  const aliveFoes = S.enemies.filter(e => !e.dead);
  rightCol.style.visibility = aliveFoes.length ? 'visible' : 'hidden';
  if (aliveFoes.length) {
    const near = aliveFoes.reduce((a, b) => {
      const da = Math.hypot(a.x - p.x, a.z - p.z);
      const db = Math.hypot(b.x - p.x, b.z - p.z);
      return db < da ? b : a;
    }, aliveFoes[0]);
    setTxt('hudP2Name', near.displayName);
    setTxt('hudP2Tag', near.isBoss ? '3D BOSS' : near.role.toUpperCase());
    setTxt('hudP2HpTxt', `${Math.ceil(near.hp)}/${near.maxHp}`);
    const np = Math.max(0, (near.hp / near.maxHp) * 100).toFixed(1) + '%';
    document.getElementById('hudP2Hp').style.width = np;
    document.getElementById('hudP2Ghost').style.width = np;
    document.getElementById('hudP2En').style.width = Math.min(100, near.meter || 0).toFixed(1) + '%';
  }
  if (S.mode === '3D_DUEL') {
    setTxt('hudTimer', '3D DUEL');
    setTxt('hudModeSub', `ACT ${S.duelActIdx + 1} ARENA`);
    setTxt('hudScoreSub', 'WASD Move • Space Jump • J/Q/E/R/T Fight');
  } else {
    setTxt('hudTimer', `WAVE ${S.wave}`);
    setTxt('hudModeSub', S.waveState === 'INTERMISSION' ? 'NEXT WAVE...' : '3D SURVIVAL');
    setTxt('hudScoreSub', `Left: ${aliveFoes.length + S.waveQueue} • KOs: ${S.kills}`);
  }
  if (force) { document.getElementById('hudP1Pips').innerHTML = ''; document.getElementById('hudP2Pips').innerHTML = ''; }

  const updCd = (id, fr) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('on', fr > 0);
    if (fr > 0) setTxt(id, (fr / 60).toFixed(fr < 60 ? 1 : 0));
  };
  updCd('cdS1', p.cds.s1); updCd('cdS2', p.cds.s2); updCd('cdS3', p.cds.s3); updCd('cdDash', p.cds.dash);
  const tfReady = p.meter >= 100 && !p.transformed;
  document.getElementById('skTf').classList.toggle('ready', tfReady);
  setTxt('tfPct', p.transformed ? Math.ceil(p.tfTimer) + 's' : (tfReady ? 'READY!' : Math.floor(p.meter) + '%'));
};

/* ============================================================================
   4. CLEAN MENU RENDERERS: LOBBY, 3D MODE, 14 BIOMES, VISUAL SKILL TREE, ETC.
   ============================================================================ */
function renderBiomeGrid(activeIdx, clickFn) {
  return SE.MAPS.map((m, idx) => `
    <button class="biome-card ${idx === activeIdx ? 'active' : ''}" onclick="${clickFn}(${idx})">
      <div class="biome-head">
        <span class="biome-ico">${m.icon || '🗺️'}</span>
        <span class="biome-name" style="color:${m.particle}">${m.name}</span>
      </div>
      <div class="biome-fx"><b>${m.fxName || 'Active'}</b> — ${m.fxDesc || ''}</div>
    </button>
  `).join('');
}

UI.refreshMenus = function() {
  const sv = SE.save, c = SE.ROSTER.find(x => x.id === sv.selectedId) || SE.ROSTER[0];
  const st = SE.computePlayerStats(c, sv), nextLv = Math.min(100, sv.maxCleared + 1);

  document.getElementById('lobCleared').textContent = sv.maxCleared >= 100 ? '👑 100/100' : `TRIAL ${sv.maxCleared}/100`;
  document.getElementById('lobSp').textContent = `${sv.sp} SP`;
  document.getElementById('lobGold').textContent = `${sv.gold.toLocaleString()} G`;
  document.getElementById('lobOrbs').textContent = `${sv.orbs.toLocaleString()} Orbs`;
  document.getElementById('dojoGold').textContent = `${sv.gold.toLocaleString()} G`;
  document.getElementById('dojoOrbs').textContent = `${sv.orbs.toLocaleString()} Orbs`;
  document.getElementById('itemGold').textContent = `${sv.gold.toLocaleString()} G`;
  document.getElementById('itemOrbs').textContent = `${sv.orbs.toLocaleString()} Orbs`;
  document.getElementById('treeSpPill').textContent = `${sv.sp} SP`;
  document.getElementById('treeGoldPill').textContent = `${sv.gold.toLocaleString()} G`;
  document.getElementById('lblPlayNext').textContent = sv.maxCleared >= 100 ? 'Replay Lv 100' : `Trial ${nextLv}`;
  document.getElementById('btnMuteTop').textContent = sv.settings.sound ? '🔊' : '🔇';
  document.getElementById('gangBestWave').textContent = `Best: Wave ${sv.bestWave} • Raids: ${sv.raidsCleared}`;
  const b3d = document.getElementById('best3DWave');
  if (b3d) b3d.textContent = `Best 3D Wave: ${sv.bestWave3D || 0}`;

  /* Clean Hero Showcase Card with Sprite */
  const spriteBox = document.getElementById('lobSpriteBox');
  if (spriteBox && SE.Sprites) {
    spriteBox.innerHTML = SE.Sprites.getHeroPortraitSVG(c.id, SE.Game.lobbyPreviewTf);
    spriteBox.style.borderColor = SE.Game.lobbyPreviewTf ? c.tfAccent : c.accent;
  }
  const wpBadge = document.getElementById('lobWeaponBadge');
  if (wpBadge) wpBadge.textContent = c.weaponLabel;
  document.getElementById('lobCharName').textContent = c.name;
  document.getElementById('lobCharSub').textContent = `${c.title} • ${SE.Game.lobbyPreviewTf ? c.tfName : c.passiveName}`;
  document.getElementById('lobStats').innerHTML = `
    <div class="stat-pill"><span>HP</span><b>${st.hp.toLocaleString()}</b></div>
    <div class="stat-pill"><span>ATK</span><b>${st.atk}</b></div>
    <div class="stat-pill"><span>DEF</span><b>${st.def}</b></div>
    <div class="stat-pill"><span>CRIT</span><b>${Math.round(st.critChance * 100)}%</b></div>
  `;
  document.getElementById('lobEquipStrip').innerHTML = SE.SLOTS.map(sl => {
    const it = SE.ITEMS.find(x => x.id === sv.equipped[sl.key]);
    return `<div class="eq-mini ${it ? 'filled' : ''}" title="${sl.label}: ${it ? it.name : 'Empty'}" onclick="SE.UI.openDrawer('drawerItems')">${it ? it.icon : sl.icon}</div>`;
  }).join('');
  document.getElementById('btnPreviewTf').textContent = SE.Game.lobbyPreviewTf ? 'Base Form' : 'Awakened Form';

  /* 1. Trials Drawer */
  document.getElementById('actTabs').innerHTML = SE.ACTS.map(a => `<button class="act-tab ${a.act === selectedActTab ? 'active' : ''}" onclick="SE.UI.selectAct(${a.act})">Act ${a.act}</button>`).join('');
  const ao = SE.ACTS[selectedActTab - 1], amap = SE.MAPS[ao.mapIdx];
  document.getElementById('actBanner').innerHTML = `<div><b>${amap.icon || ''} Act ${ao.act}: ${amap.name}</b><br><small style="color:var(--muted)">Boss: ${ao.boss} (Lv ${ao.act * 10}) • Effect: ${amap.fxName}</small></div><span class="pill lv">Lv ${(ao.act - 1) * 10 + 1}–${ao.act * 10}</span>`;
  let lvHtml = '';
  for (let lv = (ao.act - 1) * 10 + 1; lv <= ao.act * 10; lv++) {
    const cfg = SE.getLevelConfig(lv), unl = lv <= sv.maxCleared + 1, clr = lv <= sv.maxCleared;
    lvHtml += `<div class="lv-card ${cfg.isBoss ? 'boss' : (cfg.isElite ? 'elite' : '')} ${unl ? '' : 'locked'} ${clr ? 'cleared' : ''}">
      <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:var(--muted)"><b>LV ${lv}</b><span style="color:${cfg.isBoss ? '#fda4af' : (cfg.isElite ? '#fcd34d' : '#94a3b8')};font-weight:800">${cfg.type}</span></div>
      <div style="font-weight:800;font-size:0.84rem">${cfg.enemyName}</div>
      <div style="font-size:0.7rem;color:var(--muted);display:flex;justify-content:space-between"><span>HP ${cfg.hp.toLocaleString()}</span><span>ATK ${cfg.atk}</span></div>
      <div style="font-size:0.7rem;display:flex;justify-content:space-between"><span style="color:#fcd34d">+${cfg.gold.toLocaleString()}G</span><span style="color:#e879f9">+${cfg.orbs} Orbs</span></div>
      <button class="${cfg.isBoss ? 'btn-play' : ''}" ${unl ? '' : 'disabled'} onclick="SE.startLevel(${lv})">${unl ? (clr ? 'Replay' : 'Fight') : 'Locked'}</button>
    </div>`;
  }
  document.getElementById('levelGrid').innerHTML = lvHtml;

  /* 2. 2D Survival & Raids (14 Biomes) */
  document.getElementById('gangMapPicker').innerHTML = renderBiomeGrid(sv.gangMapIdx, 'SE.UI.selectGangMap');
  document.getElementById('raidGrid').innerHTML = SE.ACTS.map((a, idx) => {
    const cfg = SE.getLevelConfig((idx + 1) * 10);
    return `<div class="lv-card boss">
      <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:#fda4af"><b>ACT ${a.act} RAID</b><span>+2 SP</span></div>
      <div style="font-weight:800;font-size:0.84rem">${a.boss}</div>
      <div style="font-size:0.69rem;color:var(--muted)">Boss HP ${Math.round(cfg.hp * 1.45).toLocaleString()} + Guards</div>
      <div style="font-size:0.7rem;display:flex;justify-content:space-between"><span style="color:#fcd34d">+${Math.round(cfg.gold * 1.9).toLocaleString()}G</span><span style="color:#e879f9">+${Math.round(cfg.orbs * 1.8)} Orbs</span></div>
      <button class="btn-gang" onclick="SE.startBossRaid(${idx}, SE.save.gangMapIdx)">Raid on Map</button>
    </div>`;
  }).join('');

  /* 3. 3D Battle & 3D Survival Drawer */
  const map3dEl = document.getElementById('map3dPicker');
  if (map3dEl) map3dEl.innerHTML = renderBiomeGrid(sv.map3dIdx || 0, 'SE.UI.select3DMap');
  const duel3dEl = document.getElementById('duel3dGrid');
  if (duel3dEl) {
    duel3dEl.innerHTML = SE.ACTS.map((a, idx) => {
      const cfg = SE.getLevelConfig((idx + 1) * 10);
      return `<div class="lv-card elite">
        <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:#67e8f9"><b>3D ARENA ${a.act}</b><span>1v1</span></div>
        <div style="font-weight:800;font-size:0.84rem">${a.boss}</div>
        <div style="font-size:0.69rem;color:var(--muted)">3D Boss • HP ${Math.round(cfg.hp * 0.75).toLocaleString()}</div>
        <button class="btn-cyan" onclick="SE.start3DBattle(${idx}, SE.save.map3dIdx)">Duel in 3D</button>
      </div>`;
    }).join('');
  }

  /* 4. Hero Roster with SVG Sprites */
  document.getElementById('rosterGrid').innerHTML = SE.ROSTER.map(ch => {
    const unl = ch.unlock === 1 || sv.maxCleared >= ch.unlock, sel = ch.id === sv.selectedId;
    const cst = SE.computePlayerStats(ch, sv);
    const svg = SE.Sprites ? SE.Sprites.getHeroPortraitSVG(ch.id, false) : ch.name[0];
    return `<div class="c-card ${sel ? 'sel' : ''} ${unl ? '' : 'locked'}">
      <div class="c-top">
        <div class="c-sprite" style="border-color:${ch.accent}">${svg}</div>
        <div style="min-width:0">
          <div style="font-weight:800;font-size:0.9rem">${ch.name}</div>
          <div style="font-size:0.68rem;color:var(--muted)">${ch.title} • ${ch.weaponLabel}</div>
          <div style="font-size:0.66rem;color:${unl ? '#67e8f9' : '#fda4af'};margin-top:2px">${ch.unlock === 1 ? 'Starter Hero' : (unl ? 'Unlocked' : `Unlock at Trial ${ch.unlock}`)}</div>
        </div>
      </div>
      <div class="c-stats-row">
        <span>HP <b>${cst.hp.toLocaleString()}</b></span>
        <span>ATK <b>${cst.atk}</b></span>
        <span>DEF <b>${cst.def}</b></span>
      </div>
      <div class="c-sk-pills">
        <span>${ch.s1.short}</span><span>${ch.s2.short}</span><span class="ult">${ch.s3.short}</span>
      </div>
      <div style="display:flex;gap:6px;margin-top:auto">
        <button class="${sel ? 'btn-cyan' : ''}" style="flex:1;padding:7px;font-size:0.74rem" ${unl ? '' : 'disabled'} onclick="SE.UI.selectHero('${ch.id}')">${sel ? '✓ Active' : (unl ? 'Select' : 'Locked')}</button>
        <button class="btn-violet" style="padding:7px 11px;font-size:0.74rem" ${unl ? '' : 'disabled'} onclick="SE.UI.openTreeFor('${ch.id}')">🌳 Tree</button>
      </div>
    </div>`;
  }).join('');

  renderVisualSkillTree();
  renderSkillVaultDrawer();
  renderArmoryDrawer();

  /* 6. Dojo */
  const upgs = [
    { k:'hp', name:'Vitality (Max HP)', desc:`${st.hp.toLocaleString()} HP (+120/rank)` },
    { k:'atk', name:'Strength (ATK)', desc:`${st.atk} ATK (scales all attacks)` },
    { k:'def', name:'Armor (DEF)', desc:`${st.def} DEF (${(st.dr * 100).toFixed(1)}% Reduction)` },
    { k:'lifesteal', name:'🩸 Blood Siphon', desc:`${(st.lifesteal * 100).toFixed(1)}% Lifesteal on hits` },
    { k:'regen', name:'💚 Vital Regen', desc:`${Math.round(st.hp * st.regenPct)} HP/sec` },
    { k:'spd', name:'⚡ Agility', desc:`+${Math.min(45, sv.ranks.spd * 0.9).toFixed(1)}% Speed & Cadence` },
    { k:'crit', name:'🎯 Lethality', desc:`${(st.critChance * 100).toFixed(1)}% Crit @ ${st.critMult.toFixed(2)}x` },
    { k:'awaken', name:'🔥 Awakening', desc:`${st.awakenDur.toFixed(1)}s Form • ${st.awakenMult.toFixed(2)}x ATK` }
  ];
  document.getElementById('dojoGrid').innerHTML = upgs.map(u => {
    const r = sv.ranks[u.k], g = SE.getUpgradeGoldCost(r), o = SE.getUpgradeOrbCost(u.k, r);
    const can = r < 50 && sv.gold >= g && sv.orbs >= o;
    return `<div class="u-card">
      <div style="display:flex;justify-content:space-between;align-items:center"><b>${u.name}</b><span class="pill lv" style="padding:1px 7px;font-size:0.66rem">Rk ${r}/50</span></div>
      <div class="u-track"><div class="u-fill" style="width:${(r / 50) * 100}%"></div></div>
      <div style="font-size:0.73rem;color:var(--muted)">${u.desc}</div>
      <button class="${can ? 'btn-gold' : ''}" style="padding:7px;margin-top:auto" ${can ? '' : 'disabled'} onclick="SE.UI.buyUpgrade('${u.k}')">${r >= 50 ? 'MAX RANK' : `Upgrade (${g.toLocaleString()} G${o > 0 ? ` + ${o} Orbs` : ''})`}</button>
    </div>`;
  }).join('');
};

/* ============================================================================
   INTERACTIVE VISUAL NODE-GRAPH SKILL TREE (CLEAN, SIMPLE, CLICK-TO-INSPECT)
   ============================================================================ */
function renderVisualSkillTree() {
  const sv = SE.save;
  document.getElementById('treeHeroTabs').innerHTML = SE.ROSTER.map(ch => {
    const unl = ch.unlock === 1 || sv.maxCleared >= ch.unlock;
    return `<button class="act-tab ${ch.id === selectedTreeHeroId ? 'active' : ''}" ${unl ? '' : 'disabled'} onclick="SE.UI.selectTreeHero('${ch.id}')">${ch.name}</button>`;
  }).join('');

  const ch = SE.ROSTER.find(x => x.id === selectedTreeHeroId) || SE.ROSTER[0];
  const tr = SE.getHeroTree(sv, ch.id);
  const invested = (tr.passive - 1) + (tr.basic - 1) + (tr.s1 - 1) + (tr.s2 - 1) + (tr.s3 - 1) + (tr.tf - 1);

  const nodeMap = {
    passive: { id:'passive', icon:'🌟', short:'Passive', col:'#fde68a', title:ch.passiveName, desc:ch.passiveDesc, bonus:`+${(tr.passive - 1) * 25}% Passive Effect`, lv:tr.passive },
    basic:   { id:'basic',   icon:'⚔️', short:'Basic',   col:'#fb7185', title:ch.basicName,   desc:ch.basicDesc + ' (Lv 5 unleashes energy waves)', bonus:`+${(tr.basic - 1) * 12}% DMG • +${(tr.basic - 1) * 4}% SPD`, lv:tr.basic },
    s1:      { id:'s1',      icon:(SE.getActiveSkill(ch.id,'s1').icon||'💨'), short:'Skill 1', col:'#38bdf8', title:SE.getActiveSkill(ch.id,'s1').name, desc:SE.getActiveSkill(ch.id,'s1').desc, bonus:`+${(tr.s1 - 1) * 16}% DMG • -${(tr.s1 - 1) * 8}% Cooldown`, lv:tr.s1, swappable:true },
    s2:      { id:'s2',      icon:(SE.getActiveSkill(ch.id,'s2').icon||'🌀'), short:'Skill 2', col:'#34d399', title:SE.getActiveSkill(ch.id,'s2').name, desc:SE.getActiveSkill(ch.id,'s2').desc, bonus:`+${(tr.s2 - 1) * 16}% DMG • -${(tr.s2 - 1) * 8}% Cooldown`, lv:tr.s2, swappable:true },
    s3:      { id:'s3',      icon:(SE.getActiveSkill(ch.id,'s3').icon||'💥'), short:'Ult S3',  col:'#fdba74', title:SE.getActiveSkill(ch.id,'s3').name, desc:SE.getActiveSkill(ch.id,'s3').desc, bonus:`+${(tr.s3 - 1) * 18}% Barrage • -${(tr.s3 - 1) * 7}% Cooldown`, lv:tr.s3, swappable:true },
    tf:      { id:'tf',      icon:'🔥', short:'Awaken',  col:'#e879f9', title:ch.tfName,      desc:ch.tfFieldDesc, bonus:`+${(tr.tf - 1) * 20}% Field DMG • +${((tr.tf - 1) * 1.2).toFixed(1)}s`, lv:tr.tf },
    branch_a:{ id:'branch_a', isBranch:true, branchId:ch.branches[0].id, icon:'🅰️', short:'Path A', col:'#facc15', title:`Path A: ${ch.branches[0].name}`, desc:ch.branches[0].desc },
    branch_b:{ id:'branch_b', isBranch:true, branchId:ch.branches[1].id, icon:'🅱️', short:'Path B', col:'#c084fc', title:`Path B: ${ch.branches[1].name}`, desc:ch.branches[1].desc }
  };

  if (!nodeMap[selectedTreeNode]) selectedTreeNode = 'passive';
  const sel = nodeMap[selectedTreeNode];

  const renderVNode = key => {
    const n = nodeMap[key];
    const isSel = selectedTreeNode === key;
    if (n.isBranch) {
      const active = tr.branch === n.branchId;
      const locked = invested < 3;
      return `<button class="vnode branch ${isSel ? 'sel' : ''} ${active ? 'maxed' : ''} ${locked ? 'locked' : ''}" style="--nc:${n.col}" onclick="SE.UI.selectTreeNode('${key}')">
        <span class="vn-ico">${n.icon}</span>
        <span class="vn-lbl">${n.short}</span>
        <span class="vn-lv">${active ? 'ACTIVE' : (locked ? '3 SP' : 'OPEN')}</span>
      </button>`;
    }
    return `<button class="vnode ${isSel ? 'sel' : ''} ${n.lv >= 5 ? 'maxed' : ''}" style="--nc:${n.col}" onclick="SE.UI.selectTreeNode('${key}')">
      <span class="vn-ico">${n.icon}</span>
      <span class="vn-lbl">${n.short}</span>
      <span class="vn-lv">Lv ${n.lv}/5</span>
    </button>`;
  };

  let inspectorAction = '';
  if (sel.isBranch) {
    const active = tr.branch === sel.branchId;
    const canPick = invested >= 3;
    inspectorAction = `<button class="${active ? 'btn-green' : (canPick ? 'btn-gold' : '')}" style="width:100%;padding:10px" ${canPick ? '' : 'disabled'} onclick="SE.UI.pickTreeBranch('${ch.id}','${sel.branchId}')">
      ${active ? '✓ Active Keystone Path' : (canPick ? `Activate ${sel.short}` : `Invest ${3 - invested} More SP to Unlock`)}
    </button>`;
  } else {
    const canUp = sel.lv < 5 && sv.sp > 0;
    const pips = [1, 2, 3, 4, 5].map(i => `<span class="t-pip ${i <= sel.lv ? 'on' : ''}"></span>`).join('');
    inspectorAction = `
      <div class="t-pips" style="margin:6px 0">${pips}</div>
      <div class="ins-bonus">${sel.bonus}</div>
      <button class="${canUp ? 'btn-violet' : ''}" style="width:100%;padding:10px;margin-top:8px" ${canUp ? '' : 'disabled'} onclick="SE.UI.upgradeTreeNode('${ch.id}','${sel.id}')">
        ${sel.lv >= 5 ? '★ MAX LEVEL' : (sv.sp > 0 ? 'Upgrade Node (1 SP)' : 'Need 1 SP')}
      </button>
      ${sel.swappable ? `<button class="btn-soft-amber" style="width:100%;padding:8px;margin-top:6px" onclick="SE.UI.openSkillVaultFor('${ch.id}','${sel.id}')">⚡ Replace ${sel.short} (75+ Skills)</button>` : ''}`;
  }

  document.getElementById('treeBody').innerHTML = `
    <div class="tree-topbar">
      <div style="display:flex;align-items:center;gap:10px">
        <div class="tree-hero-mini">${SE.Sprites ? SE.Sprites.getHeroPortraitSVG(ch.id, false) : ch.name[0]}</div>
        <div>
          <b style="font-size:0.95rem;color:${ch.accent}">${ch.name}</b>
          <div style="font-size:0.72rem;color:var(--muted)">Invested: <b>${invested}/24 SP</b> • Click any node to inspect & upgrade</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn-gold" style="padding:6px 10px;font-size:0.72rem" ${sv.gold >= 30 ? '' : 'disabled'} onclick="SE.UI.buySpScroll()">+1 SP (30G)</button>
        <button style="padding:6px 10px;font-size:0.72rem" ${invested > 0 || tr.branch ? '' : 'disabled'} onclick="SE.UI.resetHeroTree('${ch.id}')">↺ Free Reset</button>
      </div>
    </div>
    <div class="tree-layout">
      <div class="tree-graph">
        <div class="tree-tier-lbl">TIER 1 — CORE</div>
        <div class="tree-row">${renderVNode('passive')}${renderVNode('basic')}</div>
        <div class="tree-connector"></div>
        <div class="tree-tier-lbl">TIER 2 — COMBAT SKILLS</div>
        <div class="tree-row">${renderVNode('s1')}${renderVNode('s2')}${renderVNode('s3')}</div>
        <div class="tree-connector"></div>
        <div class="tree-tier-lbl">TIER 3 — AWAKENING &amp; KEYSTONES</div>
        <div class="tree-row">${renderVNode('branch_a')}${renderVNode('tf')}${renderVNode('branch_b')}</div>
      </div>
      <div class="tree-inspector">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <span style="font-size:1.5rem">${sel.icon}</span>
          <div>
            <div style="font-size:0.65rem;font-weight:800;letter-spacing:0.08em;color:${sel.col}">${sel.short.toUpperCase()}</div>
            <div style="font-weight:900;font-size:1rem">${sel.title}</div>
          </div>
        </div>
        <p style="font-size:0.78rem;color:#cbd5e1;line-height:1.5;margin:6px 0 10px">${sel.desc}</p>
        ${inspectorAction}
      </div>
    </div>
  `;
}

function renderSkillVaultDrawer() {
  const heroTabs = document.getElementById('skillHeroTabs');
  if (!heroTabs || !SE.EXTRA_SKILLS) return;
  const sv = SE.save;
  heroTabs.innerHTML = SE.ROSTER.map(ch => {
    const unl = ch.unlock === 1 || sv.maxCleared >= ch.unlock;
    return `<button class="act-tab ${ch.id === selectedSkillHeroId ? 'active' : ''}" ${unl ? '' : 'disabled'} onclick="SE.UI.selectSkillHero('${ch.id}')">${ch.name}</button>`;
  }).join('');

  const ch = SE.ROSTER.find(x => x.id === selectedSkillHeroId) || SE.ROSTER[0];
  const slots = [
    { k:'s1', lbl:'SKILL 1 (Q)' },
    { k:'s2', lbl:'SKILL 2 (E)' },
    { k:'s3', lbl:'ULTIMATE (R)' }
  ];
  document.getElementById('skillLoadoutBar').innerHTML = slots.map(sl => {
    const cur = SE.getActiveSkill(ch.id, sl.k, sv);
    const isCustom = !!cur.isCustom;
    return `<div class="sl-slot ${selectedSkillSlot === sl.k ? 'active' : ''} ${isCustom ? 'custom' : ''}" onclick="SE.UI.selectSkillSlot('${sl.k}')">
      <div style="min-width:0">
        <div style="font-size:0.62rem;font-weight:800;color:${isCustom ? '#fde047' : 'var(--muted)'}">${sl.lbl} ${isCustom ? '• CUSTOM' : '• DEFAULT'}</div>
        <div style="font-weight:800;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cur.icon || '⚔️'} ${cur.name}</div>
      </div>
      ${isCustom ? `<button style="padding:4px 8px;font-size:0.66rem;flex-shrink:0" onclick="event.stopPropagation();SE.UI.equipSkill('${ch.id}','${sl.k}',null)">↺ Default</button>` : '<span class="pill lv" style="font-size:0.6rem;padding:2px 6px">Base</span>'}
    </div>`;
  }).join('');

  document.getElementById('skillSlotTabs').innerHTML = slots.map(sl => {
    const cnt = SE.EXTRA_SKILLS.filter(s => s.slot === sl.k).length;
    return `<button class="act-tab ${selectedSkillSlot === sl.k ? 'active' : ''}" onclick="SE.UI.selectSkillSlot('${sl.k}')">${sl.k.toUpperCase()} (${cnt})</button>`;
  }).join('');

  document.getElementById('skillSchoolTabs').innerHTML = SE.SKILL_SCHOOLS.map(sc =>
    `<button class="act-tab ${selectedSkillSchool === sc.id ? 'active' : ''}" onclick="SE.UI.selectSkillSchool('${sc.id}')">${sc.icon} ${sc.label}</button>`
  ).join('');

  const q = skillSearchQuery.trim().toLowerCase();
  const filtered = SE.EXTRA_SKILLS.filter(s => {
    if (s.slot !== selectedSkillSlot) return false;
    if (selectedSkillSchool !== 'all' && s.school !== selectedSkillSchool) return false;
    if (q && !(s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q) || s.fx.toLowerCase().includes(q) || s.school.toLowerCase().includes(q))) return false;
    return true;
  });

  const curEqId = sv.customSkills && sv.customSkills[ch.id] && sv.customSkills[ch.id][selectedSkillSlot];
  document.getElementById('skillVaultCount').textContent = `${filtered.length} / ${SE.EXTRA_SKILLS.length} Skills`;
  document.getElementById('skillVaultGrid').innerHTML = filtered.length ? filtered.map(s => {
    const eq = curEqId === s.id;
    return `<div class="skv-card ${eq ? 'eq' : ''}">
      <div class="skv-top">
        <b style="color:${s.color};font-size:0.86rem">${s.icon} ${s.name}</b>
        <span class="skv-tag">${s.short}</span>
      </div>
      <div class="skv-meta">
        <span class="skv-tag">${s.dmg.toFixed(2)}x DMG</span>
        <span class="skv-tag">${(s.cd / 60).toFixed(1)}s CD</span>
        <span class="skv-tag" style="color:${s.color}">${s.fx.toUpperCase()}</span>
      </div>
      <div style="font-size:0.72rem;color:#cbd5e1;line-height:1.4">${s.desc}</div>
      <button class="${eq ? 'btn-green' : 'btn-cyan'}" style="padding:7px;margin-top:auto;font-size:0.74rem" onclick="SE.UI.equipSkill('${ch.id}','${s.slot}',${eq ? 'null' : `'${s.id}'`})">
        ${eq ? '✓ Equipped (Restore Default)' : `Equip to ${s.slot.toUpperCase()}`}
      </button>
    </div>`;
  }).join('') : '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:24px">No skills match your filter.</div>';
}

function renderArmoryDrawer() {
  const sv = SE.save;
  document.getElementById('itemLoadoutBar').innerHTML = SE.SLOTS.map(sl => {
    const it = SE.ITEMS.find(x => x.id === sv.equipped[sl.key]);
    return `<div class="slot-box ${it ? 'filled' : ''}" onclick="SE.UI.selectItemSlot('${sl.key}')"><div style="font-size:1.1rem">${it ? it.icon : sl.icon}</div><small>${sl.label}</small><b style="color:${it ? it.color : 'var(--muted)'}">${it ? it.name : 'Empty'}</b></div>`;
  }).join('');

  document.getElementById('itemSlotTabs').innerHTML =
    `<button class="act-tab ${selectedItemSlot === 'all' ? 'active' : ''}" onclick="SE.UI.selectItemSlot('all')">All (36)</button>` +
    SE.SLOTS.map(sl => `<button class="act-tab ${selectedItemSlot === sl.key ? 'active' : ''}" onclick="SE.UI.selectItemSlot('${sl.key}')">${sl.icon} ${sl.label}</button>`).join('') +
    `<button class="act-tab ${selectedItemSlot === 'potions' ? 'active' : ''}" onclick="SE.UI.selectItemSlot('potions')">🧪 Potions</button>`;

  const renderCard = it => {
    const owned = sv.ownedItems.includes(it.id), eq = sv.equipped[it.slot] === it.id;
    const canBuy = sv.gold >= it.gold && sv.orbs >= it.orbs;
    return `<div class="u-card ${eq ? 'eq' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center"><b style="color:${it.color}">${it.icon} ${it.name}</b><span class="pill lv" style="padding:1px 6px;font-size:0.6rem">${it.slot.toUpperCase()}</span></div>
      <div style="font-size:0.72rem;color:#cbd5e1;line-height:1.4">${it.desc}</div>
      ${owned
        ? `<button class="${eq ? 'btn-green' : 'btn-cyan'}" style="padding:7px;margin-top:auto" onclick="SE.UI.toggleEquipItem('${it.id}')">${eq ? '✓ Equipped' : 'Equip'}</button>`
        : `<button class="${canBuy ? 'btn-gold' : ''}" style="padding:7px;margin-top:auto" ${canBuy ? '' : 'disabled'} onclick="SE.UI.buyItem('${it.id}')">Buy (${it.gold.toLocaleString()} G${it.orbs ? ` + ${it.orbs} Orbs` : ''})</button>`}
    </div>`;
  };

  if (selectedItemSlot === 'potions') {
    document.getElementById('itemsBody').innerHTML = `<div class="grid-dojo">
      <div class="u-card"><div style="display:flex;justify-content:space-between"><b>🩸 Blood Vial (H)</b><span class="pill lv">Owned: ${sv.potions.blood}</span></div><div style="font-size:0.74rem;color:var(--muted)">Restores <b>35% Max HP</b> + <b>+15% Lifesteal</b> for 8s.</div><button class="${sv.gold >= 90 ? 'btn-green' : ''}" ${sv.gold >= 90 ? '' : 'disabled'} style="padding:7px;margin-top:auto" onclick="SE.UI.buyPotion('blood')">Buy (9 G)</button></div>
      <div class="u-card"><div style="display:flex;justify-content:space-between"><b>🔮 Shadow Elixir (G)</b><span class="pill orb">Owned: ${sv.potions.shadow}</span></div><div style="font-size:0.74rem;color:var(--muted)">Grants <b>+60 Energy</b> + <b>+4% HP/s Regen</b> for 8s.</div><button class="${sv.gold >= 110 ? 'btn-violet' : ''}" ${sv.gold >= 110 ? '' : 'disabled'} style="padding:7px;margin-top:auto" onclick="SE.UI.buyPotion('shadow')">Buy (11 G)</button></div>
      <div class="u-card"><div style="display:flex;justify-content:space-between"><b>⚡ Rage Tonic (B)</b><span class="pill gold">Owned: ${sv.potions.rage}</span></div><div style="font-size:0.74rem;color:var(--muted)">Grants <b>+30% ATK &amp; +20% Speed</b> for 8s.</div><button class="${sv.gold >= 120 ? 'btn-gold' : ''}" ${sv.gold >= 120 ? '' : 'disabled'} style="padding:7px;margin-top:auto" onclick="SE.UI.buyPotion('rage')">Buy (12 G)</button></div>
      <div class="u-card"><div style="display:flex;justify-content:space-between"><b>📜 Chrono Scroll (V)</b><span class="pill lv">Owned: ${sv.potions.chrono}</span></div><div style="font-size:0.74rem;color:var(--muted)">Instantly resets <b>S1, S2 &amp; S3 Cooldowns</b>!</div><button class="${sv.gold >= 150 ? 'btn-cyan' : ''}" ${sv.gold >= 150 ? '' : 'disabled'} style="padding:7px;margin-top:auto" onclick="SE.UI.buyPotion('chrono')">Buy (15 G)</button></div>
    </div>`;
  } else {
    const list = selectedItemSlot === 'all' ? SE.ITEMS : SE.ITEMS.filter(i => i.slot === selectedItemSlot);
    document.getElementById('itemsBody').innerHTML = `<div class="grid-dojo">${list.map(renderCard).join('')}</div>`;
  }
}

/* ============================================================================
   5. UI ACTIONS & EVENT BINDINGS
   ============================================================================ */
UI.openDrawer = id => { UI.refreshMenus(); const el = document.getElementById(id); if (el) el.classList.add('open'); };
UI.closeDrawers = () => document.querySelectorAll('.drawer').forEach(d => d.classList.remove('open'));
UI.openPause = () => { setBattlePaused(true); document.getElementById('modalPause').classList.add('open'); };
UI.closePause = () => { setBattlePaused(false); document.getElementById('modalPause').classList.remove('open'); document.getElementById('gameCanvas').focus(); };

UI.selectAct = a => { selectedActTab = a; UI.refreshMenus(); };
UI.selectGangMap = idx => { SE.save.gangMapIdx = idx; SE.SaveManager.save(SE.save); UI.refreshMenus(); };
UI.select3DMap = idx => { SE.save.map3dIdx = idx; SE.SaveManager.save(SE.save); UI.refreshMenus(); };
UI.selectItemSlot = s => { selectedItemSlot = s; UI.refreshMenus(); };
UI.selectTreeHero = id => { selectedTreeHeroId = id; selectedTreeNode = 'passive'; UI.refreshMenus(); };
UI.selectTreeNode = key => { selectedTreeNode = key; renderVisualSkillTree(); };
UI.openTreeFor = id => { selectedTreeHeroId = id; selectedTreeNode = 'passive'; UI.closeDrawers(); UI.openDrawer('drawerTree'); };
UI.selectHero = id => { SE.save.selectedId = id; selectedTreeHeroId = id; selectedSkillHeroId = id; SE.SaveManager.save(SE.save); SE.rebuildLobbyHero(); UI.refreshMenus(); UI.toast('Hero equipped!'); };
UI.selectSkillHero = id => { selectedSkillHeroId = id; renderSkillVaultDrawer(); };
UI.selectSkillSlot = sl => { selectedSkillSlot = sl; renderSkillVaultDrawer(); };
UI.selectSkillSchool = sc => { selectedSkillSchool = sc; renderSkillVaultDrawer(); };
UI.openSkillVaultFor = (heroId, slotKey) => { selectedSkillHeroId = heroId || SE.save.selectedId; selectedSkillSlot = slotKey || 's1'; UI.closeDrawers(); UI.openDrawer('drawerSkills'); };
UI.equipSkill = (heroId, slotKey, skillId) => {
  SE.equipCustomSkill(heroId, slotKey, skillId);
  SE.SFX.clang(1.3);
  UI.refreshMenus();
  const sk = SE.getActiveSkill(heroId, slotKey, SE.save);
  UI.toast(skillId ? `Equipped ${sk.name} to ${slotKey.toUpperCase()}!` : `Restored default ${slotKey.toUpperCase()} skill.`);
};

UI.upgradeTreeNode = (heroId, key) => {
  const tr = SE.getHeroTree(SE.save, heroId);
  if (tr[key] >= 5 || SE.save.sp <= 0) return;
  SE.save.sp--; tr[key]++; SE.SaveManager.save(SE.save); SE.SFX.clang(1.35); SE.rebuildLobbyHero(); UI.refreshMenus();
};
UI.pickTreeBranch = (heroId, branchId) => {
  const tr = SE.getHeroTree(SE.save, heroId);
  tr.branch = branchId; SE.SaveManager.save(SE.save); SE.SFX.transform(); SE.rebuildLobbyHero(); UI.refreshMenus();
  UI.toast(`Keystone Path ${branchId.toUpperCase()} activated!`);
};
UI.resetHeroTree = heroId => {
  const tr = SE.getHeroTree(SE.save, heroId);
  SE.save.sp += (tr.passive - 1) + (tr.basic - 1) + (tr.s1 - 1) + (tr.s2 - 1) + (tr.s3 - 1) + (tr.tf - 1);
  SE.save.trees[heroId] = { passive:1, basic:1, s1:1, s2:1, s3:1, tf:1, branch:null };
  SE.SaveManager.save(SE.save); SE.SFX.heal(); SE.rebuildLobbyHero(); UI.refreshMenus();
  UI.toast('Skill tree refunded!');
};
UI.buySpScroll = () => {
  if (SE.save.gold < 30) return;
  SE.save.gold -= 30; SE.save.sp++; SE.SaveManager.save(SE.save); SE.SFX.heal(); UI.refreshMenus();
  UI.toast('+1 Skill Point purchased!');
};

UI.buyUpgrade = k => {
  const r = SE.save.ranks[k]; if (r >= 50) return;
  const g = SE.getUpgradeGoldCost(r), o = SE.getUpgradeOrbCost(k, r);
  if (SE.save.gold < g || SE.save.orbs < o) return;
  SE.save.gold -= g; SE.save.orbs -= o; SE.save.ranks[k]++;
  SE.SaveManager.save(SE.save); SE.SFX.clang(1.3); SE.rebuildLobbyHero(); UI.refreshMenus();
};
UI.buyItem = id => {
  const it = SE.ITEMS.find(x => x.id === id); if (!it || SE.save.ownedItems.includes(id)) return;
  if (SE.save.gold < it.gold || SE.save.orbs < it.orbs) return;
  SE.save.gold -= it.gold; SE.save.orbs -= it.orbs;
  SE.save.ownedItems.push(id); SE.save.equipped[it.slot] = id;
  SE.SaveManager.save(SE.save); SE.SFX.heal(); SE.rebuildLobbyHero(); UI.refreshMenus();
  UI.toast(`Bought & equipped ${it.name}!`);
};
UI.toggleEquipItem = id => {
  const it = SE.ITEMS.find(x => x.id === id); if (!it || !SE.save.ownedItems.includes(id)) return;
  SE.save.equipped[it.slot] = SE.save.equipped[it.slot] === id ? null : id;
  SE.SaveManager.save(SE.save); SE.SFX.clang(1.2); SE.rebuildLobbyHero(); UI.refreshMenus();
};
UI.buyPotion = kind => {
  const cost = { blood:9, shadow:11, rage:12, chrono:15 }[kind] || 10;
  if (SE.save.gold < cost || SE.save.potions[kind] >= 99) return;
  SE.save.gold -= cost; SE.save.potions[kind]++; SE.SaveManager.save(SE.save); SE.SFX.heal(); UI.refreshMenus();
};

function retryCurrentMatch() {
  if (SE.Game3D && SE.Game3D.active) {
    const S = SE.Game3D.state;
    if (S.mode === '3D_DUEL') SE.start3DBattle(S.duelActIdx, SE.save.map3dIdx);
    else SE.start3DSurvival(SE.save.map3dIdx);
    return;
  }
  const G = SE.Game;
  if (G.mode === 'CAMPAIGN') SE.startLevel(G.levelCfg.lv);
  else if (G.mode === 'SURVIVAL') SE.startGangSurvival(SE.save.gangMapIdx);
  else if (G.mode === 'PRACTICE') SE.startPractice(SE.save.gangMapIdx);
  else if (G.mode === 'SAVAGE') {
    const retryTier = G.lastSavageTier || G.wave || SE.save.savageTier || 1;
    document.getElementById('modalResult')?.classList.remove('open');
    document.getElementById('modalPause')?.classList.remove('open');
    if (SE.openSavageBetModal) SE.openSavageBetModal(retryTier);
    else SE.startSavageMode(retryTier, 0);
  }
  else SE.startBossRaid(G.raidActIdx || 0, SE.save.gangMapIdx);
}

/* Bind Close Drawer Buttons & Backdrop Click */
document.querySelectorAll('[data-close-drawer]').forEach(btn => {
  btn.addEventListener('click', UI.closeDrawers);
});
document.querySelectorAll('.drawer').forEach(dr => {
  dr.addEventListener('click', e => { if (e.target === dr) UI.closeDrawers(); });
});

/* Confirmation Modal Bindings */
document.getElementById('btnConfirmCancel').onclick = () => {
  document.getElementById('modalConfirm').classList.remove('open');
  confirmCallback = null;
};
document.getElementById('btnConfirmOk').onclick = () => {
  document.getElementById('modalConfirm').classList.remove('open');
  const cb = confirmCallback; confirmCallback = null;
  if (cb) cb();
};

/* Bind Lobby & Mode Controls */
document.getElementById('btnPlayNext').onclick = () => SE.startLevel(Math.min(100, SE.save.maxCleared + 1));
document.getElementById('btnOpenPractice').onclick = () => SE.startPractice(SE.save.gangMapIdx);
document.getElementById('btnLaunchSurvival').onclick = () => SE.startGangSurvival(SE.save.gangMapIdx);
document.getElementById('btnLaunch3DSurvival').onclick = () => SE.start3DSurvival(SE.save.map3dIdx || 0);
document.getElementById('btnOpenTrials').onclick = () => UI.openDrawer('drawerTrials');
document.getElementById('btnOpenGang').onclick = () => UI.openDrawer('drawerGang');
document.getElementById('btnOpen3D').onclick = () => UI.openDrawer('drawer3D');
document.getElementById('btnOpenHeroes').onclick = () => UI.openDrawer('drawerHeroes');
document.getElementById('btnQuickHero').onclick = () => UI.openDrawer('drawerHeroes');
document.getElementById('btnOpenTree').onclick = () => { selectedTreeHeroId = SE.save.selectedId; UI.openDrawer('drawerTree'); };
document.getElementById('btnOpenSkills').onclick = () => { selectedSkillHeroId = SE.save.selectedId; UI.openDrawer('drawerSkills'); };
document.getElementById('btnQuickSkills').onclick = () => { selectedSkillHeroId = SE.save.selectedId; UI.openDrawer('drawerSkills'); };
const skSearch = document.getElementById('skillSearchInput');
if (skSearch) skSearch.oninput = e => { skillSearchQuery = e.target.value; renderSkillVaultDrawer(); };
document.getElementById('btnQuickTree').onclick = () => { selectedTreeHeroId = SE.save.selectedId; UI.openDrawer('drawerTree'); };
document.getElementById('btnOpenItems').onclick = () => UI.openDrawer('drawerItems');
document.getElementById('btnQuickItems').onclick = () => UI.openDrawer('drawerItems');
document.getElementById('btnOpenDojo').onclick = () => UI.openDrawer('drawerDojo');

document.getElementById('btnFsTop').onclick = SE.toggleFullscreen;
document.getElementById('btnHudFs').onclick = SE.toggleFullscreen;
document.getElementById('btnPauseFs').onclick = SE.toggleFullscreen;
document.getElementById('btnSetFs').onclick = SE.toggleFullscreen;

document.getElementById('btnUseBlood').onclick = () => dispatchPotion('blood');
document.getElementById('btnUseElixir').onclick = () => dispatchPotion('shadow');
document.getElementById('btnUseRage').onclick = () => dispatchPotion('rage');
document.getElementById('btnUseChrono').onclick = () => dispatchPotion('chrono');

document.getElementById('btnCustomTop').onclick = UI.openHudEditor;
document.getElementById('btnHudCustom').onclick = UI.openHudEditor;
document.getElementById('btnPauseCustom').onclick = UI.openHudEditor;
document.getElementById('btnSetCustomHud').onclick = UI.openHudEditor;
document.getElementById('btnDoneHudEdit').onclick = UI.closeHudEditor;

document.getElementById('rngWidScale').oninput = e => { SE.save.ui.widgets[selectedWidgetId].s = +e.target.value; document.getElementById('valWidScale').textContent = e.target.value + '%'; UI.applyCustomUI(); };
document.getElementById('rngWidOp').oninput = e => { SE.save.ui.widgets[selectedWidgetId].o = +e.target.value; document.getElementById('valWidOp').textContent = e.target.value + '%'; UI.applyCustomUI(); };
document.getElementById('rngGlobalScale').oninput = e => { SE.save.ui.globalScale = +e.target.value; document.getElementById('valGlobalScale').textContent = e.target.value + '%'; UI.applyCustomUI(); };
document.getElementById('chkJoyJump').onchange = e => { SE.save.ui.joyUpJump = e.target.checked; UI.applyCustomUI(); };
document.getElementById('btnMirrorAll').onclick = () => {
  SE.WIDGET_IDS.forEach(id => { SE.save.ui.widgets[id].x = Number((100 - SE.save.ui.widgets[id].x).toFixed(2)); });
  syncEditorSliders();
};
document.getElementById('btnResetSelected').onclick = () => {
  const def = SE.makePresetLayout('mlbb')[selectedWidgetId];
  SE.save.ui.widgets[selectedWidgetId] = Object.assign({}, def);
  syncEditorSliders();
};
document.getElementById('btnPresetMLBB').onclick = () => { SE.save.ui.widgets = SE.makePresetLayout('mlbb'); SE.save.ui.globalScale = 100; syncEditorSliders(); };
document.getElementById('btnPresetClaw').onclick = () => { SE.save.ui.widgets = SE.makePresetLayout('claw'); SE.save.ui.globalScale = 100; syncEditorSliders(); };
document.getElementById('btnPresetSlim').onclick = () => { SE.save.ui.widgets = SE.makePresetLayout('slim'); SE.save.ui.globalScale = 100; syncEditorSliders(); };
document.getElementById('btnSlot1').onclick = () => {
  activeCustomSlot = 1;
  if (SE.save.ui.slots[1]) { SE.save.ui.widgets = JSON.parse(JSON.stringify(SE.save.ui.slots[1])); syncEditorSliders(); }
  else { SE.save.ui.slots[1] = JSON.parse(JSON.stringify(SE.save.ui.widgets)); SE.SaveManager.save(SE.save); syncEditorSliders(); }
};
document.getElementById('btnSlot2').onclick = () => {
  activeCustomSlot = 2;
  if (SE.save.ui.slots[2]) { SE.save.ui.widgets = JSON.parse(JSON.stringify(SE.save.ui.slots[2])); syncEditorSliders(); }
  else { SE.save.ui.slots[2] = JSON.parse(JSON.stringify(SE.save.ui.widgets)); SE.SaveManager.save(SE.save); syncEditorSliders(); }
};
document.getElementById('btnSaveSlot').onclick = () => {
  SE.save.ui.slots[activeCustomSlot] = JSON.parse(JSON.stringify(SE.save.ui.widgets));
  SE.SaveManager.save(SE.save); SE.SFX.heal(); syncEditorSliders();
  UI.toast(`Saved layout to Slot ${activeCustomSlot}!`);
};

document.getElementById('btnPreviewTf').onclick = () => {
  SE.Game.lobbyPreviewTf = !SE.Game.lobbyPreviewTf;
  if (SE.Game.lobbyHero) {
    SE.Game.lobbyHero.transformed = SE.Game.lobbyPreviewTf;
    if (SE.Game.lobbyPreviewTf) {
      SE.SFX.transform();
      SE.spawnHitSparks(SE.Game.lobbyHero.x, SE.Game.lobbyHero.y - 75, SE.Game.lobbyHero.char.tfAccent, 24);
    }
  }
  UI.refreshMenus();
};
document.getElementById('btnMuteTop').onclick = () => { SE.save.settings.sound = !SE.save.settings.sound; if (window.AudioEngine) window.AudioEngine.setMute(!SE.save.settings.sound); SE.SaveManager.save(SE.save); UI.refreshMenus(); };
document.getElementById('btnHudPause').onclick = UI.openPause;
document.getElementById('btnHudRetreat').onclick = SE.enterLobby;
document.getElementById('btnResume').onclick = UI.closePause;
document.getElementById('btnPauseLobby').onclick = SE.enterLobby;
document.getElementById('btnPauseRetry').onclick = retryCurrentMatch;

document.getElementById('resToLobby').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); SE.enterLobby(); };
document.getElementById('resToTree').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); SE.enterLobby(); UI.openTreeFor(SE.save.selectedId); };
document.getElementById('resToItems').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); SE.enterLobby(); UI.openDrawer('drawerItems'); };
document.getElementById('resToDojo').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); SE.enterLobby(); UI.openDrawer('drawerDojo'); };
document.getElementById('resRematch').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); retryCurrentMatch(); };
document.getElementById('resNext').onclick = () => { if (SE.claimPendingRewards) SE.claimPendingRewards(true); SE.startLevel(Math.min(100, (SE.Game.levelCfg?.lv || 1) + 1)); };

const setM = document.getElementById('modalSettings');
let activeTrkFilter = 'songs';

function switchSettingsTab(tabKey) {
  document.querySelectorAll('.set-tab').forEach(b => b.classList.toggle('active', b.dataset.settab === tabKey));
  document.getElementById('setPaneMusic')?.classList.toggle('active', tabKey === 'music');
  document.getElementById('setPaneSfx')?.classList.toggle('active', tabKey === 'sfx');
  document.getElementById('setPaneGeneral')?.classList.toggle('active', tabKey === 'general');
}
document.querySelectorAll('.set-tab').forEach(b => {
  b.onclick = () => switchSettingsTab(b.dataset.settab);
});

function populateBgmUI() {
  const nowEl = document.getElementById('bgmNowPlaying');
  const mode = (SE.save.settings.bgmMode === 'single' || SE.save.settings.bgmMode === 'playlist') ? SE.save.settings.bgmMode : 'random';
  document.querySelectorAll('.bgm-pill').forEach(p => p.classList.toggle('active', p.dataset.bgmmode === mode));

  const shRow = document.getElementById('rowPlShuffle');
  const shChk = document.getElementById('optPlShuffle');
  if (shRow) shRow.style.display = mode === 'playlist' ? 'flex' : 'none';
  if (shChk) shChk.checked = !!SE.save.settings.bgmPlaylistShuffle;

  if (nowEl && window.AudioEngine) nowEl.textContent = '♪ ' + AudioEngine.getCurrentTrack();
  const togBtn = document.getElementById('btnToggleBgm');
  if (togBtn && window.AudioEngine && AudioEngine.isBgmUserPaused) {
    togBtn.textContent = AudioEngine.isBgmUserPaused() ? '▶' : '⏸';
  }

  const bVol = document.getElementById('optBgmVol'), sVol = document.getElementById('optSfxVol');
  const lb = document.getElementById('lblBgmVol'), ls = document.getElementById('lblSfxVol');
  const bv = typeof SE.save.settings.bgmVol === 'number' ? SE.save.settings.bgmVol : 35;
  const sv = typeof SE.save.settings.sfxVol === 'number' ? SE.save.settings.sfxVol : 100;
  if (bVol) bVol.value = bv; if (lb) lb.textContent = bv + '%';
  if (sVol) sVol.value = sv; if (ls) ls.textContent = sv + '%';

  const pl = (window.AudioEngine && AudioEngine.getPlaylist) ? AudioEngine.getPlaylist() : [];
  const plSet = new Set(pl);
  const plBtn = document.getElementById('btnFltPlaylist');
  if (plBtn) plBtn.textContent = `★ Playlist (${pl.length})`;
  document.querySelectorAll('.trk-flt').forEach(b => b.classList.toggle('active', b.dataset.trkflt === activeTrkFilter));

  const box = document.getElementById('trackListBox');
  if (box && window.AudioEngine && AudioEngine.getTrackList) {
    const all = AudioEngine.getTrackList();
    const curId = AudioEngine.getCurrentTrackId ? AudioEngine.getCurrentTrackId() : null;
    const filtered = all.filter(t => {
      if (activeTrkFilter === 'songs') return t.kind === 'mp3' || t.kind === 'custom';
      if (activeTrkFilter === 'playlist') return plSet.has(t.id);
      return t.kind === 'synth';
    });
    box.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:0.74rem;color:#94a3b8;text-align:center;padding:14px 8px;';
      empty.textContent = activeTrkFilter === 'playlist'
        ? 'Your Playlist is empty. Tap ★ on any track in Songs or Synths to add it!'
        : 'No tracks found.';
      box.appendChild(empty);
    } else {
      filtered.forEach(t => {
        const row = document.createElement('div');
        const isPlaying = (curId === t.id);
        row.className = 'trk-row' + (isPlaying ? ' playing' : '');

        const ic = document.createElement('span');
        ic.className = 'trk-play';
        ic.textContent = isPlaying ? '🔊' : '▶';

        const nm = document.createElement('span');
        nm.className = 'trk-name';
        nm.textContent = t.label;

        const star = document.createElement('button');
        const inPl = plSet.has(t.id);
        star.className = 'trk-star' + (inPl ? ' in-pl' : '');
        star.textContent = inPl ? '★' : '☆';
        star.title = inPl ? 'Remove from Playlist' : 'Add to Playlist';
        star.onclick = (e) => {
          e.stopPropagation();
          AudioEngine.togglePlaylistTrack(t.id);
          populateBgmUI();
        };

        row.onclick = () => {
          SE.save.settings.bgmTrack = t.id;
          SE.SaveManager.save(SE.save);
          AudioEngine.playTrackById(t.id);
          populateBgmUI();
        };

        row.append(ic, nm, star);
        if (t.kind === 'custom') {
          const del = document.createElement('button');
          del.className = 'trk-del';
          del.textContent = '✕';
          del.title = 'Remove Custom Track';
          del.onclick = async (e) => {
            e.stopPropagation();
            await AudioEngine.removeCustomBgm(t.id);
            populateBgmUI();
          };
          row.appendChild(del);
        }
        box.appendChild(row);
      });
    }
  }
  updateCustomSfxStatus();
}

function updateCustomSfxStatus() {
  const slotEl = document.getElementById('optCustomSfxSlot');
  const stEl = document.getElementById('customSfxStatus');
  if (!slotEl || !stEl || !window.AudioEngine || !AudioEngine.getCustomSfxMap) return;
  const map = AudioEngine.getCustomSfxMap();
  const cur = map[slotEl.value];
  const count = Object.keys(map).length;
  stEl.textContent = cur ? `Patched (${count} total): ${cur}` : `Active SFX: Built-in${count ? ` (${count} other patched)` : ''}`;
  stEl.style.color = cur ? '#4ade80' : '#94a3b8';
}

function updateSaveInspector() {
  const row = document.getElementById('saveStatsRow');
  const pill = document.getElementById('saveSizePill');
  if (!window.SE || !SE.save) return;
  try {
    const raw = JSON.stringify(SE.save);
    if (pill) pill.textContent = (raw.length / 1024).toFixed(1) + ' KB';
  } catch (e) {}
  if (row) {
    const ch = (SE.CHARS || []).find(c => c.id === SE.save.selectedId);
    row.innerHTML =
      `<div class="save-stat"><span>TRIALS</span><b>${SE.save.maxCleared || 0}/100</b></div>` +
      `<div class="save-stat"><span>GOLD</span><b style="color:#fcd34d">${(SE.save.gold || 0).toLocaleString()}</b></div>` +
      `<div class="save-stat"><span>ORBS</span><b style="color:#e879f9">${SE.save.orbs || 0}</b></div>` +
      `<div class="save-stat"><span>SKILL PTS</span><b style="color:#86efac">${SE.save.sp || 0} SP</b></div>` +
      `<div class="save-stat"><span>HERO</span><b>${ch ? ch.name : SE.save.selectedId}</b></div>` +
      `<div class="save-stat"><span>DOJO</span><b>Lv.${(SE.save.dojo && SE.save.dojo.atk) || 0}+</b></div>`;
  }
}

document.getElementById('btnSettingsTop').onclick = () => {
  updateSaveInspector();
  document.getElementById('optSound').checked = SE.save.settings.sound;
  populateBgmUI();
  document.getElementById('optShowControls').checked = SE.save.settings.showControls;
  document.getElementById('optReduceMotion').checked = SE.save.settings.reduceMotion;
  document.getElementById('optHitbox').checked = SE.save.settings.showHitbox;
  setM.classList.add('open');
};
document.getElementById('btnCloseSet').onclick = () => setM.classList.remove('open');

document.querySelectorAll('.bgm-pill').forEach(p => {
  p.onclick = () => {
    SE.save.settings.bgmMode = p.dataset.bgmmode;
    SE.SaveManager.save(SE.save);
    if (window.AudioEngine) AudioEngine.applyBGMConfig();
    populateBgmUI();
  };
});
document.querySelectorAll('.trk-flt').forEach(f => {
  f.onclick = () => { activeTrkFilter = f.dataset.trkflt; populateBgmUI(); };
});
const _plShuf = document.getElementById('optPlShuffle');
if (_plShuf) {
  _plShuf.onchange = () => {
    SE.save.settings.bgmPlaylistShuffle = _plShuf.checked;
    SE.SaveManager.save(SE.save);
  };
}
const _btnPrev = document.getElementById('btnPrevTrack');
const _btnTog = document.getElementById('btnToggleBgm');
const _btnNext = document.getElementById('btnNextTrack');
if (_btnPrev) _btnPrev.onclick = () => { if (window.AudioEngine) { AudioEngine.prevTrack(); populateBgmUI(); } };
if (_btnTog) _btnTog.onclick = () => { if (window.AudioEngine) { AudioEngine.toggleBgmPause(); populateBgmUI(); } };
if (_btnNext) _btnNext.onclick = () => { if (window.AudioEngine) { AudioEngine.nextTrack(); populateBgmUI(); } };

const _bgmVolEl = document.getElementById('optBgmVol');
const _sfxVolEl = document.getElementById('optSfxVol');
const syncVolSliders = () => {
  const bv = _bgmVolEl ? Number(_bgmVolEl.value) : 35;
  const sv = _sfxVolEl ? Number(_sfxVolEl.value) : 100;
  SE.save.settings.bgmVol = bv; SE.save.settings.sfxVol = sv;
  const lb = document.getElementById('lblBgmVol'), ls = document.getElementById('lblSfxVol');
  if (lb) lb.textContent = bv + '%'; if (ls) ls.textContent = sv + '%';
  if (window.AudioEngine) AudioEngine.setVolumes(bv / 100, sv / 100);
  SE.SaveManager.save(SE.save);
};
if (_bgmVolEl) _bgmVolEl.oninput = syncVolSliders;
if (_sfxVolEl) _sfxVolEl.oninput = syncVolSliders;

const _btnAddBgm = document.getElementById('btnAddCustomBgm');
const _inpCustomBgm = document.getElementById('inpCustomBgm');
if (_btnAddBgm && _inpCustomBgm) {
  _btnAddBgm.onclick = () => _inpCustomBgm.click();
  _inpCustomBgm.onchange = async () => {
    if (_inpCustomBgm.files && _inpCustomBgm.files.length && window.AudioEngine) {
      const list = await AudioEngine.addCustomBgmFiles(_inpCustomBgm.files);
      if (list.length) {
        const newest = list[list.length - 1];
        AudioEngine.togglePlaylistTrack(newest.id);
        AudioEngine.playTrackById(newest.id);
      }
      _inpCustomBgm.value = '';
      activeTrkFilter = 'songs';
      populateBgmUI();
    }
  };
}
const _sfxSlotEl = document.getElementById('optCustomSfxSlot');
const _inpCustomSfx = document.getElementById('inpCustomSfx');
const _btnPatchSfx = document.getElementById('btnPatchSfx');
const _btnTestSfx = document.getElementById('btnTestSfx');
const _btnResetSfx = document.getElementById('btnResetSfx');
if (_sfxSlotEl) _sfxSlotEl.onchange = updateCustomSfxStatus;
if (_btnPatchSfx && _inpCustomSfx && _sfxSlotEl) {
  _btnPatchSfx.onclick = () => _inpCustomSfx.click();
  _inpCustomSfx.onchange = async () => {
    const f = _inpCustomSfx.files && _inpCustomSfx.files[0];
    if (f && window.AudioEngine) {
      await AudioEngine.patchCustomSfx(_sfxSlotEl.value, f);
      _inpCustomSfx.value = '';
      updateCustomSfxStatus();
      AudioEngine.play(_sfxSlotEl.value);
    }
  };
}
if (_btnTestSfx && _sfxSlotEl) _btnTestSfx.onclick = () => { if (window.AudioEngine) AudioEngine.play(_sfxSlotEl.value); };
if (_btnResetSfx && _sfxSlotEl) _btnResetSfx.onclick = async () => { if (window.AudioEngine) { await AudioEngine.clearCustomSfx(_sfxSlotEl.value); updateCustomSfxStatus(); } };
['optSound','optShowControls','optReduceMotion','optHitbox'].forEach(id => {
  document.getElementById(id).onchange = () => {
    SE.save.settings.sound = document.getElementById('optSound').checked; if (window.AudioEngine) window.AudioEngine.setMute(!SE.save.settings.sound);
    SE.save.settings.showControls = document.getElementById('optShowControls').checked;
    SE.save.settings.reduceMotion = document.getElementById('optReduceMotion').checked;
    SE.save.settings.showHitbox = document.getElementById('optHitbox').checked;
    SE.SaveManager.save(SE.save);
    if (isInBattle()) ctrlOverlay.classList.toggle('active', SE.save.settings.showControls);
    UI.refreshMenus();
  };
});
document.getElementById('btnExportSave').onclick = () => {
  const b64 = SE.SaveManager.exportB64(SE.save);
  const ta = document.getElementById('saveText');
  ta.value = b64;
  ta.select();
  try { document.execCommand('copy'); UI.toast('Save code copied!'); }
  catch (e) { UI.toast('Save code ready in box!'); }
  updateSaveInspector();
};
document.getElementById('btnViewSaveJson').onclick = () => {
  const ta = document.getElementById('saveText');
  ta.value = JSON.stringify(SE.save, null, 2);
  updateSaveInspector();
  UI.toast('Showing live save JSON');
};
document.getElementById('btnDownloadSave').onclick = () => {
  try {
    const blob = new Blob([JSON.stringify(SE.save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shadow-eclipse-save.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    UI.toast('Downloaded shadow-eclipse-save.json!');
  } catch (e) {
    document.getElementById('saveText').value = JSON.stringify(SE.save, null, 2);
    UI.toast('Download blocked — JSON shown in box', 'warn');
  }
};
const _btnUploadSave = document.getElementById('btnUploadSave');
const _inpUploadSave = document.getElementById('inpUploadSave');
if (_btnUploadSave && _inpUploadSave) {
  _btnUploadSave.onclick = () => _inpUploadSave.click();
  _inpUploadSave.onchange = async () => {
    const f = _inpUploadSave.files && _inpUploadSave.files[0];
    if (!f) return;
    try {
      const txt = (await f.text()).trim();
      SE.save = txt.startsWith('{') ? SE.migrateSave(JSON.parse(txt)) : SE.SaveManager.importB64(txt);
      SE.SaveManager.save(SE.save);
      UI.applyCustomUI(); SE.rebuildLobbyHero(); UI.refreshMenus(); updateSaveInspector();
      UI.toast('Save file loaded: ' + f.name);
    } catch (e) {
      UI.toast('Invalid save file!', 'warn');
    }
    _inpUploadSave.value = '';
  };
}
document.getElementById('btnImportSave').onclick = () => {
  try {
    const raw = document.getElementById('saveText').value.trim();
    SE.save = raw.startsWith('{') ? SE.migrateSave(JSON.parse(raw)) : SE.SaveManager.importB64(raw);
    SE.SaveManager.save(SE.save);
    UI.applyCustomUI(); SE.rebuildLobbyHero(); UI.refreshMenus(); updateSaveInspector();
    UI.toast('Save imported successfully!');
  } catch (e) {
    UI.toast('Import failed: invalid save data', 'warn');
  }
};
document.getElementById('btnResetSave').onclick = () => {
  UI.confirm(
    'Reset All Progress?',
    'This clears your Trials, Skill Trees, 36 Items, Custom HUD, Gold, Orbs, and Dojo ranks.',
    () => {
      SE.save = SE.createDefaultSave();
      SE.SaveManager.save(SE.save);
      selectedActTab = 1; selectedTreeHeroId = 'kuro'; selectedTreeNode = 'passive';
      UI.applyCustomUI(); SE.rebuildLobbyHero(); UI.refreshMenus();
      setM.classList.remove('open');
      UI.toast('Save reset to defaults.');
    }
  );
};

/* Boot Game */
window.addEventListener('load', () => {
  SE.resizeCanvas();
  SE.enterLobby();
  SE.startLoop();
});


/* ============================================================================
   v8.0 UI WIRING: SAVAGE MODE, SCOREBOARD, SERVERLESS MULTIPLAYER & AI-UP
   ============================================================================ */
(function initV8UI() {
  // Apply any Savage-unlocked heroes on boot
  if (SE.save && Array.isArray(SE.save.savageUnlocked)) {
    SE.save.savageUnlocked.forEach(id => {
      const h = SE.ROSTER.find(c => c.id === id);
      if (h) h.unlock = 1;
    });
  }

  function refreshV8Labels() {
    const savLbl = document.getElementById('lblSavageTier');
    if (savLbl && SE.save) savLbl.textContent = 'Savage Battle (Tier ' + (SE.save.savageTier || 1) + ')';
    const aiTxt = document.getElementById('aiUpSummaryTxt');
    const aiBtn = document.getElementById('btnToggleAiUp');
    const homeAiBtn = document.getElementById('btnHomeAiLearn');
    if (SE.BotLearningAI) {
      const on = SE.BotLearningAI.isEnabled();
      const gen = (SE.BotLearningAI.getBrain && SE.BotLearningAI.getBrain().generation) || 1;
      if (aiTxt) aiTxt.textContent = '🧠 ' + SE.BotLearningAI.getSummaryText();
      if (aiBtn) aiBtn.textContent = on ? 'AI-UP: ON' : 'AI-UP: OFF';
      if (homeAiBtn) {
        homeAiBtn.textContent = on ? `🧠 AI: ON (G${gen})` : '🧠 AI: OFF';
        homeAiBtn.classList.toggle('on', on);
        homeAiBtn.classList.toggle('off', !on);
      }
    }
  }

  const origRefresh = SE.UI.refreshMenus;
  SE.UI.refreshMenus = function() {
    if (typeof origRefresh === 'function') origRefresh.apply(this, arguments);
    refreshV8Labels();
  };

  // Savage Mode button
  // v9.6 Savage Mode Entry Betting & Prize Pool Modal
  let _savBetTier = 1;
  let _savBetAmt = 0;

  function updateSavBetUI() {
    const gold = Math.max(0, Math.floor((SE.save && SE.save.gold) || 0));
    const maxBet = Math.min(gold, SE.SAVAGE_MAX_BET || 10000);
    _savBetAmt = Math.max(0, Math.min(maxBet, Math.floor(_savBetAmt || 0)));
    const info = SE.calcSavagePrizePool ? SE.calcSavagePrizePool(_savBetTier, _savBetAmt)
      : { tier: _savBetTier, bet: _savBetAmt, mult: 1.20, baseBonus: 120, pool: 120, fighters: 101, threatLabel: 'NORMAL', powerPct: 0, maxBet: 10000 };
    const tEl = document.getElementById('savBetTitle');
    const gEl = document.getElementById('savBetGold');
    const thEl = document.getElementById('savBetThreat');
    const fEl = document.getElementById('savBetFighters');
    const pEl = document.getElementById('savBetPoolVal');
    const nEl = document.getElementById('savBetPoolNote');
    const inp = document.getElementById('savBetInput');
    const cBtn = document.getElementById('btnConfirmSavBet');
    if (tEl) tEl.textContent = `☠️ Savage Arena — Tier ${info.tier}`;
    if (gEl) gEl.textContent = `${gold.toLocaleString()} G`;
    if (thEl) {
      thEl.textContent = info.powerPct > 0 ? `${info.threatLabel} (+${info.powerPct}%)` : info.threatLabel;
      thEl.style.color = info.betRisk >= 0.82 ? '#fb7185' : (info.betRisk >= 0.36 ? '#fbbf24' : '#34d399');
    }
    if (fEl) fEl.textContent = `${info.fighters} (24 Maps)`;
    if (pEl) pEl.textContent = `${info.pool.toLocaleString()} G`;
    if (nEl) nEl.textContent = _savBetAmt > 0
      ? `Bid ${_savBetAmt.toLocaleString()} G (Eff. ${info.mult}x) + ${info.baseBonus.toLocaleString()} G Bonus • Higher bid = tougher bots! (Max ${(info.maxBet || 10000).toLocaleString()} G)`
      : `Free Entry: ${info.baseBonus.toLocaleString()} G Bonus • Higher bids raise both Pool & Bot Difficulty!`;
    if (inp && document.activeElement !== inp) inp.value = String(_savBetAmt);
    if (inp) inp.max = String(maxBet);
    if (cBtn) cBtn.textContent = _savBetAmt > 0 ? `☠️ BET ${_savBetAmt.toLocaleString()} G (${info.threatLabel})` : '☠️ ENTER FREE & FIGHT';
    const chips = document.querySelectorAll('#savBetChips .sav-chip');
    chips.forEach(ch => {
      const raw = ch.dataset.bet;
      const val = raw === 'ALLIN' ? maxBet : Number(raw || 0);
      ch.disabled = (raw === 'ALLIN' ? maxBet <= 0 : val > maxBet);
      const isAct = (raw === 'ALLIN' ? (_savBetAmt > 0 && _savBetAmt === maxBet) : (_savBetAmt === val && !(raw !== '0' && val === maxBet)));
      ch.classList.toggle('active', isAct);
    });
  }

  SE.openSavageBetModal = function(tier) {
    _savBetTier = Math.max(1, tier || (SE.save && SE.save.savageTier) || 1);
    _savBetAmt = 0;
    updateSavBetUI();
    const m = document.getElementById('modalSavageBet');
    if (m) m.classList.add('open');
  };

  const chipsWrap = document.getElementById('savBetChips');
  if (chipsWrap) {
    chipsWrap.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('.sav-chip') : null;
      if (!btn || btn.disabled) return;
      const gold = Math.max(0, Math.floor((SE.save && SE.save.gold) || 0));
      const maxBet = Math.min(gold, SE.SAVAGE_MAX_BET || 10000);
      _savBetAmt = btn.dataset.bet === 'ALLIN' ? maxBet : Math.min(maxBet, Number(btn.dataset.bet || 0));
      updateSavBetUI();
    });
  }
  const betInp = document.getElementById('savBetInput');
  if (betInp) {
    betInp.addEventListener('input', () => {
      const gold = Math.max(0, Math.floor((SE.save && SE.save.gold) || 0));
      _savBetAmt = Math.max(0, Math.min(gold, Math.floor(Number(betInp.value) || 0)));
      updateSavBetUI();
    });
  }
  const closeSavBet = () => { const m = document.getElementById('modalSavageBet'); if (m) m.classList.remove('open'); };
  const btnCloseSavBet = document.getElementById('btnCloseSavBet');
  const btnCancelSavBet = document.getElementById('btnCancelSavBet');
  const btnConfirmSavBet = document.getElementById('btnConfirmSavBet');
  if (btnCloseSavBet) btnCloseSavBet.onclick = closeSavBet;
  if (btnCancelSavBet) btnCancelSavBet.onclick = closeSavBet;
  if (btnConfirmSavBet) btnConfirmSavBet.onclick = () => {
    closeSavBet();
    SE.startSavageMode(_savBetTier, _savBetAmt);
  };

  const btnSavage = document.getElementById('btnOpenSavage');
  if (btnSavage) btnSavage.onclick = () => SE.openSavageBetModal(SE.save.savageTier || 1);

  // Adaptive AI Learner Toggle (Home Screen + Trials Drawer synced!)
  const toggleAiLearner = () => {
    if (!SE.BotLearningAI) return;
    SE.BotLearningAI.setEnabled(!SE.BotLearningAI.isEnabled());
    refreshV8Labels();
    UI.toast('Adaptive AI Learner ' + (SE.BotLearningAI.isEnabled() ? 'ON (Active)' : 'OFF'));
  };
  const btnToggleAi = document.getElementById('btnToggleAiUp');
  if (btnToggleAi) btnToggleAi.onclick = toggleAiLearner;
  const btnHomeAi = document.getElementById('btnHomeAiLearn');
  if (btnHomeAi) btnHomeAi.onclick = toggleAiLearner;

  // Savage 24-Map World Atlas & Target Radar Modal
  function renderSavageMapModal() {
    if (!SE.getSavageRadarInfo || !SE.Game) return;
    const radar = SE.getSavageRadarInfo();
    const sw = SE.Game.savageWorld;
    const tEl = document.getElementById('savMapTitle');
    const rEl = document.getElementById('savMapTargetRoute');
    const eEl = document.getElementById('savMapExits');
    const gEl = document.getElementById('savMapGrid');
    const curM = SE.MAPS.find(m => m.id === radar.curId) || SE.MAPS[0];
    const safeCnt = sw ? Math.max(1, SE.MAPS.length - sw.destroyedMaps.size) : SE.MAPS.length;
    if (tEl) tEl.textContent = `🗺 ${curM.icon} ${curM.name} • ${safeCnt}/${SE.MAPS.length} Maps Safe • ${radar.totalAlive} Bots Left`;
    if (rEl) {
      if (radar.nearestLocal) {
        const arrow = radar.nearestLocal.x >= (SE.Game.p1 ? SE.Game.p1.x : 2400) ? '→ RIGHT' : '← LEFT';
        rEl.textContent = `🎯 Nearest Target Here: ${radar.nearestLocal.displayName} (${Math.max(1, Math.round(radar.bestLocalDist / 16))}m ${arrow}) • ${radar.localCount} bots in this map`;
      } else if (radar.nearestRemote) {
        const nr = radar.nearestRemote;
        rEl.textContent = `🧭 Nearest Fighters: ${nr.count} bots in ${nr.map.icon} ${nr.map.name} — Head ${nr.firstDir} (${nr.steps} map${nr.steps > 1 ? 's' : ''} away)`;
      } else {
        rEl.textContent = '🏆 No remaining bots — victory imminent!';
      }
    }
    if (eEl && radar.nb) {
      const exits = [
        { dir: '← LEFT', id: radar.nb.left },
        { dir: '→ RIGHT', id: radar.nb.right },
        { dir: '↑ UP', id: radar.nb.up },
        { dir: '↓ RIFT', id: radar.nb.down }
      ].filter(x => x.id);
      eEl.innerHTML = exits.map(x => {
        const m = SE.MAPS.find(mm => mm.id === x.id) || { icon: '', name: x.id };
        const dead = sw && sw.destroyedMaps.has(x.id);
        const cnt = radar.counts[x.id] || 0;
        return `<span class="sav-exit-pill${dead ? ' dead' : ''}">${x.dir}: ${m.icon} ${m.name} ${dead ? '☠️' : '(' + cnt + ' bots)'}</span>`;
      }).join('');
    }
    if (gEl) {
      gEl.innerHTML = SE.MAPS.map(m => {
        const isHere = m.id === radar.curId;
        const isDead = sw && sw.destroyedMaps.has(m.id);
        const isWarn = sw && sw.warningMapId === m.id;
        const isFinal = sw && sw.finalMapId === m.id && safeCnt <= 2;
        const cnt = radar.counts[m.id] || 0;
        const cls = 'sav-map-tile' + (isHere ? ' here' : '') + (isDead ? ' dead' : '') + (isWarn ? ' warn' : '') + (isFinal ? ' final' : '');
        const status = isDead ? '☠️ DESTROYED' : (isWarn ? `⚠️ ${Math.max(1, Math.ceil(sw.warnLeft))}s` : (isHere ? '📍 YOU' : (isFinal ? '🔥 FINAL' : 'SAFE')));
        return `<div class="${cls}"><div class="mt-top"><span>${m.icon} ${m.name}</span><span>${status}</span></div><div class="mt-bot"><span>Act ${m.act || '-'}</span><span class="mt-cnt">${cnt} bot${cnt === 1 ? '' : 's'}</span></div></div>`;
      }).join('');
    }
  }
  const btnHudMap = document.getElementById('btnHudMap');
  const modSavMap = document.getElementById('modalSavageMap');
  const btnCloseSavMap = document.getElementById('btnCloseSavMap');
  if (btnHudMap && modSavMap) {
    btnHudMap.onclick = () => {
      renderSavageMapModal();
      modSavMap.classList.add('open');
    };
  }
  if (btnCloseSavMap && modSavMap) {
    btnCloseSavMap.onclick = () => modSavMap.classList.remove('open');
  }
  const btnResetAi = document.getElementById('btnResetAiUp');
  if (btnResetAi) btnResetAi.onclick = () => {
    if (!SE.BotLearningAI) return;
    SE.BotLearningAI.resetBrain();
    refreshV8Labels();
    UI.toast('Trials AI Brain reset to Gen 1');
  };

  // Scoreboard Modal
  const sbModal = document.getElementById('modalScoreboard');
  const sbWrap = document.getElementById('sbTableWrap');
  let sbMode = 'ALL';
  function openScoreboard() {
    if (!sbModal || !SE.Scoreboard) return;
    const cfg = SE.Scoreboard.getConfig();
    const pInp = document.getElementById('sbPlayerName');
    const uInp = document.getElementById('sbServerUrl');
    if (pInp) pInp.value = cfg.playerName || 'ShadowWarrior';
    if (uInp) uInp.value = cfg.endpoint || '';
    SE.Scoreboard.renderInto(sbWrap, sbMode);
    sbModal.classList.add('open');
  }
  const btnSb = document.getElementById('btnOpenScoreboard');
  if (btnSb) btnSb.onclick = openScoreboard;
  const btnCloseSb = document.getElementById('btnCloseScoreboard');
  if (btnCloseSb) btnCloseSb.onclick = () => sbModal.classList.remove('open');
  document.querySelectorAll('.sb-tab').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.sb-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      sbMode = btn.dataset.mode || 'ALL';
      SE.Scoreboard.renderInto(sbWrap, sbMode);
    };
  });
  const btnSbSave = document.getElementById('btnSbSaveCfg');
  if (btnSbSave) btnSbSave.onclick = () => {
    const playerName = (document.getElementById('sbPlayerName')?.value || 'ShadowWarrior').trim();
    SE.Scoreboard.configureServer({ playerName });
    UI.toast('Player name saved: ' + playerName);
  };
  const btnSbFetch = document.getElementById('btnSbFetchGlobal');
  if (btnSbFetch) btnSbFetch.onclick = async () => {
    const st = document.getElementById('sbServerStatus');
    if (st) st.textContent = 'Fetching live scores...';
    try {
      const res = await SE.Scoreboard.fetchGlobal();
      if (st) st.textContent = res.ok ? ('Loaded ' + res.entries.length + ' live scores!') : ('Server note: ' + res.reason);
    } catch (e) {
      if (st) st.textContent = 'Could not reach server: ' + e.message;
    }
  };
  const btnSbClear = document.getElementById('btnSbClear');
  if (btnSbClear) btnSbClear.onclick = () => {
    SE.Scoreboard.clearLocal();
    SE.Scoreboard.renderInto(sbWrap, sbMode);
    UI.toast('Local scoreboard cleared.');
  };

  // Multiplayer Modal
  const mpModal = document.getElementById('modalMP');
  const mpStatus = document.getElementById('mpStatusBar');
  const mpBox = document.getElementById('mpCodeBox');
  const mpP2Sel = document.getElementById('mpP2Hero');
  if (SE.Multiplayer) {
    SE.Multiplayer.onStatusChange = (msg) => { if (mpStatus) mpStatus.textContent = msg; };
  }
  const btnMP = document.getElementById('btnOpenMP');
  if (btnMP) btnMP.onclick = () => {
    if (mpP2Sel) {
      mpP2Sel.innerHTML = SE.ROSTER.map(c => '<option value="' + c.id + '">' + c.name + ' (' + c.title + ')</option>').join('');
      mpP2Sel.value = SE.ROSTER[1] ? SE.ROSTER[1].id : 'kuro';
    }
    mpModal.classList.add('open');
  };
  const btnCloseMP = document.getElementById('btnCloseMP');
  if (btnCloseMP) btnCloseMP.onclick = () => mpModal.classList.remove('open');

  const btnLocal2P = document.getElementById('btnMpLocal2P');
  if (btnLocal2P) btnLocal2P.onclick = () => {
    mpModal.classList.remove('open');
    SE.Multiplayer.startLocal2P(mpP2Sel ? mpP2Sel.value : 'akane');
  };
  const btnOffer = document.getElementById('btnMpCreateOffer');
  if (btnOffer) btnOffer.onclick = async () => {
    try {
      if (mpStatus) mpStatus.textContent = 'Gathering ICE candidates (Wi-Fi LAN + Internet STUN)...';
      const code = await SE.Multiplayer.createWebRTCOffer();
      if (mpBox) mpBox.value = code;
    } catch (e) { if (mpStatus) mpStatus.textContent = 'Offer error: ' + e.message; }
  };
  const btnJoin = document.getElementById('btnMpJoinOffer');
  if (btnJoin) btnJoin.onclick = async () => {
    try {
      const offer = (mpBox?.value || '').trim();
      if (!offer) { UI.toast('Paste Host Offer code first!', 'warn'); return; }
      if (mpStatus) mpStatus.textContent = 'Generating P2P Answer code...';
      const ans = await SE.Multiplayer.acceptWebRTCOffer(offer);
      if (mpBox) mpBox.value = ans;
    } catch (e) { if (mpStatus) mpStatus.textContent = 'Join error: ' + e.message; }
  };
  const btnFinish = document.getElementById('btnMpFinishHost');
  if (btnFinish) btnFinish.onclick = async () => {
    try {
      const ans = (mpBox?.value || '').trim();
      if (!ans) { UI.toast('Paste Guest Answer code first!', 'warn'); return; }
      await SE.Multiplayer.completeWebRTCAnswer(ans);
      mpModal.classList.remove('open');
    } catch (e) { if (mpStatus) mpStatus.textContent = 'Connect error: ' + e.message; }
  };
  const btnCopy = document.getElementById('btnMpCopyCode');
  if (btnCopy) btnCopy.onclick = () => {
    if (!mpBox || !mpBox.value) return;
    navigator.clipboard?.writeText(mpBox.value).then(() => UI.toast('P2P code copied!')).catch(() => { mpBox.select(); document.execCommand('copy'); UI.toast('P2P code copied!'); });
  };
  const btnTab = document.getElementById('btnMpTabHost');
  if (btnTab) btnTab.onclick = () => {
    SE.Multiplayer.startTabRoom('SHADOW-1', true);
    UI.toast('Multi-Tab Room SHADOW-1 opened! Open game in a 2nd tab and tap Quick Multi-Tab Room.');
  };
  const btnDisc = document.getElementById('btnMpDisconnect');
  if (btnDisc) btnDisc.onclick = () => {
    SE.Multiplayer.disconnect();
    if (mpStatus) mpStatus.textContent = 'Disconnected.';
  };

  window.addEventListener('load', refreshV8Labels);
})();
