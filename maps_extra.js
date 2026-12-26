'use strict';
/* ============================================================================
   SHADOW ECLIPSE v8.0 — 10 NEW NATURE-CHAINED MAPS & UNIQUE MECHANICS
   (maps_extra.js)
   Maps added (bringing total from 14 -> 24):
     15. space_belt     (Deep Space Belt — Zero-G + Meteors & Asteroids)
     16. time_rift      (Chrono Time Rift — Random Freeze / Rewind / Fast-Forward)
     17. metro_city     (Metro Collapse — Roads + Destructible Falling Buildings)
     18. navy_ocean     (Naval Carrier Ocean — Boats, Boat Blasts & Air Fighters)
     19. bio_abyss      (Bio-Reactor Abyss — Mutagen Acid Vents)
     20. mag_forge      (Magneto Forge — Electromagnetic Pull/Repel Pulses)
     21. mirage_oasis   (Mirage Oasis — Heat Mirage Gusts & Speed Currents)
     22. obsidian_forge (Obsidian Foundry — Molten Crucible Slag Pours)
     23. aether_temple  (Aether Temple — Gravity-Flip Monoliths)
     24. avalanche_peak (Glacial Avalanche — Rolling Snow Avalanche Walls)
   ============================================================================ */
(function () {
  window.SE = window.SE || {};
  SE.MAPS = SE.MAPS || [];

  const EXTRA_MAPS = [
    {
      id: 'space_belt', act: 15, icon: '🪐', name: 'Deep Space Belt', arch: 'space',
      sky: ['#02030a', '#090d24', '#1e1b4b'], orb: '#38bdf8', fg: '#070a1c', rock: '#334155', wood: '#475569', particle: '#e0f2fe', ground3d: 0x0f172a,
      gimmick: 'space_asteroids', padName: 'Derelict Station', padDesc: 'Zero-G float physics, broken pylons and gunships',
      fxName: 'Zero Gravity', fxDesc: 'Near-Zero Gravity (0.26x) for weightless combat around wreckage',
      fx: { gravityMult: 0.26, spdMult: 1.08, hazard: 'space_asteroids' }
    },
    {
      id: 'time_rift', act: 16, icon: '⏳', name: 'Chrono Time Rift', arch: 'time',
      sky: ['#09061a', '#1e1b4b', '#0d9488'], orb: '#5eead4', fg: '#13112b', rock: '#2dd4bf', wood: '#0f766e', particle: '#99f6e4', ground3d: 0x132a2e,
      gimmick: 'chrono_shift', padName: 'Temporal Flux', padDesc: 'Randomly triggers Time Freeze, Time Rewind, or Fast-Forward',
      fxName: 'Chrono Anomaly', fxDesc: 'Periodic Time Freeze, Rewind & Fast-Forward shifts + -15% Skill CD',
      fx: { cdMult: 0.85, hazard: 'chrono_shift' }
    },
    {
      id: 'metro_city', act: 17, icon: '🌆', name: 'Metro Collapse', arch: 'city',
      sky: ['#0f172a', '#334155', '#f97316'], orb: '#fde68a', fg: '#1e293b', rock: '#475569', wood: '#64748b', particle: '#cbd5e1', ground3d: 0x262f3d,
      gimmick: 'city_collapse', padName: 'Destructible City', padDesc: 'Attack buildings to crack & topple them onto enemies',
      fxName: 'Urban Warfare', fxDesc: 'Roads & destructible skyscrapers that fall with rubble shockwaves',
      fx: { atkMult: 1.08, hazard: 'city_collapse' }
    },
    {
      id: 'navy_ocean', act: 18, icon: '🚢', name: 'Naval Carrier Ocean', arch: 'navy',
      sky: ['#082f49', '#0369a1', '#bae6fd'], orb: '#f8fafc', fg: '#0c4a6e', rock: '#334155', wood: '#475569', particle: '#e0f2fe', ground3d: 0x1e3a5f,
      gimmick: 'navy_fleet', padName: 'Naval Strike', padDesc: 'Jump across gunboats, detonate hulls & dodge Air Fighter jets',
      fxName: 'Fleet Assault', fxDesc: 'Explosive naval boats & carrier-launched Air Fighter airstrikes',
      fx: { energyMult: 1.15, hazard: 'navy_fleet' }
    },
    {
      id: 'bio_abyss', act: 19, icon: '🧪', name: 'Bio-Reactor Abyss', arch: 'bio',
      sky: ['#02140c', '#064e3b', '#84cc16'], orb: '#bef264', fg: '#052e16', rock: '#14532d', wood: '#365314', particle: '#a3e635', ground3d: 0x10331c,
      gimmick: 'bio_vents', padName: 'Mutagen Vents', padDesc: 'Rising acid steam vents corrode foes & empower bio-strikes',
      fxName: 'Mutagen Surge', fxDesc: '+15% Lifesteal & periodic toxic bio-steam eruptions',
      fx: { lifestealBonus: 0.15, hazard: 'bio_vents' }
    },
    {
      id: 'mag_forge', act: 20, icon: '🧲', name: 'Magneto Forge', arch: 'magnet',
      sky: ['#09090b', '#27272a', '#3b82f6'], orb: '#93c5fd', fg: '#18181b', rock: '#3f3f46', wood: '#52525b', particle: '#60a5fa', ground3d: 0x22222c,
      gimmick: 'mag_pulse', padName: 'Polarity Pulse', padDesc: 'Alternating magnetic waves yank or blast all fighters across rails',
      fxName: 'Magnetic Flux', fxDesc: 'Periodic Pull/Repel electromagnetic waves & +15% Crit DMG',
      fx: { critDmgBonus: 0.15, hazard: 'mag_pulse' }
    },
    {
      id: 'mirage_oasis', act: 21, icon: '🌅', name: 'Mirage Oasis', arch: 'mirage',
      sky: ['#2e1065', '#c026d3', '#fbbf24'], orb: '#fef08a', fg: '#4a1d6e', rock: '#92400e', wood: '#b45309', particle: '#fde68a', ground3d: 0x7c4a1d,
      gimmick: 'mirage_gust', padName: 'Heat Mirage', padDesc: 'Shimmering heat currents boost speed & trigger mirage shockwaves',
      fxName: 'Mirage Haste', fxDesc: '+20% Move Speed & shimmering desert mirage bursts',
      fx: { spdMult: 1.20, dashCdMult: 0.80, hazard: 'mirage_gust' }
    },
    {
      id: 'obsidian_forge', act: 22, icon: '⚒️', name: 'Obsidian Foundry', arch: 'foundry',
      sky: ['#140505', '#450a0a', '#ea580c'], orb: '#fb923c', fg: '#1c0909', rock: '#44403c', wood: '#7c2d12', particle: '#fdba74', ground3d: 0x3b1810,
      gimmick: 'slag_pour', padName: 'Molten Crucible', padDesc: 'Overhead foundry crucibles pour blazing molten slag onto the floor',
      fxName: 'Forge Heat', fxDesc: '+20% Attack Damage & periodic molten slag pours',
      fx: { atkMult: 1.20, hazard: 'slag_pour' }
    },
    {
      id: 'aether_temple', act: 23, icon: '🏛️', name: 'Aether Temple', arch: 'aether',
      sky: ['#0c0a24', '#312e81', '#c084fc'], orb: '#e9d5ff', fg: '#1e1b4b', rock: '#4338ca', wood: '#6366f1', particle: '#d8b4fe', ground3d: 0x262259,
      gimmick: 'aether_lift', padName: 'Gravity Pillars', padDesc: 'Floating monoliths pulse anti-gravity beams & recharge Energy',
      fxName: 'Aether Drift', fxDesc: 'Light Gravity (0.62x) & +25% Form Energy charge',
      fx: { gravityMult: 0.62, energyMult: 1.25, hazard: 'aether_lift' }
    },
    {
      id: 'avalanche_peak', act: 24, icon: '🏔️', name: 'Glacial Avalanche', arch: 'avalanche',
      sky: ['#082f49', '#38bdf8', '#f1f5f9'], orb: '#ffffff', fg: '#1e3a5f', rock: '#64748b', wood: '#94a3b8', particle: '#f8fafc', ground3d: 0x6c8ca3,
      gimmick: 'snow_avalanche', padName: 'Snow Avalanche', padDesc: 'Massive snow avalanche walls thunder down the peak',
      fxName: 'Alpine Chill', fxDesc: 'Rolling snow avalanches & +15% Skill Damage',
      fx: { skillDmgMult: 1.15, hazard: 'snow_avalanche' }
    }
  ];

  EXTRA_MAPS.forEach(m => {
    if (!SE.MAPS.some(x => x.id === m.id)) SE.MAPS.push(m);
  });

  /* --------------------------------------------------------------------------
     2. NATURE-CHAINED 24-MAP WORLD GRAPH
        Tier 4 (Cosmic/Time/Aether): void <-> space_belt <-> time_rift <-> aether_temple
        Tier 3 (Sky/Alpine):         heaven <-> clouds <-> avalanche_peak
        Tier 2 (Surface Ring):       seasand <-> navy_ocean <-> metro_city <-> buildings <->
                                     jungle <-> bamboo <-> desert <-> mirage_oasis <->
                                     ice <-> mountains <-> crystal
        Tier 1 (Underworld/Tech):    lava <-> obsidian_forge <-> mag_forge <-> bio_abyss <->
                                     hell <-> crypt
     -------------------------------------------------------------------------- */
  SE.WORLD_GRAPH_24 = {
    // Tier 4 — Cosmic & Temporal Apex
    void:           { left: 'aether_temple',  right: 'space_belt',     up: 'hell',           down: 'heaven' },
    space_belt:     { left: 'void',           right: 'time_rift',      up: 'obsidian_forge', down: 'clouds' },
    time_rift:      { left: 'space_belt',     right: 'aether_temple',  up: 'crypt',          down: 'heaven' },
    aether_temple:  { left: 'time_rift',      right: 'void',           up: 'bio_abyss',      down: 'avalanche_peak' },

    // Tier 3 — Upper Sky & High Peaks
    heaven:         { left: 'avalanche_peak', right: 'clouds',         up: 'void',           down: 'clouds' },
    clouds:         { left: 'heaven',         right: 'avalanche_peak', up: 'space_belt',     down: null },
    avalanche_peak: { left: 'clouds',         right: 'heaven',         up: 'aether_temple',  down: 'ice' },

    // Tier 2 — Surface World Ring (chained by geography/nature!)
    seasand:        { left: 'mirage_oasis',   right: 'navy_ocean',     up: 'clouds',         down: 'lava' },
    navy_ocean:     { left: 'seasand',        right: 'metro_city',     up: 'clouds',         down: 'bio_abyss' },
    metro_city:     { left: 'navy_ocean',     right: 'buildings',      up: 'clouds',         down: 'mag_forge' },
    buildings:      { left: 'metro_city',     right: 'jungle',         up: 'heaven',         down: 'mag_forge' },
    jungle:         { left: 'buildings',      right: 'bamboo',         up: 'clouds',         down: 'bio_abyss' },
    bamboo:         { left: 'jungle',         right: 'desert',         up: 'clouds',         down: 'crypt' },
    desert:         { left: 'bamboo',         right: 'mirage_oasis',   up: 'clouds',         down: 'obsidian_forge' },
    mirage_oasis:   { left: 'desert',         right: 'seasand',        up: 'aether_temple',  down: 'lava' },
    ice:            { left: 'crystal',        right: 'mountains',      up: 'avalanche_peak', down: 'lava' },
    mountains:      { left: 'ice',            right: 'crystal',        up: 'avalanche_peak', down: 'obsidian_forge' },
    crystal:        { left: 'mountains',      right: 'seasand',        up: 'time_rift',      down: 'hell' },

    // Tier 1 — Underworld & Industrial Depths
    lava:           { left: 'crypt',          right: 'obsidian_forge', up: 'mountains',      down: 'hell' },
    obsidian_forge: { left: 'lava',           right: 'mag_forge',      up: 'desert',         down: 'space_belt' },
    mag_forge:      { left: 'obsidian_forge', right: 'bio_abyss',      up: 'metro_city',     down: 'time_rift' },
    bio_abyss:      { left: 'mag_forge',      right: 'hell',           up: 'jungle',         down: 'aether_temple' },
    hell:           { left: 'bio_abyss',      right: 'crypt',          up: 'buildings',      down: 'void' },
    crypt:          { left: 'hell',           right: 'lava',           up: 'bamboo',         down: 'lava' }
  };

  /* --------------------------------------------------------------------------
     3. SYNTH MUSIC THEMES FOR ALL 10 NEW MAPS (AudioEngine)
     -------------------------------------------------------------------------- */
  SE.EXTRA_MAP_THEMES = {
    space_belt:     { root: 65.41,  scale: 'whole',         bpm: 112, prog: [0, 2, 4, 3], drums: 'slow',   bass: ['drone', 'sine', 0.28],     lead: ['koto', 3, 0.36, 4, 0.09],     pad: ['sine', 0.075],    arp: [2, 'koto', 0.055, 4],     amb: { type: 'lowpass', f: 110, q: 1, g: 0.08, lfo: 0.06, depth: 0.03 }, ev: ['chime', 'glitch'] },
    time_rift:      { root: 92.50,  scale: 'lydian',        bpm: 138, prog: [0, 3, 5, 2], drums: 'brk',    bass: ['synth', 'triangle', 0.22], lead: ['koto', 3, 0.50, 2, 0.095],    pad: ['triangle', 0.06], arp: [1, 'koto', 0.065, 4],     amb: { type: 'bandpass', f: 1800, q: 2, g: 0.02, lfo: 0.35, depth: 0.01 }, ev: ['chime'] },
    metro_city:     { root: 82.41,  scale: 'minor',         bpm: 136, prog: [0, 5, 3, 6], drums: 'drive',  bass: ['eighth', 'sawtooth', 0.21],lead: ['sawtooth', 2, 0.50, 2, 0.08], pad: ['sawtooth', 0.045],arp: [1, 'square', 0.04, 3],    amb: { type: 'lowpass', f: 260, q: 0.7, g: 0.04, lfo: 0.08, depth: 0.015 }, ev: [] },
    navy_ocean:     { root: 98.00,  scale: 'dorian',        bpm: 144, prog: [0, 3, 4, 5], drums: 'heavy',  bass: ['gallop', 'sawtooth', 0.22],lead: ['square', 2, 0.48, 2, 0.085],  pad: ['sawtooth', 0.05], arp: null,                      amb: { type: 'lowpass', f: 700, q: 0.6, g: 0.07, lfo: 0.14, depth: 0.04 }, ev: ['gull'] },
    bio_abyss:      { root: 73.42,  scale: 'phrygian',      bpm: 130, prog: [0, 1, 3, 1], drums: 'brk',    bass: ['acid', 'sawtooth', 0.22],  lead: ['square', 3, 0.48, 1, 0.08],   pad: ['sine', 0.055],    arp: [2, 'square', 0.045, 4],   amb: { type: 'bandpass', f: 420, q: 1.5, g: 0.05, lfo: 0.4, depth: 0.02 }, ev: ['crackle'] },
    mag_forge:      { root: 87.31,  scale: 'harmonicMinor', bpm: 148, prog: [0, 5, 6, 4], drums: 'drive',  bass: ['synth', 'square', 0.21],   lead: ['sawtooth', 3, 0.54, 2, 0.08], pad: ['sawtooth', 0.05], arp: [1, 'square', 0.05, 4],    amb: { type: 'bandpass', f: 950, q: 2, g: 0.03, lfo: 0.5, depth: 0.02 }, ev: ['glitch'] },
    mirage_oasis:   { root: 82.41,  scale: 'phrygDom',      bpm: 126, prog: [0, 1, 4, 3], drums: 'tribal', bass: ['sync', 'triangle', 0.22],  lead: ['koto', 3, 0.50, 2, 0.095],    pad: ['triangle', 0.055],arp: [2, 'koto', 0.045, 3],     amb: { type: 'bandpass', f: 1200, q: 1, g: 0.035, lfo: 0.12, depth: 0.02 }, ev: [] },
    obsidian_forge: { root: 69.30,  scale: 'phrygian',      bpm: 150, prog: [0, 1, 0, 5], drums: 'boss',   bass: ['gallop', 'sawtooth', 0.23],lead: ['sawtooth', 2, 0.52, 2, 0.09], pad: ['sawtooth', 0.05], arp: null,                      amb: { type: 'lowpass', f: 140, q: 0.9, g: 0.09, lfo: 0.25, depth: 0.04 }, ev: ['crackle'] },
    aether_temple:  { root: 103.83, scale: 'lydian',        bpm: 120, prog: [0, 4, 2, 5], drums: 'light',  bass: ['half', 'sine', 0.22],      lead: ['koto', 3, 0.44, 3, 0.095],    pad: ['sine', 0.075],    arp: [1, 'koto', 0.06, 4],      amb: { type: 'highpass', f: 3800, q: 1.5, g: 0.015, lfo: 0.1, depth: 0.008 }, ev: ['chime'] },
    avalanche_peak: { root: 77.78,  scale: 'minor',         bpm: 142, prog: [0, 5, 6, 3], drums: 'heavy',  bass: ['eighth', 'triangle', 0.22],lead: ['koto', 3, 0.46, 2, 0.09],     pad: ['triangle', 0.06], arp: [2, 'koto', 0.05, 3],      amb: { type: 'bandpass', f: 650, q: 0.8, g: 0.06, lfo: 0.2, depth: 0.035 }, ev: ['thunder'] }
  };

  /* --------------------------------------------------------------------------
     4. CUSTOM 2D BACKDROP RENDERER FOR THE 10 NEW MAPS
     -------------------------------------------------------------------------- */
  SE.ExtraMaps2D = {
    drawMidground(ctx, vw, vh, map, realFloorY, Camera, Game) {
      const arch = map.arch;
      const t = Game.tick * 0.025;
      const mOff = -((Camera.x * 0.18) % vw);

      if (arch === 'space') {
        // Starfield + ringed planet + floating asteroid silhouettes
        ctx.save();
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 197.3 + Camera.x * 0.03) % vw + vw) % vw;
          const sy = (i * 83.7) % Math.max(120, realFloorY - 40);
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i));
          ctx.fillStyle = i % 5 === 0 ? '#7dd3fc' : '#ffffff';
          ctx.globalAlpha = tw;
          ctx.fillRect(sx, sy, (i % 3) + 1, (i % 3) + 1);
        }
        // Ringed planet
        const px = vw * 0.72, py = realFloorY * 0.28;
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#312e81';
        ctx.beginPath(); ctx.arc(px, py, 44, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(px, py, 82, 16, -0.22, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        return true;
      }

      if (arch === 'time') {
        // Giant rotating celestial clockwork gears in the background
        ctx.save();
        ctx.strokeStyle = 'rgba(45,212,191,0.32)';
        ctx.lineWidth = 3;
        const cx = vw * 0.5, cy = realFloorY * 0.42;
        const r = Math.min(vw, vh) * 0.22;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.stroke();
        // Clock hands
        const mode = SE.ExtraMapGimmicks.timeState.mode;
        const handDir = mode === 'rewind' ? -3.5 : (mode === 'fast' ? 3.2 : (mode === 'freeze' ? 0 : 1));
        const a1 = (Game.tick * 0.012 * handDir);
        const a2 = (Game.tick * 0.05 * handDir);
        ctx.strokeStyle = mode === 'rewind' ? '#38bdf8' : (mode === 'fast' ? '#f59e0b' : (mode === 'freeze' ? '#a855f7' : '#5eead4'));
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a1) * r * 0.58, cy + Math.sin(a1) * r * 0.58); ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a2) * r * 0.85, cy + Math.sin(a2) * r * 0.85); ctx.stroke();
        ctx.restore();
        return true;
      }

      if (arch === 'city') {
        // Urban skyline silhouette + asphalt highway strip
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.globalAlpha = 0.65;
        for (let rep = -1; rep <= 1; rep++) {
          const bx = mOff + rep * vw;
          for (let i = 0; i < 8; i++) {
            const bw = vw / 8 - 8;
            const bh = 95 + ((i * 57) % 155);
            ctx.fillRect(bx + i * (vw / 8), realFloorY - bh, bw, bh);
          }
        }
        // Road markings on the ground horizon
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, realFloorY - 8, vw, 18);
        ctx.fillStyle = '#fbbf24';
        for (let x = ((-Camera.x * 0.9) % 70) - 70; x < vw + 70; x += 70) {
          ctx.fillRect(x, realFloorY, 34, 4);
        }
        ctx.restore();
        return true;
      }

      if (arch === 'navy') {
        // Distant warships + animated ocean waves
        ctx.save();
        ctx.fillStyle = '#0c4a6e';
        ctx.globalAlpha = 0.72;
        ctx.fillRect(0, realFloorY - 46, vw, 56);
        // Rolling wave crests
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= vw; x += 24) {
          const wy = realFloorY - 26 + Math.sin(x * 0.025 + t * 2.5) * 7;
          if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
        }
        ctx.stroke();
        // Distant Aircraft Carrier silhouette
        const cx = ((vw * 0.6 - Camera.x * 0.08) % (vw + 300) + vw + 300) % (vw + 300) - 150;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx, realFloorY - 70, 210, 26);
        ctx.fillRect(cx + 140, realFloorY - 115, 36, 46);
        ctx.restore();
        return true;
      }

      if (arch === 'bio' || arch === 'magnet' || arch === 'mirage' || arch === 'foundry' || arch === 'aether' || arch === 'avalanche') {
        ctx.save();
        ctx.fillStyle = map.fg;
        ctx.globalAlpha = 0.55;
        for (let rep = -1; rep <= 1; rep++) {
          const bx = mOff + rep * vw;
          if (arch === 'avalanche') {
            ctx.beginPath(); ctx.moveTo(bx, realFloorY);
            ctx.lineTo(bx + vw * 0.25, realFloorY - 260);
            ctx.lineTo(bx + vw * 0.55, realFloorY - 140);
            ctx.lineTo(bx + vw * 0.82, realFloorY - 290);
            ctx.lineTo(bx + vw, realFloorY); ctx.closePath(); ctx.fill();
          } else if (arch === 'aether') {
            for (let i = 0; i < 5; i++) {
              const mx = bx + i * (vw / 5) + 40;
              const my = realFloorY - 150 - Math.sin(t + i) * 20;
              ctx.fillRect(mx, my, 28, 95);
            }
          } else if (arch === 'bio') {
            for (let i = 0; i < 6; i++) {
              const vx = bx + i * (vw / 6) + 25;
              ctx.fillRect(vx, realFloorY - 165, 42, 165);
              ctx.fillStyle = '#84cc16';
              ctx.globalAlpha = 0.35;
              ctx.fillRect(vx + 8, realFloorY - 145, 26, 120);
              ctx.fillStyle = map.fg; ctx.globalAlpha = 0.55;
            }
          } else if (arch === 'magnet' || arch === 'foundry') {
            for (let i = 0; i < 5; i++) {
              const fx = bx + i * (vw / 5) + 18;
              ctx.fillRect(fx, realFloorY - 210, 32, 210);
              ctx.fillRect(fx - 12, realFloorY - 210, 56, 20);
            }
          } else if (arch === 'mirage') {
            ctx.beginPath(); ctx.moveTo(bx, realFloorY);
            ctx.quadraticCurveTo(bx + vw * 0.25, realFloorY - 110, bx + vw * 0.5, realFloorY - 20);
            ctx.quadraticCurveTo(bx + vw * 0.75, realFloorY - 130, bx + vw, realFloorY);
            ctx.closePath(); ctx.fill();
          }
        }
        ctx.restore();
        return true;
      }

      return false;
    }
  };

  /* --------------------------------------------------------------------------
     5. INTERACTIVE MECHANICS & HAZARDS FOR THE 10 NEW MAPS
     -------------------------------------------------------------------------- */
  const EX = SE.ExtraMapGimmicks = {
    items: [],
    buildings: [],
    boats: [],
    spawnTimer: 100,
    timeState: { mode: 'normal', timer: 360, history: [] }, // for time_rift

    reset(mapObj, stageW, floorY) {
      this.items = [];
      this.buildings = [];
      this.boats = [];
      this.spawnTimer = 110;
      this.timeState = { mode: 'normal', timer: 320, history: [] };

      if (!mapObj) return;
      const W = stageW || 2400;
      const FY = floorY || 560;

      if (mapObj.id === 'metro_city') {
        // Spawn 5 destructible buildings along the city street
        for (let i = 0; i < 5; i++) {
          const bx = 340 + i * Math.floor((W - 680) / 4);
          this.buildings.push({
            x: bx, y: FY, w: 120, h: 175 + (i % 2) * 55,
            hp: 100, maxHp: 100, state: 'standing', fallAngle: 0, fallDir: i % 2 === 0 ? 1 : -1, respawnTimer: 0
          });
        }
      } else if (mapObj.id === 'navy_ocean') {
        // Spawn 4 naval gunboats/carrier decks bobbing on the ocean
        for (let i = 0; i < 4; i++) {
          const bx = 260 + i * Math.floor((W - 520) / 3);
          this.boats.push({
            x: bx, y: FY - 18, w: 220, h: 38,
            hp: 100, maxHp: 100, phase: i * 1.4, blasted: false, respawnTimer: 0
          });
        }
      }
    },

    damageStructuresInBox(box, attacker) {
      if (!Game.mapObj) return;
      const id = Game.mapObj.id;
      if (id === 'metro_city') {
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.state !== 'standing') continue;
          if (box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y && box.y + box.h > b.y - b.h) {
            b.hp -= 28;
            b.fallDir = attacker && attacker.x < b.x + b.w * 0.5 ? 1 : -1;
            if (typeof spawnHitSparks === 'function') spawnHitSparks(b.x + b.w * 0.5, b.y - 70, '#f97316', 6);
            if (b.hp <= 0) {
              b.state = 'falling';
              if (typeof spawnText === 'function') spawnText(b.x + b.w * 0.5, b.y - b.h - 20, '🏙️ BUILDING COLLAPSE!', '#fb923c', 18);
              if (typeof Game !== 'undefined') Game.trauma = Math.min(1, (Game.trauma || 0) + 0.55);
            }
          }
        }
      } else if (id === 'navy_ocean') {
        for (let i = 0; i < this.boats.length; i++) {
          const bt = this.boats[i];
          if (bt.blasted) continue;
          if (box.x < bt.x + bt.w && box.x + box.w > bt.x && box.y < bt.y + bt.h && box.y + box.h > bt.y - 30) {
            bt.hp -= 34;
            if (typeof spawnHitSparks === 'function') spawnHitSparks(bt.x + bt.w * 0.5, bt.y, '#fbbf24', 8);
            if (bt.hp <= 0) {
              this._detonateBoat(bt);
            }
          }
        }
      }
    },

    _detonateBoat(bt) {
      bt.blasted = true;
      bt.respawnTimer = 420;
      const cx = bt.x + bt.w * 0.5, cy = bt.y;
      if (typeof spawnRing === 'function') spawnRing(cx, cy, 180, '#f97316', 24);
      if (typeof spawnHitSparks === 'function') spawnHitSparks(cx, cy - 20, '#fde047', 18);
      if (typeof spawnText === 'function') spawnText(cx, cy - 110, '💥 BOAT BLAST!', '#f97316', 19);
      if (typeof Game !== 'undefined') Game.trauma = Math.min(1, (Game.trauma || 0) + 0.6);
      const units = this._allUnits();
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (Math.abs(u.x - cx) < 165 && Math.abs(u.y - cy) < 120) {
          this._hurt(u, 0.08, '#f97316', 'BLAST', (u.x >= cx ? 1 : -1) * 14, -18, 18);
        }
      }
    },

    _allUnits() {
      const out = [];
      if (typeof Game === 'undefined') return out;
      if (Game.p1 && Game.mode !== 'LOBBY') out.push(Game.p1);
      if (Game.enemies) for (let i = 0; i < Game.enemies.length; i++) out.push(Game.enemies[i]);
      return out;
    },

    _hurt(f, pct, color, label, kbX, kbY, stun) {
      if (!f || f.state === STATES.KO || f.invulnFrames > 0 || Game.mode === 'LOBBY') return;
      if (f.parryWindow > 0 && (f.state === STATES.BLOCK || f.parryActiveTimer > 0)) {
        spawnText(f.x, f.y - 135, 'ENV PARRY!', '#fde047', 15);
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
      if (label) spawnText(f.x, f.y - 130, `${label} -${d}`, color, 14);
    },

    step() {
      if (typeof Game === 'undefined' || Game.mode === 'LOBBY' || Game.paused || Game.is3D || !Game.mapObj) return;
      const g = Game.mapObj.gimmick;
      if (!g) return;
      const units = this._allUnits();
      const cx = (typeof Camera !== 'undefined' && Camera.x) ? Camera.x : (Game.p1 ? Game.p1.x : 900);
      const left = Math.max(90, cx - 560), right = Math.min(Game.stageW - 90, cx + 560);
      const randX = () => left + Math.random() * Math.max(120, right - left);

      /* 1. CHRONO TIME RIFT: Record position history & trigger Freeze / Rewind / Fast-Forward */
      if (g === 'chrono_shift_replaced_by_world_js') {
        const ts = this.timeState;
        if (Game.tick % 4 === 0 && ts.mode !== 'rewind') {
          ts.history.push(units.map(u => ({ uid: u.uid, x: u.x, y: u.y, hp: u.hp })));
          if (ts.history.length > 26) ts.history.shift();
        }
        ts.timer--;
        if (ts.timer <= 0) {
          if (ts.mode !== 'normal') {
            ts.mode = 'normal';
            ts.timer = 260 + Math.floor(Math.random() * 140);
            Game.timeScale = 1.0;
          } else {
            const roll = Math.random();
            if (roll < 0.34) {
              ts.mode = 'freeze';
              ts.timer = 125;
              spawnText(cx, FLOOR_Y - 220, '⏸ TIME FREEZE!', '#a855f7', 22);
              for (let i = 0; i < units.length; i++) units[i].freezeTimer = Math.max(units[i].freezeTimer, 55);
            } else if (roll < 0.68) {
              ts.mode = 'rewind';
              ts.timer = 75;
              spawnText(cx, FLOOR_Y - 220, '⏪ TIME REWIND!', '#38bdf8', 22);
              if (ts.history.length > 6) {
                const snap = ts.history[Math.max(0, ts.history.length - 18)];
                for (let i = 0; i < units.length; i++) {
                  const u = units[i];
                  const prev = snap.find(s => s.uid === u.uid);
                  if (prev && u.state !== STATES.KO) {
                    spawnGhost(u.x, u.y, u.facing, u.scale, '#38bdf8');
                    u.x = prev.x; u.y = prev.y;
                    spawnRing(u.x, u.y - 50, 58, '#38bdf8', 16);
                  }
                }
              }
            } else {
              ts.mode = 'fast';
              ts.timer = 210;
              spawnText(cx, FLOOR_Y - 220, '⏩ FAST-FORWARD 2X!', '#fbbf24', 22);
            }
          }
        }
        if (ts.mode === 'fast') {
          for (let i = 0; i < units.length; i++) {
            const u = units[i];
            if (u.state !== STATES.KO) { u.x = Math.max(54, Math.min(Game.stageW - 54, u.x + u.vx * 0.65)); }
          }
        }
      }

      /* 2. METRO COLLAPSE: Update falling buildings */
      if (g === 'city_collapse') {
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.state === 'falling') {
            b.fallAngle += 0.055 * b.fallDir;
            if (Math.abs(b.fallAngle) >= Math.PI * 0.48) {
              b.state = 'collapsed';
              b.respawnTimer = 480;
              const impactX = b.x + b.w * 0.5 + b.fallDir * b.h * 0.65;
              spawnRing(impactX, FLOOR_Y, 175, '#f97316', 24);
              spawnHitSparks(impactX, FLOOR_Y - 20, '#cbd5e1', 16);
              Game.trauma = Math.min(1, (Game.trauma || 0) + 0.65);
              for (let j = 0; j < units.length; j++) {
                const u = units[j];
                if (Math.abs(u.x - impactX) < 160 && Math.abs(u.y - FLOOR_Y) < 110) {
                  this._hurt(u, 0.09, '#fb923c', 'RUBBLE', b.fallDir * 12, -13, 22);
                }
              }
            }
          } else if (b.state === 'collapsed') {
            b.respawnTimer--;
            if (b.respawnTimer <= 0) { b.state = 'standing'; b.hp = b.maxHp; b.fallAngle = 0; }
          }
        }
      }

      /* 3. NAVAL CARRIER OCEAN: Boat bobbing + landing + respawn */
      if (g === 'navy_fleet') {
        for (let i = 0; i < this.boats.length; i++) {
          const bt = this.boats[i];
          if (bt.blasted) {
            bt.respawnTimer--;
            if (bt.respawnTimer <= 0) { bt.blasted = false; bt.hp = bt.maxHp; }
            continue;
          }
          bt.y = FLOOR_Y - 22 + Math.sin(Game.tick * 0.045 + bt.phase) * 9;
          // Let units stand on boats
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (u.vy >= 0 && u.x >= bt.x && u.x <= bt.x + bt.w && Math.abs(u.y - bt.y) < 18) {
              u.y = bt.y; u.vy = 0; u.grounded = true;
            }
          }
        }
      }

      /* 4. PERIODIC SPAWNED HAZARDS FOR ALL 10 NEW MAPS */
      this.spawnTimer--;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 175 + Math.floor(Math.random() * 75);
        if (g === 'space_asteroids_off') {
          const count = 2 + (Math.random() < 0.45 ? 1 : 0);
          for (let i = 0; i < count; i++) {
            const tx = randX();
            this.items.push({ kind: 'asteroid', x: tx - 280, y: FLOOR_Y - 760 - i * 110, vx: 5.5, vy: 11.5, r: 36 + (i % 2) * 10, rot: 0, hitSet: new Set(), life: 130 });
          }
        } else if (g === 'navy_fleet') {
          const dir = Math.random() < 0.5 ? 1 : -1;
          const sx = dir > 0 ? Math.max(40, cx - 720) : Math.min(Game.stageW - 40, cx + 720);
          this.items.push({ kind: 'fighter_jet', x: sx, y: FLOOR_Y - 340, dir, vx: dir * 13.5, bombCd: 16, life: 135 });
          spawnText(cx, FLOOR_Y - 250, '✈️ AIR FIGHTER INCOMING!', '#38bdf8', 18);
        } else if (g === 'bio_vents') {
          this.items.push({ kind: 'acid_vent', x: randX(), warn: 42, active: 65, w: 72, hitTick: 0 });
        } else if (g === 'mag_pulse') {
          const pull = Math.random() < 0.5;
          this.items.push({ kind: 'mag_wave', x: cx, y: FLOOR_Y - 60, pull, r: 30, maxR: 580, life: 52, maxLife: 52, hitSet: new Set() });
          spawnText(cx, FLOOR_Y - 210, pull ? '🧲 MAGNETIC PULL!' : '🧲 MAGNETIC REPEL!', '#60a5fa', 18);
        } else if (g === 'mirage_gust') {
          const dir = Math.random() < 0.5 ? 1 : -1;
          this.items.push({ kind: 'mirage', x: cx - dir * 560, y: FLOOR_Y - 70, vx: dir * 11.5, r: 58, hitSet: new Set(), life: 115 });
        } else if (g === 'slag_pour') {
          for (let i = 0; i < 2; i++) {
            this.items.push({ kind: 'slag', x: randX(), warn: 46 + i * 14, active: 45, w: 62, hitTick: 0 });
          }
        } else if (g === 'aether_lift') {
          this.items.push({ kind: 'aether_beam', x: randX(), warn: 36, active: 70, w: 96, hitTick: 0 });
        } else if (g === 'snow_avalanche') {
          const dir = Math.random() < 0.5 ? 1 : -1;
          const sx = dir > 0 ? Math.max(40, cx - 720) : Math.min(Game.stageW - 40, cx + 720);
          this.items.push({ kind: 'avalanche', x: sx, y: FLOOR_Y, dir, vx: dir * 10.0, w: 150, h: 195, hitSet: new Set(), life: 155 });
          spawnText(cx, FLOOR_Y - 230, '🏔️ AVALANCHE!', '#e0f2fe', 19);
        }
      }

      /* 5. UPDATE ACTIVE EXTRA ITEMS */
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        if (it.kind === 'asteroid') {
          it.x += it.vx; it.y += it.vy; it.rot += 0.08; it.life--;
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (!it.hitSet.has(u.uid) && Math.hypot(u.x - it.x, (u.y - 54) - it.y) < it.r + 34) {
              it.hitSet.add(u.uid);
              this._hurt(u, 0.075, '#38bdf8', 'ASTEROID', it.vx * 1.4, -10, 16);
            }
          }
          if (it.y >= FLOOR_Y - 12 || it.life <= 0) {
            spawnRing(it.x, Math.min(it.y, FLOOR_Y), 105, '#38bdf8', 18);
            spawnHitSparks(it.x, Math.min(it.y, FLOOR_Y - 10), '#7dd3fc', 10);
            this.items.splice(i, 1);
          }
        } else if (it.kind === 'fighter_jet') {
          it.x += it.vx; it.life--; it.bombCd--;
          if (it.bombCd <= 0) {
            it.bombCd = 22;
            this.items.push({ kind: 'jet_bomb', x: it.x, y: it.y + 18, vx: it.dir * 3.2, vy: 11.5, r: 22, hitSet: new Set(), life: 60 });
          }
          if (it.life <= 0) this.items.splice(i, 1);
        } else if (it.kind === 'jet_bomb') {
          it.x += it.vx; it.y += it.vy; it.vy += 0.35; it.life--;
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (!it.hitSet.has(u.uid) && Math.hypot(u.x - it.x, (u.y - 50) - it.y) < 48) {
              it.hitSet.add(u.uid);
              this._hurt(u, 0.065, '#f97316', 'AIRSTRIKE', it.vx * 2, -11, 14);
            }
          }
          if (it.y >= FLOOR_Y - 8 || it.life <= 0) {
            spawnRing(it.x, FLOOR_Y, 85, '#f97316', 16);
            spawnHitSparks(it.x, FLOOR_Y - 10, '#fbbf24', 8);
            this.items.splice(i, 1);
          }
        } else if (it.kind === 'acid_vent' || it.kind === 'slag' || it.kind === 'aether_beam') {
          if (it.warn > 0) it.warn--;
          else {
            it.active--; it.hitTick++;
            if (it.hitTick % 16 === 1) {
              for (let j = 0; j < units.length; j++) {
                const u = units[j];
                if (Math.abs(u.x - it.x) < it.w * 0.55) {
                  if (it.kind === 'aether_beam') {
                    u.vy = -17.5; u.grounded = false; u.addMeter(6);
                  } else if (it.kind === 'acid_vent') {
                    this._hurt(u, 0.045, '#84cc16', 'ACID', 0, -6, 8);
                  } else {
                    this._hurt(u, 0.06, '#f97316', 'SLAG', 0, -5, 10);
                  }
                }
              }
            }
            if (it.active <= 0) this.items.splice(i, 1);
          }
        } else if (it.kind === 'mag_wave') {
          it.life--;
          it.r = it.maxR * (1 - it.life / it.maxLife);
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (!it.hitSet.has(u.uid) && Math.abs(u.x - it.x) < it.r) {
              it.hitSet.add(u.uid);
              const sgn = u.x >= it.x ? 1 : -1;
              u.vx += (it.pull ? -sgn : sgn) * 14;
              u.vy = -7; u.grounded = false;
            }
          }
          if (it.life <= 0) this.items.splice(i, 1);
        } else if (it.kind === 'mirage') {
          it.x += it.vx; it.life--;
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (!it.hitSet.has(u.uid) && Math.hypot(u.x - it.x, (u.y - 54) - it.y) < it.r + 24) {
              it.hitSet.add(u.uid);
              this._hurt(u, 0.05, '#fbbf24', 'MIRAGE', it.vx * 1.1, -9, 12);
            }
          }
          if (it.life <= 0) this.items.splice(i, 1);
        } else if (it.kind === 'avalanche') {
          it.x += it.vx; it.life--;
          for (let j = 0; j < units.length; j++) {
            const u = units[j];
            if (!it.hitSet.has(u.uid) && Math.abs(u.x - it.x) < it.w * 0.55 && u.y > FLOOR_Y - it.h) {
              it.hitSet.add(u.uid);
              this._hurt(u, 0.08, '#bae6fd', 'AVALANCHE', it.dir * 16, -12, 18);
              u.chillTimer = Math.max(u.chillTimer, 110);
            }
          }
          if (it.life <= 0) this.items.splice(i, 1);
        }
      }
    },

    draw(ctx) {
      if (typeof Game === 'undefined' || Game.mode === 'LOBBY' || Game.is3D || !Game.mapObj) return;
      const g = Game.mapObj.gimmick;

      // Draw destructible city buildings
      if (g === 'city_collapse') {
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.state === 'collapsed') continue;
          ctx.save();
          const pivotX = b.fallDir > 0 ? b.x + b.w : b.x;
          ctx.translate(pivotX, b.y);
          ctx.rotate(b.fallAngle);
          const ox = b.fallDir > 0 ? -b.w : 0;
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = b.hp < 50 ? '#f97316' : '#64748b';
          ctx.lineWidth = 3;
          ctx.fillRect(ox, -b.h, b.w, b.h);
          ctx.strokeRect(ox, -b.h, b.w, b.h);
          // Windows
          ctx.fillStyle = b.hp < 50 ? '#fb923c' : '#fde68a';
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 3; col++) {
              ctx.fillRect(ox + 16 + col * 34, -b.h + 20 + row * 34, 18, 20);
            }
          }
          // HP bar if damaged
          if (b.hp < b.maxHp) {
            ctx.fillStyle = 'rgba(0,0,0,0.65)';
            ctx.fillRect(ox + 10, -b.h - 14, b.w - 20, 7);
            ctx.fillStyle = '#f97316';
            ctx.fillRect(ox + 10, -b.h - 14, (b.w - 20) * Math.max(0, b.hp / b.maxHp), 7);
          }
          ctx.restore();
        }
      }

      // Draw naval boats
      if (g === 'navy_fleet') {
        for (let i = 0; i < this.boats.length; i++) {
          const bt = this.boats[i];
          if (bt.blasted) continue;
          ctx.save();
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = bt.hp < 50 ? '#ef4444' : '#94a3b8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(bt.x, bt.y);
          ctx.lineTo(bt.x + bt.w, bt.y);
          ctx.lineTo(bt.x + bt.w - 22, bt.y + bt.h);
          ctx.lineTo(bt.x + 22, bt.y + bt.h);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          // Deck stripe & turret
          ctx.fillStyle = '#facc15';
          ctx.fillRect(bt.x + 14, bt.y + 3, bt.w - 28, 3);
          ctx.fillStyle = '#475569';
          ctx.fillRect(bt.x + bt.w * 0.5 - 18, bt.y - 16, 36, 16);
          if (bt.hp < bt.maxHp) {
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(bt.x + 20, bt.y - 24, (bt.w - 40) * Math.max(0, bt.hp / bt.maxHp), 5);
          }
          ctx.restore();
        }
      }

      // Draw active hazard projectiles/beams
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        ctx.save();
        if (it.kind === 'asteroid') {
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2;
            const rr = it.r * (0.78 + (k % 2) * 0.25);
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (it.kind === 'fighter_jet') {
          ctx.translate(it.x, it.y);
          ctx.scale(it.dir, 1);
          ctx.fillStyle = '#cbd5e1';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(38, 0); ctx.lineTo(-26, -14); ctx.lineTo(-18, 0); ctx.lineTo(-26, 14); ctx.closePath();
          ctx.fill(); ctx.stroke();
          // Afterburner
          ctx.fillStyle = '#f97316';
          ctx.beginPath(); ctx.arc(-26, 0, 7 + Math.sin(Game.tick) * 2, 0, Math.PI * 2); ctx.fill();
        } else if (it.kind === 'jet_bomb') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(it.x, it.y, 9, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.stroke();
        } else if (it.kind === 'acid_vent' || it.kind === 'slag' || it.kind === 'aether_beam') {
          const col = it.kind === 'acid_vent' ? '#84cc16' : (it.kind === 'slag' ? '#f97316' : '#c084fc');
          if (it.warn > 0) {
            ctx.strokeStyle = col;
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 3;
            ctx.strokeRect(it.x - it.w * 0.5, FLOOR_Y - 360, it.w, 360);
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.45;
            ctx.fillRect(it.x - it.w * 0.5, FLOOR_Y - 420, it.w, 420);
          }
        } else if (it.kind === 'mag_wave') {
          ctx.strokeStyle = it.pull ? '#38bdf8' : '#f43f5e';
          ctx.lineWidth = 5;
          ctx.globalAlpha = Math.max(0.15, it.life / it.maxLife);
          ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2); ctx.stroke();
        } else if (it.kind === 'mirage') {
          ctx.fillStyle = 'rgba(251,191,36,0.38)';
          ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2); ctx.fill();
        } else if (it.kind === 'avalanche') {
          ctx.fillStyle = 'rgba(241,245,249,0.88)';
          ctx.beginPath();
          ctx.arc(it.x, FLOOR_Y - 60, it.w * 0.55, 0, Math.PI * 2);
          ctx.arc(it.x - it.dir * 38, FLOOR_Y - 115, it.w * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  };
})();
