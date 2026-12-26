/* audio.js — Dual-Context Parallel Studio Audio Engine for Shadow Eclipse (v7.1)
   - TRUE PARALLEL / OVERLAP ARCHITECTURE:
       * Channel 1 (bgmCtx): Dedicated playback-buffered Web Audio context ONLY for BGM
         (4 built-in MP3 battle tracks + Custom Device BGM + 14 biome synths + 12 transform tracks).
       * Channel 2 (sfxCtx): Dedicated low-latency interactive Web Audio context ONLY for
         Player/Skill/Combat SFX, Map Hazards, Pad SFX, and Custom SFX Patches.
     Because BGM and SFX run on completely separate AudioContexts with zero shared compressor,
     zero heavy ConvolverNode bottleneck, and zero per-frame playbackRate thrashing, rapid skills
     and multi-hit combat overlap cleanly with BGM and can NEVER choke or stick the music!
   - All original sounds preserved (14 biome synths, 14 boss remixes, 12 transform tracks, 17 pad SFX).
*/
window.AudioEngine = (() => {
  // Channel 1: Dedicated BGM Pipeline (playback latencyHint = rock-solid anti-stutter buffer)
  let bgmCtx = null, bgmMaster = null, bgmBus = null, bgmDelayIn = null, bgmNoiseBuf = null;
  // Channel 2: Dedicated Combat / Player SFX Pipeline (interactive latencyHint = snappy hits/skills)
  let sfxCtx = null, sfxMaster = null, sfxGain = null, sfxComp = null, sfxReverbIn = null, sfxNoiseBuf = null;

  let muted = false, paused = false, intensity = 0;
  let bgmBase = 0.35, sfxBase = 1.0;
  let request = null;            // { kind, mapId }
  let session = null;            // active BGM session
  let tfSession = null;          // active hero transformation track session

  const MP3_TRACKS = [
    { id: 'mp3:theme', label: 'The Last Parry (Cyber)',            url: 'battle_theme.mp3', bpm: 120 },
    { id: 'mp3:phonk', label: 'Midnight Strike (Phonk)',           url: 'battle_phonk.mp3', bpm: 150 },
    { id: 'mp3:rock',  label: 'Seven Strikes (Anime Rock)',        url: 'battle_rock.mp3',  bpm: 170 },
    { id: 'mp3:cyber', label: 'Titanium Strike (Cyberpunk Metal)', url: 'battle_cyber.mp3', bpm: 120 }
  ];
  const CUSTOM_BGM = [];         // [{ id, label, url, blob, bpm: 128, isCustom: true }]
  const CUSTOM_SFX = {};         // { slot: { name, url, buffer, blob } }
  const SYNTH_MAP_IDS = ['ice','lava','hell','heaven','clouds','seasand','buildings','jungle','mountains','bamboo','crystal','desert','crypt','void'];

  let mp3Failed = {};
  let lastTrackId = null;
  let bgmUserPaused = false;
  let playlistCursor = 0;
  let stingerUntil = 0;
  let audioPlaySeq = 0;
  const trackHistory = [];
  const ACTIVE_SYNTHS = new Set();

  // SFX Polyphony & Anti-Flood Protection (prevents multi-hit skills from overloading mobile CPU)
  let activeSfxVoices = 0;
  const MAX_SFX_VOICES = 22;
  const lastSfxTime = {};
  const SFX_COOLDOWN_MS = 32;

  // Pure Web Audio MP3/Custom Track Player (AudioBufferSourceNode -> bgmBus on dedicated bgmCtx)
  let activeBufSrc = null;
  let activeBufGain = null;
  let activeBufStartCtx = 0;
  let activeBufOffset = 0;
  const BUFFER_CACHE = new Map(); // id -> AudioBuffer (LRU max 2 for 4GB RAM mobile safety)

  function createContextSafe(hint) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { return new AC({ latencyHint: hint }); } catch (e) {
      try { return new AC(); } catch (e2) { return null; }
    }
  }

  function makeNoiseBuffer(ac) {
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function loadSavedVolumes() {
    if (window.SE && SE.save && SE.save.settings) {
      if (typeof SE.save.settings.bgmVol === 'number') bgmBase = Math.max(0, Math.min(1, SE.save.settings.bgmVol / 100));
      if (typeof SE.save.settings.sfxVol === 'number') sfxBase = Math.max(0, Math.min(1, SE.save.settings.sfxVol / 100));
    }
  }

  function initBgm() {
    if (bgmCtx) {
      if (bgmCtx.state !== 'running' && isSoundAllowed()) bgmCtx.resume().catch(() => {});
      return bgmCtx;
    }
    bgmCtx = createContextSafe('playback');
    if (!bgmCtx) return null;
    loadSavedVolumes();

    bgmMaster = bgmCtx.createGain();
    bgmBus = bgmCtx.createGain();
    bgmMaster.gain.value = isSoundAllowed() ? 0.95 : 0.0001;
    bgmBus.gain.value = bgmBase * 0.78;

    // Clean, ultra-lightweight BGM chain (zero shared compressor or ConvolverNode!)
    bgmBus.connect(bgmMaster);
    bgmMaster.connect(bgmCtx.destination);

    // Lightweight delay send strictly for procedural synth BGM sheen
    bgmDelayIn = bgmCtx.createGain(); bgmDelayIn.gain.value = 0.65;
    const dl = bgmCtx.createDelay(0.6); dl.delayTime.value = 0.24;
    const fb = bgmCtx.createGain(); fb.gain.value = 0.26;
    const lp = bgmCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    bgmDelayIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(bgmBus);

    bgmNoiseBuf = makeNoiseBuffer(bgmCtx);
    return bgmCtx;
  }

  /* iPhone: play game audio even when the ring/silent switch is on silent (iOS 17+). */
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  /* Phones report 'interrupted' (not only 'suspended') after calls or app switches. */
  function wakeSfx() {
    if (sfxCtx && sfxCtx.state !== 'running' && sfxCtx.state !== 'closed') sfxCtx.resume().catch(() => {});
  }
  function initSfx() {
    if (sfxCtx) {
      if (isSoundAllowed()) wakeSfx();
      if (sfxCtx.state !== 'running' && isSoundAllowed()) sfxCtx.resume().catch(() => {});
      return sfxCtx;
    }
    /* effects share the music's context: phones that play the BGM then always play effects too */
    sfxCtx = initBgm() || createContextSafe('interactive');
    if (!sfxCtx) return null;
    loadSavedVolumes();

    sfxComp = sfxCtx.createDynamicsCompressor();
    sfxComp.threshold.value = -10; sfxComp.knee.value = 14; sfxComp.ratio.value = 5;
    sfxComp.attack.value = 0.002; sfxComp.release.value = 0.12;

    sfxMaster = sfxCtx.createGain();
    sfxGain = sfxCtx.createGain();
    sfxMaster.gain.value = isSoundAllowed() ? 0.95 : 0.0001;
    sfxGain.gain.value = sfxBase * 2.7;

    sfxGain.connect(sfxComp);
    sfxComp.connect(sfxMaster);
    sfxMaster.connect(sfxCtx.destination);

    // Lightweight stereo-feel slapback echo for SFX (zero CPU-heavy FFT ConvolverNode on mobile!)
    sfxReverbIn = sfxCtx.createGain(); sfxReverbIn.gain.value = 0.28;
    const dl = sfxCtx.createDelay(0.4); dl.delayTime.value = 0.095;
    const fb = sfxCtx.createGain(); fb.gain.value = 0.22;
    const lp = sfxCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2900;
    sfxReverbIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(sfxComp);

    sfxNoiseBuf = makeNoiseBuffer(sfxCtx);
    return sfxCtx;
  }

  function init() {
    initBgm();
    initSfx();
    return bgmCtx || sfxCtx;
  }

  function base64DataToArrayBuffer(dataUrl) {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  async function decodeTrackBuffer(trackObj) {
    if (!trackObj) return null;
    if (BUFFER_CACHE.has(trackObj.id)) return BUFFER_CACHE.get(trackObj.id);
    const ac = initBgm();
    if (!ac) return null;
    let ab = null;
    try {
      if (trackObj.blob) {
        ab = await trackObj.blob.arrayBuffer();
      } else if (window.SE_AUDIO_DATA && window.SE_AUDIO_DATA[trackObj.id]) {
        ab = base64DataToArrayBuffer(window.SE_AUDIO_DATA[trackObj.id]);
      } else if (trackObj.url) {
        const candidates = [trackObj.url];
        if (trackObj.url.includes('/')) candidates.push(trackObj.url.split('/').pop());
        for (const u of candidates) {
          try {
            const resp = await fetch(u);
            if (resp.ok) { ab = await resp.arrayBuffer(); break; }
          } catch (e2) {}
        }
      }
      if (!ab) return null;
      const decoded = await ac.decodeAudioData(ab.slice(0));
      if (BUFFER_CACHE.size >= 2) {
        const firstKey = BUFFER_CACHE.keys().next().value;
        BUFFER_CACHE.delete(firstKey);
      }
      BUFFER_CACHE.set(trackObj.id, decoded);
      return decoded;
    } catch (e) {
      return null;
    }
  }

  function stopBufSource() {
    if (activeBufSrc) {
      try { activeBufSrc.onended = null; activeBufSrc.stop(0); } catch (e) {}
      try { activeBufSrc.disconnect(); } catch (e) {}
      activeBufSrc = null;
    }
    if (activeBufGain) {
      try { activeBufGain.disconnect(); } catch (e) {}
      activeBufGain = null;
    }
  }

  function killTfSync() {
    if (!tfSession) return;
    const oldTf = tfSession; tfSession = null;
    if (oldTf.timer) { clearInterval(oldTf.timer); oldTf.timer = null; }
    (oldTf.ambNodes || []).forEach(n => { try { n.stop(); } catch (e) {} });
    try { if (oldTf.gain) oldTf.gain.disconnect(); } catch (e) {}
  }

  function getBGMSettings() {
    const s = (window.SE && SE.save && SE.save.settings) || {};
    const m = (s.bgmMode === 'single' || s.bgmMode === 'playlist') ? s.bgmMode : 'random';
    const pl = Array.isArray(s.bgmPlaylist) ? s.bgmPlaylist : ['mp3:theme','mp3:phonk','mp3:rock','mp3:cyber'];
    return { mode: m, track: s.bgmTrack || 'mp3:theme', playlist: pl, shuffle: !!s.bgmPlaylistShuffle };
  }

  function killAllBgm() {
    killTfSync();
    stopBufSource();
    ACTIVE_SYNTHS.forEach(s => {
      if (s.timer) { clearInterval(s.timer); s.timer = null; }
      (s.ambNodes || []).forEach(n => { try { n.stop(); } catch (e) {} });
      try { if (s.gain) s.gain.disconnect(); } catch (e) {}
      ACTIVE_SYNTHS.delete(s);
    });
    session = null;
  }

  function getTrackList() {
    return [
      ...MP3_TRACKS.map(t => ({ id: t.id, label: t.label, kind: 'mp3' })),
      ...ANIME_SONGS.map(t => ({ id: 'synth:' + t.id, label: t.label, kind: 'synth' })),
      ...CUSTOM_BGM.map(t => ({ id: t.id, label: t.label, kind: 'custom' })),
      { id: 'synth:map', label: 'Current Map Synth', kind: 'synth' },
      ...SYNTH_MAP_IDS.map(id => ({ id: 'synth:' + id, label: 'Synth: ' + id.charAt(0).toUpperCase() + id.slice(1), kind: 'synth' }))
    ];
  }

  function isSoundAllowed() {
    if (muted) return false;
    if (window.SE && SE.save && SE.save.settings && SE.save.settings.sound === false) return false;
    return true;
  }

  function targetMp3Volume() {
    if (!isSoundAllowed()) return 0.0001;
    const stingerScale = Date.now() < stingerUntil ? 0.25 : 1.0;
    const base = (request && request.kind === 'boss' ? 0.94 : 0.86) * stingerScale;
    return Math.max(0.0001, Math.min(1.15, paused ? base * 0.30 : base));
  }

  function syncBgmGain() {
    if (!bgmCtx || !bgmBus) return;
    const stingerScale = Date.now() < stingerUntil ? 0.25 : 1.0;
    const wantBus = !isSoundAllowed()
      ? 0.0001
      : (paused ? bgmBase * 0.30 : bgmBase) * 0.78 * stingerScale;
    try { bgmBus.gain.setTargetAtTime(Math.max(0.0001, wantBus), bgmCtx.currentTime, 0.05); } catch (e) {}
    if (activeBufGain) {
      const wantBuf = bgmUserPaused ? 0.0001 : targetMp3Volume();
      try { activeBufGain.gain.setTargetAtTime(wantBuf, bgmCtx.currentTime, 0.05); } catch (e) {}
    }
  }

  function bindUnlock() {
    const unlock = () => {
      init();
      if (!isSoundAllowed()) return;
      if (bgmCtx && bgmCtx.state !== 'running') {
        bgmCtx.resume().then(() => ensurePlaying()).catch(() => {});
      }
      if (sfxCtx && sfxCtx.state !== 'running') {
        sfxCtx.resume().catch(() => {});
      }
      if (!session && !tfSession && !bgmUserPaused) {
        startBGM((request && request.kind) || 'home', (request && request.mapId) || 'mountains');
      } else {
        ensurePlaying();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('click', unlock, { passive: true, capture: true });
    window.addEventListener('keydown', unlock, { passive: true, capture: true });
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
    window.addEventListener('touchend', unlock, { passive: true, capture: true });
    window.addEventListener('pointerup', unlock, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (bgmCtx) bgmCtx.suspend().catch(() => {});
        if (sfxCtx) sfxCtx.suspend().catch(() => {});
      } else if (isSoundAllowed()) {
        if (sfxCtx) sfxCtx.resume().catch(() => {});
        if (bgmCtx) bgmCtx.resume().then(() => ensurePlaying()).catch(() => {});
      }
    });
  }
  bindUnlock();

  function ensurePlaying() {
    if (document.hidden || !isSoundAllowed() || bgmUserPaused || tfSession) return;
    if (bgmCtx && bgmCtx.state !== 'running') bgmCtx.resume().catch(() => {});
    if (sfxCtx && sfxCtx.state !== 'running') sfxCtx.resume().catch(() => {});
    syncBgmGain();
    if (!session) {
      if (request) startBGM(request.kind, request.mapId);
      return;
    }
    if (session.isMp3 && !activeBufSrc && !session.decoding && session.trackObj && session.buffer) {
      launchBufferPlayback(session, activeBufOffset);
    }
  }
  setInterval(ensurePlaying, 1000);

  function setMute(flag) {
    muted = !!flag;
    const v = isSoundAllowed() ? 0.95 : 0.0001;
    if (bgmMaster && bgmCtx) bgmMaster.gain.setTargetAtTime(v, bgmCtx.currentTime, 0.04);
    if (sfxMaster && sfxCtx) sfxMaster.gain.setTargetAtTime(v, sfxCtx.currentTime, 0.04);
    if (isSoundAllowed()) {
      if (bgmCtx && bgmCtx.state !== 'running') bgmCtx.resume().catch(() => {});
      if (sfxCtx && sfxCtx.state !== 'running') sfxCtx.resume().catch(() => {});
    }
    syncBgmGain();
    if (isSoundAllowed() && !session && !tfSession && !bgmUserPaused && request) startBGM(request.kind, request.mapId);
  }
  function syncSetting() {
    if (window.SE && SE.save && SE.save.settings) {
      if (typeof SE.save.settings.bgmVol === 'number' || typeof SE.save.settings.sfxVol === 'number') {
        setVolumes(
          typeof SE.save.settings.bgmVol === 'number' ? SE.save.settings.bgmVol / 100 : bgmBase,
          typeof SE.save.settings.sfxVol === 'number' ? SE.save.settings.sfxVol / 100 : sfxBase
        );
      }
      setMute(!SE.save.settings.sound);
    }
  }
  function setVolumes(bgmVol, sfxVol) {
    bgmBase = Math.max(0, Math.min(1, bgmVol));
    sfxBase = Math.max(0, Math.min(1, sfxVol));
    if (sfxGain && sfxCtx) sfxGain.gain.setTargetAtTime(sfxBase * 2.7, sfxCtx.currentTime, 0.03);
    syncBgmGain();
  }
  function setPaused(flag) {
    paused = !!flag;
    syncBgmGain();
  }

  /* ---------------------------------------------------------------- synthesis primitives (context-isolated + auto-cleanup) */
  function voice(freq, type, t, dur, vol, dest, o) {
    if (!dest || !dest.context) return;
    const ac = dest.context;
    const isSfx = (ac === sfxCtx);
    if (isSfx && activeSfxVoices >= MAX_SFX_VOICES) return;
    o = o || {};
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + dur);
    if (o.detune) osc.detune.value = o.detune;
    let lfo = null, lg = null;
    if (o.vib) {
      lfo = ac.createOscillator(); lg = ac.createGain();
      lfo.frequency.value = o.vib; lg.gain.value = freq * (o.vibDepth || 0.012);
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    let node = osc, filt = null;
    if (o.lp) {
      filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = o.q || 1.1;
      filt.frequency.setValueAtTime(o.lp, t);
      if (o.lpEnd) filt.frequency.exponentialRampToValueAtTime(Math.max(55, o.lpEnd), t + dur);
      osc.connect(filt); node = filt;
    } else if (o.bp) {
      filt = ac.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = o.q || 2.0;
      filt.frequency.setValueAtTime(o.bp, t);
      osc.connect(filt); node = filt;
    }
    const att = o.att || 0.007;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, att + 0.02));
    node.connect(g); g.connect(dest);

    let sg = null, rg = null;
    const delayTarget = isSfx ? null : bgmDelayIn;
    const revTarget = isSfx ? sfxReverbIn : bgmDelayIn;
    if (o.send && delayTarget) { sg = ac.createGain(); sg.gain.value = o.send; g.connect(sg); sg.connect(delayTarget); }
    if (o.rev && revTarget) { rg = ac.createGain(); rg.gain.value = o.rev * (isSfx ? 0.85 : 0.45); g.connect(rg); rg.connect(revTarget); }

    if (isSfx) activeSfxVoices++;
    osc.onended = () => {
      if (isSfx) activeSfxVoices = Math.max(0, activeSfxVoices - 1);
      try { osc.disconnect(); } catch (e) {}
      if (filt) try { filt.disconnect(); } catch (e) {}
      if (lfo) try { lfo.disconnect(); lg.disconnect(); } catch (e) {}
      if (sg) try { sg.disconnect(); } catch (e) {}
      if (rg) try { rg.disconnect(); } catch (e) {}
      try { g.disconnect(); } catch (e) {}
    };
    osc.start(t); osc.stop(t + dur + 0.06);
  }

  function chordVoice(freq, type, t, dur, vol, dest, o) {
    o = o || {};
    const spread = o.spread || 8;
    voice(freq, type, t, dur, vol * 0.45, dest, o);
    voice(freq, type, t, dur, vol * 0.30, dest, Object.assign({}, o, { detune: -spread, send: 0 }));
    voice(freq, type, t, dur, vol * 0.30, dest, Object.assign({}, o, { detune: spread, send: 0 }));
  }

  function fmPluck(freq, ratio, modDepth, t, dur, vol, dest, rev) {
    if (!dest || !dest.context) return;
    const ac = dest.context;
    const isSfx = (ac === sfxCtx);
    if (isSfx && activeSfxVoices >= MAX_SFX_VOICES) return;
    const carrier = ac.createOscillator(), mod = ac.createOscillator();
    const modGain = ac.createGain(), g = ac.createGain();
    carrier.type = 'sine'; mod.type = 'triangle';
    carrier.frequency.setValueAtTime(freq, t);
    mod.frequency.setValueAtTime(freq * ratio, t);
    modGain.gain.setValueAtTime(freq * modDepth, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + Math.min(dur * 0.7, 0.25));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mod.connect(modGain); modGain.connect(carrier.frequency);
    carrier.connect(g); g.connect(dest);

    let rg = null;
    const revTarget = isSfx ? sfxReverbIn : bgmDelayIn;
    if (rev && revTarget) { rg = ac.createGain(); rg.gain.value = rev * (isSfx ? 0.8 : 0.45); g.connect(rg); rg.connect(revTarget); }

    if (isSfx) activeSfxVoices++;
    carrier.onended = () => {
      if (isSfx) activeSfxVoices = Math.max(0, activeSfxVoices - 1);
      try { carrier.disconnect(); mod.disconnect(); modGain.disconnect(); g.disconnect(); } catch (e) {}
      if (rg) try { rg.disconnect(); } catch (e) {}
    };
    carrier.start(t); mod.start(t);
    carrier.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  }

  function noiseHit(t, dur, vol, ftype, ffreq, dest, o) {
    if (!dest || !dest.context) return;
    const ac = dest.context;
    const isSfx = (ac === sfxCtx);
    if (isSfx && activeSfxVoices >= MAX_SFX_VOICES) return;
    const nbuf = isSfx ? sfxNoiseBuf : bgmNoiseBuf;
    if (!nbuf) return;
    o = o || {};
    const src = ac.createBufferSource(); src.buffer = nbuf;
    const f = ac.createBiquadFilter(); f.type = ftype; f.Q.value = o.q || 0.9;
    f.frequency.setValueAtTime(Math.max(40, ffreq), t);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.sweep), t + dur);
    const g = ac.createGain(), att = o.att || 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, att + 0.01));
    src.connect(f); f.connect(g); g.connect(dest);

    let rg = null;
    const revTarget = isSfx ? sfxReverbIn : bgmDelayIn;
    if (o.rev && revTarget) { rg = ac.createGain(); rg.gain.value = o.rev * (isSfx ? 0.75 : 0.35); g.connect(rg); rg.connect(revTarget); }

    if (isSfx) activeSfxVoices++;
    src.onended = () => {
      if (isSfx) activeSfxVoices = Math.max(0, activeSfxVoices - 1);
      try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (e) {}
      if (rg) try { rg.disconnect(); } catch (e) {}
    };
    src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.03);
  }

  /* ---------------------------------------------------------------- music theory */
  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10], pentMajor: [0, 2, 4, 7, 9], pentMinor: [0, 3, 5, 7, 10],
    hirajoshi: [0, 2, 3, 7, 8], phrygDom: [0, 1, 4, 5, 7, 8, 10], whole: [0, 2, 4, 6, 8, 10]
  };
  function nf(root, scale, deg, oct) {
    const n = scale.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n;
    return root * Math.pow(2, (scale[i] + 12 * (o + oct)) / 12);
  }
  function rngFor(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const BASS = {
    half:[1,0,0,0,0,0,0,0,1,0,0,0,2,0,0,0], quarter:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],
    eighth:[1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0], gallop:[1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,0],
    synth:[1,0,1,0,2,0,1,0,1,0,1,0,2,0,1,2], sync:[1,0,0,1,0,0,1,0,0,1,0,0,1,0,2,0],
    acid:[1,2,0,1,0,2,1,0,1,2,0,1,2,0,1,2], drone:[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
  };
  const DRUMS = {
    home:   { k:[1,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], h:[1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,1], p:[0,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0] },
    slow:   { k:[1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0], s:[0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0], h:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0], p:[0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0] },
    light:  { k:[1,0,0,0,0,0,0,0,1,0,0,1,0,0,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], h:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0], p:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1] },
    drive:  { k:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], h:[1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0], p:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    brk:    { k:[1,0,0,1,0,0,1,0,0,0,1,0,0,1,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1], h:[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], p:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    tribal: { k:[1,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], h:[0,0,1,0,0,0,1,0,0,1,1,0,0,0,1,0], p:[0,0,1,0,0,1,0,1,0,0,0,1,0,0,1,0] },
    heavy:  { k:[1,0,0,0,0,0,1,0,1,0,0,0,0,1,0,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], h:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0], p:[0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0] },
    boss:   { k:[1,0,1,0,1,0,1,1,1,0,1,0,1,1,1,0], s:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,1,0], h:[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], p:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0] },
    hyper:  { k:[1,0,1,0,0,1,1,0,1,0,1,0,1,0,1,1], s:[0,0,0,0,1,0,0,1,0,0,0,0,1,0,1,0], h:[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], p:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0] }
  };

  const THEMES = {
    home:      { root:98.00, scale:'hirajoshi',     bpm:94,  prog:[0,3,2,4], drums:'home',  bass:['sync','triangle',.22],   lead:['koto',3,.42,2,.09],      pad:['sawtooth',.042], arp:[2,'koto',.055,4],       amb:{type:'lowpass',f:240,q:.7,g:.02,lfo:.08,depth:.01}, ev:['chime'] },
    ice:       { root:73.42, scale:'pentMajor',     bpm:126, prog:[0,3,1,2], drums:'light', bass:['quarter','sine',.24],    lead:['koto',3,.44,2,.09],      pad:['sine',.07],      arp:[2,'koto',.052,3],       amb:{type:'bandpass',f:700,q:.7,g:.04,lfo:.12,depth:.025}, ev:['chime'] },
    lava:      { root:82.41, scale:'phrygian',      bpm:146, prog:[0,1,0,6], drums:'heavy', bass:['gallop','sawtooth',.20], lead:['sawtooth',2,.48,2,.085], pad:['sawtooth',.045], arp:null,                    amb:{type:'lowpass',f:130,q:.8,g:.09,lfo:.3,depth:.035}, ev:['crackle'] },
    hell:      { root:69.30, scale:'harmonicMinor', bpm:158, prog:[0,5,6,0], drums:'boss',  bass:['gallop','square',.18],   lead:['square',2,.55,2,.075],   pad:['sawtooth',.045], arp:null,                    amb:{type:'lowpass',f:110,q:.8,g:.10,lfo:.2,depth:.045}, ev:['toll','crackle'] },
    heaven:    { root:87.31, scale:'lydian',        bpm:118, prog:[0,4,1,3], drums:'light', bass:['half','sine',.20],       lead:['koto',3,.42,3,.09],      pad:['triangle',.075], arp:[1,'koto',.048,4],       amb:{type:'bandpass',f:3200,q:3,g:.01,lfo:.08,depth:.006}, ev:['chime'] },
    clouds:    { root:98.00, scale:'major',         bpm:132, prog:[0,4,5,3], drums:'drive', bass:['synth','triangle',.22],  lead:['square',3,.48,2,.065],   pad:['triangle',.06],  arp:[1,'triangle',.045,3],   amb:{type:'bandpass',f:900,q:.6,g:.05,lfo:.15,depth:.035}, ev:[] },
    seasand:   { root:110.0, scale:'mixolydian',    bpm:124, prog:[0,3,4,3], drums:'tribal',bass:['sync','triangle',.22],   lead:['koto',3,.46,2,.085],     pad:['triangle',.05],  arp:null, swing:.14,         amb:{type:'lowpass',f:800,q:.5,g:.06,lfo:.11,depth:.045}, ev:['gull'] },
    buildings: { root:92.50, scale:'minor',         bpm:140, prog:[0,5,2,6], drums:'drive', bass:['synth','sawtooth',.20],  lead:['sawtooth',3,.52,2,.07],  pad:['sawtooth',.045], arp:[1,'square',.042,3],     amb:{type:'lowpass',f:220,q:.6,g:.03,lfo:.05,depth:.01}, ev:[] },
    jungle:    { root:73.42, scale:'pentMinor',     bpm:134, prog:[0,2,3,1], drums:'tribal',bass:['sync','sine',.25],       lead:['koto',3,.48,1,.095],     pad:['triangle',.045], arp:null, swing:.10,         amb:{type:'bandpass',f:4600,q:4,g:.016,lfo:2.6,depth:.012}, ev:['bird'] },
    mountains: { root:123.47,scale:'minor',         bpm:148, prog:[0,5,6,4], drums:'heavy', bass:['gallop','sawtooth',.19], lead:['sawtooth',2,.44,3,.075], pad:['sawtooth',.048], arp:null,                    amb:{type:'bandpass',f:520,q:.7,g:.06,lfo:.18,depth:.04}, ev:['thunder'] },
    bamboo:    { root:82.41, scale:'hirajoshi',     bpm:114, prog:[0,2,0,3], drums:'tribal',bass:['half','sine',.24],       lead:['koto',3,.44,1,.105],     pad:['triangle',.042], arp:null, swing:.12,         amb:{type:'bandpass',f:1500,q:.8,g:.026,lfo:.2,depth:.018}, ev:['bird'] },
    crystal:   { root:110.0, scale:'lydian',        bpm:136, prog:[0,2,4,1], drums:'brk',   bass:['eighth','triangle',.18], lead:['koto',3,.40,2,.09],      pad:['sine',.07],      arp:[1,'koto',.058,4],       amb:{type:'highpass',f:5200,q:.6,g:.01,lfo:.3,depth:.006}, ev:['chime'] },
    desert:    { root:73.42, scale:'phrygDom',      bpm:128, prog:[0,1,0,3], drums:'tribal',bass:['sync','sawtooth',.19],   lead:['sawtooth',3,.48,2,.068], pad:['triangle',.048], arp:null,                    amb:{type:'bandpass',f:1100,q:1.2,g:.045,lfo:.1,depth:.025}, ev:[] },
    crypt:     { root:87.31, scale:'harmonicMinor', bpm:102, prog:[0,5,3,4], drums:'slow',  bass:['half','sawtooth',.19],   lead:['square',2,.34,3,.068],   pad:['sawtooth',.06],  arp:null,                    amb:{type:'lowpass',f:160,q:.9,g:.07,lfo:.07,depth:.025}, ev:['toll'] },
    void:      { root:65.41, scale:'whole',         bpm:110, prog:[0,2,4,1], drums:'slow',  bass:['drone','sine',.30],      lead:['koto',3,.34,4,.085],     pad:['sawtooth',.048], arp:[2,'koto',.045,4],       amb:{type:'lowpass',f:90,q:1,g:.10,lfo:.05,depth:.04}, ev:['glitch','chime'] },
    shinobi_storm:   { root:82.41,  scale:'hirajoshi',     bpm:142, prog:[0,3,4,2], drums:'drive', bass:['gallop','sawtooth',.23], lead:['koto',3,.58,2,.115],     pad:['sawtooth',.052], arp:[1,'koto',.062,4],     amb:null, ev:['chime'] },
    eclipse_phonk:   { root:73.42,  scale:'phrygian',      bpm:134, prog:[0,1,0,5], drums:'brk',   bass:['acid','sawtooth',.26],   lead:['square',3,.54,2,.092],   pad:['triangle',.048], arp:[2,'koto',.058,4],     amb:null, ev:[] },
    bijuu_awakening: { root:69.30,  scale:'harmonicMinor', bpm:152, prog:[0,5,6,4], drums:'boss',  bass:['gallop','sawtooth',.25], lead:['sawtooth',2,.62,2,.105], pad:['sawtooth',.060], arp:[1,'square',.052,3],   amb:null, ev:['thunder'] },
    crimson_samurai: { root:98.00,  scale:'hirajoshi',     bpm:138, prog:[0,2,3,4], drums:'tribal',bass:['sync','sawtooth',.23],   lead:['koto',3,.60,2,.120],     pad:['triangle',.055], arp:[1,'koto',.060,4],     amb:null, ev:['chime'] },
    neon_cyberblade: { root:92.50,  scale:'minor',         bpm:146, prog:[0,5,3,6], drums:'hyper', bass:['synth','sawtooth',.23],  lead:['sawtooth',3,.60,2,.095], pad:['sawtooth',.055], arp:[1,'square',.056,4],   amb:null, ev:['glitch'] },
    sage_horizon:    { root:110.00, scale:'lydian',        bpm:148, prog:[0,4,5,3], drums:'drive', bass:['eighth','triangle',.24], lead:['koto',3,.58,3,.112],     pad:['triangle',.068], arp:[1,'koto',.064,4],     amb:null, ev:['chime'] }
  };
  const ANIME_SONGS = [
    { id: 'shinobi_storm',   label: '⚡ Anime: Shinobi Storm' },
    { id: 'eclipse_phonk',   label: '🔥 Phonk: Eclipse Drift' },
    { id: 'bijuu_awakening', label: '🐺 Rock: Bijuu Awakening' },
    { id: 'crimson_samurai', label: '⚔️ Anime: Crimson Samurai' },
    { id: 'neon_cyberblade', label: '💠 Cyber: Neon Cyberblade' },
    { id: 'sage_horizon',    label: '✨ Anime: Sage Horizon' }
  ];


  const TRANSFORM_THEMES = {
    kuro:     { root:82.41,  scale:'hirajoshi',     bpm:156, prog:[0,2,3,4], drums:'hyper', bass:['gallop','sawtooth',.24], lead:['koto',3,.66,2,.12],      pad:['sawtooth',.055], arp:[1,'koto',.065,4],     percKind:'bell' },
    akane:    { root:92.50,  scale:'phrygian',      bpm:166, prog:[0,1,5,1], drums:'brk',   bass:['synth','sawtooth',.22],  lead:['sawtooth',3,.68,1,.095], pad:['sawtooth',.05],  arp:[1,'koto',.055,4],     percKind:'clap' },
    goro:     { root:65.41,  scale:'phrygDom',      bpm:136, prog:[0,1,0,5], drums:'heavy', bass:['gallop','sawtooth',.26], lead:['sawtooth',2,.58,2,.10],  pad:['sawtooth',.065], arp:null,                  percKind:'tom'  },
    ren:      { root:110.00, scale:'lydian',        bpm:146, prog:[0,4,5,3], drums:'drive', bass:['eighth','triangle',.24], lead:['koto',3,.62,2,.115],     pad:['triangle',.075], arp:[1,'koto',.06,4],      percKind:'conga'},
    kage:     { root:73.42,  scale:'harmonicMinor', bpm:154, prog:[0,5,1,6], drums:'brk',   bass:['acid','sawtooth',.23],   lead:['square',3,.62,1,.085],   pad:['sawtooth',.048], arp:[2,'square',.05,3],    percKind:'clap' },
    sora:     { root:98.00,  scale:'dorian',        bpm:148, prog:[0,3,5,4], drums:'drive', bass:['eighth','sine',.26],     lead:['koto',3,.58,2,.11],      pad:['sine',.085],     arp:[1,'koto',.07,4],      percKind:'bell' },
    jin:      { root:110.00, scale:'mixolydian',    bpm:160, prog:[0,3,4,5], drums:'hyper', bass:['gallop','sawtooth',.24], lead:['sawtooth',3,.64,2,.095], pad:['sawtooth',.06],  arp:[2,'triangle',.055,3], percKind:'tom'  },
    vex:      { root:69.30,  scale:'minor',         bpm:164, prog:[0,5,6,3], drums:'brk',   bass:['acid','square',.22],     lead:['square',2,.65,1,.09],    pad:['sawtooth',.05],  arp:[1,'koto',.05,4],      percKind:'bell' },
    raijin:   { root:123.47, scale:'phrygian',      bpm:170, prog:[0,1,6,4], drums:'hyper', bass:['synth','square',.22],    lead:['square',3,.70,1,.09],    pad:['sawtooth',.052], arp:[1,'square',.058,4],   percKind:'clap' },
    carmilla: { root:87.31,  scale:'harmonicMinor', bpm:140, prog:[0,5,3,6], drums:'boss',  bass:['gallop','sawtooth',.23], lead:['koto',3,.64,2,.115],     pad:['sawtooth',.068], arp:[1,'koto',.062,4],     percKind:'bell' },
    kurogane: { root:73.42,  scale:'phrygDom',      bpm:144, prog:[0,1,5,6], drums:'boss',  bass:['gallop','sawtooth',.25], lead:['sawtooth',2,.62,2,.10],  pad:['sawtooth',.065], arp:[2,'koto',.055,3],     percKind:'tom'  },
    umbra:    { root:61.74,  scale:'harmonicMinor', bpm:150, prog:[0,6,5,1], drums:'hyper', bass:['acid','sawtooth',.25],   lead:['koto',3,.58,3,.11],      pad:['sawtooth',.07],  arp:[1,'koto',.065,4],     percKind:'bell' }
  };

  function _buildLeadPhrase(T, rng, denMult, octLift) {
    const lead = new Array(64).fill(null), lenArr = new Array(64).fill(1);
    let prev = 4 + (octLift ? 3 : 0);
    for (let bar = 0; bar < 4; bar++) {
      const cd = T.prog[bar], tones = [cd, cd + 2, cd + 4];
      for (let i = 0; i < 16; i++) {
        const idx = bar * 16 + i, strong = i % 4 === 0;
        const p = (strong ? Math.min(.95, T.leadDen + .30) : (i % 2 === 0 ? T.leadDen : T.leadDen * .5)) * denMult;
        if (rng() > p) continue;
        let deg;
        if (strong || i === 15) deg = tones[Math.floor(rng() * 3)] + 7 * (rng() < (octLift ? .55 : .30) ? 1 : 0) + (octLift ? 4 : 3);
        else deg = prev + [-2, -1, 1, 2, 1, -1][Math.floor(rng() * 6)];
        deg = Math.max(cd, Math.min(cd + (octLift ? 14 : 11), deg)); prev = deg; lead[idx] = deg;
        let L = 1; while (L < T.leadLen && idx + L < (bar + 1) * 16 && lead[idx + L] === null && rng() < .55) L++;
        lenArr[idx] = L;
      }
      if (bar === 3) { const e = bar * 16 + 12; if (lead[e] === null) { lead[e] = T.prog[3] + (octLift ? 7 : 4); lenArr[e] = 3; } }
    }
    return { lead, lenArr };
  }

  function composeLead(T, seedKey) {
    const rng = rngFor(seedKey);
    const pA = _buildLeadPhrase(T, rng, 0.92, false);
    const pB = _buildLeadPhrase(T, rng, 1.12, true);
    const pBr = _buildLeadPhrase(T, rng, 0.65, false);
    T.lead = pA.lead; T.leadLenArr = pA.lenArr;
    T.leadChorus = pB.lead; T.leadChorusLen = pB.lenArr;
    T.leadBridge = pBr.lead; T.leadBridgeLen = pBr.lenArr;
  }

  function buildTheme(kind, mapId) {
    if (window.SE && SE.EXTRA_MAP_THEMES) Object.assign(THEMES, SE.EXTRA_MAP_THEMES);
    const key = kind === 'home' ? 'home' : (THEMES[mapId] ? mapId : 'mountains');
    const b = THEMES[key], boss = kind === 'boss';
    const T = {
      key, boss, isTf: false, rootHz: b.root,
      scale: SCALES[boss && !['phrygian','harmonicMinor','phrygDom','minor','hirajoshi'].includes(b.scale) ? 'harmonicMinor' : b.scale],
      bpm: boss ? Math.min(172, b.bpm + 16) : b.bpm,
      prog: boss ? [0, 0, 5, 6] : b.prog,
      drums: DRUMS[boss ? 'boss' : b.drums],
      bass: BASS[boss ? 'gallop' : b.bass[0]],
      bassType: boss ? 'sawtooth' : b.bass[1],
      bassVol: boss ? Math.max(b.bass[2], .22) : b.bass[2],
      leadType: boss ? 'sawtooth' : b.lead[0],
      leadOct: b.lead[1], leadDen: Math.min(.8, b.lead[2] + (boss ? .2 : 0)),
      leadLen: b.lead[3], leadVol: b.lead[4] * (boss ? 1.15 : 1),
      padType: boss ? 'sawtooth' : b.pad[0], padVol: b.pad[1],
      arp: b.arp, swing: b.swing || 0, amb: b.amb, ev: b.ev || [],
      percKind: ['ice','heaven','crystal','crypt','hell','home'].includes(key) ? 'bell'
              : ['seasand','jungle','desert'].includes(key) ? 'conga'
              : ['buildings','clouds'].includes(key) ? 'clap' : 'tom'
    };
    composeLead(T, key + (boss ? ':boss' : ''));
    return T;
  }

  function buildTransformTheme(charId) {
    if (window.SE && SE.BEAST_TRANSFORM_THEMES) Object.assign(TRANSFORM_THEMES, SE.BEAST_TRANSFORM_THEMES);
    const id = TRANSFORM_THEMES[charId] ? charId : 'kuro', b = TRANSFORM_THEMES[id];
    const T = {
      key: 'tf:' + id, boss: false, isTf: true, rootHz: b.root,
      scale: SCALES[b.scale], bpm: b.bpm, prog: b.prog,
      drums: DRUMS[b.drums], bass: BASS[b.bass[0]], bassType: b.bass[1], bassVol: b.bass[2],
      leadType: b.lead[0], leadOct: b.lead[1], leadDen: b.lead[2], leadLen: b.lead[3], leadVol: b.lead[4],
      padType: b.pad[0], padVol: b.pad[1], arp: b.arp, swing: 0, amb: null, ev: [],
      percKind: b.percKind || 'bell'
    };
    composeLead(T, 'transform_awaken_' + id);
    return T;
  }

  function drumStep(T, s, i, t, hi, vm) {
    const d = T.drums, dest = s.gain, k = (T.boss || T.isTf) ? 1.15 : 1;
    if (d.k[i]) { voice(165, 'sine', t, .19, .64 * k * vm, dest, { slide: 38 }); noiseHit(t, .014, .18 * vm, 'highpass', 2600, dest); }
    if (d.s[i]) { noiseHit(t, .14, .32 * vm, 'bandpass', 2000, dest, { q: .75, rev: .18 }); voice(235, 'triangle', t, .08, .18 * vm, dest, { slide: 130 }); }
    if (d.h[i] || (hi && i % 2 === 1)) noiseHit(t, (i % 8 === 6 ? .10 : .032), (d.h[i] ? .075 : .042) * vm, 'highpass', 7800, dest);
    if (d.p[i]) {
      if (T.percKind === 'tom') voice(195, 'sine', t, .22, .32 * vm, dest, { slide: 80, rev: .16 });
      else if (T.percKind === 'conga') voice(360, 'triangle', t, .12, .24 * vm, dest, { slide: 280, rev: .12 });
      else if (T.percKind === 'clap') { noiseHit(t, .05, .20 * vm, 'bandpass', 1600, dest, { rev: .2 }); noiseHit(t + .018, .08, .18 * vm, 'bandpass', 1500, dest); }
      else fmPluck(1318, 2.7, 1.2, t, .65, .08 * vm, dest, .35);
    }
  }

  function scheduleStep(s, step, t) {
    // 16-bar (256-step) multi-section anime song arrangement:
    // Bars 0-3: Verse A | Bars 4-7: Build B | Bars 8-11: Drop/Chorus | Bars 12-13: Bridge | Bars 14-15: Climax
    const T = s.T, i = step % 16, idx = step % 64, bar16 = Math.floor((step % 256) / 16);
    const bar = bar16 % 4;
    const isBridge = (bar16 === 12 || bar16 === 13);
    const isChorus = (bar16 >= 8 && bar16 <= 11) || (bar16 >= 14);
    const isBuild = (bar16 >= 4 && bar16 <= 7);
    const cd = isBridge ? T.prog[(bar + 2) % 4] : T.prog[bar];
    const stepDur = 60 / T.bpm / 4;
    const hi = s.hi || T.isTf || isChorus;
    const vm = (T.key === 'home' ? .76 : (T.isTf ? 1.08 : 1)) * (isBridge ? 0.84 : (isChorus ? 1.08 : 1.0));

    // Drums: half-time breather on bridge, snare roll fills at end of Build (bar 7) and Climax (bar 15)
    if (!isBridge || i === 0 || i === 8) drumStep(T, s, i, t, hi, vm);
    if ((bar16 === 7 || bar16 === 15) && i >= 10 && i % 2 === 0) {
      noiseHit(t, stepDur * 0.9, .24 * vm, 'bandpass', 1800 + (i - 10) * 260, s.gain, { q: 1.4, rev: .18 });
    }
    // Crash cymbal on Chorus & Climax downbeats
    if ((bar16 === 8 || bar16 === 14) && i === 0) {
      noiseHit(t, 0.55, .22 * vm, 'highpass', 4800, s.gain, { rev: .32 });
    }

    let bv = T.bass[i];
    if (!bv && (hi || isBuild) && i % 2 === 1 && T.key !== 'home' && !isBridge) bv = 1;
    if (bv && (!isBridge || i % 4 === 0)) {
      const f = nf(T.rootHz, T.scale, cd, 0) * (bv === 2 ? 2 : 1);
      const bDur = stepDur * (T.bass === BASS.drone || isBridge ? 8 : 1.75);
      voice(f, T.bassType, t, bDur, T.bassVol * vm, s.gain, { lp: T.bassType === 'sine' ? 0 : (isChorus || T.isTf ? 1380 : 980), lpEnd: 240, slide: f * .99 });
      if (T.bassType !== 'sine') voice(f * 0.5, 'sine', t, bDur, T.bassVol * 0.55 * vm, s.gain);
    }
    if (i === 0) {
      const chordOffsets = isChorus ? [0, 2, 4, 7] : [0, 2, 4];
      chordOffsets.forEach(o => {
        const f = nf(T.rootHz, T.scale, cd + o, 2);
        chordVoice(f, T.padType, t, stepDur * 16.5, T.padVol * vm * (isBridge ? 1.25 : 1), s.gain,
          { att: T.isTf ? .14 : .26, lp: T.padType === 'sawtooth' ? (isChorus || T.isTf ? 1900 : 1350) : 0, spread: 10, rev: .26 });
      });
    }
    if (T.arp && i % T.arp[0] === 0 && (isBuild || isChorus || isBridge || bar16 >= 2)) {
      const tones = isChorus ? [cd, cd + 2, cd + 4, cd + 7, cd + 9] : [cd, cd + 2, cd + 4, cd + 7];
      const n = (i / T.arp[0] + bar16) % tones.length;
      const af = nf(T.rootHz, T.scale, tones[n], T.arp[3] - 1);
      if (T.arp[1] === 'koto') fmPluck(af, 2.0, 1.9, t, stepDur * T.arp[0] * 1.4, T.arp[2] * vm * (isChorus ? 1.25 : 1), s.gain, .32);
      else voice(af, T.arp[1], t, stepDur * T.arp[0] * 1.3, T.arp[2] * vm * (isChorus ? 1.25 : 1), s.gain, { send: .3, rev: .22 });
    }
    const activeLead = isBridge ? (T.leadBridge || T.lead) : (isChorus ? (T.leadChorus || T.lead) : T.lead);
    const activeLens = isBridge ? (T.leadBridgeLen || T.leadLenArr) : (isChorus ? (T.leadChorusLen || T.leadLenArr) : T.leadLenArr);
    const ld = activeLead[idx];
    if (ld !== null) {
      const L = activeLens[idx], f = nf(T.rootHz, T.scale, ld, T.leadOct - 1);
      if (T.leadType === 'koto') fmPluck(f, 3.0, 2.2, t, Math.max(0.18, stepDur * L * 1.35), T.leadVol * vm, s.gain, .34);
      else voice(f, T.leadType, t, stepDur * L * .95, T.leadVol * vm, s.gain, { send: .28, rev: .22, vib: L > 1 ? 5.5 : 0, lp: T.leadType === 'sawtooth' || T.leadType === 'square' ? 4200 : 0 });
      if (isChorus || (hi && (T.boss || T.isTf || T.drums === DRUMS.heavy))) {
        voice(f * 2, 'triangle', t, stepDur * L * .55, T.leadVol * .42 * vm, s.gain, { send: .2, rev: .18 });
      }
    }
    if ((T.boss || isBuild) && bar === 3 && i >= 12) noiseHit(t, stepDur * 1.2, .055, 'bandpass', 620 + (i - 12) * 520, s.gain, { q: 3, sweep: 1900 + (i - 12) * 500, rev: .2 });
    if (i === 0 && bar % 2 === 0 && T.ev.length && Math.random() < .45) ambientEvent(s, T.ev[Math.floor(Math.random() * T.ev.length)], t + Math.random() * stepDur * 8);
  }

  function ambientEvent(s, ev, t) {
    const d = s.gain;
    if (ev === 'thunder') { noiseHit(t, 1.4, .20, 'lowpass', 340, d, { att: .05, sweep: 85, rev: .35 }); noiseHit(t, .15, .1, 'highpass', 2500, d); }
    else if (ev === 'chime') { const f = [1318, 1568, 1760, 2093, 2349][Math.floor(Math.random() * 5)]; fmPluck(f, 2.5, 1.4, t, 1.2, .048, d, .42); }
    else if (ev === 'bird') { const f = 2200 + Math.random() * 1200; voice(f, 'sine', t, .13, .028, d, { slide: f * 1.4, rev: .2 }); voice(f * 1.2, 'sine', t + .14, .11, .028, d, { slide: f * .9, rev: .2 }); }
    else if (ev === 'gull') { voice(1500, 'triangle', t, .35, .025, d, { slide: 900, vib: 9, rev: .25 }); }
    else if (ev === 'toll') { fmPluck(196, 2.0, 2.8, t, 2.4, .11, d, .45); }
    else if (ev === 'crackle') { for (let k = 0; k < 4; k++) noiseHit(t + k * .06 + Math.random() * .05, .02, .07, 'highpass', 2600, d); }
    else if (ev === 'glitch') { for (let k = 0; k < 5; k++) voice(300 + Math.random() * 1400, 'square', t + k * .05, .04, .03, d); }
  }

  function pump(s, isTf) {
    if (!bgmCtx) return;
    if (isTf ? (s !== tfSession) : (s !== session || s.isMp3)) return;
    if (!isSoundAllowed() || bgmCtx.state !== 'running') { s.nextTime = bgmCtx.currentTime + .06; return; }
    const stepDur = 60 / s.T.bpm / 4;
    let guard = 0;
    while (s.nextTime < bgmCtx.currentTime + .15 && guard++ < 8) {
      const sw = (s.step % 2 === 1) ? stepDur * s.T.swing : 0;
      scheduleStep(s, s.step, s.nextTime + sw);
      s.nextTime += stepDur; s.step++;
    }
  }

  function startAmbience(s) {
    const a = s.T.amb; if (!a || !bgmCtx || !bgmNoiseBuf) return;
    const src = bgmCtx.createBufferSource(); src.buffer = bgmNoiseBuf; src.loop = true;
    const f = bgmCtx.createBiquadFilter(); f.type = a.type; f.frequency.value = a.f; f.Q.value = a.q;
    const g = bgmCtx.createGain(); g.gain.value = a.g;
    const lfo = bgmCtx.createOscillator(), lg = bgmCtx.createGain();
    lfo.frequency.value = a.lfo; lg.gain.value = a.depth; lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(s.gain);
    src.start(); lfo.start();
    s.ambNodes = [src, lfo];
  }

  function recordHistory(id) {
    if (id && trackHistory[trackHistory.length - 1] !== id) {
      trackHistory.push(id);
      if (trackHistory.length > 24) trackHistory.shift();
    }
  }

  function launchBufferPlayback(s, offsetSec) {
    if (!bgmCtx || !s || !s.buffer || session !== s) return;
    stopBufSource();
    const srcNode = bgmCtx.createBufferSource();
    srcNode.buffer = s.buffer;
    srcNode.loop = !!s.loopMode;
    srcNode.playbackRate.value = (request && request.kind === 'boss') ? 1.03 : 1.0;

    const g = bgmCtx.createGain();
    g.gain.setValueAtTime(bgmUserPaused ? 0.0001 : targetMp3Volume(), bgmCtx.currentTime);
    srcNode.connect(g);
    g.connect(bgmBus);

    const dur = s.buffer.duration || 60;
    const off = Math.max(0, Math.min(dur - 0.1, offsetSec || 0));
    activeBufSrc = srcNode;
    activeBufGain = g;
    activeBufStartCtx = bgmCtx.currentTime - off;
    activeBufOffset = off;

    srcNode.onended = () => {
      if (activeBufSrc !== srcNode) return;
      activeBufSrc = null;
      if (session === s && !tfSession && !bgmUserPaused && !s.loopMode) {
        activeBufOffset = 0;
        const mode = getBGMSettings().mode;
        if (mode === 'random' || mode === 'playlist') nextTrack(true);
        else launchBufferPlayback(s, 0);
      }
    };
    try { srcNode.start(0, off); } catch (e) {}
  }

  function startMp3Track(trackObj, kind, loopMode) {
    if (!trackObj) return false;
    if (!bgmCtx) initBgm();
    if (!bgmCtx) return false;
    if (bgmCtx.state !== 'running' && isSoundAllowed()) bgmCtx.resume().catch(() => {});

    // If this exact track is already playing cleanly, keep it playing without restarting!
    if (session && session.isMp3 && session.key === trackObj.id && activeBufSrc && !bgmUserPaused) {
      session.loopMode = !!loopMode;
      activeBufSrc.loop = !!loopMode;
      syncBgmGain();
      return true;
    }

    killAllBgm();
    bgmUserPaused = false;
    paused = false;
    activeBufOffset = 0;
    const mySeq = ++audioPlaySeq;
    const s = { key: trackObj.id, label: trackObj.label, isMp3: true, trackObj, loopMode: !!loopMode, buffer: null, decoding: true, T: { bpm: trackObj.bpm || 128 }, step: 0, hi: kind === 'boss' };
    session = s;
    lastTrackId = trackObj.id;
    recordHistory(trackObj.id);

    decodeTrackBuffer(trackObj).then((buf) => {
      s.decoding = false;
      if (audioPlaySeq !== mySeq || session !== s) return;
      if (!buf) {
        mp3Failed[trackObj.url || trackObj.id] = true;
        session = null;
        if (request && !tfSession && !bgmUserPaused) startSynthTrack(request.kind || 'battle', request.mapId || 'mountains');
        return;
      }
      s.buffer = buf;
      launchBufferPlayback(s, 0);
    });
    return true;
  }

  function startSynthTrack(kind, mapId) {
    if (!bgmCtx) initBgm();
    if (!bgmCtx) return;
    const T = buildTheme(kind, mapId);
    const id = 'synth:' + T.key;
    if (session && !session.isMp3 && session.key === id && !bgmUserPaused) return;
    killAllBgm();
    bgmUserPaused = false;
    paused = false;
    const s = { key: id, label: 'Synth: ' + T.key.toUpperCase(), isMp3: false, T, gain: bgmCtx.createGain(), step: 0, nextTime: bgmCtx.currentTime + .06, hi: T.boss || intensity >= .6, timer: null, ambNodes: [] };
    s.gain.gain.setValueAtTime(tfSession ? 0.0001 : 1, bgmCtx.currentTime);
    s.gain.connect(bgmBus);
    session = s;
    lastTrackId = id;
    recordHistory(id);
    ACTIVE_SYNTHS.add(s);
    startAmbience(s);
    s.timer = setInterval(() => pump(s, false), 25);
  }

  function resolvePlaylistIds() {
    const cfg = getBGMSettings();
    const validIds = new Set(getTrackList().map(t => t.id));
    const list = (cfg.playlist || []).filter(id => validIds.has(id));
    return list.length ? list : MP3_TRACKS.map(t => t.id);
  }

  function pickRandomBattleTrack(mapId) {
    const validMp3 = [...MP3_TRACKS, ...CUSTOM_BGM].filter(t => !mp3Failed[t.url] || (window.SE_AUDIO_DATA && window.SE_AUDIO_DATA[t.id]));
    const pool = [
      ...validMp3.map(t => ({ kind: 'mp3', obj: t, id: t.id })),
      ...ANIME_SONGS.map(t => ({ kind: 'synth', mapId: t.id, id: 'synth:' + t.id })),
      { kind: 'synth', mapId: mapId || 'mountains', id: 'synth:' + (mapId || 'mountains') }
    ];
    const filtered = pool.length > 1 ? pool.filter(p => p.id !== lastTrackId) : pool;
    const mp3Choices = filtered.filter(p => p.kind === 'mp3');
    if (mp3Choices.length && (Math.random() < 0.50 || filtered.length === mp3Choices.length)) {
      return mp3Choices[Math.floor(Math.random() * mp3Choices.length)];
    }
    return filtered[Math.floor(Math.random() * filtered.length)];
  }

  function startTrackByIdInternal(id, kind, mapId, loopSingle) {
    kind = kind || (request && request.kind) || 'battle';
    mapId = mapId || (request && request.mapId) || 'mountains';
    if (!bgmCtx) initBgm();
    if (id.startsWith('mp3:') || id.startsWith('custom:')) {
      const t = [...MP3_TRACKS, ...CUSTOM_BGM].find(x => x.id === id);
      if (t && startMp3Track(t, kind === 'home' ? 'battle' : kind, loopSingle)) return true;
    } else if (id === 'synth:map') {
      startSynthTrack(kind === 'home' ? 'battle' : kind, mapId); return true;
    } else if (id.startsWith('synth:')) {
      startSynthTrack(kind === 'home' ? 'battle' : kind, id.slice(6)); return true;
    }
    return false;
  }

  function startBGM(kind, mapId, forceSynth) {
    kind = kind || 'home';
    if (kind === 'home') stopTransform(true);
    request = { kind, mapId: mapId || (request && request.mapId) || 'mountains' };
    paused = false;
    bgmUserPaused = false;
    init();
    if (bgmCtx && bgmCtx.state !== 'running' && isSoundAllowed()) bgmCtx.resume().catch(() => {});
    loadSavedVolumes();
    if (bgmBus && bgmCtx) bgmBus.gain.setTargetAtTime(bgmBase * 0.78, bgmCtx.currentTime, 0.04);
    if (sfxGain && sfxCtx) sfxGain.gain.setTargetAtTime(sfxBase * 2.7, sfxCtx.currentTime, 0.04);

    const cfg = getBGMSettings();
    if (forceSynth) { startSynthTrack(kind, request.mapId); return; }

    // If an MP3/custom track is already actively playing cleanly, keep it playing seamlessly across Lobby <-> Battle!
    if (session && session.isMp3 && (activeBufSrc || session.decoding) && !tfSession) {
      syncBgmGain();
      return;
    }

    if (cfg.mode === 'single') {
      if (startTrackByIdInternal(cfg.track, kind === 'home' ? 'battle' : kind, request.mapId, true)) return;
    }

    if (cfg.mode === 'playlist') {
      const pl = resolvePlaylistIds();
      let idx = cfg.shuffle ? Math.floor(Math.random() * pl.length) : (playlistCursor % pl.length);
      if (cfg.shuffle && pl.length > 1 && pl[idx] === lastTrackId) idx = (idx + 1) % pl.length;
      playlistCursor = (idx + 1) % pl.length;
      if (startTrackByIdInternal(pl[idx], kind === 'home' ? 'battle' : kind, request.mapId, pl.length === 1)) return;
    }

    const pick = pickRandomBattleTrack(request.mapId);
    if (pick.kind === 'mp3' && startMp3Track(pick.obj, kind === 'home' ? 'battle' : kind, false)) return;
    startSynthTrack(kind, pick.mapId || request.mapId);
  }

  function nextTrack(silent) {
    const k = (request && request.kind) || 'battle';
    const m = (request && request.mapId) || 'mountains';
    const cfg = getBGMSettings();
    if (cfg.mode === 'playlist') {
      const pl = resolvePlaylistIds();
      let idx = cfg.shuffle ? Math.floor(Math.random() * pl.length) : (playlistCursor % pl.length);
      if (cfg.shuffle && pl.length > 1 && pl[idx] === lastTrackId) idx = (idx + 1) % pl.length;
      playlistCursor = (idx + 1) % pl.length;
      if (startTrackByIdInternal(pl[idx], k, m, pl.length === 1)) return getCurrentTrack();
    }
    const pick = pickRandomBattleTrack(m);
    if (pick.kind === 'mp3' && startMp3Track(pick.obj, k === 'home' ? 'battle' : k, cfg.mode === 'single')) {
      return getCurrentTrack();
    }
    startSynthTrack(k === 'home' ? 'battle' : k, pick.mapId || m);
    return getCurrentTrack();
  }

  function prevTrack() {
    const k = (request && request.kind) || 'battle';
    const m = (request && request.mapId) || 'mountains';
    if (trackHistory.length >= 2) {
      trackHistory.pop();
      const prevId = trackHistory.pop();
      if (prevId && startTrackByIdInternal(prevId, k, m, getBGMSettings().mode === 'single')) {
        return getCurrentTrack();
      }
    }
    return nextTrack(true);
  }

  function toggleBgmPause() {
    if (!session) { nextTrack(true); return false; }
    bgmUserPaused = !bgmUserPaused;
    if (session.isMp3) {
      if (bgmUserPaused) {
        if (activeBufSrc && bgmCtx && session.buffer) {
          activeBufOffset = (bgmCtx.currentTime - activeBufStartCtx) % (session.buffer.duration || 60);
        }
        stopBufSource();
      } else {
        launchBufferPlayback(session, activeBufOffset);
      }
    } else if (session.gain && bgmCtx) {
      session.gain.gain.setTargetAtTime(bgmUserPaused ? 0.0001 : 1, bgmCtx.currentTime, 0.05);
    }
    return bgmUserPaused;
  }

  function applyBGMConfig() {
    if (tfSession) return;
    killAllBgm();
    if (!request || request.kind === 'home') {
      const cfg = getBGMSettings();
      if (cfg.mode === 'single') startTrackByIdInternal(cfg.track, 'battle', 'mountains', true);
      else if (cfg.mode === 'playlist') {
        const pl = resolvePlaylistIds();
        playlistCursor = 0;
        startTrackByIdInternal(pl[0], 'battle', 'mountains', pl.length === 1);
      } else startBGM('battle', 'mountains');
      return;
    }
    startBGM(request.kind, request.mapId);
  }

  function getCurrentTrack() {
    if (tfSession) return 'Awaken: ' + tfSession.key.replace('tf:', '').toUpperCase();
    if (session && session.label) return (bgmUserPaused ? '⏸ ' : '') + session.label;
    return 'None';
  }
  function getCurrentTrackId() {
    if (tfSession) return tfSession.key;
    return session ? session.key : null;
  }
  function getPlaylist() {
    return getBGMSettings().playlist.slice();
  }
  function togglePlaylistTrack(id) {
    if (!window.SE || !SE.save || !SE.save.settings) return [];
    const cur = Array.isArray(SE.save.settings.bgmPlaylist) ? SE.save.settings.bgmPlaylist.slice() : ['mp3:theme','mp3:phonk','mp3:rock','mp3:cyber'];
    const i = cur.indexOf(id);
    if (i >= 0) cur.splice(i, 1);
    else cur.push(id);
    SE.save.settings.bgmPlaylist = cur;
    SE.SaveManager.save(SE.save);
    return cur;
  }

  /* ---- Hero Transformation Aura SFX (Runs on sfxCtx like Skills — NEVER stops, ducks, or blocks BGM!) ---- */
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12); // MIDI note -> Hz
  function startTransform(charId) {
    if (!sfxCtx) { if (!initSfx()) return; }
    if (!sfxCtx || !isSoundAllowed()) return;
    if (sfxCtx.state !== 'running') sfxCtx.resume().catch(() => {});
    if (sfxCtx.state !== 'running') return;
    const T = buildTransformTheme(charId);
    const rootMidi = (T && T.root) ? T.root : 45;
    const baseHz = mtof(rootMidi + 12);
    const fifthHz = mtof(rootMidi + 19);
    const octHz = mtof(rootMidi + 24);
    const t = sfxCtx.currentTime + 0.01;
    // Layered skill-style awakening burst on sfxCtx (main BGM on bgmCtx continues uninterrupted!)
    chordVoice(baseHz, 'sawtooth', t, 0.72, 0.19, sfxGain, { slide: fifthHz, lp: 2400, spread: 14, rev: 0.34 });
    noiseHit(t + 0.06, 0.44, 0.20, 'bandpass', 1900, sfxGain, { sweep: 4600, rev: 0.30 });
    [baseHz, fifthHz, octHz, mtof(rootMidi + 28)].forEach((freq, i) => {
      fmPluck(freq, 2.0, 1.4, t + 0.10 + i * 0.055, 0.55, 0.11, sfxGain, 0.36);
    });
    voice(baseHz * 0.5, 'sine', t, 0.65, 0.24, sfxGain, { slide: baseHz * 0.75 });
  }

  function stopTransform(silent) {
    if (tfSession) killTfSync();
  }

  function setMap(mapId) {
    if (!request || request.kind === 'home') return;
    request.mapId = mapId;
    if (tfSession) return;
    const cfg = getBGMSettings();
    if (cfg.mode === 'single' && cfg.track === 'synth:map') startSynthTrack(request.kind, mapId);
  }
  function stopBGM(clearRequest) {
    stopTransform(true);
    killAllBgm();
    if (clearRequest !== false) request = null;
  }
  function setIntensity(v) {
    intensity = Math.max(0, Math.min(1, v || 0));
    if (session) session.hi = (session.T && session.T.boss) || intensity >= .6;
    // Never mutate activeBufSrc.playbackRate per-frame (causes resampler glitches on mobile!)
  }

  function stinger(kind) {
    if (!sfxCtx) initSfx();
    if (!sfxCtx || !isSoundAllowed()) return;
    if (sfxCtx.state !== 'running') sfxCtx.resume().catch(() => {});
    killTfSync();
    // Gently dip BGM during the 2.1s Victory/Defeat fanfare on bgmCtx while fanfare plays on sfxCtx
    stingerUntil = Date.now() + 2150;
    syncBgmGain();
    const t = sfxCtx.currentTime + .04, d = sfxGain;
    if (kind === 'victory') {
      [261.63, 329.63, 392.00, 523.25].forEach((f, n) => chordVoice(f, 'sawtooth', t + n * .11, n === 3 ? 1.85 : .36, .16, d, { lp: 2400, spread: 10, rev: .38 }));
      [523.25, 659.25, 783.99, 1046.5].forEach((f, n) => fmPluck(f, 2.0, 1.4, t + .44 + n * .07, 1.5, .14, d, .45));
      voice(130.81, 'sine', t, 2.0, .32, d);
      noiseHit(t + .35, 1.1, .14, 'highpass', 5800, d, { rev: .35 });
    } else {
      [293.66, 261.63, 233.08, 196.00].forEach((f, n) => chordVoice(f, 'sawtooth', t + n * .24, .75, .13, d, { lp: 980, spread: 8, rev: .4 }));
      voice(98.0, 'sine', t, 2.3, .36, d, { slide: 42 });
      fmPluck(196.0, 2.0, 2.6, t + .08, 2.2, .12, d, .48);
    }
  }

  /* ---- All Player, Skill, Combat, Hazard & Pad SFX run exclusively on sfxCtx ---- */
  const SFX = {
    click: () => { const t = sfxCtx.currentTime; voice(620, 'triangle', t, .055, .16, sfxGain, { slide: 940 }); },
    jump:  (air) => { const t = sfxCtx.currentTime; voice(air ? 360 : 210, 'sine', t, .11, .18, sfxGain, { slide: air ? 720 : 480 }); noiseHit(t, .06, .06, 'highpass', 2400, sfxGain); },
    dash:  () => { const t = sfxCtx.currentTime; noiseHit(t, .16, .28, 'bandpass', 2400, sfxGain, { sweep: 620, rev: .12 }); voice(420, 'triangle', t, .1, .12, sfxGain, { slide: 140 }); },
    slash: (heavy) => { const t = sfxCtx.currentTime; noiseHit(t, heavy ? .22 : .13, heavy ? .30 : .20, 'bandpass', heavy ? 900 : 2200, sfxGain, { q: heavy ? 1.8 : 2.6, sweep: heavy ? 220 : 520, rev: .14 }); voice(heavy ? 210 : 380, 'sawtooth', t, heavy ? .14 : .08, heavy ? .14 : .08, sfxGain, { slide: heavy ? 60 : 120, lp: 1600 }); },
    basicHit: (combo) => { const t = sfxCtx.currentTime, b = Math.pow(1.025, Math.min(combo || 1, 14)); voice(200 * b, 'triangle', t, .09, .30, sfxGain, { slide: 55 }); noiseHit(t, .065, .24, 'bandpass', 1500, sfxGain); },
    heavyHit: (combo) => { const t = sfxCtx.currentTime, b = Math.pow(1.02, Math.min(combo || 1, 12)); voice(160 * b, 'sawtooth', t, .16, .34, sfxGain, { slide: 38, lp: 1100 }); voice(95, 'sine', t, .18, .30, sfxGain, { slide: 36 }); noiseHit(t, .11, .28, 'bandpass', 1100, sfxGain, { rev: .15 }); },
    critHit: (combo) => { const t = sfxCtx.currentTime, b = Math.pow(1.02, Math.min(combo || 1, 12)); voice(320 * b, 'sawtooth', t, .13, .32, sfxGain, { slide: 62, lp: 2200 }); fmPluck(980 * b, 1.5, 2.2, t + .01, .22, .20, sfxGain, .24); noiseHit(t, .11, .30, 'bandpass', 2600, sfxGain, { rev: .18 }); },
    clang: (pitch) => { const t = sfxCtx.currentTime, p = pitch || 1; fmPluck(680 * p, 2.41, 2.8, t, .24, .18, sfxGain, .25); noiseHit(t, .06, .14, 'highpass', 3800, sfxGain); },
    hurt: () => { const t = sfxCtx.currentTime; voice(150, 'square', t, .12, .20, sfxGain, { slide: 70, lp: 900 }); noiseHit(t, .09, .22, 'lowpass', 700, sfxGain); },
    stun: () => { const t = sfxCtx.currentTime; [1568, 1318, 1760].forEach((f, i) => voice(f, 'triangle', t + i * .08, .12, .13, sfxGain, { slide: f * .92, rev: .25 })); },
    parry: () => { const t = sfxCtx.currentTime; fmPluck(1174, 1.5, 3.0, t, .42, .24, sfxGain, .38); voice(1760, 'triangle', t + .015, .18, .20, sfxGain, { slide: 2349, rev: .3 }); noiseHit(t, .09, .24, 'highpass', 4200, sfxGain, { rev: .22 }); },
    guardBreak: () => { const t = sfxCtx.currentTime; noiseHit(t, .28, .36, 'highpass', 3200, sfxGain, { sweep: 480, rev: .32 }); [880, 620, 410, 260].forEach((f, i) => fmPluck(f, 2.7, 2.0, t + i * .025, .24, .14, sfxGain, .25)); voice(140, 'sawtooth', t, .28, .30, sfxGain, { slide: 38, lp: 900 }); },
    comboBreaker: () => { const t = sfxCtx.currentTime; voice(180, 'sawtooth', t, .32, .30, sfxGain, { slide: 620, lp: 1800, rev: .28 }); noiseHit(t, .26, .32, 'bandpass', 1800, sfxGain, { sweep: 4200, rev: .28 }); fmPluck(1046, 1.5, 1.8, t + .05, .36, .18, sfxGain, .34); },
    shadowStep: () => { const t = sfxCtx.currentTime; noiseHit(t, .28, .22, 'bandpass', 600, sfxGain, { sweep: 3800, att: .06, rev: .28 }); voice(520, 'sine', t, .22, .16, sfxGain, { slide: 180, rev: .25 }); },
    ko: () => { const t = sfxCtx.currentTime; noiseHit(t, .18, .36, 'highpass', 2800, sfxGain, { sweep: 420, rev: .35 }); voice(190, 'sawtooth', t, .48, .36, sfxGain, { slide: 34, lp: 1100, rev: .3 }); voice(110, 'sine', t, .65, .42, sfxGain, { slide: 30 }); fmPluck(880, 2.0, 2.4, t + .04, .55, .18, sfxGain, .4); },
    koBoss: () => { const t = sfxCtx.currentTime; noiseHit(t, .35, .42, 'highpass', 3000, sfxGain, { sweep: 360, rev: .48 }); voice(220, 'sawtooth', t, .75, .40, sfxGain, { slide: 32, lp: 1400, rev: .4 }); voice(105, 'sine', t, 1.1, .48, sfxGain, { slide: 28 }); [523.25, 783.99, 1046.5].forEach((f, i) => fmPluck(f, 2.0, 2.2, t + .08 + i * .06, 1.1, .16, sfxGain, .48)); },
    skill1: () => { const t = sfxCtx.currentTime; noiseHit(t, .20, .30, 'bandpass', 3000, sfxGain, { sweep: 750, rev: .22 }); voice(640, 'sawtooth', t, .18, .20, sfxGain, { slide: 180, lp: 2400 }); fmPluck(880, 2.0, 1.5, t, .24, .12, sfxGain, .25); },
    skill2: () => { const t = sfxCtx.currentTime; [0, .075, .15].forEach((dl, n) => { noiseHit(t + dl, .11, .26, 'bandpass', 2400 + n * 650, sfxGain, { rev: .16 }); voice(480 + n * 160, 'sawtooth', t + dl, .09, .18, sfxGain, { slide: 130, lp: 2200 }); }); },
    ult: () => { const t = sfxCtx.currentTime; voice(140, 'sawtooth', t, .65, .38, sfxGain, { slide: 40, lp: 1600, rev: .36 }); voice(85, 'sine', t, .75, .40, sfxGain, { slide: 32 }); noiseHit(t + .05, .48, .36, 'lowpass', 1900, sfxGain, { rev: .34 }); [.04, .13, .22, .31].forEach((dl, n) => fmPluck(780 + n * 140, 2.0, 2.2, t + dl, .18, .16, sfxGain, .28)); },
    transform: () => { const t = sfxCtx.currentTime; chordVoice(180, 'sawtooth', t, .62, .26, sfxGain, { slide: 540, lp: 2200, spread: 12, rev: .38 }); noiseHit(t + .10, .42, .24, 'bandpass', 2200, sfxGain, { sweep: 4800, rev: .34 }); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => fmPluck(f, 2.0, 1.5, t + .18 + i * .05, .55, .11, sfxGain, .4)); },
    gong: () => { const t = sfxCtx.currentTime; fmPluck(146.8, 2.41, 3.2, t, 1.8, .28, sfxGain, .5); voice(73.4, 'sine', t, 1.6, .32, sfxGain, { slide: 58 }); },
    heal: () => { const t = sfxCtx.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => fmPluck(f, 1.5, 1.0, t + i * .055, .45, .13, sfxGain, .34)); },
    lightning: () => { const t = sfxCtx.currentTime; voice(1100, 'sawtooth', t, .15, .16, sfxGain, { slide: 95 }); noiseHit(t, .18, .24, 'highpass', 3400, sfxGain, { sweep: 520, rev: .25 }); },
    victory: () => stinger('victory'), defeat: () => stinger('defeat'),
    fxMeteor: () => { const t = sfxCtx.currentTime; voice(180, 'sawtooth', t, .42, .34, sfxGain, { slide: 36, lp: 900, rev: .3 }); noiseHit(t, .45, .36, 'lowpass', 1200, sfxGain, { sweep: 140, rev: .35 }); },
    fxTsunami: () => { const t = sfxCtx.currentTime; noiseHit(t, 1.2, .34, 'bandpass', 500, sfxGain, { sweep: 1400, att: .15, rev: .38 }); voice(90, 'sine', t, 1.0, .26, sfxGain, { slide: 45 }); },
    fxThunder: () => { const t = sfxCtx.currentTime; noiseHit(t, .12, .36, 'highpass', 3800, sfxGain); noiseHit(t + .04, .95, .36, 'lowpass', 420, sfxGain, { sweep: 60, att: .02, rev: .42 }); voice(950, 'sawtooth', t, .12, .18, sfxGain, { slide: 110 }); },
    fxLaser: () => { const t = sfxCtx.currentTime; voice(1600, 'sawtooth', t, .28, .20, sfxGain, { slide: 280, lp: 3200, rev: .24 }); noiseHit(t, .22, .18, 'bandpass', 2800, sfxGain); },
    fxTornado: () => { const t = sfxCtx.currentTime; noiseHit(t, .85, .24, 'bandpass', 650, sfxGain, { sweep: 1800, att: .12, rev: .3 }); },
    fxGravity: () => { const t = sfxCtx.currentTime; voice(260, 'sine', t, .65, .28, sfxGain, { slide: 55, vib: 10, rev: .38 }); voice(520, 'triangle', t, .55, .12, sfxGain, { slide: 110 }); },
    fxIceFall: () => { const t = sfxCtx.currentTime; fmPluck(1568, 2.4, 2.2, t, .35, .18, sfxGain, .3); noiseHit(t, .14, .22, 'highpass', 3600, sfxGain); },
    fxBladeWind: () => { const t = sfxCtx.currentTime; noiseHit(t, .32, .26, 'bandpass', 2400, sfxGain, { sweep: 700, rev: .24 }); voice(720, 'triangle', t, .18, .12, sfxGain, { slide: 240 }); },
    padWind: () => { const t = sfxCtx.currentTime; noiseHit(t, .4, .3, 'bandpass', 400, sfxGain, { sweep: 2600, att: .05, rev: .2 }); voice(300, 'sine', t, .3, .15, sfxGain, { slide: 900 }); },
    padSpring: () => { const t = sfxCtx.currentTime; voice(180, 'sawtooth', t, .32, .2, sfxGain, { slide: 1100, vib: 24, lp: 2500 }); voice(900, 'square', t + .05, .2, .08, sfxGain, { slide: 1800 }); },
    padHalo: () => { const t = sfxCtx.currentTime; [880, 1318.5, 1760].forEach((f, n) => fmPluck(f, 2.0, 1.2, t + n * .06, 1.0, .12, sfxGain, .35)); },
    padShroom: () => { const t = sfxCtx.currentTime; voice(130, 'sine', t, .25, .3, sfxGain, { slide: 420 }); noiseHit(t, .18, .14, 'lowpass', 900, sfxGain); },
    padGrav: () => { const t = sfxCtx.currentTime; voice(700, 'sine', t, .6, .2, sfxGain, { slide: 120, vib: 14, rev: .3 }); voice(1400, 'triangle', t, .5, .06, sfxGain, { slide: 300 }); },
    padSmoke: () => { const t = sfxCtx.currentTime; noiseHit(t, .5, .26, 'lowpass', 1100, sfxGain, { sweep: 250, rev: .22 }); voice(320, 'sine', t, .3, .14, sfxGain, { slide: 90 }); },
    padPrism: () => { const t = sfxCtx.currentTime; [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, n) => fmPluck(f, 2.0, 1.3, t + n * .04, .4, .11, sfxGain, .32)); },
    padRod: () => { const t = sfxCtx.currentTime; for (let k = 0; k < 8; k++) voice(180 + k * 90, 'sawtooth', t + k * .05, .05, .09, sfxGain, { lp: 2400 }); noiseHit(t, .4, .1, 'highpass', 4000, sfxGain, { att: .3 }); },
    padThunder: () => { const t = sfxCtx.currentTime; noiseHit(t, .1, .3, 'highpass', 3500, sfxGain); noiseHit(t + .05, .95, .34, 'lowpass', 420, sfxGain, { sweep: 65, att: .03, rev: .38 }); },
    padSlide: () => { const t = sfxCtx.currentTime; noiseHit(t, .26, .12, 'highpass', 3500, sfxGain, { sweep: 1400, att: .06 }); },
    padTide: () => { const t = sfxCtx.currentTime; noiseHit(t, .7, .14, 'lowpass', 400, sfxGain, { sweep: 1400, att: .3, rev: .2 }); },
    padBrim: () => { const t = sfxCtx.currentTime; voice(95, 'sine', t, .2, .22, sfxGain, { slide: 55 }); noiseHit(t, .12, .12, 'bandpass', 700, sfxGain); },
    padSoul: () => { const t = sfxCtx.currentTime; voice(330, 'triangle', t, .5, .14, sfxGain, { slide: 170, vib: 7, rev: .28 }); voice(335, 'sine', t, .5, .1, sfxGain, { slide: 175, vib: 6 }); },
    padVentWarn: () => { const t = sfxCtx.currentTime; noiseHit(t, .6, .2, 'lowpass', 160, sfxGain, { att: .25 }); voice(70, 'sawtooth', t, .55, .12, sfxGain, { slide: 100, lp: 200 }); },
    padVent: () => { const t = sfxCtx.currentTime; noiseHit(t, .7, .38, 'lowpass', 900, sfxGain, { sweep: 120, att: .02, rev: .28 }); voice(130, 'sawtooth', t, .5, .3, sfxGain, { slide: 40, lp: 500 }); },
    padSpikeWarn: () => { const t = sfxCtx.currentTime; voice(1500, 'square', t, .04, .08, sfxGain); voice(1500, 'square', t + .12, .04, .08, sfxGain); },
    padSpike: () => { const t = sfxCtx.currentTime; noiseHit(t, .12, .3, 'highpass', 4500, sfxGain); voice(900, 'square', t, .14, .2, sfxGain, { slide: 280 }); }
  };

  const snap = (t, hz, dur, vol, sweep) => noiseHit(t, dur, vol, 'bandpass', hz, sfxGain, { q: 1.1, sweep: sweep || hz * 0.5 });
  const tone = (t, hz, to, dur, vol, type) => voice(hz, type || 'square', t, dur, vol, sfxGain, { slide: to, lp: 3800 });
  const BITE = {
    basicHit: t => { snap(t, 1700, .06, .38); tone(t, 520, 210, .07, .14); },
    heavyHit: t => { snap(t, 1200, .11, .46); tone(t, 420, 140, .13, .2); },
    critHit: t => { snap(t, 2600, .08, .42); tone(t, 1250, 420, .11, .18); tone(t + .05, 1900, 900, .09, .12, 'triangle'); },
    slash: (t, heavy) => snap(t + .015, heavy ? 2600 : 3800, heavy ? .14 : .09, .24, 1200),
    hurt: t => { tone(t, 440, 230, .14, .22, 'sawtooth'); snap(t, 950, .07, .22); },
    stun: t => tone(t + .24, 990, 1480, .12, .12, 'triangle'),
    jump: t => tone(t, 380, 760, .09, .12, 'triangle'),
    dash: t => snap(t, 1500, .12, .24, 3600),
    ko: t => { snap(t, 900, .3, .4, 250); tone(t, 600, 120, .35, .2, 'sawtooth'); }
  };

  function playCustomSfxEntry(entry) {
    if (!entry) return false;
    if (entry.buffer && sfxCtx && sfxGain) {
      try {
        const src = sfxCtx.createBufferSource();
        src.buffer = entry.buffer;
        const g = sfxCtx.createGain();
        g.gain.value = 0.85;
        src.connect(g); g.connect(sfxGain);
        src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (e) {} };
        src.start(0);
        return true;
      } catch (e) {}
    }
    return false;
  }

  function play(name, arg) {
    if (!sfxCtx) { if (!initSfx()) return; }
    if (!isSoundAllowed()) return;
    wakeSfx();
    const now = performance.now();
    if (lastSfxTime[name] && (now - lastSfxTime[name]) < SFX_COOLDOWN_MS) return;
    lastSfxTime[name] = now;
    if (CUSTOM_SFX[name] && playCustomSfxEntry(CUSTOM_SFX[name])) return;
    if (sfxCtx.state !== 'running') return;
    if (SFX[name]) SFX[name](arg);
    if (BITE[name]) BITE[name](sfxCtx.currentTime, arg);
  }

  /* ---- IndexedDB Persistence for User Custom BGM & SFX Patches ---- */
  let customDbPromise = null;
  function openCustomDb() {
    if (customDbPromise) return customDbPromise;
    customDbPromise = new Promise((resolve) => {
      if (!window.indexedDB) { resolve(null); return; }
      try {
        const req = indexedDB.open('SE_CustomAudioDB', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('bgm')) db.createObjectStore('bgm', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('sfx')) db.createObjectStore('sfx', { keyPath: 'slot' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return customDbPromise;
  }

  async function decodeSfxBlob(entry) {
    if (!entry || !entry.blob) return;
    try {
      const ac = initSfx();
      if (!ac) return;
      const arr = await entry.blob.arrayBuffer();
      entry.buffer = await ac.decodeAudioData(arr.slice(0));
    } catch (e) {}
  }

  async function loadSavedCustomAudio() {
    const db = await openCustomDb();
    if (!db) return;
    try {
      await new Promise(res => {
        const tx = db.transaction('bgm', 'readonly').objectStore('bgm').getAll();
        tx.onsuccess = () => {
          (tx.result || []).forEach(r => {
            if (r && r.blob && !CUSTOM_BGM.some(x => x.id === r.id)) {
              CUSTOM_BGM.push({ id: r.id, label: r.label, url: URL.createObjectURL(r.blob), blob: r.blob, bpm: 128, isCustom: true });
            }
          });
          res();
        };
        tx.onerror = () => res();
      });
      await new Promise(res => {
        const tx = db.transaction('sfx', 'readonly').objectStore('sfx').getAll();
        tx.onsuccess = () => {
          (tx.result || []).forEach(r => {
            if (r && r.slot && r.blob) {
              const entry = { name: r.name, blob: r.blob, url: URL.createObjectURL(r.blob), buffer: null };
              CUSTOM_SFX[r.slot] = entry;
              decodeSfxBlob(entry);
            }
          });
          res();
        };
        tx.onerror = () => res();
      });
    } catch (e) {}
  }
  loadSavedCustomAudio();

  async function addCustomBgmFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    const db = await openCustomDb();
    for (const f of files) {
      const id = 'custom:bgm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const cleanName = f.name.replace(/\.[^/.]+$/, '').slice(0, 32);
      const label = '🎵 ' + cleanName + ' (Custom)';
      const url = URL.createObjectURL(f);
      CUSTOM_BGM.push({ id, label, url, blob: f, bpm: 128, isCustom: true });
      if (db) {
        try { db.transaction('bgm', 'readwrite').objectStore('bgm').put({ id, label, blob: f }); } catch (e) {}
      }
    }
    return getCustomBgmList();
  }

  async function removeCustomBgm(id) {
    const idx = CUSTOM_BGM.findIndex(x => x.id === id);
    if (idx >= 0) {
      try { URL.revokeObjectURL(CUSTOM_BGM[idx].url); } catch (e) {}
      CUSTOM_BGM.splice(idx, 1);
    }
    const db = await openCustomDb();
    if (db) { try { db.transaction('bgm', 'readwrite').objectStore('bgm').delete(id); } catch (e) {} }
    if (session && session.key === id) nextTrack(true);
    return getCustomBgmList();
  }

  function getCustomBgmList() {
    return CUSTOM_BGM.map(t => ({ id: t.id, label: t.label }));
  }

  function playTrackById(id) {
    if (!request) request = { kind: 'battle', mapId: 'mountains' };
    const cfg = getBGMSettings();
    startTrackByIdInternal(id, request.kind === 'boss' ? 'boss' : 'battle', request.mapId || 'mountains', cfg.mode === 'single');
    return getCurrentTrack();
  }

  async function patchCustomSfx(slot, file) {
    if (!slot || !file) return false;
    if (CUSTOM_SFX[slot] && CUSTOM_SFX[slot].url) { try { URL.revokeObjectURL(CUSTOM_SFX[slot].url); } catch (e) {} }
    const entry = { name: file.name, blob: file, url: URL.createObjectURL(file), buffer: null };
    CUSTOM_SFX[slot] = entry;
    await decodeSfxBlob(entry);
    const db = await openCustomDb();
    if (db) { try { db.transaction('sfx', 'readwrite').objectStore('sfx').put({ slot, name: file.name, blob: file }); } catch (e) {} }
    return true;
  }

  async function clearCustomSfx(slot) {
    if (CUSTOM_SFX[slot]) {
      try { URL.revokeObjectURL(CUSTOM_SFX[slot].url); } catch (e) {}
      delete CUSTOM_SFX[slot];
    }
    const db = await openCustomDb();
    if (db) { try { db.transaction('sfx', 'readwrite').objectStore('sfx').delete(slot); } catch (e) {} }
    return true;
  }

  function getCustomSfxMap() {
    const out = {};
    Object.keys(CUSTOM_SFX).forEach(k => { out[k] = CUSTOM_SFX[k].name; });
    return out;
  }

  if (window.SE && SE.SFX) {
    const oldSfx = SE.SFX;
    SE.SFX = {
      ensure: () => init(),
      slash: (heavy) => play('slash', heavy), dash: () => play('dash'), jump: (air) => play('jump', air),
      hit: (heavy, crit, combo) => play(crit ? 'critHit' : (heavy ? 'heavyHit' : 'basicHit'), combo),
      clang: (pitch) => play('clang', pitch), parry: () => play('parry'), lightning: () => play('lightning'),
      skill: (pitch) => play(pitch && pitch > 1.2 ? 'skill2' : 'skill1'), heal: () => play('heal'),
      transform: () => play('transform'), gong: () => play('gong'), ko: (boss) => play(boss ? 'koBoss' : 'ko'),
      hurt: () => play('hurt'), stun: () => play('stun'),
      click: () => play('click'), victory: () => stinger('victory'), defeat: () => stinger('defeat')
    };
    Object.keys(oldSfx).forEach(k => { if (!SE.SFX[k]) SE.SFX[k] = oldSfx[k]; });
  }

  function info() {
    return {
      bgmState: bgmCtx && bgmCtx.state,
      sfxState: sfxCtx && sfxCtx.state,
      activeSfxVoices,
      key: tfSession ? tfSession.key : (session && session.key),
      track: getCurrentTrack(),
      mode: tfSession ? 'transform' : (session && session.isMp3 ? 'mp3' : 'synth'),
      bpm: tfSession ? tfSession.T.bpm : (session && session.T ? session.T.bpm : 0)
    };
  }

  return {
    bus: () => (initSfx() ? { ctx: sfxCtx, out: sfxGain } : null),
    info, init, startBGM, stopBGM, startTransform, stopTransform,
    nextTrack, prevTrack, toggleBgmPause, isBgmUserPaused: () => bgmUserPaused,
    applyBGMConfig, getTrackList, getCurrentTrack, getCurrentTrackId, playTrackById,
    getPlaylist, togglePlaylistTrack,
    addCustomBgmFiles, removeCustomBgm, getCustomBgmList,
    patchCustomSfx, clearCustomSfx, getCustomSfxMap,
    setMap, setIntensity, setPaused, stinger, play, setMute, syncSetting, setVolumes,
    isMuted: () => !isSoundAllowed()
  };
})();
