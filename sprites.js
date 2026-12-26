'use strict';
window.SE = window.SE || {};

/* ============================================================================
   SHADOW ECLIPSE v5 — PROCEDURAL SPRITE & PORTRAIT ENGINE
   Crisp SVG hero portraits (12 heroes + awakened forms) & layered 2D sprites
   ============================================================================ */
SE.Sprites = (function() {
  const portraitCache = {};
  /* --------------------------------------------------------------------------
     0. 9-FRAME HIGH-PRECISION HERO SPRITES (Skills remain 2D coded VFX)
     -------------------------------------------------------------------------- */
  const PACK = window.SE_USER_PACK || { heroes: {}, skills: {}, maps: {}, potions: {}, drops: {} };
  const HERO_IMGS = {};
  const MAP_IMGS = {};

  function loadImg(src) {
    const img = new Image();
    img.src = src;
    return img;
  }

  Object.keys(PACK.heroes || {}).forEach(hid => {
    const h = PACK.heroes[hid];
    const baseImg = loadImg(h.base);
    HERO_IMGS[hid] = {
      base:  baseImg,
      run:   h.run   ? loadImg(h.run)   : baseImg,
      atk1:  h.atk1  ? loadImg(h.atk1)  : (h.atk ? loadImg(h.atk) : baseImg),
      atk2:  h.atk2  ? loadImg(h.atk2)  : (h.atk ? loadImg(h.atk) : baseImg),
      jump:  h.jump  ? loadImg(h.jump)  : baseImg,
      guard: h.guard ? loadImg(h.guard) : baseImg,
      skill: h.skill ? loadImg(h.skill) : baseImg,
      hit:   h.hit   ? loadImg(h.hit)   : baseImg,
      tf:    h.tf    ? loadImg(h.tf)    : baseImg
    };
  });
  Object.keys(window.SE_HERO_ANCHOR || {}).forEach(hid => {
    const set = HERO_IMGS[hid]; if (!set) return;
    Object.keys(window.SE_HERO_ANCHOR[hid]).forEach(p => { if (set[p] && (p === 'base' || set[p] !== set.base)) set[p]._ax = window.SE_HERO_ANCHOR[hid][p]; });
  });
  Object.keys(PACK.maps || {}).forEach(mid => {
    MAP_IMGS[mid] = loadImg(PACK.maps[mid]);
  });

  const WEAPON_TO_HERO = {
    katana: 'kuro', sai: 'akane', kanabo: 'goro', staff: 'ren',
    kusarigama: 'kage', naginata: 'sora', gauntlets: 'jin', claws: 'vex',
    sabers: 'raijin', fans: 'carmilla', odachi: 'kurogane', scythe: 'umbra'
  };
  const ALL_HERO_IDS = ['kuro','akane','goro','ren','kage','sora','jin','vex','raijin','carmilla','kurogane','umbra'];

  function resolveSpriteHeroId(f) {
    const rawId = (f && f.char && f.char.id) || '';
    if (HERO_IMGS[rawId]) return rawId;
    const w = (f && f.char && f.char.weapon) || '';
    if (WEAPON_TO_HERO[w]) return WEAPON_TO_HERO[w];
    const seed = (rawId || (f && f.name) || 'enemy').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return ALL_HERO_IDS[seed % ALL_HERO_IDS.length];
  }


  // v9.7 Zero-Stall Uniform Sprite Visual Height Normalizer (reuses ONE 32x32 canvas & caps 1 trim/frame)
  /* horizontal position of the feet inside a pose picture (0..1), measured once */
  const _anchors = new Map();
  function feetAnchor(img) {
    if (img._ax != null && img.naturalWidth) return Math.max(0.2, Math.min(0.8, img._ax / img.naturalWidth));
    let a = _anchors.get(img.src);
    if (a != null) return a;
    a = 0.5;
    try {
      const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const top = Math.floor(h * 0.8), d = g.getImageData(0, top, w, h - top).data;
      let lo = w, hi = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 120) { const x = ((i - 3) / 4) % w; if (x < lo) lo = x; if (x > hi) hi = x; }
      if (hi > lo) a = Math.max(0.3, Math.min(0.7, (lo + hi) / 2 / w));
    } catch (e) {}
    _anchors.set(img.src, a);
    return a;
  }
  const _TRIM_FALLBACK = { topFrac: 0.04, botFrac: 0.96, visFrac: 0.92 };
  let _trimCanvas = null, _trimCtx = null, _lastTrimTick = -1;
  function getSpriteTrim(img) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return _TRIM_FALLBACK;
    if (img._seTrim) return img._seTrim;
    const curTick = (window.SE && SE.Game) ? (SE.Game.tick || 0) : -2;
    if (curTick >= 0 && _lastTrimTick === curTick) return _TRIM_FALLBACK;
    _lastTrimTick = curTick;
    try {
      if (!_trimCanvas) {
        _trimCanvas = document.createElement('canvas');
        if (!_trimCanvas || !_trimCanvas.getContext) { img._seTrim = _TRIM_FALLBACK; return _TRIM_FALLBACK; }
        _trimCanvas.width = 32; _trimCanvas.height = 32;
        _trimCtx = _trimCanvas.getContext('2d', { willReadFrequently: true }) || _trimCanvas.getContext('2d');
      }
      if (!_trimCtx || !_trimCtx.getImageData) { img._seTrim = _TRIM_FALLBACK; return _TRIM_FALLBACK; }
      const S = 32;
      _trimCtx.clearRect(0, 0, S, S);
      _trimCtx.drawImage(img, 0, 0, S, S);
      const data = _trimCtx.getImageData(0, 0, S, S).data;
      let minY = S, maxY = -1;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          if (data[(y * S + x) * 4 + 3] > 20) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY <= minY) { img._seTrim = _TRIM_FALLBACK; return _TRIM_FALLBACK; }
      const topFrac = minY / S;
      const botFrac = (maxY + 1) / S;
      const visFrac = Math.max(0.35, botFrac - topFrac);
      img._seTrim = { topFrac, botFrac, visFrac };
      return img._seTrim;
    } catch (e) {
      img._seTrim = _TRIM_FALLBACK;
      return _TRIM_FALLBACK;
    }
  }
  window.SE = window.SE || {};
  window.SE.getSpriteTrim = getSpriteTrim;

  function drawHeroSheetSprite(ctx, f, pose, sc, dir, accent, tick) {
    const hid = resolveSpriteHeroId(f);
    const pair = HERO_IMGS[hid];
    if (!pair) return null;
    const st = f.state || 'IDLE';
    const useTf = !!(f.transformed || st === 'TRANSFORM');
    const ready = (im) => (im && im.complete && im.naturalWidth) ? im : null;
    // Each action is a timed chain of this hero's own poses (wind-up, strike, follow-through).
    const act = f._act && f._act.t < f._act.dur && !(st === 'WALK' && f._act.t > 20) ? f._act : null;
    const step = (list, p) => list[Math.max(0, Math.min(list.length - 1, p * list.length | 0))];
    let name = 'base', prog = -1;
    if (st === 'KO') name = 'hit';
    else if (f._tfAnim && f._tfAnim.t < 54) { prog = f._tfAnim.t / 54; name = step(['guard', 'guard', 'skill', 'skill', 'jump', 'base'], prog); }
    else if (st === 'DASH') name = 'run';
    else if (act) {
      prog = act.t / act.dur;
      name = step(act.slot === 's1' ? ['guard', 'atk1', 'atk2', 'atk2', 'atk1']
        : act.slot === 's2' ? ['guard', 'skill', 'skill', 'atk1', 'atk2', 'atk2']
        : ['guard', 'guard', 'skill', 'jump', 'skill', 'atk1', 'atk2', 'atk2'], prog);
    }
    else if (st === 'HITSTUN') name = 'hit';
    else if (st === 'ATTACK') {
      const m = f.moves && f.moves[f.moveKey];
      const total = m ? Math.max(8, Math.round((m.st + m.ac + m.rc) / f.getCadenceScale())) : 24;
      prog = Math.min(0.999, (f.stateFrame || 0) / total);
      name = step(f.moveKey === 'light2' ? ['atk1', 'atk2', 'atk2', 'atk2', 'base']
        : f.moveKey === 'light3' ? ['guard', 'skill', 'atk1', 'atk2', 'atk2']
        : ['guard', 'atk1', 'atk1', 'atk1', 'base'], prog);
    }
    else if (st === 'BLOCK' || f.parryActiveTimer > 0) name = 'guard';
    else if (st === 'JUMP' || f.grounded === false) name = 'jump';
    else if (st === 'WALK') name = 'run';
    const img = ready(pair[name]) || ready(pair.base);
    if (!img) return null;

    const fastCrowd = Boolean(f._fastCrowd);
    // Awakened aura glow (fast flat ring in crowd lane, gradient in active lane)
    if (useTf) {
      ctx.save();
      if (fastCrowd) {
        ctx.fillStyle = accent; ctx.globalAlpha = 0.18;
        ctx.beginPath(); ctx.arc(f.x, f.y - 66 * sc, 64 * sc, 0, Math.PI * 2); ctx.fill();
      } else {
        const pulse = 1 + Math.sin(tick * 0.16) * 0.05;
        const grd = ctx.createRadialGradient(f.x, f.y - 68 * sc, 10 * sc, f.x, f.y - 68 * sc, 74 * sc * pulse);
        grd.addColorStop(0, accent + '55');
        grd.addColorStop(0.6, accent + '1c');
        grd.addColorStop(1, 'transparent');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(f.x, f.y - 68 * sc, 74 * sc * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // v9.6 LOCKED UNIFORM SPRITE SIZE: every pose normalized to exact visible height (zero up/down bounce!)
    const trim = _TRIM_FALLBACK; // every pose shares one canvas height: never re-measure per pose
    const targetVisH = (useTf ? 142 : 128) * sc;
    const drawH = targetVisH / trim.visFrac;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);
    // continuous motion every screen frame between pose changes
    let tilt = 0, lungeX = 0, bobY = 0, stretch = 1;
    if (st === 'KO') tilt = -1.42;
    else if (prog >= 0) {
      // wind-up (pull back) -> strike (snap forward) -> settle, continuous from 0 back to 0
      const e = v => v * v * (3 - 2 * v), q = prog;
      const k = q < 0.22 ? -0.45 * e(q / 0.22) : q < 0.46 ? -0.45 + 1.45 * (1 - Math.pow(1 - (q - 0.22) / 0.24, 3)) : 1 - e((q - 0.46) / 0.54);
      lungeX = 13 * k * sc; tilt = 0.11 * k; stretch = 1 - 0.035 * Math.sin(Math.PI * 2 * q);
    }
    else if (st === 'DASH') tilt = 0.12;
    else if (st === 'HITSTUN') { tilt = -0.10; lungeX = (-5 + Math.sin(tick * 1.7) * 2.5) * sc; }
    else if (st === 'BLOCK' || f.parryActiveTimer > 0) tilt = -0.03;
    else if (st === 'JUMP' || f.grounded === false) { tilt = (f.vy || 0) < 0 ? -0.05 : 0.05; stretch = (f.vy || 0) < -4 ? 1.05 : 1; }
    else if (st === 'WALK') {
      const ph = (f._runDist || 0) / 30 * Math.PI;
      bobY = -Math.abs(Math.sin(ph)) * 6 * sc; tilt = 0.06 + Math.sin(ph * 2) * 0.03; stretch = 1 + Math.sin(ph * 2) * 0.025;
    }
    else stretch = 1 + Math.sin(tick * 0.07 + (f.uid || 0)) * 0.014;

    // ease between states at screen rate so walk/idle/hit/guard never snap
    const m2 = f._sm || (f._sm = { t: tilt, x: lungeX, y: bobY, s: stretch, k: tick, n: name, pop: 0 });
    const dt = Math.max(0, Math.min(4, tick - m2.k)); m2.k = tick;
    const ease = 1 - Math.pow(prog >= 0 ? 0.35 : 0.68, dt);
    m2.t += (tilt - m2.t) * ease; m2.x += (lungeX - m2.x) * ease; m2.y += (bobY - m2.y) * ease; m2.s += (stretch - m2.s) * ease;
    if (m2.n !== name) { m2.n = name; m2.pop = 1; } else m2.pop *= Math.pow(0.7, dt);
    tilt = m2.t; lungeX = m2.x; bobY = m2.y; stretch = m2.s * (1 - 0.025 * m2.pop);

    ctx.save();
    ctx.translate(f.x + dir * lungeX, f.y + bobY + (st === 'KO' ? 12 * sc : 0));
    ctx.scale(dir, stretch);
    if (tilt) ctx.rotate(tilt);
    // Avoid GPU-stalling ctx.filter in Savage / crowd fights
    if (f.flashFrames > 0 && !fastCrowd && !(window.Game && window.Game.mode === 'SAVAGE') && 'filter' in ctx) ctx.filter = 'brightness(2.0)';
    ctx.drawImage(img, -drawW * feetAnchor(img), st === 'KO' ? -drawH * 0.55 : -drawH * trim.botFrac, drawW, drawH);
    ctx.restore();

    // Subtle status overlays (skip in fast crowd lane)
    if (fastCrowd) return { tip: { x: f.x + dir * 56 * sc, y: f.y - 68 * sc }, hdX: f.x, hdY: f.y - 110 * sc };
    if (f.burnTimer > 0) {
      ctx.save(); ctx.fillStyle = '#f97316'; ctx.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) {
        const fx = f.x + Math.sin(tick * 0.3 + i * 2) * 20 * sc;
        const fy = f.y - 54 * sc - ((tick * 2 + i * 16) % 48) * sc;
        ctx.beginPath(); ctx.arc(fx, fy, 4.5 * sc, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (f.chillTimer > 0) {
      ctx.save(); ctx.fillStyle = '#bae6fd'; ctx.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) {
        const cx = f.x + Math.sin(tick * 0.14 + i * 2.1) * 24 * sc;
        const cy = f.y - 36 * sc - ((tick * 1.1 + i * 28) % 80) * sc;
        ctx.beginPath(); ctx.arc(cx, cy, 3 * sc, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (f.stunTimer > 0) {
      ctx.save(); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(f.x, f.y - 128 * sc, 18 * sc, 5 * sc, tick * 0.2, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    return { tip: { x: f.x + dir * 56 * sc, y: f.y - 68 * sc }, hdX: f.x, hdY: f.y - 110 * sc };
  }


  const HERO_VISUALS = {
    kuro:     { helm:'ronin',    hair:'#0f172a', armor:'#1e293b', trim:'#38bdf8', eye:'#38bdf8', bg1:'#082f49', bg2:'#020617', emblem:'⚔' },
    akane:    { helm:'kunoichi', hair:'#4c0519', armor:'#2a0a18', trim:'#fb7185', eye:'#fb7185', bg1:'#4c0519', bg2:'#09030b', emblem:'🗡' },
    goro:     { helm:'oni',      hair:'#431407', armor:'#29150b', trim:'#f97316', eye:'#fb923c', bg1:'#431407', bg2:'#0c0604', emblem:'🔨' },
    ren:      { helm:'monk',     hair:'#064e3b', armor:'#0c2920', trim:'#34d399', eye:'#6ee7b7', bg1:'#064e3b', bg2:'#030f0b', emblem:'☯' },
    kage:     { helm:'shinobi',  hair:'#1a2e05', armor:'#142108', trim:'#a3e635', eye:'#bef264', bg1:'#1a2e05', bg2:'#070c03', emblem:'⛓' },
    sora:     { helm:'frost',    hair:'#0c4a6e', armor:'#0f2942', trim:'#60a5fa', eye:'#bae6fd', bg1:'#0c4a6e', bg2:'#030b17', emblem:'❄' },
    jin:      { helm:'brawler',  hair:'#451a03', armor:'#2b1705', trim:'#fbbf24', eye:'#fde047', bg1:'#451a03', bg2:'#0d0803', emblem:'👊' },
    vex:      { helm:'beast',    hair:'#3b0764', armor:'#1e0b36', trim:'#c084fc', eye:'#e879f9', bg1:'#3b0764', bg2:'#090314', emblem:'🐾' },
    raijin:   { helm:'storm',    hair:'#083344', armor:'#0c2536', trim:'#22d3ee', eye:'#67e8f9', bg1:'#083344', bg2:'#030b12', emblem:'⚡' },
    carmilla: { helm:'empress',  hair:'#500724', armor:'#2b0918', trim:'#f43f5e', eye:'#fda4af', bg1:'#500724', bg2:'#0d0308', emblem:'🪭' },
    kurogane: { helm:'shogun',   hair:'#450a0a', armor:'#290b0b', trim:'#ef4444', eye:'#fca5a5', bg1:'#450a0a', bg2:'#0c0404', emblem:'🔥' },
    umbra:    { helm:'void',     hair:'#2e1065', armor:'#17082e', trim:'#a855f7', eye:'#f0abfc', bg1:'#2e1065', bg2:'#070212', emblem:'🌙' }
  };

  function getHeroPortraitSVG(heroId, awakened = false) {
    if (window.SE && SE.BeastSprites && SE.ROSTER) {
      const bc = SE.ROSTER.find(x => x.id === heroId && x.isBeastHero);
      if (bc) return SE.BeastSprites.makePortraitSVG(bc, awakened);
    }
    const key = heroId + (awakened ? '_aw' : '');
    if (portraitCache[key]) return portraitCache[key];
    const pEntry = PACK.heroes && PACK.heroes[heroId];
    if (pEntry) {
      const pSrc = awakened ? (pEntry.tf || pEntry.base) : pEntry.base;
      const v0 = HERO_VISUALS[heroId] || HERO_VISUALS.kuro;
      const glowCol = awakened ? '#fde047' : (v0.trim || '#38bdf8');
      const html = `<div style="width:100%;height:100%;border-radius:14px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(circle at 50% 42%, ${glowCol}44 0%, ${v0.bg2 || '#090f1d'}f2 82%);">` +
        `<img src="${pSrc}" alt="${heroId}" style="width:94%;height:94%;object-fit:contain;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.65));pointer-events:none;"/></div>`;
      portraitCache[key] = html;
      return html;
    }
    const ch = (SE.ROSTER || []).find(c => c.id === heroId) || { id: heroId, accent: '#38bdf8', tfAccent: '#00f5ff', name: 'Hero' };
    const v = HERO_VISUALS[heroId] || HERO_VISUALS.kuro;
    const acc = awakened ? (ch.tfAccent || v.trim) : (ch.accent || v.trim);
    const eye = awakened ? '#ffffff' : v.eye;
    const glow = awakened ? `filter="drop-shadow(0 0 6px ${acc})"` : '';

    let headgear = '';
    if (v.helm === 'ronin') {
      headgear = `<path d="M18 46 Q60 18 102 46 L94 52 Q60 32 26 52 Z" fill="#0b1120" stroke="${acc}" stroke-width="2.2"/>
                  <path d="M36 47 L84 47" stroke="${acc}" stroke-width="3" stroke-linecap="round"/>
                  <path d="M84 47 Q98 54 104 66" stroke="${acc}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    } else if (v.helm === 'kunoichi') {
      headgear = `<path d="M32 54 Q34 24 60 22 Q86 24 88 54 Z" fill="${v.armor}" stroke="${acc}" stroke-width="2"/>
                  <path d="M36 62 L84 62 L78 76 L42 76 Z" fill="#180710" stroke="${acc}" stroke-width="1.6"/>
                  <path d="M82 40 Q100 32 108 46" stroke="${acc}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    } else if (v.helm === 'oni') {
      headgear = `<path d="M36 42 L22 14 L46 34 Z" fill="${acc}"/><path d="M84 42 L98 14 L74 34 Z" fill="${acc}"/>
                  <path d="M34 46 Q60 26 86 46 L84 58 L36 58 Z" fill="#1c0d07" stroke="${acc}" stroke-width="2"/>`;
    } else if (v.helm === 'monk') {
      headgear = `<circle cx="60" cy="48" r="28" fill="none" stroke="${acc}" stroke-width="2.5" stroke-dasharray="6 4" opacity="0.85"/>
                  <circle cx="60" cy="46" r="3.2" fill="${acc}"/>`;
    } else if (v.helm === 'shinobi') {
      headgear = `<path d="M30 50 Q35 24 60 22 Q85 24 90 50 L84 74 L36 74 Z" fill="#0d1706" stroke="${acc}" stroke-width="2"/>
                  <rect x="38" y="45" width="44" height="14" rx="4" fill="#060903" stroke="${acc}" stroke-width="1.4"/>`;
    } else if (v.helm === 'frost') {
      headgear = `<path d="M34 44 L44 20 L54 38 L60 14 L66 38 L76 20 L86 44 Z" fill="#0f2942" stroke="${acc}" stroke-width="2"/>`;
    } else if (v.helm === 'brawler') {
      headgear = `<path d="M34 42 L44 24 L54 36 L66 20 L74 36 L86 28 L84 46 Z" fill="#1c1105" stroke="${acc}" stroke-width="1.8"/>
                  <rect x="34" y="43" width="52" height="7" rx="2" fill="${acc}"/>`;
    } else if (v.helm === 'beast') {
      headgear = `<path d="M28 56 Q30 18 60 18 Q90 18 92 56 L84 74 L36 74 Z" fill="#140724" stroke="${acc}" stroke-width="2.2"/>
                  <path d="M38 30 L28 10 L48 24 Z" fill="${acc}"/><path d="M82 30 L92 10 L72 24 Z" fill="${acc}"/>`;
    } else if (v.helm === 'storm') {
      headgear = `<circle cx="60" cy="46" r="32" fill="none" stroke="${acc}" stroke-width="2.2" opacity="0.8"/>
                  <circle cx="32" cy="30" r="4" fill="${acc}"/><circle cx="88" cy="30" r="4" fill="${acc}"/><circle cx="60" cy="14" r="4.5" fill="${acc}"/>`;
    } else if (v.helm === 'empress') {
      headgear = `<path d="M36 44 L44 22 L60 34 L76 22 L84 44 Z" fill="#3a071a" stroke="${acc}" stroke-width="2.2"/>
                  <circle cx="60" cy="24" r="4" fill="${acc}"/>`;
    } else if (v.helm === 'shogun') {
      headgear = `<path d="M26 52 Q60 18 94 52 L90 60 L30 60 Z" fill="#1c0606" stroke="${acc}" stroke-width="2.2"/>
                  <path d="M60 36 L34 12 L48 36 Z" fill="${acc}"/><path d="M60 36 L86 12 L72 36 Z" fill="${acc}"/>`;
    } else {
      headgear = `<path d="M26 60 Q28 16 60 14 Q92 16 94 60 L82 78 L38 78 Z" fill="#0d041a" stroke="${acc}" stroke-width="2.4"/>
                  <path d="M46 26 Q60 16 74 26" fill="none" stroke="${acc}" stroke-width="2.2"/>`;
    }

    const auraRings = awakened
      ? `<circle cx="60" cy="60" r="54" fill="none" stroke="${acc}" stroke-width="2.5" opacity="0.7" stroke-dasharray="10 5"/>
         <path d="M16 94 Q60 70 104 94" fill="none" stroke="${acc}" stroke-width="3" opacity="0.75"/>`
      : '';

    const svg = `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="hero-svg">
      <defs>
        <radialGradient id="bg_${key}" cx="50%" cy="38%" r="68%">
          <stop offset="0%" stop-color="${acc}" stop-opacity="${awakened ? '0.45' : '0.26'}"/>
          <stop offset="60%" stop-color="${v.bg1}"/>
          <stop offset="100%" stop-color="${v.bg2}"/>
        </radialGradient>
      </defs>
      <rect width="120" height="120" rx="18" fill="url(#bg_${key})"/>
      ${auraRings}
      <!-- Cape / Shoulders -->
      <path d="M18 120 L26 84 Q60 70 94 84 L102 120 Z" fill="${v.armor}" stroke="${acc}" stroke-width="2"/>
      <path d="M24 88 L42 78 L46 96 L20 104 Z" fill="#0b101d" stroke="${acc}" stroke-width="1.6"/>
      <path d="M96 88 L78 78 L74 96 L100 104 Z" fill="#0b101d" stroke="${acc}" stroke-width="1.6"/>
      <path d="M48 80 L60 98 L72 80" fill="none" stroke="${acc}" stroke-width="2.4"/>
      <!-- Neck & Head Silhouette -->
      <rect x="52" y="68" width="16" height="14" rx="4" fill="#090d16"/>
      <ellipse cx="60" cy="54" rx="22" ry="23" fill="#090d16" stroke="${acc}" stroke-width="1.8"/>
      <!-- Glowing Eyes -->
      <g ${glow}>
        <polygon points="44,52 55,54 46,57" fill="${eye}"/>
        <polygon points="76,52 65,54 74,57" fill="${eye}"/>
      </g>
      <!-- Headgear / Mask -->
      ${headgear}
      <!-- Corner Accent -->
      <rect x="2" y="2" width="116" height="116" rx="16" fill="none" stroke="${acc}" stroke-opacity="${awakened ? '0.9' : '0.42'}" stroke-width="${awakened ? '2.5' : '1.4'}"/>
    </svg>`;
    portraitCache[key] = svg;
    return svg;
  }

  /* Layered 2D Combat Warrior Sprite Renderer (replaces plain stick lines) */
  function drawFighterSprite(ctx, f, pose, sc, dir, accent, fill, tick, drawWeaponFn) {
    if (window.SE && SE.BeastSprites && SE.BeastSprites.isBeastChar(f && f.char)) {
      return SE.BeastSprites.drawBeastFighter(ctx, f, pose, sc, dir, tick);
    }
    const sheetRes = drawHeroSheetSprite(ctx, f, pose, sc, dir, accent, tick);
    if (sheetRes) return sheetRes;
    const px = f.x, py = f.y - 58 * sc + pose.bob * sc;
    const shX = px + Math.sin(pose.torsoLean * dir) * 40 * sc;
    const shY = py - Math.cos(pose.torsoLean * dir) * 40 * sc;
    const hdX = shX + Math.sin((pose.torsoLean + pose.headTilt) * dir) * 17 * sc;
    const hdY = shY - Math.cos((pose.torsoLean + pose.headTilt) * dir) * 17 * sc;

    const limb = (ox, oy, a1, a2, l1, l2) => {
      const jx = ox + Math.sin(a1 * dir) * l1, jy = oy + Math.cos(a1 * dir) * l1;
      return { jx, jy, ex: jx + Math.sin((a1 + a2) * dir) * l2, ey: jy + Math.cos((a1 + a2) * dir) * l2 };
    };
    const bL = limb(px, py, pose.lLeg, pose.lKnee, 30 * sc, 29 * sc);
    const fL = limb(px, py, pose.rLeg, pose.rKnee, 30 * sc, 29 * sc);
    const bA = limb(shX, shY, pose.lArm, pose.lFore, 26 * sc, 24 * sc);
    const fA = limb(shX, shY, pose.rArm, pose.rFore, 26 * sc, 24 * sc);

    const v = HERO_VISUALS[f.char.id] || HERO_VISUALS.kuro;
    const armorCol = f.flashFrames > 0 ? '#ffffff' : (f.freezeTimer > 0 ? '#38bdf8' : v.armor);
    const bodyCol = f.flashFrames > 0 ? '#ffffff' : (f.freezeTimer > 0 ? '#7dd3fc' : '#0b101d');

    /* Awakened Wings / Halo */
    if (f.transformed) {
      ctx.save(); ctx.strokeStyle = accent; ctx.fillStyle = accent;
      if (f.char.tfStyle === 'wings') {
        ctx.globalAlpha = 0.38;
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(shX, shY);
          ctx.quadraticCurveTo(shX + s * 66 * sc, shY - 60 * sc, shX + s * 92 * sc, shY - 12 * sc);
          ctx.quadraticCurveTo(shX + s * 46 * sc, shY + 14 * sc, shX, shY + 14 * sc); ctx.fill();
        }
      } else if (f.char.tfStyle === 'halo') {
        ctx.globalAlpha = 0.72; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(hdX, hdY - 2 * sc, 26 * sc, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    /* Flowing Cape / Scarf */
    ctx.save();
    const wave1 = Math.sin(tick * 0.16 + f.uid) * 9 * sc;
    const wave2 = Math.cos(tick * 0.14 + f.uid) * 11 * sc;
    ctx.fillStyle = accent; ctx.globalAlpha = f.transformed ? 0.65 : 0.42;
    ctx.beginPath();
    ctx.moveTo(shX - dir * 4 * sc, shY + 2 * sc);
    ctx.quadraticCurveTo(shX - dir * 32 * sc, shY + 10 * sc + wave1, shX - dir * 52 * sc, shY + 34 * sc + wave2);
    ctx.lineTo(shX - dir * 38 * sc, shY + 46 * sc + wave1);
    ctx.quadraticCurveTo(shX - dir * 18 * sc, shY + 24 * sc, px - dir * 6 * sc, py + 4 * sc);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    const seg = (x1, y1, x2, y2, w, col, trimW = 0) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineCap = 'round';
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
      if (trimW > 0) { ctx.strokeStyle = accent; ctx.lineWidth = trimW; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1; }
    };

    /* Aura Pass when Transformed */
    if (f.transformed) {
      ctx.save(); ctx.globalAlpha = 0.34;
      seg(px, py, bL.jx, bL.jy, 21 * sc, accent); seg(bL.jx, bL.jy, bL.ex, bL.ey, 18 * sc, accent);
      seg(px, py, shX, shY, 30 * sc, accent);
      seg(px, py, fL.jx, fL.jy, 22 * sc, accent); seg(fL.jx, fL.jy, fL.ex, fL.ey, 18 * sc, accent);
      ctx.beginPath(); ctx.arc(hdX, hdY, 18 * sc, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
      ctx.restore();
    }

    /* Back Leg & Back Arm */
    seg(px, py, bL.jx, bL.jy, 14 * sc, bodyCol);
    seg(bL.jx, bL.jy, bL.ex, bL.ey, 11 * sc, armorCol, 1.4 * sc);
    seg(shX, shY, bA.jx, bA.jy, 11 * sc, bodyCol);
    seg(bA.jx, bA.jy, bA.ex, bA.ey, 9.5 * sc, armorCol, 1.2 * sc);

    /* Armored Torso Cuirass */
    ctx.save();
    const tAng = Math.atan2(shY - py, shX - px);
    ctx.translate((px + shX) * 0.5, (py + shY) * 0.5);
    ctx.rotate(tAng + Math.PI * 0.5);
    ctx.fillStyle = armorCol; ctx.strokeStyle = accent; ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.moveTo(-12 * sc, -21 * sc); ctx.lineTo(12 * sc, -21 * sc);
    ctx.lineTo(9 * sc, 20 * sc); ctx.lineTo(-9 * sc, 20 * sc); ctx.closePath();
    ctx.fill(); ctx.stroke();
    /* Chest sash / core emblem */
    ctx.fillStyle = accent; ctx.globalAlpha = 0.85;
    ctx.fillRect(-3.5 * sc, -12 * sc, 7 * sc, 16 * sc);
    ctx.restore();

    /* Waist Belt */
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.ellipse(px, py, 10 * sc, 4 * sc, 0, 0, Math.PI * 2); ctx.fill();

    /* Head & Hero-Specific Headgear */
    ctx.fillStyle = bodyCol; ctx.strokeStyle = accent; ctx.lineWidth = 1.6 * sc;
    ctx.beginPath(); ctx.arc(hdX, hdY, 13 * sc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    /* Distinct Headgear */
    ctx.save();
    ctx.fillStyle = armorCol; ctx.strokeStyle = accent; ctx.lineWidth = 1.8 * sc;
    if (v.helm === 'ronin') {
      ctx.beginPath(); ctx.moveTo(hdX - 22 * sc, hdY - 5 * sc); ctx.quadraticCurveTo(hdX, hdY - 22 * sc, hdX + 22 * sc, hdY - 5 * sc); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (v.helm === 'oni' || v.helm === 'beast' || (f.transformed && ['horns', 'titan', 'beast', 'crown'].includes(f.char.tfStyle))) {
      ctx.strokeStyle = accent; ctx.lineWidth = 3 * sc;
      ctx.beginPath(); ctx.moveTo(hdX - 4 * sc, hdY - 10 * sc); ctx.lineTo(hdX - dir * 14 * sc, hdY - 26 * sc);
      ctx.moveTo(hdX + 4 * sc, hdY - 10 * sc); ctx.lineTo(hdX + dir * 11 * sc, hdY - 24 * sc); ctx.stroke();
    } else if (v.helm === 'shogun' || v.helm === 'empress' || v.helm === 'frost') {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(hdX - 10 * sc, hdY - 10 * sc); ctx.lineTo(hdX, hdY - 24 * sc); ctx.lineTo(hdX + 10 * sc, hdY - 10 * sc); ctx.closePath(); ctx.fill();
    } else if (v.helm === 'storm') {
      ctx.strokeStyle = accent; ctx.lineWidth = 2 * sc;
      ctx.beginPath(); ctx.arc(hdX - dir * 6 * sc, hdY - 4 * sc, 18 * sc, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    /* Glowing Eye */
    ctx.fillStyle = f.transformed ? '#ffffff' : accent;
    ctx.beginPath(); ctx.ellipse(hdX + dir * 6.5 * sc, hdY - 2 * sc, (f.transformed ? 4.2 : 3.0) * sc, 2.0 * sc, 0, 0, Math.PI * 2); ctx.fill();

    /* Front Leg & Shoulder Pauldron & Front Arm */
    seg(px, py, fL.jx, fL.jy, 15 * sc, bodyCol);
    seg(fL.jx, fL.jy, fL.ex, fL.ey, 11.5 * sc, armorCol, 1.6 * sc);
    /* Glowing Shoulder Pauldron */
    ctx.fillStyle = armorCol; ctx.strokeStyle = accent; ctx.lineWidth = 1.8 * sc;
    ctx.beginPath(); ctx.arc(shX + dir * 2 * sc, shY - 2 * sc, 9.5 * sc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    seg(shX, shY, fA.jx, fA.jy, 12 * sc, bodyCol);
    seg(fA.jx, fA.jy, fA.ex, fA.ey, 10 * sc, armorCol, 1.5 * sc);

    /* Parry Stun Stars */
    if (f.parryStun > 0 && f.state === SE.STATES.HITSTUN) {
      ctx.fillStyle = '#fde047';
      for (let k = 0; k < 3; k++) {
        const a = tick * 0.2 + k * 2.09;
        ctx.beginPath(); ctx.arc(hdX + Math.cos(a) * 18, hdY - 22 + Math.sin(a) * 5, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    const tip = drawWeaponFn(f, fA.ex, fA.ey, Math.atan2(fA.ey - fA.jy, fA.ex - fA.jx), accent);
    return { tip, hdX, hdY };
  }


  /* --------------------------------------------------------------------------
     2. LOGICAL 2D CODED SKILL & TRANSFORMATION VFX ENGINE (No skill sprites)
     -------------------------------------------------------------------------- */
  const vfxList = [];
  function pushVFX(o) {
    o.life = o.maxLife || 24;
    vfxList.push(o);
    if (vfxList.length > 220) vfxList.shift();
  }
  function clearVFX() { vfxList.length = 0; }

  function guessSchool(sk) {
    const id = ((sk && (sk.id || sk.name)) || '').toLowerCase();
    if (id.includes('flame') || id.includes('lava') || id.includes('inferno') || id.includes('kurogane') || id.includes('meteor') || id.includes('goro') || id.includes('eruption')) return 'flame';
    if (id.includes('frost') || id.includes('ice') || id.includes('sora') || id.includes('zero') || id.includes('glacial') || id.includes('blizzard')) return 'frost';
    if (id.includes('volt') || id.includes('thunder') || id.includes('raijin') || id.includes('storm') || id.includes('bolt') || id.includes('lightning')) return 'storm';
    if (id.includes('blood') || id.includes('crimson') || id.includes('carmilla') || id.includes('akane') || id.includes('lotus') || id.includes('bleed')) return 'blood';
    if (id.includes('venom') || id.includes('kage') || id.includes('poison') || id.includes('plague') || id.includes('miasma') || id.includes('viper')) return 'venom';
    if (id.includes('wind') || id.includes('gale') || id.includes('ren') || id.includes('tempest') || id.includes('cyclone')) return 'wind';
    if (id.includes('earth') || id.includes('quake') || id.includes('tectonic') || id.includes('slam')) return 'earth';
    if (id.includes('solar') || id.includes('light') || id.includes('heaven') || id.includes('jin') || id.includes('asura')) return 'light';
    return 'shadow';
  }

  function schoolColor(sc) {
    return {
      flame:'#f97316', frost:'#38bdf8', storm:'#22d3ee', shadow:'#a855f7',
      light:'#fbbf24', blood:'#f43f5e', venom:'#84cc16', wind:'#34d399', earth:'#d97706'
    }[sc] || '#38bdf8';
  }

  function guessKind(sk, isUlt) {
    const id = ((sk && (sk.id || sk.name)) || '').toLowerCase();
    if (sk && sk.kind) return sk.kind;
    if (id.includes('flash') || id.includes('blink')) return 'blink';
    if (id.includes('dash') || id.includes('charge') || id.includes('rush') || id.includes('vault')) return 'dash';
    if (id.includes('vortex') || id.includes('cyclone') || id.includes('lotus') || id.includes('singularity') || id.includes('rift')) return 'vortex';
    if (id.includes('meteor') || id.includes('bolt') || id.includes('thunder') || id.includes('judgement') || id.includes('eruption')) return 'meteor';
    if (id.includes('slam') || id.includes('quake') || id.includes('tectonic') || id.includes('cleave') || id.includes('spike')) return 'slam';
    if (id.includes('heal') || id.includes('shield') || id.includes('guard')) return 'heal_shield';
    if (id.includes('kunai') || id.includes('wave') || id.includes('fan') || id.includes('echo') || id.includes('fist')) return 'proj';
    if (isUlt || id.includes('ult') || id.includes('barrage') || id.includes('flurry')) return 'barrage';
    return 'slash';
  }

  function spawnSkillVFX(x, y, dir, sk, isUlt, targets) {
    if (!sk) return;
    const school = sk.school || guessSchool(sk);
    const kind = guessKind(sk, isUlt);
    const col = sk.color || schoolColor(school);
    const sc = isUlt ? 1.48 : 1.06;

    // Ground elemental rune sigil under caster
    pushVFX({ type: 'sigil', x, y: y - 4, r: 54 * sc, color: col, school, maxLife: isUlt ? 32 : 22 });

    if (kind === 'blink') {
      pushVFX({ type: 'rift', x: x - dir * 56, y: y - 64, r: 56 * sc, color: col, school, maxLife: 24 });
      pushVFX({ type: 'dash_stream', x: x - dir * 64, y: y - 64, x2: x + dir * 70, y2: y - 64, color: col, maxLife: 16 });
      pushVFX({ type: 'slash_arc', x: x + dir * 24, y: y - 64, dir, r: 92 * sc, color: col, school, maxLife: 20 });
      pushVFX({ type: 'afterimage', x: x - dir * 34, y, sc: 1.0, dir, color: col, maxLife: 20 });
    } else if (kind === 'dash') {
      pushVFX({ type: 'dash_stream', x: x - dir * 52, y: y - 64, x2: x + dir * 105 * sc, y2: y - 64, color: col, maxLife: 20 });
      pushVFX({ type: 'slash_arc', x: x + dir * 48, y: y - 64, dir, r: 82 * sc, color: col, school, maxLife: 18 });
      pushVFX({ type: 'afterimage', x: x - dir * 22, y, sc: 1.0, dir, color: col, maxLife: 18 });
    } else if (kind === 'proj') {
      pushVFX({ type: 'slash_arc', x: x + dir * 42, y: y - 68, dir, r: 74 * sc, color: col, school, maxLife: 18 });
      pushVFX({ type: 'anime_slash', x: x + dir * 98, y: y - 68, ang: 0, len: 128 * sc, color: col, maxLife: 20 });
      if (isUlt) pushVFX({ type: 'anime_slash', x: x + dir * 150, y: y - 82, ang: dir * -0.16, len: 155 * sc, color: '#ffffff', maxLife: 22 });
    } else if (kind === 'vortex') {
      pushVFX({ type: 'vortex', x: x + dir * 38, y: y - 78, r: 118 * sc, color: col, school, maxLife: isUlt ? 46 : 34 });
      if (school === 'shadow' || school === 'void') pushVFX({ type: 'rift', x: x + dir * 38, y: y - 78, r: 66 * sc, color: col, school, maxLife: 36 });
    } else if (kind === 'slam') {
      pushVFX({ type: 'slam_crater', x: x + dir * 18, y, r: 132 * sc, color: col, maxLife: isUlt ? 38 : 28 });
      pushVFX({ type: 'spire', x: x - 86 * sc, y, h: 102 * sc, color: col, school, maxLife: 26 });
      pushVFX({ type: 'spire', x: x + 86 * sc, y, h: 102 * sc, color: col, school, maxLife: 26 });
      pushVFX({ type: 'ring', x: x + dir * 18, y: y - 2, r0: 20, r1: 165 * sc, color: col, maxLife: 24 });
    } else if (kind === 'meteor') {
      const count = isUlt ? 6 : 3;
      const tList = (targets || []).filter(t => Math.abs(t.x - x) < 640);
      for (let i = 0; i < count; i++) {
        const tx = tList.length ? tList[i % tList.length].x : x + dir * (100 + i * 88);
        if (school === 'storm') {
          pushVFX({ type: 'lightning', x: tx, y, h: 360, color: col, maxLife: 22 + i * 4 });
        } else if (school === 'light') {
          pushVFX({ type: 'light_pillar', x: tx, y, w: 62 * sc, h: 360, color: col, maxLife: 28 + i * 4 });
        } else {
          pushVFX({ type: 'meteor_drop', sx: tx - dir * 115, sy: y - 360, x: tx, y, r: 24 * sc, color: col, maxLife: 26 + i * 4 });
        }
      }
    } else if (kind === 'barrage') {
      const hits = isUlt ? 6 : 3;
      for (let i = 0; i < hits; i++) {
        const ax = x + dir * (38 + i * 32);
        const ay = y - 70 + (i % 2 ? -20 : 18);
        pushVFX({ type: 'anime_slash', x: ax, y: ay, ang: (i % 2 ? 0.58 : -0.58) + (i - 1) * 0.14, len: isUlt ? 175 : 132, color: col, maxLife: 18 + i * 3 });
      }
      if (isUlt) pushVFX({ type: 'nova', x: x + dir * 72, y: y - 68, r: 128 * sc, color: col, maxLife: 28 });
    } else if (kind === 'heal_shield') {
      pushVFX({ type: 'dome', x, y: y - 68, r: 88 * sc, color: col, maxLife: 36 });
      pushVFX({ type: 'ring', x, y: y - 4, r0: 18, r1: 120 * sc, color: '#ffffff', maxLife: 28 });
    } else {
      pushVFX({ type: 'slash_arc', x: x + dir * 32, y: y - 68, dir, r: 88 * sc, color: col, school, maxLife: 18 });
      pushVFX({ type: 'ring', x, y: y - 4, r0: 22, r1: 132 * sc, color: col, maxLife: 22 });
      if (school === 'storm') pushVFX({ type: 'lightning', x: x + dir * 40, y, h: 320, color: col, maxLife: 22 });
      if (school === 'frost') pushVFX({ type: 'spire', x: x + dir * 72, y, h: 92 * sc, color: col, school, maxLife: 24 });
      if (school === 'flame') pushVFX({ type: 'spire', x: x + dir * 68, y, h: 96 * sc, color: col, school, maxLife: 22 });
    }
  }

  function stepAndDrawVFX(ctx, tick) {
    for (let i = vfxList.length - 1; i >= 0; i--) {
      const v = vfxList[i];
      v.life--;
      if (v.life <= 0) { vfxList.splice(i, 1); continue; }
      const t = 1 - v.life / v.maxLife;
      const a = Math.max(0, 1 - t);

      ctx.save();
      if (v.type === 'sigil') {
        const r = v.r * (0.48 + t * 0.68);
        ctx.globalAlpha = a * 0.78;
        ctx.strokeStyle = v.color; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.ellipse(v.x, v.y, r, r * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = -tick * 1.8;
        ctx.beginPath(); ctx.ellipse(v.x, v.y, r * 0.72, r * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else if (v.type === 'ring') {
        const r = v.r0 + (v.r1 - v.r0) * t;
        ctx.globalAlpha = a * 0.78;
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.5 * a + 1;
        ctx.beginPath(); ctx.ellipse(v.x, v.y, r, r * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (v.type === 'afterimage') {
        ctx.globalAlpha = a * 0.42;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.ellipse(v.x, v.y - 62 * v.sc, 16 * v.sc, 42 * v.sc, v.dir * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(v.x + v.dir * 4 * v.sc, v.y - 104 * v.sc, 11 * v.sc, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.type === 'rift') {
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#05020e'; ctx.strokeStyle = v.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(v.x, v.y, v.r * 0.36 * (0.6 + a * 0.6), v.r * (0.72 + t * 0.45), 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(v.x, v.y, v.r * 0.18 * (0.6 + a * 0.6), v.r * 0.52, 0.14, 0, Math.PI * 2); ctx.stroke();
      } else if (v.type === 'slash_arc') {
        ctx.translate(v.x, v.y);
        ctx.scale(v.dir, 1);
        ctx.globalAlpha = a * 0.95;
        ctx.strokeStyle = v.color; ctx.lineWidth = 16 * a + 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, v.r * (0.74 + t * 0.32), -1.18, 1.18); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5 * a + 1;
        ctx.beginPath(); ctx.arc(0, 0, v.r * (0.78 + t * 0.32), -1.0, 1.0); ctx.stroke();
      } else if (v.type === 'dash_stream') {
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = v.color; ctx.lineWidth = 24 * a; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(v.x2, v.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7 * a;
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(v.x2, v.y2); ctx.stroke();
      } else if (v.type === 'vortex') {
        ctx.translate(v.x, v.y);
        ctx.globalAlpha = a * 0.88;
        for (let k = 0; k < 5; k++) {
          const rot = tick * 0.30 + k * (Math.PI * 0.4);
          ctx.strokeStyle = k % 2 === 0 ? v.color : '#ffffff';
          ctx.lineWidth = (4.8 - k * 0.65) * a + 1;
          ctx.beginPath();
          ctx.arc(0, 0, v.r * (0.28 + k * 0.16) * (1 - t * 0.2), rot, rot + Math.PI * 1.18);
          ctx.stroke();
        }
        if (v.school === 'shadow' || v.school === 'void') {
          ctx.fillStyle = '#04010a';
          ctx.beginPath(); ctx.arc(0, 0, 30 * a, 0, Math.PI * 2); ctx.fill();
        }
      } else if (v.type === 'slam_crater') {
        const r = v.r * (0.3 + t * 0.88);
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = v.color; ctx.lineWidth = 9 * a + 2;
        ctx.beginPath(); ctx.ellipse(v.x, v.y - 4, r, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = v.color; ctx.globalAlpha = a * 0.28;
        ctx.beginPath(); ctx.ellipse(v.x, v.y - 4, r * 0.88, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      } else if (v.type === 'spire') {
        const curH = v.h * Math.min(1, t * 3.8);
        const w = 20;
        ctx.globalAlpha = a * 0.94;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.moveTo(v.x - w, v.y);
        ctx.lineTo(v.x - w * 0.32, v.y - curH * 0.65);
        ctx.lineTo(v.x, v.y - curH);
        ctx.lineTo(v.x + w * 0.32, v.y - curH * 0.65);
        ctx.lineTo(v.x + w, v.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.stroke();
      } else if (v.type === 'lightning') {
        ctx.globalAlpha = a;
        let cx = v.x, cy = v.y - v.h;
        ctx.strokeStyle = v.color; ctx.lineWidth = 11 * a + 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx, cy);
        const segs = 8;
        const pts = [[cx, cy]];
        for (let s = 1; s <= segs; s++) {
          cx = v.x + (s === segs ? 0 : (Math.sin(s * 3.7 + tick) * 28));
          cy = v.y - v.h + (v.h / segs) * s;
          pts.push([cx, cy]); ctx.lineTo(cx, cy);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.8 * a + 1;
        ctx.beginPath(); pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])); ctx.stroke();
        ctx.fillStyle = v.color; ctx.globalAlpha = a * 0.45;
        ctx.beginPath(); ctx.ellipse(v.x, v.y - 3, 46 * (0.5 + t * 0.7), 13, 0, 0, Math.PI * 2); ctx.fill();
      } else if (v.type === 'light_pillar') {
        const w = v.w * (1 - t * 0.42);
        ctx.globalAlpha = a * 0.68;
        ctx.fillStyle = v.color;
        ctx.fillRect(v.x - w * 0.5, v.y - v.h, w, v.h);
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(v.x - w * 0.2, v.y - v.h, w * 0.4, v.h);
        ctx.strokeStyle = v.color; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.ellipse(v.x, v.y - 4, w * 1.15, 14, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (v.type === 'meteor_drop') {
        const prog = Math.min(1, t * 1.85);
        const mx = v.sx + (v.x - v.sx) * prog;
        const my = v.sy + (v.y - v.sy) * prog;
        ctx.globalAlpha = a;
        ctx.strokeStyle = v.color; ctx.lineWidth = v.r * 1.25 * a; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx - (v.x - v.sx) * 0.25, my - (v.y - v.sy) * 0.25); ctx.lineTo(mx, my); ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(mx, my, v.r * 0.7 * a + 3, 0, Math.PI * 2); ctx.fill();
        if (prog >= 0.90) {
          ctx.strokeStyle = v.color; ctx.lineWidth = 5.5 * a;
          ctx.beginPath(); ctx.ellipse(v.x, v.y - 4, v.r * 3.0 * t, v.r * 0.72 * t, 0, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (v.type === 'anime_slash') {
        ctx.translate(v.x, v.y); ctx.rotate(v.ang);
        ctx.globalAlpha = a;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.moveTo(-v.len * 0.5, 0);
        ctx.quadraticCurveTo(0, -16 * a, v.len * 0.5, 0);
        ctx.quadraticCurveTo(0, 16 * a, -v.len * 0.5, 0);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-v.len * 0.42, 0);
        ctx.quadraticCurveTo(0, -4.8 * a, v.len * 0.42, 0);
        ctx.quadraticCurveTo(0, 4.8 * a, -v.len * 0.42, 0);
        ctx.fill();
      } else if (v.type === 'dome') {
        ctx.globalAlpha = a * 0.34;
        ctx.fillStyle = v.color;
        ctx.beginPath(); ctx.arc(v.x, v.y, v.r * (0.85 + t * 0.25), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = a * 0.92;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(v.x, v.y, v.r * (0.85 + t * 0.25), 0, Math.PI * 2); ctx.stroke();
      } else if (v.type === 'nova') {
        const r = v.r * (0.22 + t * 0.92);
        ctx.globalAlpha = a * 0.88;
        ctx.strokeStyle = v.color; ctx.lineWidth = 11 * a + 2;
        ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5 * a;
        ctx.beginPath(); ctx.arc(v.x, v.y, r * 0.88, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  return { getHeroPortraitSVG, drawFighterSprite, HERO_VISUALS, HERO_PALETTES: HERO_VISUALS, PACK, HERO_IMGS, MAP_IMGS, resolveSpriteHeroId, spawnSkillVFX, stepAndDrawVFX, clearVFX, pushVFX };
})();
