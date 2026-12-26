'use strict';
/* Combat sounds: short clips built in code (swing, hit, get hit, block, KO cry). */
(function () {
  const SR = 22050, R = () => Math.random() * 2 - 1;
  let level = 1;
  function wav(sec, fn, amp = 1) {
    const n = Math.floor(SR * sec), data = new Float32Array(n), st = {}; let peak = 0.001;
    for (let i = 0; i < n; i++) { data[i] = fn(i / SR, i / n, st); peak = Math.max(peak, Math.abs(data[i])); }
    for (let i = 0; i < n; i++) data[i] = data[i] / peak * amp * level * Math.min(1, (n - i) / 200);
    return data;
  }
  /* a throat-like buzz through two resonances makes "ha", "ugh" and the KO cry */
  function reson(st, k, x, f, q) {
    const s = st[k] || (st[k] = { l: 0, b: 0 }), g = 2 * Math.sin(Math.PI * f / SR);
    s.l += g * s.b; const h = x - s.l - s.b / q; s.b += g * h; return s.b;
  }
  const grunt = (f0, f1, F1, F2, sec) => wav(sec, (t, p, st) => {
    st.ph = (st.ph || 0) + (f0 + (f1 - f0) * p) * (1 + 0.02 * R()) / SR;
    const src = (st.ph % 1) * 2 - 1 + 0.25 * R();
    return (reson(st, 'a', src, F1, 6) + 0.6 * reson(st, 'b', src, F2, 8)) * Math.min(1, t * 60) * Math.pow(1 - p, 1.3);
  });
  /* phones swallow very short, low sounds: every clip is at least a third of a second and sits above 400 Hz */
  const bite = (t, f, d) => Math.sin(6.283 * f * t) * Math.exp(-t * d);
  const noise = (st, f, q) => reson(st, 'n', R(), f, q);
  const make = {
    sweep: () => wav(0.26, (t, p, st) => noise(st, 700 + 1100 * Math.sin(p * 3.14), 6) * Math.pow(Math.sin(p * 3.14), 2), 0.32),
    blast: () => wav(0.5, (t, p, st) => noise(st, 500 + 1800 * p, 3) * Math.sin(Math.min(1, p * 2) * 1.57) * (1 - p) + bite(t, 420 + 500 * t, 5), 0.8),
    ouch: () => grunt(300, 190, 700, 1200, 0.32),
    hit: () => wav(0.32, (t, p, st) => 1.4 * R() * Math.exp(-t * 130) + noise(st, 1400, 2) * Math.exp(-t * 26) + bite(t, 430 - 500 * t, 20)),
    heavy: () => wav(0.45, (t, p, st) => 1.6 * R() * Math.exp(-t * 90) + noise(st, 800, 2) * Math.exp(-t * 12) + 1.2 * bite(t, 300 - 200 * t, 11)),
    parry: () => wav(0.75, t => [1244, 1865, 2793, 3951].reduce((a, f, i) => a + bite(t, f, 5 + i * 2), 0) + 2 * R() * Math.exp(-t * 110)),
    block: () => wav(0.3, t => bite(t, 620, 26) + bite(t, 930, 32) + 0.7 * R() * Math.exp(-t * 140), 0.8),
    aahM: () => grunt(230, 95, 760, 1150, 0.8),
    aahF: () => grunt(440, 190, 900, 1450, 0.75),
    chop: () => wav(0.3, (t, p, st) => noise(st, 500, 5) * Math.exp(-t * 22)),
    boom: () => wav(0.7, (t, p, st) => noise(st, 420 - 200 * p, 1.2) * Math.exp(-t * 5)),
    dodge: () => wav(0.3, t => bite(t, 500 + 2400 * t, 10), 0.6)
  };
  /* "soft" copies are used for everyone who is not you */
  const clips = {};
  Object.keys(make).forEach(n => { clips[n] = make[n]; clips[n + '_soft'] = () => { level = 0.28; const u = make[n](); level = 1; return u; }; });
  /* clips are plain sample buffers played on the game's own audio context: no <audio> elements,
     so nothing can take the sound focus away from the music */
  const buffers = {}, last = {};
  const enabled = () => { const s = SE.save && SE.save.settings; return !s || (s.sound !== false && s.sfxVol !== 0) && !(window.AudioEngine && AudioEngine.isMuted && AudioEngine.isMuted()); };
  const V = window.SEVoice = {
    played: 0, log: {},
    play(name, gap = 70) {
      if (!clips[name] || !enabled()) return;
      const now = performance.now();
      if (now - (last[name] || 0) < gap) return;
      const bus = window.AudioEngine && AudioEngine.bus();
      if (!bus) return;
      if (bus.ctx.state !== 'running') bus.ctx.resume().catch(() => {});
      last[name] = now;
      if (!buffers[name]) { const d = clips[name](), b = bus.ctx.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); buffers[name] = b; }
      const src = bus.ctx.createBufferSource(), g = bus.ctx.createGain();
      src.buffer = buffers[name]; g.gain.value = 0.34;
      src.connect(g); g.connect(bus.out); src.start(0);
      V.played++; V.log[name] = (V.log[name] || 0) + 1;
    }
  };

  /* your attacks sweep, hits smack, KO cries; other fighters are quiet, and fights you are not in are silent */
  const female = f => /akane|sora|carmilla|nyx|arachna/.test(f.char.id);
  const soft = mine => (mine ? '' : '_soft');
  /* one "aah" for every knockout, however it happened; quieter for fights you are not in */
  const cry = (f, loud) => V.play((female(f) ? 'aahF' : 'aahM') + soft(loud), 300);
  const origKO = handleKO;
  handleKO = function (att, def) {
    const was = def.state === STATES.KO;
    const out = origKO.apply(this, arguments);
    if (!was && def.state === STATES.KO) cry(def, att === Game.p1 || def === Game.p1);
    return out;
  };
  const origDamage = applyDamage;
  applyDamage = function (att, def) {
    const hp = def.hp, ko = def.state === STATES.KO, blocking = def.state === STATES.BLOCK;
    const out = origDamage.apply(this, arguments);
    const d = hp - def.hp, mine = att === Game.p1, onMe = def === Game.p1;
    const practiceKO = d < 0 && mine && !ko && Game.mode === 'PRACTICE' && def.hp === def.maxHp && def.slot === 1;
    if (practiceKO) cry(def, true);
    else if (d > 0 && !ko && def.hp > 0 && (mine || onMe)) {
      if (blocking) V.play('block', 120);
      else if (onMe) V.play('ouch', 240);
      else V.play(d > def.maxHp * 0.07 ? 'heavy' : 'hit', 60);
    }
    return out;
  };
  const origBasic = startBasicAttack;
  startBasicAttack = function (f) {
    const out = origBasic.apply(this, arguments);
    if (f === Game.p1) V.play('sweep', 110);
    else if (Game.p1 && Math.abs(f.x - Game.p1.x) < 260) V.play('sweep_soft', 450);
    return out;
  };
  /* swing and hit come from the clips above; dash, parry, KO, skill and ult keep the game's own effects */
  ['slash', 'hit', 'hurt'].forEach(k => { if (SE.SFX && SE.SFX[k]) SE.SFX[k] = () => {}; });
})();
