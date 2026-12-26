'use strict';
/* v16 beast animation: hand-picked frames per hero and form.
   - a calm standing frame with no slash or blast drawn into it
   - run loops that use matching drawings only
   - basic attacks use melee frames (wind-up, strike, follow-through), never a skill's beam or tornado
   - skill frames that are only an effect are drawn over the body instead of replacing it
   Frames are [row, index]; rows are s1 s2 s3 run, with b_ (beast) and h_ (hybrid). */
(function () {
  const H = {
    /*          idle per form                      run loop per form                      basic attacks per form: light1, light2, light3 */
    fenrir: { idle: [['s2', 0], ['run', 0], ['run', 0]], run: [[0, 1, 2], [0, 1, 2], [0, 1, 2, 3, 4, 5]],
      atk: [[['s2', 0, 's1', 3, 's1', 4], ['s2', 1, 's1', 1, 's1', 2], ['s2', 0, 's1', 0, 's1', 5]],
            [['run', 0, 's1', 1, 's1', 2], ['s1', 3, 's1', 4, 's1', 5], ['s3', 0, 's3', 1, 's3', 3]],
            [['s1', 0, 's1', 1, 's1', 3], ['s2', 0, 's2', 2, 's2', 3], ['s1', 2, 's1', 4, 's1', 5]]] },
    kraken: { idle: [['s1', 0], ['run', 0], ['run', 0]], run: [[2, 3, 4, 5], [1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]],
      atk: [[['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 4, 's1', 5], ['s1', 1, 's1', 3, 's1', 4]],
            [['s1', 0, 's1', 3, 's1', 4], ['s1', 1, 's1', 4, 's1', 5], ['s2', 1, 's2', 2, 's2', 3]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 3, 's1', 4], ['s1', 2, 's1', 4, 's1', 5]]] },
    ignis: { idle: [['s1', 0], ['s1', 0], ['s1', 0]], run: [[2, 3, 4, 5], [2, 3, 4, 5], [2, 3, 4, 5]],
      atk: [[['s1', 0, 's1', 1, 's1', 2], ['s2', 1, 's2', 2, 's2', 3], ['s2', 0, 's2', 4, 's2', 5]],
            [['s1', 0, 's1', 1, 's1', 2], ['s1', 3, 's1', 1, 's1', 2], ['s1', 0, 's1', 2, 's1', 5]],
            [['s1', 1, 's1', 3, 's1', 4], ['s1', 2, 's1', 4, 's1', 5], ['s1', 0, 's1', 3, 's1', 5]]] },
    nyx: { idle: [['s1', 0], ['s1', 0], ['s1', 0]], run: [[0, 1, 2], [3, 4, 5], [0, 1, 2]],
      atk: [[['s1', 0, 's1', 1, 's1', 2], ['s1', 1, 's1', 3, 's1', 4], ['s1', 0, 's1', 4, 's1', 5]],
            [['s1', 1, 's1', 3, 's1', 4], ['s1', 2, 's1', 4, 's1', 5], ['s1', 0, 's1', 3, 's1', 5]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 4, 's1', 5], ['s1', 1, 's1', 3, 's1', 4]]] },
    mantis: { idle: [['s1', 0], ['s1', 0], ['s2', 1]], run: [[1, 2, 3], [0, 1, 2, 3], [1, 2, 3]],
      atk: [[['s1', 1, 's1', 3, 's1', 4], ['s1', 1, 's1', 2, 's1', 3], ['s3', 2, 's3', 3, 's3', 4]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 2, 's1', 4], ['s1', 1, 's1', 3, 's1', 4]],
            [['s1', 1, 's1', 3, 's1', 4], ['s2', 1, 's2', 2, 's1', 3], ['s1', 2, 's1', 3, 's1', 4]]] },
    valkor: { idle: [['s1', 0], ['run', 0], ['s1', 0]], run: [[1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]],
      atk: [[['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 4, 's1', 5], ['s1', 1, 's1', 3, 's1', 4]],
            [['s1', 1, 's1', 3, 's1', 4], ['s1', 2, 's1', 4, 's1', 5], ['s1', 0, 's1', 3, 's1', 5]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 4, 's1', 5], ['s1', 1, 's1', 3, 's1', 4]]] },
    anubis: { idle: [['s1', 0], ['run', 0], ['s1', 0]], run: [[1, 2, 3, 4], [0, 1, 2, 3], [0, 1, 2, 3, 4, 5]],
      atk: [[['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 2, 's1', 4], ['s1', 1, 's1', 3, 's1', 5]],
            [['s1', 1, 's1', 3, 's1', 4], ['s2', 0, 's2', 2, 's2', 3], ['s1', 2, 's1', 3, 's1', 5]],
            [['s1', 1, 's1', 3, 's1', 4], ['s1', 2, 's1', 4, 's1', 5], ['s1', 1, 's1', 3, 's1', 5]]] },
    kodiak: { idle: [['s1', 0], ['s1', 0], ['s2', 0]], run: [[1, 2, 3, 4, 5], [0, 1, 2], [0, 1, 2, 3, 4, 5]],
      atk: [[['s1', 0, 's1', 1, 's1', 2], ['s1', 0, 's1', 2, 's1', 3], ['s1', 1, 's1', 4, 's1', 5]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 3, 's1', 4], ['s2', 0, 's2', 2, 's2', 3]],
            [['s1', 0, 's1', 1, 's1', 2], ['s1', 3, 's1', 4, 's1', 5], ['s1', 0, 's1', 2, 's1', 4]]] },
    aurelion: { idle: [['s1', 0], ['s1', 0], ['s1', 0]], run: [[2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4]],
      atk: [[['s1', 0, 's1', 1, 's1', 2], ['s1', 3, 's1', 4, 's1', 5], ['s1', 1, 's1', 2, 's1', 3]],
            [['s1', 0, 's1', 3, 's1', 4], ['s1', 1, 's1', 4, 's1', 5], ['s1', 2, 's1', 3, 's1', 5]],
            [['s1', 1, 's1', 2, 's1', 3], ['s1', 2, 's1', 3, 's1', 4], ['s1', 1, 's1', 3, 's1', 5]]] },
    arachna: { idle: [['s1', 0], ['run', 0], ['s1', 0]], run: [[1, 2, 3, 4], [0, 1, 2, 3], [0, 1, 2, 3, 4, 5]],
      atk: [[['s1', 1, 's1', 2, 's1', 3], ['s1', 0, 's1', 3, 's1', 4], ['s1', 1, 's1', 4, 's1', 5]],
            [['s1', 1, 's1', 2, 's1', 4], ['s1', 0, 's1', 3, 's1', 4], ['s1', 2, 's1', 3, 's1', 5]],
            [['s1', 2, 's1', 3, 's1', 4], ['s2', 1, 's2', 2, 's2', 3], ['s1', 1, 's1', 3, 's1', 4]]] }
  };
  /* effect-only drawings: shown on top of the body pose */
  const OVER = {
    fenrir: ['s3:4', 's3:5'], nyx: ['s3:5', 'b_s3:5', 'h_s3:4', 'h_s3:5'], valkor: ['s3:5', 'b_s2:3', 'b_s2:4', 'b_s2:5', 'b_s3:5'],
    anubis: ['s3:5', 'h_s3:5'], kodiak: ['b_s3:5', 'h_s2:5', 'h_s3:5'], aurelion: ['s3:5', 'b_s3:5', 'h_s3:5'], ignis: ['s3:5', 'b_s3:5', 'h_s3:5']
  };

  if (window.SE_BEAST_PACK && window.SE_BEAST_FIX) {
    Object.entries(SE_BEAST_FIX).forEach(([hid, rows]) => Object.entries(rows).forEach(([row, dx]) =>
      dx.forEach((v, i) => { SE_BEAST_PACK.heroes[hid].f[row][i][4] += v; })));
  }

  const PRE = ['', 'b_', 'h_'];
  const ease = t => t * t * (3 - 2 * t);
  const clamp01 = t => Math.max(0, Math.min(1, t));

  /* One call per screen frame: which drawing, plus a smooth offset, lean and stretch for that instant. */
  SE.BeastAnim = function (f, stage, tick) {
    const A = H[f.char.id];
    if (!A) return null;
    const p = PRE[stage], st = f.state || 'IDLE', over = OVER[f.char.id] || [];
    const idle = { row: p + A.idle[stage][0], i: A.idle[stage][1] };
    const out = { row: idle.row, i: idle.i, x: 0, y: 0, rot: 0, sx: 1, sy: 1, under: null };
    const breathe = () => { const b = Math.sin(tick * 0.065 + (f.uid || 0)); out.sy = 1 + b * 0.012; out.sx = 1 - b * 0.006; };
    if (st === 'KO') { out.rot = -1.35; return out; }
    if (f._tfAnim && f._tfAnim.t < 54 && stage === 1) { out.row = 'tf'; out.i = Math.min(5, f._tfAnim.t / 9 | 0); return out; }
    const loop = A.run[stage];
    if (st === 'DASH') {
      const t = f.stateFrame || 0;
      out.row = p + 'run'; out.i = loop[(t / 4 | 0) % loop.length];
      out.rot = 0.11 * ease(clamp01(t / 5)); out.sx = 1 + 0.05 * ease(clamp01(t / 5)); out.sy = 1 - 0.03 * ease(clamp01(t / 5));
      return out;
    }
    const a = f._act;
    if (a && a.t < a.dur && !(st === 'WALK' && a.t > 20)) {
      const t = a.t / a.dur;                       // wind-up and finish are held longer than the middle
      const cuts = [0.12, 0.24, 0.37, 0.55, 0.74, 1];
      const i = cuts.findIndex(c => t < c);
      out.row = p + a.slot; out.i = i < 0 ? 5 : i;
      if (over.includes(out.row + ':' + out.i)) {
        let b = out.i - 1; while (b > 0 && over.includes(out.row + ':' + b)) b--;
        out.under = { row: out.row, i: b };
      }
      const push = Math.sin(Math.PI * clamp01((t - 0.12) / 0.7));
      out.x = 8 * push - 4 * (t < 0.12 ? ease(t / 0.12) : clamp01(1 - (t - 0.12) / 0.1));
      out.rot = 0.04 * push;
      return out;
    }
    if (st === 'ATTACK') {
      const m = f.moves && f.moves[f.moveKey];
      const total = m ? Math.max(8, Math.round((m.st + m.ac + m.rc) / f.getCadenceScale())) : 24;
      const t = clamp01((f.stateFrame || 0) / total);
      const s = A.atk[stage][f.moveKey === 'light2' ? 1 : (f.moveKey === 'light3' ? 2 : 0)];
      const k = t < 0.26 ? 0 : (t < 0.55 ? 1 : (t < 0.86 ? 2 : -1));
      if (k >= 0) { out.row = p + s[k * 2]; out.i = s[k * 2 + 1]; }
      // lean back, snap forward, settle: moves every screen frame
      const wind = t < 0.26 ? ease(t / 0.26) : clamp01(1 - (t - 0.26) / 0.1);
      const hit = t < 0.26 ? 0 : (t < 0.45 ? ease(clamp01((t - 0.26) / 0.19)) : 1 - ease(clamp01((t - 0.45) / 0.55)));
      const big = f.moveKey === 'light3' ? 1.35 : 1;
      out.x = (-5 * wind + 13 * hit) * big; out.rot = (-0.05 * wind + 0.08 * hit) * big;
      out.sx = 1 + 0.03 * hit; out.sy = 1 - 0.02 * hit;
      return out;
    }
    if (st === 'HITSTUN') {
      const t = clamp01((f.stateFrame || 0) / 14);
      out.x = -7 * (1 - ease(t)); out.rot = -0.11 * (1 - ease(t)); return out;
    }
    if (st === 'BLOCK' || f.parryActiveTimer > 0) { out.x = -2; out.rot = -0.04; out.sy = 0.975; out.sx = 1.015; return out; }
    if (st === 'JUMP' || f.grounded === false) {
      const v = f.vy || 0;
      out.row = p + 'run'; out.i = loop[Math.min(loop.length - 1, v < -4 ? 0 : (v < 4 ? 1 : 2))];
      const s = Math.max(-1, Math.min(1, v / 14));
      out.sy = 1 + Math.abs(s) * 0.05; out.sx = 1 - Math.abs(s) * 0.03; out.rot = s * 0.07; return out;
    }
    if (st === 'WALK') {
      const step = stage === 1 ? 30 : 22, pos = (f._runDist || 0) / step;
      out.row = p + 'run'; out.i = loop[Math.floor(pos) % loop.length];
      const w = Math.sin(pos * Math.PI);
      out.y = -Math.abs(w) * 3; out.sy = 1 + (Math.abs(w) - 0.5) * 0.02; out.rot = 0.025; return out;
    }
    breathe();
    return out;
  };
})();
