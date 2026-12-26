'use strict';
/* ============================================================================
   SHADOW ECLIPSE v8.0 — 10 BEAST -> HYBRID -> BASE WARRIORS & 22 UNIQUE DASHES
   (characters_beast.js)
   - Appends 10 totally distinct Beast-shifting characters to SE.ROSTER
   - Each transforms: BASE -> BEAST FORM (beastDur) -> HYBRID FORM (hybridDur) -> BASE
   - Defines unique damaging Dash profiles (2x range!) for ALL 22 characters
   - Provides procedural Canvas character rendering (Base / Beast / Hybrid) & SVG portraits
   - Registers 10 unique transformation audio tracks into AudioEngine
   ============================================================================ */
(function () {
  window.SE = window.SE || {};
  SE.ROSTER = SE.ROSTER || [];

  /* --------------------------------------------------------------------------
     1. 10 NEW BEAST -> HYBRID -> BASE CHARACTERS
     -------------------------------------------------------------------------- */
  const BEAST_ROSTER = [
    {
      id: 'fenrir', name: 'Fenrir', title: 'Frostfang Alpha', unlock: 1,
      weapon: 'fang_blades', weaponLabel: 'Fang Blades',
      hp: 640, atk: 28, def: 14, spd: 1.24, reach: 108, st: 4, ac: 5, rc: 8, crit: 0.17, accent: '#38bdf8',
      passiveName: 'Lunar Pack Hunt', passiveDesc: 'Chilled foes take +20% DMG; every 3rd hit howls for +12% Move Speed',
      basicName: 'Rime Fang Shred', basicDesc: 'Feral 3-hit ice-claw combo with lunging Air Rend',
      s1: { id: 'fenrir_flash', name: 'Wolf Pounce Flash', short: 'POUNCE', cd: 168, dmg: 1.80, desc: 'Leaps in a frost arc biting through foes & chilling them 2.5s' },
      s2: { id: 'fenrir_slashes', name: 'Blizzard Claw Rips', short: 'RIPS', cd: 258, dmg: 2.40, desc: '4 ferocious frost-fang sweeps firing 2 icy wolf-spirits forward' },
      s3: { id: 'fenrir_ult', name: 'Bloodmoon Howl Pack', short: 'HOWL', cd: 660, hits: 7, dmg: 5.10, desc: 'Summons spectral frost wolves tearing through foes in a 7-hit frenzy' },
      isBeastHero: true,
      tfName: 'Dire Lunar Wolf', tfAccent: '#7dd3fc', tfAtk: 1.38, tfSpd: 1.30, tfDr: 0.14, tfLs: 0.12, tfDur: 11.0, tfStyle: 'beast',
      hybridName: 'Lycan Froststalker', hybridAccent: '#bae6fd', hybridAtk: 1.22, hybridSpd: 1.22, hybridDr: 0.10, hybridLs: 0.08, hybridDur: 9.0,
      tfFieldName: 'Eternal Winter Howl', tfFieldRange: 820, tfFieldDmg: 3.95, tfFieldKind: 'frost_field',
      tfFieldDesc: 'Howls across half the arena (820px), unleashing glacial wolf-fangs & chilling all foes!',
      tfPerk: 'Beast (11s): Massive frost bite & +12% Lifesteal -> Hybrid (9s): Rapid ice-claw waves',
      branches: [
        { id: 'a', name: 'Apex Frostfang', desc: 'Beast & Hybrid duration +2.5s; bites shred 20% DEF' },
        { id: 'b', name: 'Pack Stalker', desc: 'S1 resets 40% CD on crit & Dash inflicts deep Frostbite' }
      ],
      visual: { skin: '#cbd5e1', armor: '#1e3a5f', trim: '#38bdf8', eye: '#7dd3fc', beastType: 'wolf', hornColor: '#e0f2fe' }
    },
    {
      id: 'ignis', name: 'Ignis', title: 'Cinder Drake', unlock: 1,
      weapon: 'flame_halberd', weaponLabel: 'Flame Halberd',
      hp: 710, atk: 32, def: 18, spd: 1.06, reach: 144, st: 6, ac: 6, rc: 10, crit: 0.14, accent: '#f97316',
      passiveName: 'Molten Scales', passiveDesc: 'Attackers suffer Burn DoT; standing in fire restores +2% HP/sec',
      basicName: 'Drake Halberd', basicDesc: 'Wide scorching polearm cleaves with blazing tippers',
      s1: { id: 'ignis_flash', name: 'Meteor Wing Dive', short: 'DIVE', cd: 192, dmg: 1.90, desc: 'Rockets forward in dragonfire, crashing down with a lava burst' },
      s2: { id: 'ignis_slashes', name: 'Inferno Tail Sweeps', short: 'SWEEP', cd: 276, dmg: 2.50, desc: '3 fiery halberd spins launching rolling magma fireballs' },
      s3: { id: 'ignis_ult', name: 'Cataclysm Dragon Breath', short: 'BREATH', cd: 700, hits: 8, dmg: 5.30, desc: 'Soars and unleashes an 8-hit searing drake-flame torrent' },
      isBeastHero: true,
      tfName: 'Obsidian Wyrm', tfAccent: '#fb923c', tfAtk: 1.42, tfSpd: 1.18, tfDr: 0.20, tfLs: 0.08, tfDur: 11.5, tfStyle: 'wings',
      hybridName: 'Draconic Ash-Knight', hybridAccent: '#fdba74', hybridAtk: 1.24, hybridSpd: 1.16, hybridDr: 0.14, hybridLs: 0.06, hybridDur: 9.5,
      tfFieldName: 'Volcanic Wyrm Roar', tfFieldRange: 860, tfFieldDmg: 4.15, tfFieldKind: 'inferno_field',
      tfFieldDesc: 'Erupts magma pillars across half the field (860px) with searing dragonfire!',
      tfPerk: 'Beast (11.5s): Armored Wyrm fire-waves -> Hybrid (9.5s): Flaming halberd shockwaves',
      branches: [
        { id: 'a', name: 'Elder Magma Wyrm', desc: '+18% Max HP & Beast Form gains Super-Armor' },
        { id: 'b', name: 'Cinder Tempest', desc: 'Skills ignite enemies for 2x Burn damage' }
      ],
      visual: { skin: '#451a03', armor: '#7c2d12', trim: '#f97316', eye: '#fde047', beastType: 'dragon', hornColor: '#fb923c' }
    },
    {
      id: 'valkor', name: 'Valkor', title: 'Storm Roc', unlock: 1,
      weapon: 'talon_glaives', weaponLabel: 'Talon Glaives',
      hp: 590, atk: 27, def: 13, spd: 1.28, reach: 122, st: 4, ac: 5, rc: 7, crit: 0.18, accent: '#22d3ee',
      passiveName: 'Sky Sovereign', passiveDesc: '+25% Air Attack damage & +18% Jump height; air hits recharge Dash',
      basicName: 'Gale Talons', basicDesc: 'Acrobatic twin-glaive slashes excelling in mid-air',
      s1: { id: 'valkor_flash', name: 'Sonic Dive-Flash', short: 'SONIC', cd: 162, dmg: 1.75, desc: 'Streaks diagonally at Mach speed with a thunderclap shockwave' },
      s2: { id: 'valkor_slashes', name: 'Feather Storm Arcs', short: 'FEATHER', cd: 252, dmg: 2.30, desc: '3 swirling wind-glaive cuts firing 4 razor storm feathers' },
      s3: { id: 'valkor_ult', name: 'Tempest Roc Cyclone', short: 'CYCLONE', cd: 660, hits: 9, dmg: 5.05, desc: 'Whips up a colossal lightning tornado shredding airborne foes' },
      isBeastHero: true,
      tfName: 'Tempest Thunderbird', tfAccent: '#67e8f9', tfAtk: 1.36, tfSpd: 1.34, tfDr: 0.12, tfLs: 0.08, tfDur: 11.0, tfStyle: 'wings',
      hybridName: 'Sky-Talon Seraph', hybridAccent: '#a5f3fc', hybridAtk: 1.22, hybridSpd: 1.26, hybridDr: 0.08, hybridLs: 0.06, hybridDur: 9.0,
      tfFieldName: 'Thunderbird Skyfall', tfFieldRange: 880, tfFieldDmg: 4.00, tfFieldKind: 'lightning_field',
      tfFieldDesc: 'Calls down twin hurricane lightning storms across half the field (880px)!',
      tfPerk: 'Beast (11s): High-speed storm flight & lightning feathers -> Hybrid (9s): Gale slash waves',
      branches: [
        { id: 'a', name: 'Eye of the Storm', desc: 'Air hits chain lightning to nearby foes' },
        { id: 'b', name: 'Supersonic Wings', desc: '-25% Dash & S1 CD; +15% Crit in mid-air' }
      ],
      visual: { skin: '#e2e8f0', armor: '#0e7490', trim: '#22d3ee', eye: '#fef08a', beastType: 'bird', hornColor: '#67e8f9' }
    },
    {
      id: 'mantis', name: 'Mantis', title: 'Jade Reaper', unlock: 1,
      weapon: 'scythe_arms', weaponLabel: 'Chitin Scythes',
      hp: 565, atk: 29, def: 12, spd: 1.25, reach: 118, st: 3, ac: 4, rc: 7, crit: 0.21, accent: '#4ade80',
      passiveName: 'Corrosive Edge', passiveDesc: 'Hits melt 4% enemy DEF (stacks 5x) & apply Bio-Acid DoT',
      basicName: 'Mantis Scythes', basicDesc: 'Razor-fast twin insectoid arm-blade combos',
      s1: { id: 'mantis_flash', name: 'Predator Snap-Blink', short: 'SNAP', cd: 162, dmg: 1.85, desc: 'Blinks forward in an emerald blur executing a twin-scissor rend' },
      s2: { id: 'mantis_slashes', name: 'Emerald Scythe Cyclone', short: 'CYCLONE', motion: 'spin_whirl', cd: 258, dmg: 2.40, desc: '4 rapid chitin slashes spraying a lingering corrosive acid zone' },
      s3: { id: 'mantis_ult', name: 'Apex Hive Frenzy', short: 'FRENZY', cd: 650, hits: 10, dmg: 5.20, desc: '10 blinding bio-blade strikes ending in an acid shell detonation' },
      isBeastHero: true,
      tfName: 'Apex Bio-Mantis', tfAccent: '#86efac', tfAtk: 1.40, tfSpd: 1.32, tfDr: 0.12, tfLs: 0.14, tfDur: 10.5, tfStyle: 'beast',
      hybridName: 'Chitin Blade-Stalker', hybridAccent: '#bbf7d0', hybridAtk: 1.24, hybridSpd: 1.24, hybridDr: 0.10, hybridLs: 0.10, hybridDur: 9.5,
      tfFieldName: 'Emerald Bio-Overrun', tfFieldRange: 820, tfFieldDmg: 3.95, tfFieldKind: 'venom_field',
      tfFieldDesc: 'Floods half the field (820px) with bio-acid slashes, corroding armor & poisoning all foes!',
      tfPerk: 'Beast (10.5s): Blazing multi-hit scythe frenzy -> Hybrid (9.5s): Armor-melting blades',
      branches: [
        { id: 'a', name: 'Acidic Evolution', desc: 'Corrosive DoT deals +60% damage & heals Mantis' },
        { id: 'b', name: 'Razor Carapace', desc: '+20% Crit Chance & S1 ignores 35% Defense' }
      ],
      visual: { skin: '#14532d', armor: '#15803d', trim: '#4ade80', eye: '#bef264', beastType: 'mantis', hornColor: '#86efac' }
    },
    {
      id: 'kraken', name: 'Kraken', title: 'Abyssal Leviathan', unlock: 1,
      weapon: 'trident_anchor', weaponLabel: 'Abyss Trident',
      hp: 740, atk: 31, def: 20, spd: 0.98, reach: 150, st: 6, ac: 6, rc: 11, crit: 0.12, accent: '#0ea5e9',
      passiveName: 'Tidal Undertow', passiveDesc: 'Every 3rd strike pulls foes inward & grants an 8% HP Water Shield',
      basicName: 'Leviathan Trident', basicDesc: 'Heavy sweeping ocean-trident thrusts with long reach',
      s1: { id: 'kraken_flash', name: 'Riptide Surge', short: 'SURGE', cd: 198, dmg: 1.85, desc: 'Rides a crashing wave forward, dragging enemies along' },
      s2: { id: 'kraken_slashes', name: 'Tentacle Crush Whip', short: 'WHIP', cd: 282, dmg: 2.55, desc: '3 abyssal water-whip slams breaking guard & summoning geysers' },
      s3: { id: 'kraken_ult', name: 'Maelstrom Abyssal Maw', short: 'MAW', cd: 710, hits: 6, dmg: 5.25, desc: 'Summons a giant whirlpool & 6 crushing kraken tentacle slams' },
      isBeastHero: true,
      tfName: 'Elder Sea Kraken', tfAccent: '#38bdf8', tfAtk: 1.40, tfSpd: 1.18, tfDr: 0.22, tfLs: 0.10, tfDur: 12.0, tfStyle: 'titan',
      hybridName: 'Tidebound Corsaire', hybridAccent: '#7dd3fc', hybridAtk: 1.24, hybridSpd: 1.16, hybridDr: 0.16, hybridLs: 0.08, hybridDur: 10.0,
      tfFieldName: 'Abyssal Trench Tsunami', tfFieldRange: 860, tfFieldDmg: 4.10, tfFieldKind: 'gale_field',
      tfFieldDesc: 'Unleashes a dark abyssal tsunami across half the field (860px), crushing guards & healing 15%!',
      tfPerk: 'Beast (12s): Colossal tentacle reach & +22% DR -> Hybrid (10s): Trident tidal waves',
      branches: [
        { id: 'a', name: 'Deep Sea Fortress', desc: 'Water Shield doubles & reflects 20% melee DMG' },
        { id: 'b', name: 'Crushing Undertow', desc: 'S2 & Ult deal +30% DMG and pull harder' }
      ],
      visual: { skin: '#0c4a6e', armor: '#1e293b', trim: '#0ea5e9', eye: '#38bdf8', beastType: 'kraken', hornColor: '#0284c7' }
    },
    {
      id: 'anubis', name: 'Anubis', title: 'Dune Jackal', unlock: 1,
      weapon: 'khopesh_staff', weaponLabel: 'Solar Khopesh',
      hp: 635, atk: 30, def: 16, spd: 1.14, reach: 132, st: 5, ac: 5, rc: 9, crit: 0.15, accent: '#f59e0b',
      passiveName: 'Soul Scale', passiveDesc: 'Executing foes below 30% HP restores +12% HP & +25% Form Energy',
      basicName: 'Khopesh Judgement', basicDesc: 'Curved golden blade sweeps that harvest soul sparks',
      s1: { id: 'anubis_flash', name: 'Sand Mirage Rush', short: 'MIRAGE', cd: 180, dmg: 1.80, desc: 'Dissolves into golden sand, rematerializing with a soul cleave' },
      s2: { id: 'anubis_slashes', name: 'Pharaoh Sand-Blades', short: 'DUNES', cd: 270, dmg: 2.40, desc: '3 sweeping khopesh arcs raising a blinding sandstorm vortex' },
      s3: { id: 'anubis_ult', name: 'Duat Soul Reckoning', short: 'DUAT', cd: 690, hits: 7, dmg: 5.20, desc: 'Calls spectral jackals & 7 golden soul-pillars from the underworld' },
      isBeastHero: true,
      tfName: 'Solar Sand-Jackal', tfAccent: '#fbbf24', tfAtk: 1.38, tfSpd: 1.24, tfDr: 0.15, tfLs: 0.14, tfDur: 11.5, tfStyle: 'horns',
      hybridName: 'Pharaoh Wraith', hybridAccent: '#fde68a', hybridAtk: 1.23, hybridSpd: 1.20, hybridDr: 0.12, hybridLs: 0.10, hybridDur: 9.5,
      tfFieldName: 'Sands of Duat Eclipse', tfFieldRange: 840, tfFieldDmg: 4.05, tfFieldKind: 'solar_field',
      tfFieldDesc: 'Engulfs half the field (840px) in golden underworld sand, draining souls & dealing 4.05x ATK!',
      tfPerk: 'Beast (11.5s): High Lifesteal & Soul Drain -> Hybrid (9.5s): Golden sand-blade waves',
      branches: [
        { id: 'a', name: 'Underworld Judge', desc: '+25% Execute DMG vs enemies below 40% HP' },
        { id: 'b', name: 'Eternal Sands', desc: 'Sandstorm zones last +50% longer & slow foes' }
      ],
      visual: { skin: '#1c1917', armor: '#92400e', trim: '#fbbf24', eye: '#fef08a', beastType: 'jackal', hornColor: '#f59e0b' }
    },
    {
      id: 'kodiak', name: 'Kodiak', title: 'Quake Ursine', unlock: 15,
      weapon: 'seismic_mauls', weaponLabel: 'Seismic Mauls',
      hp: 820, atk: 35, def: 24, spd: 0.90, reach: 126, st: 7, ac: 7, rc: 12, crit: 0.10, accent: '#a8a29e',
      passiveName: 'Earthshaker Hide', passiveDesc: 'Super-Armor on heavy hits; taking damage builds +10% Rage Energy',
      basicName: 'Ursine Slam', basicDesc: 'Crushing twin-paw boulder strikes that rattle the floor',
      s1: { id: 'kodiak_flash', name: 'Avalanche Charge', short: 'CHARGE', cd: 210, dmg: 2.00, desc: 'Unstoppable armored bear-charge smashing guards & launching foes' },
      s2: { id: 'kodiak_slashes', name: 'Fissure Maul Smash', short: 'QUAKE', cd: 294, dmg: 2.65, desc: '2 thunderous ground slams sending seismic rock spikes forward' },
      s3: { id: 'kodiak_ult', name: 'Continental Collapse', short: 'TITAN', cd: 740, hits: 4, dmg: 5.45, desc: '4 colossal tectonic slams shattering the entire frontline' },
      isBeastHero: true,
      tfName: 'Colossus Stone-Bear', tfAccent: '#d6d3d1', tfAtk: 1.44, tfSpd: 1.14, tfDr: 0.25, tfLs: 0.08, tfDur: 12.5, tfStyle: 'titan',
      hybridName: 'Tectonic Berserker', hybridAccent: '#f59e0b', hybridAtk: 1.28, hybridSpd: 1.18, hybridDr: 0.18, hybridLs: 0.06, hybridDur: 10.0,
      tfFieldName: 'Tectonic Bear Roar', tfFieldRange: 850, tfFieldDmg: 4.25, tfFieldKind: 'volcano_field',
      tfFieldDesc: 'Cracks half the battlefield (850px) with stone pillars & shockwaves, shattering all blocks!',
      tfPerk: 'Beast (12.5s): +25% DR, permanent Super-Armor -> Hybrid (10s): Faster seismic berserker punches',
      branches: [
        { id: 'a', name: 'Mountain Colossus', desc: '+20% Max HP & +8% flat Damage Reduction' },
        { id: 'b', name: 'Aftershock Fury', desc: 'Every skill spawns an extra earth tremor' }
      ],
      visual: { skin: '#44403c', armor: '#57534e', trim: '#f59e0b', eye: '#fb923c', beastType: 'bear', hornColor: '#a8a29e' }
    },
    {
      id: 'nyx', name: 'Nyx', title: 'Eclipse Panther', unlock: 30,
      weapon: 'lunar_whip', weaponLabel: 'Lunar Whip-Blade',
      hp: 560, atk: 29, def: 12, spd: 1.32, reach: 136, st: 4, ac: 4, rc: 7, crit: 0.22, accent: '#a855f7',
      passiveName: 'Night Prowler', passiveDesc: 'Dashing grants 1.5s Shadow Cloak (+45% next hit Crit DMG)',
      basicName: 'Eclipse Lash', basicDesc: 'Whip-fast shadow-feline lashes with deceptive mid-range reach',
      s1: { id: 'nyx_flash', name: 'Panther Phase-Lunge', short: 'PHASE', cd: 156, dmg: 1.80, desc: 'Vanishes into moonlight, striking behind the foe with a shadow lash' },
      s2: { id: 'nyx_slashes', name: 'Crescent Prowl Rend', short: 'PROWL', cd: 252, dmg: 2.40, desc: '4 acrobatic whip-claw flips leaving explosive twilight sigils' },
      s3: { id: 'nyx_ult', name: 'Midnight Stalker Eclipse', short: 'ECLIPSE', cd: 650, hits: 8, dmg: 5.25, desc: 'Dims the arena and delivers 8 untargetable panther-claw slashes' },
      isBeastHero: true,
      tfName: 'Umbral Sabretooth', tfAccent: '#c084fc', tfAtk: 1.40, tfSpd: 1.35, tfDr: 0.10, tfLs: 0.16, tfDur: 11.0, tfStyle: 'beast',
      hybridName: 'Nightveil Huntress', hybridAccent: '#e9d5ff', hybridAtk: 1.24, hybridSpd: 1.28, hybridDr: 0.08, hybridLs: 0.12, hybridDur: 9.5,
      tfFieldName: 'Lunar Shadow Hunt', tfFieldRange: 840, tfFieldDmg: 4.10, tfFieldKind: 'shadow_claw_field',
      tfFieldDesc: 'Blankets half the field (840px) in umbral claws, crit-striking & draining 18% HP!',
      tfPerk: 'Beast (11s): Blinding Sabretooth speed & Stealth -> Hybrid (9.5s): Long-range moon-whip crits',
      branches: [
        { id: 'a', name: 'Apex Predator', desc: '+15% Crit Chance & Crits heal 6% Max HP' },
        { id: 'b', name: 'Moonlit Mirage', desc: 'Shadow Cloak lasts 2.5s & -20% Dash CD' }
      ],
      visual: { skin: '#1e1b4b', armor: '#3b0764', trim: '#c084fc', eye: '#f0abfc', beastType: 'panther', hornColor: '#a855f7' }
    },
    {
      id: 'arachna', name: 'Arachna', title: 'Silk Weaver', unlock: 50,
      weapon: 'web_needles', weaponLabel: 'Venom Needles',
      hp: 595, atk: 28, def: 14, spd: 1.20, reach: 140, st: 4, ac: 5, rc: 8, crit: 0.17, accent: '#ec4899',
      passiveName: 'Silk Snare', passiveDesc: 'Hits apply Silk Slow (-30% SPD); snared foes take +18% Skill DMG',
      basicName: 'Needle Thread', basicDesc: 'Precise long-needle thrusts trailing violet venom threads',
      s1: { id: 'arachna_flash', name: 'Web Zip-Pull', short: 'WEB', cd: 174, dmg: 1.70, desc: 'Fires a silk tether pulling herself in or yanking foes into a venom bite' },
      s2: { id: 'arachna_slashes', name: 'Widow Needle Volley', short: 'VOLLEY', cd: 264, dmg: 2.35, desc: '3 spinning silk-blade sweeps firing 5 venom web-needles' },
      s3: { id: 'arachna_ult', name: 'Brood Queen Cocoon', short: 'COCOON', cd: 680, hits: 7, dmg: 5.15, desc: 'Traps foes in a violet web vortex & skewers them 7 times with poison' },
      isBeastHero: true,
      tfName: 'Brood Widow Queen', tfAccent: '#f472b6', tfAtk: 1.38, tfSpd: 1.26, tfDr: 0.14, tfLs: 0.16, tfDur: 11.5, tfStyle: 'beast',
      hybridName: 'Spinneret Assassin', hybridAccent: '#fbcfe8', hybridAtk: 1.24, hybridSpd: 1.22, hybridDr: 0.10, hybridLs: 0.12, hybridDur: 9.5,
      tfFieldName: 'Crimson Web Labyrinth', tfFieldRange: 850, tfFieldDmg: 4.00, tfFieldKind: 'lotus_field',
      tfFieldDesc: 'Weaves a deadly silk net across half the field (850px), snaring, poisoning & draining all foes!',
      tfPerk: 'Beast (11.5s): 8-limb venom barrage & Web Snares -> Hybrid (9.5s): Rapid piercing silk needles',
      branches: [
        { id: 'a', name: 'Black Widow Toxin', desc: 'Venom deals +50% damage & bursts on Ult' },
        { id: 'b', name: 'Master Weaver', desc: 'Web Snares briefly root foes & +20% Lifesteal' }
      ],
      visual: { skin: '#31102f', armor: '#831843', trim: '#ec4899', eye: '#f43f5e', beastType: 'spider', hornColor: '#f472b6' }
    },
    {
      id: 'aurelion', name: 'Aurelion', title: 'Radiant Griffin', unlock: 70,
      weapon: 'sun_lance', weaponLabel: 'Solar Lance',
      hp: 690, atk: 34, def: 19, spd: 1.18, reach: 152, st: 5, ac: 6, rc: 9, crit: 0.18, accent: '#fde047',
      passiveName: 'Solar Radiance', passiveDesc: 'Radiant aura heals +1.5% HP/sec & empowers every 4th hit with True Solar DMG',
      basicName: 'Dawn Lance', basicDesc: 'Majestic golden spear thrusts beaming radiant light',
      s1: { id: 'aurelion_flash', name: 'Sunbeam Charge', short: 'BEAM', cd: 180, dmg: 1.95, desc: 'Blazes across the screen as a golden comet piercing all foes' },
      s2: { id: 'aurelion_slashes', name: 'Griffin Wing Flare', short: 'FLARE', cd: 276, dmg: 2.55, desc: '3 radiant lance arcs erupting golden feather shockwaves' },
      s3: { id: 'aurelion_ult', name: 'Supernova Judgement', short: 'NOVA', cd: 700, hits: 7, dmg: 5.50, desc: 'Ascends on golden wings raining 7 celestial solar lances' },
      isBeastHero: true,
      tfName: 'Celestial Sun-Griffin', tfAccent: '#fef08a', tfAtk: 1.44, tfSpd: 1.28, tfDr: 0.18, tfLs: 0.12, tfDur: 12.0, tfStyle: 'wings',
      hybridName: 'Dawnwing Paladin', hybridAccent: '#fcd34d', hybridAtk: 1.28, hybridSpd: 1.22, hybridDr: 0.14, hybridLs: 0.10, hybridDur: 10.0,
      tfFieldName: 'Celestial Dawn Domain', tfFieldRange: 900, tfFieldDmg: 4.30, tfFieldKind: 'solar_field',
      tfFieldDesc: 'Bathes half the field (900px) in blinding solar judgement, smiting foes & healing 20% HP!',
      tfPerk: 'Beast (12s): Golden winged griffin beams -> Hybrid (10s): Radiant paladin true-damage strikes',
      branches: [
        { id: 'a', name: 'Eternal Sun', desc: 'Transformation heals +25% HP & grants a 20% Shield' },
        { id: 'b', name: 'Radiant Execution', desc: 'Skills ignore 30% DEF & deal +20% Crit DMG' }
      ],
      visual: { skin: '#fef3c7', armor: '#b45309', trim: '#fde047', eye: '#ffffff', beastType: 'griffin', hornColor: '#fde047' }
    }
  ];

  // Append only if not already present (idempotent!)
  BEAST_ROSTER.forEach(hero => {
    if (!SE.ROSTER.some(x => x.id === hero.id)) SE.ROSTER.push(hero);
  });

  /* --------------------------------------------------------------------------
     2. UNIQUE DAMAGING DASH PROFILES FOR ALL 22 CHARACTERS (2x RANGE!)
     -------------------------------------------------------------------------- */
  SE.DASH_PROFILES = {
    // Original 12 Characters
    kuro:     { name: 'IAIDO SLASH',     dmg: 0.85, color: '#38bdf8', fx: 'slash',   kb: 7,  status: 'crit_edge',  label: 'IAIDO DASH!' },
    akane:    { name: 'CRIMSON BLEED',   dmg: 0.78, color: '#fb7185', fx: 'bleed',   kb: 5,  status: 'bleed',      label: 'BLOOD STEP!' },
    goro:     { name: 'ONI RAM',         dmg: 1.05, color: '#f97316', fx: 'quake',   kb: 16, status: 'guardbreak', label: 'ONI RAM!' },
    ren:      { name: 'GALE PIERCE',     dmg: 0.75, color: '#34d399', fx: 'wind',    kb: 9,  status: 'launch',     label: 'GALE DASH!' },
    kage:     { name: 'VENOM TRAIL',     dmg: 0.80, color: '#a3e635', fx: 'poison',  kb: 6,  status: 'poison',     label: 'VENOM STEP!' },
    sora:     { name: 'GLACIAL SKATE',   dmg: 0.82, color: '#60a5fa', fx: 'frost',   kb: 7,  status: 'chill',      label: 'FROST DASH!' },
    jin:      { name: 'JET SHOULDER',    dmg: 0.92, color: '#fbbf24', fx: 'solar',   kb: 12, status: 'stun',       label: 'JET IMPACT!' },
    vex:      { name: 'PHANTOM RIP',     dmg: 0.88, color: '#c084fc', fx: 'shadow',  kb: 6,  status: 'lifesteal',  label: 'SHADOW RIP!' },
    raijin:   { name: 'VOLT BLINK',      dmg: 0.90, color: '#22d3ee', fx: 'bolt',    kb: 8,  status: 'chain',      label: 'VOLT BLINK!' },
    carmilla: { name: 'PETAL SIPHON',    dmg: 0.80, color: '#f43f5e', fx: 'siphon',  kb: 6,  status: 'siphon',     label: 'ROSE DRAIN!' },
    kurogane: { name: 'HELLFIRE CHARGE', dmg: 1.00, color: '#ef4444', fx: 'fire',    kb: 13, status: 'burn',       label: 'FLAME RUSH!' },
    umbra:    { name: 'VOID TEAR',       dmg: 0.95, color: '#e879f9', fx: 'void',    kb: 10, status: 'armor_pen',  label: 'VOID TEAR!' },
    // 10 New Beast -> Hybrid Characters
    fenrir:   { name: 'FROSTFANG LUNGE', dmg: 0.90, color: '#7dd3fc', fx: 'frost',   kb: 9,  status: 'chill',      label: 'FANG LUNGE!' },
    ignis:    { name: 'DRAKE JET',       dmg: 0.96, color: '#fb923c', fx: 'fire',    kb: 11, status: 'burn',       label: 'DRAKE BURST!' },
    valkor:   { name: 'MACH TALON',      dmg: 0.85, color: '#67e8f9', fx: 'wind',    kb: 10, status: 'launch',     label: 'SONIC TALON!' },
    mantis:   { name: 'ACID SCYTHE',     dmg: 0.92, color: '#4ade80', fx: 'poison',  kb: 7,  status: 'poison',     label: 'ACID SLICE!' },
    kraken:   { name: 'RIPTIDE SLAM',    dmg: 0.94, color: '#0ea5e9', fx: 'tide',    kb: 13, status: 'pull',       label: 'RIPTIDE!' },
    anubis:   { name: 'SAND PHANTOM',    dmg: 0.88, color: '#fbbf24', fx: 'solar',   kb: 8,  status: 'siphon',     label: 'SOUL SAND!' },
    kodiak:   { name: 'BOULDER CRUSH',   dmg: 1.08, color: '#d6d3d1', fx: 'quake',   kb: 17, status: 'guardbreak', label: 'QUAKE RAM!' },
    nyx:      { name: 'UMBRAL POUNCE',   dmg: 0.90, color: '#c084fc', fx: 'shadow',  kb: 7,  status: 'crit_edge',  label: 'NIGHT POUNCE!' },
    arachna:  { name: 'SILK SKEWER',     dmg: 0.84, color: '#ec4899', fx: 'poison',  kb: 6,  status: 'chill',      label: 'SILK SNARE!' },
    aurelion: { name: 'SOLAR COMET',     dmg: 0.98, color: '#fde047', fx: 'solar',   kb: 11, status: 'armor_pen',  label: 'SOLAR COMET!' }
  };

  /* --------------------------------------------------------------------------
     2.5. 3-STAGE NARUTO/ANIME EVOLVING SKILL KITS (BASE -> BEAST -> HYBRID)
     - Base Form uses hero's tactical shinobi kit (or player-swapped skills)
     - Beast Form (tfStage === 1) unleashes raw Tailed-Beast / Bijuu abilities
     - Hybrid Form (tfStage === 2) shifts to high-speed Controlled Sage mastery
     -------------------------------------------------------------------------- */
  SE.BEAST_STAGE_SKILLS = {
    fenrir: {
      beast: {
        s1: { id: 'fenrir_b_s1', name: 'Glacial Jaw Lunge', short: 'B-JAW', cd: 138, dmg: 2.25, isCustom: true, kind: 'dash', fx: 'freeze', color: '#7dd3fc', desc: 'Tailed-Wolf lunges across the field, freezing foes solid' },
        s2: { id: 'fenrir_b_s2', name: 'Eternal Blizzard Field', short: 'B-BLIZZ', cd: 210, dmg: 2.95, isCustom: true, kind: 'storm', stormKind: 'blizzard', fx: 'freeze', color: '#38bdf8', desc: 'Summons an over-time blizzard raining frost lances across the field for 3.5s' },
        s3: { id: 'fenrir_b_s3', name: 'Tailed-Beast Frost Beam', short: 'B-BEAM', cd: 490, dmg: 5.90, hits: 8, isCustom: true, kind: 'beam', fx: 'freeze', color: '#bae6fd', desc: 'Fires a colossal arctic Bijuu cannon across the arena' }
      },
      hybrid: {
        s1: { id: 'fenrir_h_s1', name: 'Sage Moon-Step Blink', short: 'H-BLINK', cd: 112, dmg: 1.95, isCustom: true, kind: 'blink', fx: 'crit', color: '#e0f2fe', desc: 'Teleports behind the target with a guaranteed critical ice-claw' },
        s2: { id: 'fenrir_h_s2', name: 'Lycan Rasen-Claw', short: 'H-CLAW', cd: 184, dmg: 2.65, isCustom: true, kind: 'barrage', fx: 'freeze', color: '#7dd3fc', desc: 'Whirling 5-hit frost chakra claw barrage' },
        s3: { id: 'fenrir_h_s3', name: 'Eclipse Fang Judgment', short: 'H-FANG', cd: 440, dmg: 5.45, hits: 9, isCustom: true, kind: 'slash', motion: 'omnislash_dash', fx: 'freeze', color: '#38bdf8', desc: '9-hit Controlled Sage wolf-blade execution' }
      }
    },
    ignis: {
      beast: {
        s1: { id: 'ignis_b_s1', name: 'Wyrm Magma Charge', short: 'B-WYRM', cd: 150, dmg: 2.35, isCustom: true, kind: 'dash', fx: 'burn', color: '#fb923c', desc: 'Obsidian Drake rams forward leaving blazing craters' },
        s2: { id: 'ignis_b_s2', name: 'Flame Meteor Shower', short: 'B-METEOR', cd: 225, dmg: 3.10, isCustom: true, kind: 'meteor', stormKind: 'meteor_rain', fx: 'burn', color: '#f97316', desc: 'Rains blazing flame meteors across the battlefield over 4s while you fly & fight' },
        s3: { id: 'ignis_b_s3', name: 'Crimson Bijuu Breath', short: 'B-INFERNO', cd: 510, dmg: 6.10, hits: 9, isCustom: true, kind: 'beam', fx: 'burn', color: '#ef4444', desc: 'Full-screen dragonfire Bijuu beam incinerating guards' }
      },
      hybrid: {
        s1: { id: 'ignis_h_s1', name: 'Ash-Knight Flame Step', short: 'H-STEP', cd: 122, dmg: 2.05, isCustom: true, kind: 'blink', fx: 'burn', color: '#fdba74', desc: 'Blazing flash-step strike igniting targets on contact' },
        s2: { id: 'ignis_h_s2', name: 'Dragon-Sage Flame Wheel', short: 'H-WHEEL', cd: 196, dmg: 2.75, isCustom: true, kind: 'vortex', fx: 'burn', color: '#fb923c', desc: 'Spinning solar halberd vortex pulling & burning foes' },
        s3: { id: 'ignis_h_s3', name: 'Amaterasu Drake Slash', short: 'H-DRAKE', cd: 460, dmg: 5.65, hits: 8, isCustom: true, kind: 'barrage', fx: 'burn', color: '#f97316', desc: '8-hit controlled draconic flame combo' }
      }
    },
    valkor: {
      beast: {
        s1: { id: 'valkor_b_s1', name: 'Thunderbird Mach Dive', short: 'B-MACH', cd: 130, dmg: 2.15, isCustom: true, kind: 'dash', fx: 'stun', color: '#67e8f9', desc: 'Supersonic thunder-dive shocking every enemy in its path' },
        s2: { id: 'valkor_b_s2', name: 'Sky-King Thunderbolt Field', short: 'B-BOLTS', cd: 205, dmg: 2.85, isCustom: true, kind: 'storm', stormKind: 'thunder_storm', fx: 'stun', color: '#22d3ee', desc: 'Strikes enemies with over-time thunderbolts across the field for 4s with stun' },
        s3: { id: 'valkor_b_s3', name: 'Tempest Bijuu Ray', short: 'B-RAY', cd: 480, dmg: 5.80, hits: 9, isCustom: true, kind: 'beam', fx: 'stun', color: '#a5f3fc', desc: 'Piercing storm-lightning beam tearing across the sky' }
      },
      hybrid: {
        s1: { id: 'valkor_h_s1', name: 'Gale Seraph Blink', short: 'H-GALE', cd: 108, dmg: 1.90, isCustom: true, kind: 'blink', fx: 'haste', color: '#cffafe', desc: 'Instant wind-flash behind foes + Haste surge' },
        s2: { id: 'valkor_h_s2', name: 'Wind-Sage Razor Spiral', short: 'H-SPIRAL', cd: 178, dmg: 2.60, isCustom: true, kind: 'vortex', fx: 'launch', color: '#67e8f9', desc: 'Launches enemies skyward inside a cutting wind spiral' },
        s3: { id: 'valkor_h_s3', name: 'Heavenly Feather Barrage', short: 'H-WINGS', cd: 430, dmg: 5.40, hits: 10, isCustom: true, kind: 'barrage', fx: 'crit', color: '#22d3ee', desc: '10-hit aerial speed-blade storm with guaranteed crits' }
      }
    },
    mantis: {
      beast: {
        s1: { id: 'mantis_b_s1', name: 'Apex Scythe Rush', short: 'B-RUSH', cd: 132, dmg: 2.25, isCustom: true, kind: 'dash', fx: 'poison', color: '#86efac', desc: 'Hyper-fast chitin lunge injecting corrosive bio-venom' },
        s2: { id: 'mantis_b_s2', name: 'Acid Rain Storm', short: 'B-ACID', cd: 204, dmg: 2.90, isCustom: true, kind: 'storm', stormKind: 'acid_rain', fx: 'poison', color: '#4ade80', desc: 'Rains corrosive bio-acid across the arena over 3.5s melting enemy armor' },
        s3: { id: 'mantis_b_s3', name: 'Emerald Acid Cannon', short: 'B-ACID', cd: 480, dmg: 5.95, hits: 10, isCustom: true, kind: 'beam', fx: 'poison', color: '#bef264', desc: 'Pressurized bio-plasma beam dissolving everything ahead' }
      },
      hybrid: {
        s1: { id: 'mantis_h_s1', name: 'Phantom Chitin Blink', short: 'H-SNAP', cd: 105, dmg: 2.00, isCustom: true, kind: 'blink', fx: 'crit', color: '#bbf7d0', desc: 'Instant assassin blink with lethal twin-scythe crit' },
        s2: { id: 'mantis_h_s2', name: 'Jade Scythe Cyclone', short: 'H-SPIN', cd: 176, dmg: 2.85, isCustom: true, kind: 'vortex', motion: 'spin_whirl', fx: 'stun', color: '#4ade80', desc: 'Blinding multi-slash flurry inflicting heavy Bleed' },
        s3: { id: 'mantis_h_s3', name: 'Sage Reaper Guillotine', short: 'H-REAP', cd: 435, dmg: 5.55, hits: 11, isCustom: true, kind: 'slash', fx: 'poison', color: '#86efac', desc: '11-hit emerald chakra guillotine combo' }
      }
    },
    kraken: {
      beast: {
        s1: { id: 'kraken_b_s1', name: 'Abyssal Tidal Crash', short: 'B-TIDE', cd: 152, dmg: 2.30, isCustom: true, kind: 'dash', fx: 'pull', color: '#38bdf8', desc: 'Surges in a massive wave dragging foes into tentacle range' },
        s2: { id: 'kraken_b_s2', name: 'Abyssal Geyser Field', short: 'B-GEYSER', cd: 222, dmg: 3.00, isCustom: true, kind: 'storm', stormKind: 'geyser_field', fx: 'launch', color: '#0ea5e9', desc: 'Erupts pressurized ocean geysers across the field over 4s launching foes' },
        s3: { id: 'kraken_b_s3', name: 'Hydro Bijuu Hydrocannon', short: 'B-HYDRO', cd: 515, dmg: 6.00, hits: 7, isCustom: true, kind: 'beam', fx: 'shield', color: '#7dd3fc', desc: 'High-pressure ocean beam + massive Water Shield' }
      },
      hybrid: {
        s1: { id: 'kraken_h_s1', name: 'Corsair Trident Surge', short: 'H-SURGE', cd: 124, dmg: 2.00, isCustom: true, kind: 'dash', fx: 'shield', color: '#bae6fd', desc: 'Sleek water-cloak dash granting a fresh Water Shield' },
        s2: { id: 'kraken_h_s2', name: 'Ocean-Sage Geyser', short: 'H-GEYSER', cd: 194, dmg: 2.70, isCustom: true, kind: 'nova', fx: 'launch', color: '#38bdf8', desc: 'Erupts pressurized geysers launching foes airborne' },
        s3: { id: 'kraken_h_s3', name: 'Trident Maelstrom Dance', short: 'H-DANCE', cd: 460, dmg: 5.50, hits: 8, isCustom: true, kind: 'barrage', fx: 'drain', color: '#0ea5e9', desc: '8-hit controlled water-trident storm draining HP' }
      }
    },
    anubis: {
      beast: {
        s1: { id: 'anubis_b_s1', name: 'Duat Jackal Pounce', short: 'B-DUAT', cd: 144, dmg: 2.25, isCustom: true, kind: 'dash', fx: 'drain', color: '#fbbf24', desc: 'Golden jackal tears through foes siphoning life force' },
        s2: { id: 'anubis_b_s2', name: 'Solar Pillar Judgment', short: 'B-PILLAR', cd: 216, dmg: 2.95, isCustom: true, kind: 'storm', stormKind: 'solar_pillars', fx: 'drain', color: '#f59e0b', desc: 'Calls golden solar judgment pillars over 4s draining enemy HP' },
        s3: { id: 'anubis_b_s3', name: 'Solar Ra Bijuu Beam', short: 'B-SOLAR', cd: 500, dmg: 6.00, hits: 8, isCustom: true, kind: 'beam', fx: 'drain', color: '#fde68a', desc: 'Blinding golden judgment beam harvesting enemy souls' }
      },
      hybrid: {
        s1: { id: 'anubis_h_s1', name: 'Mirage Sand-Blink', short: 'H-SAND', cd: 116, dmg: 1.98, isCustom: true, kind: 'blink', fx: 'crit', color: '#fef08a', desc: 'Vanishes into golden dust for a lethal back-slash' },
        s2: { id: 'anubis_h_s2', name: 'Wraith Khopesh Vortex', short: 'H-VORTEX', cd: 188, dmg: 2.68, isCustom: true, kind: 'vortex', fx: 'pull', color: '#fbbf24', desc: 'Swirling golden khopesh storm trapping enemies' },
        s3: { id: 'anubis_h_s3', name: 'Scales of Eternity', short: 'H-SCALES', cd: 450, dmg: 5.55, hits: 8, isCustom: true, kind: 'slash', fx: 'drain', color: '#f59e0b', desc: '8-hit Pharaoh Sage soul-reaping slashes' }
      }
    },
    kodiak: {
      beast: {
        s1: { id: 'kodiak_b_s1', name: 'Titan Boulder Stampede', short: 'B-STOMP', cd: 160, dmg: 2.45, isCustom: true, kind: 'dash', fx: 'stun', color: '#f59e0b', desc: 'Colossal stone-bear stampede crushing blocks & stunning' },
        s2: { id: 'kodiak_b_s2', name: 'Earth-Core Quake Nova', short: 'B-QUAKE', cd: 232, dmg: 3.20, isCustom: true, kind: 'nova', motion: 'flip_slam', fx: 'stun', color: '#d6d3d1', desc: 'Shatters the ground launching all nearby foes sky-high' },
        s3: { id: 'kodiak_b_s3', name: 'Tectonic Aftershock Field', short: 'B-TITAN', cd: 530, dmg: 6.25, hits: 6, isCustom: true, kind: 'storm', stormKind: 'quake_field', fx: 'stun', color: '#fbbf24', desc: 'Triggers over-time seismic aftershock fissures across the field for 5s' }
      },
      hybrid: {
        s1: { id: 'kodiak_h_s1', name: 'Seismic Fist Rush', short: 'H-FIST', cd: 130, dmg: 2.15, isCustom: true, kind: 'dash', fx: 'shield', color: '#fde68a', desc: 'Armored berserker dash granting Stone Armor shield' },
        s2: { id: 'kodiak_h_s2', name: 'Sage Mountain Breaker', short: 'H-BREAK', cd: 200, dmg: 2.85, isCustom: true, kind: 'barrage', fx: 'stun', color: '#f59e0b', desc: '5-hit seismic shockwave uppercuts' },
        s3: { id: 'kodiak_h_s3', name: 'Earthshaker Overdrive', short: 'H-EARTH', cd: 470, dmg: 5.75, hits: 7, isCustom: true, kind: 'nova', fx: 'stun', color: '#fbbf24', desc: 'Controlled tectonic overdrive slamming the whole frontline' }
      }
    },
    nyx: {
      beast: {
        s1: { id: 'nyx_b_s1', name: 'Void Panther Pounce', short: 'B-VOID', cd: 128, dmg: 2.20, isCustom: true, kind: 'blink', fx: 'bleed', color: '#c084fc', desc: 'Shadow beast teleports with a rending void-fang bite' },
        s2: { id: 'nyx_b_s2', name: 'Void Blade Rain', short: 'B-VOID', cd: 202, dmg: 2.85, isCustom: true, kind: 'storm', stormKind: 'void_blades', fx: 'bleed', color: '#a855f7', desc: 'Rains dimensional shadow daggers over 3.5s inflicting heavy bleed' },
        s3: { id: 'nyx_b_s3', name: 'Abyssal Bijuu Void Ray', short: 'B-RAY', cd: 475, dmg: 5.85, hits: 9, isCustom: true, kind: 'beam', fx: 'drain', color: '#e879f9', desc: 'Concentrated dark-matter Bijuu beam across the stage' }
      },
      hybrid: {
        s1: { id: 'nyx_h_s1', name: 'Nightveil Flash-Blink', short: 'H-FLASH', cd: 102, dmg: 1.95, isCustom: true, kind: 'blink', fx: 'haste', color: '#f0abfc', desc: 'Zero-delay shadow blink + Haste boost' },
        s2: { id: 'nyx_h_s2', name: 'Phantom Whip Flurry', short: 'H-WHIP', cd: 174, dmg: 2.65, isCustom: true, kind: 'barrage', fx: 'crit', color: '#c084fc', desc: 'Blinding 6-hit purple chakra whip combo' },
        s3: { id: 'nyx_h_s3', name: 'Eclipse Shadow Clone Art', short: 'H-CLONE', cd: 425, dmg: 5.50, hits: 10, isCustom: true, kind: 'slash', motion: 'omnislash_dash', fx: 'crit', color: '#a855f7', desc: '10-hit shadow-clone omni-directional assassination' }
      }
    },
    arachna: {
      beast: {
        s1: { id: 'arachna_b_s1', name: 'Broodmother Web Rush', short: 'B-WEB', cd: 138, dmg: 2.20, isCustom: true, kind: 'dash', fx: 'poison', color: '#f472b6', desc: 'Giant crimson arachnid lunges snaring & poisoning foes' },
        s2: { id: 'arachna_b_s2', name: 'Crimson Web Barrage', short: 'B-SILK', cd: 212, dmg: 2.90, isCustom: true, kind: 'storm', stormKind: 'web_barrage', fx: 'poison', color: '#ec4899', desc: 'Drops venomous silk bombs across the field over 3.5s poisoning foes' },
        s3: { id: 'arachna_b_s3', name: 'Crimson Silk Bijuu Blast', short: 'B-SILK', cd: 490, dmg: 5.90, hits: 8, isCustom: true, kind: 'beam', fx: 'poison', color: '#fbcfe8', desc: 'Unleashes a devastating crimson venom-silk torrent' }
      },
      hybrid: {
        s1: { id: 'arachna_h_s1', name: 'Silk-Thread Blink', short: 'H-SILK', cd: 112, dmg: 1.95, isCustom: true, kind: 'blink', fx: 'poison', color: '#fbcfe8', desc: 'Zips along crimson threads behind the enemy' },
        s2: { id: 'arachna_h_s2', name: 'Eight-Limb Chakra Dance', short: 'H-DANCE', cd: 184, dmg: 2.68, isCustom: true, kind: 'barrage', fx: 'bleed', color: '#f472b6', desc: '8-limb spinning crimson web-blade barrage' },
        s3: { id: 'arachna_h_s3', name: 'Blood-Web Puppet Finale', short: 'H-FINALE', cd: 440, dmg: 5.50, hits: 9, isCustom: true, kind: 'vortex', fx: 'drain', color: '#ec4899', desc: 'Traps foes in a crimson silk storm draining HP' }
      }
    },
    aurelion: {
      beast: {
        s1: { id: 'aurelion_b_s1', name: 'Solar Griffin Charge', short: 'B-SOLAR', cd: 142, dmg: 2.30, isCustom: true, kind: 'dash', fx: 'heal', color: '#fde047', desc: 'Radiant griffin rockets through foes & restores HP' },
        s2: { id: 'aurelion_b_s2', name: 'Celestial Starfall', short: 'B-STAR', cd: 215, dmg: 3.00, isCustom: true, kind: 'meteor', stormKind: 'starfall', fx: 'stun', color: '#facc15', desc: 'Rains golden celestial starfall meteors across the arena for 4s with stun' },
        s3: { id: 'aurelion_b_s3', name: 'Dawn-King Bijuu Beam', short: 'B-DAWN', cd: 500, dmg: 6.10, hits: 9, isCustom: true, kind: 'beam', fx: 'heal', color: '#fef08a', desc: 'Purifying solar Bijuu beam blasting foes & healing Aurelion' }
      },
      hybrid: {
        s1: { id: 'aurelion_h_s1', name: 'Dawnwing Flash Spear', short: 'H-SPEAR', cd: 115, dmg: 2.05, isCustom: true, kind: 'blink', fx: 'crit', color: '#fef08a', desc: 'Golden light-speed blink thrust with guaranteed crit' },
        s2: { id: 'aurelion_h_s2', name: 'Paladin Sun-Halo Nova', short: 'H-HALO', cd: 186, dmg: 2.72, isCustom: true, kind: 'nova', fx: 'shield', color: '#fcd34d', desc: 'Radiant shockwave granting a Golden Light Shield' },
        s3: { id: 'aurelion_h_s3', name: 'Six-Paths Solar Judgment', short: 'H-JUDGE', cd: 445, dmg: 5.65, hits: 9, isCustom: true, kind: 'barrage', fx: 'heal', color: '#facc15', desc: '9-hit heavenly Sage spear judgment restoring HP' }
      }
    }
  };

  SE.getBeastStageSkill = function (f, slotKey) {
    if (!f || !f.char) return null;
    const c = f.char;
    if (c.isBeastHero && f.transformed) {
      const stageKey = f.tfStage === 2 ? 'hybrid' : 'beast';
      const set = SE.BEAST_STAGE_SKILLS[c.id] && SE.BEAST_STAGE_SKILLS[c.id][stageKey];
      if (set && set[slotKey]) return set[slotKey];
    }
    if (f.slot === 0 && SE.getActiveSkill) return SE.getActiveSkill(c.id, slotKey, SE.save);
    return c[slotKey];
  };

  /* --------------------------------------------------------------------------
     3. HIGH-FPS 60FPS RASTER SPRITE ANIMATOR + FALLBACK RENDERER & PORTRAITS
     - Frame atlases (13 actions x 6 frames per hero) from window.SE_BEAST_PACK
     - Fixed scale and foot anchor per hero, stateframe-driven animation,
       form-transition shockwave rings, and crisp WebP portraits!
     -------------------------------------------------------------------------- */
  /* v10 frame-strip animator: 13 rows x 6 frames per hero, one atlas each.
     Every frame carries a foot anchor [x,y,w,h,anchorX,anchorY], and each hero has ONE
     pixel scale, so poses never change size or jump around between frames. */
  const BEAST_IMGS = {};
  const BEAST_PORTRAIT_CACHE = {};

  function getAtlas(hid) {
    const pack = window.SE_BEAST_PACK && window.SE_BEAST_PACK.heroes && window.SE_BEAST_PACK.heroes[hid];
    if (!pack) return null;
    if (!BEAST_IMGS[hid]) { const im = new Image(); im.src = pack.atlas; BEAST_IMGS[hid] = { im, pack }; }
    return BEAST_IMGS[hid];
  }
  if (window.SE_BEAST_PACK) Object.keys(window.SE_BEAST_PACK.heroes).forEach(getAtlas);

  const FORM_SCALE = [1.0, 1.15, 1.08];               // base, beast, hybrid
  const RUN_LOOP = {                                   // frames of each run row that are real strides
    base:   { def: [1, 2, 3, 4, 5], ignis: [2, 3, 4, 5], anubis: [1, 2, 3, 4] },
    beast:  { def: [0, 1, 2, 3, 4, 5] },
    hybrid: { def: [1, 2, 3, 4, 5] }
  };
  const IDLE_ROW = { aurelion: { 1: ['b_s3', 0] } };   // [row, frame] when the default stance looks mid-charge

  function pickFrame(f, stage) {
    const p = stage === 1 ? 'b_' : (stage === 2 ? 'h_' : '');
    const st = f.state || 'IDLE', id = f.char.id;
    const idle = (IDLE_ROW[id] && IDLE_ROW[id][stage]) || [p + 's1', 0];
    const form = stage === 1 ? 'beast' : (stage === 2 ? 'hybrid' : 'base');
    const loop = RUN_LOOP[form][id] || RUN_LOOP[form].def;
    if (st === 'KO') return { row: idle[0], i: idle[1] };
    if (f._tfAnim && f._tfAnim.t < 54 && stage === 1) return { row: 'tf', i: Math.min(5, f._tfAnim.t / 9 | 0) };
    if (st === 'DASH') return { row: p + 'run', i: Math.min(5, (f.stateFrame || 0) / 2 | 0) };
    const a = f._act;
    if (a && a.t < a.dur && !(st === 'WALK' && a.t > 20)) return { row: p + a.slot, i: Math.min(5, a.t * 6 / a.dur | 0) };
    if (st === 'HITSTUN') return { row: idle[0], i: idle[1] };
    if (st === 'ATTACK') {
      const m = f.moves && f.moves[f.moveKey];
      const total = m ? Math.max(8, Math.round((m.st + m.ac + m.rc) / f.getCadenceScale())) : 24;
      const t = Math.min(0.999, (f.stateFrame || 0) / total);
      const row = f.moveKey === 'light2' ? 's2' : (f.moveKey === 'light3' ? 's3' : 's1');
      return { row: p + row, i: t * 6 | 0 };
    }
    if (st === 'BLOCK' || f.parryActiveTimer > 0) return { row: idle[0], i: idle[1] };
    if (st === 'JUMP' || f.grounded === false) return { row: p + 'run', i: loop[(f.vy < -4 ? 1 : (f.vy < 4 ? 2 : 3)) % loop.length] };
    if (st === 'WALK') return { row: p + 'run', i: loop[((f._runDist || 0) / (stage === 1 ? 30 : 24) | 0) % loop.length] };
    return { row: idle[0], i: idle[1] };
  }

  SE.BeastSprites = {
    isBeastChar(charObj) {
      return Boolean(charObj && charObj.isBeastHero);
    },

    getPackImages(hid) { return getAtlas(hid); },

    drawBeastFighter(ctx, f, pose, sc, dir, tick) {
      const c = f.char;
      const stage = f.transformed ? (f.tfStage === 2 ? 2 : 1) : 0; // 0=base, 1=beast, 2=hybrid
      const col = stage === 1 ? c.tfAccent : (stage === 2 ? (c.hybridAccent || c.tfAccent) : c.accent);
      const atlas = getAtlas(c.id);
      const st = f.state || 'IDLE';

      // Track form-transition shockwave burst
      if (f._prevBeastStage !== undefined && f._prevBeastStage !== stage) {
        f._tfBurstTimer = 20;
      }
      f._prevBeastStage = stage;
      if (f._tfBurstTimer > 0) f._tfBurstTimer--;

      if (atlas && atlas.im.complete && atlas.im.naturalWidth) {
        {
          const fastCrowd = Boolean(f._fastCrowd);
          const anim = SE.BeastAnim && SE.BeastAnim(f, stage, tick);
          const fr = anim || pickFrame(f, stage);
          const [sx, sy, sw, sh, ax, ay] = atlas.pack.f[fr.row][fr.i];
          // one scale per hero + form; the transform row eases from human size to beast size
          const formK = fr.row === 'tf' ? 1 + (FORM_SCALE[1] - 1) * fr.i / 5 : FORM_SCALE[stage];
          const k = 128 * sc / atlas.pack.h * formK;
          const targetVisH = (stage === 1 ? 140 : (stage === 2 ? 138 : 128)) * sc;
          // Ground shadow (skipped when Multi-Lane Batched Shadow Pass already drew it!)
          if (!f._skipShadow) {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.42)';
            ctx.beginPath();
            ctx.ellipse(f.x, f.y + 1 * sc, (stage === 1 ? 46 : 30) * sc, 8 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Stage Aura Glow (fast flat ring in crowd lane, gradient in active lane)
          if (stage > 0 && st !== 'KO') {
            ctx.save();
            if (fastCrowd) {
              ctx.fillStyle = col; ctx.globalAlpha = 0.16;
              ctx.beginPath(); ctx.arc(f.x, f.y - 68 * sc, (stage === 1 ? 76 : 64) * sc, 0, Math.PI * 2); ctx.fill();
            } else {
              const pulse = 1 + Math.sin(tick * 0.16) * 0.05;
              const rad = (stage === 1 ? 86 : 74) * sc * pulse;
              const grd = ctx.createRadialGradient(f.x, f.y - 68 * sc, 10 * sc, f.x, f.y - 68 * sc, rad);
              grd.addColorStop(0, col + (stage === 1 ? '55' : '42'));
              grd.addColorStop(0.55, col + '1c');
              grd.addColorStop(1, 'transparent');
              ctx.fillStyle = grd;
              ctx.beginPath();
              ctx.arc(f.x, f.y - 68 * sc, rad, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          const tilt = st === 'HITSTUN' ? -0.08 : (st === 'KO' ? -1.35 : 0);
          const breathe = st === 'IDLE' && !f._act ? 1 + Math.sin(tick * 0.07 + (f.uid || 0)) * 0.012 : 1;

          ctx.save();
          const useFilter = f.flashFrames > 3 && !fastCrowd && !(window.Game && window.Game.mode === 'SAVAGE') && ('filter' in ctx);
          if (f.spinAngle) {
            // Upright attack pose with a whirlwind around the body (no whole-sprite rotation)
            const sm = f.skillMotion ? f.skillMotion.type : '';
            const whirl = sm === 'spin_whirl';
            const lean = whirl ? Math.sin(tick * 0.5) * 0.07 : (sm === 'dash_drill' ? 0.22 : (sm === 'rising_upper' ? -0.2 : 0.3));
            const face = whirl ? ((tick >> 3) & 1 ? -dir : dir) : dir;
            const arcs = (front) => {
              ctx.save(); ctx.lineCap = 'round';
              for (let n = 0; n < 3; n++) {
                const a = (tick * 0.34 + n * 2.1) % (Math.PI * 2);
                const from = front ? Math.max(0, a - 0.6) : Math.PI + Math.max(0, a - 0.6);
                const to = front ? Math.min(Math.PI, a + 1.1) : Math.PI + Math.min(Math.PI, a + 1.1);
                if (to <= from) continue;
                const hy = f.y - targetVisH * (0.2 + n * 0.24), rx = targetVisH * (0.42 + n * 0.09);
                ctx.globalAlpha = front ? 0.85 : 0.45;
                ctx.strokeStyle = col; ctx.lineWidth = (7 - n) * sc;
                ctx.beginPath(); ctx.ellipse(f.x, hy, rx, rx * 0.24, 0, from, to); ctx.stroke();
                ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6 * sc; ctx.stroke();
              }
              ctx.restore();
            };
            if (whirl) arcs(false);
            const body = (ox, alpha) => {
              ctx.save(); ctx.globalAlpha *= alpha;
              ctx.translate(f.x + ox, f.y); ctx.scale(face, 1); ctx.rotate(lean);
              ctx.drawImage(atlas.im, sx, sy, sw, sh, -ax * k, -ay * k, sw * k, sh * k);
              ctx.restore();
            };
            const trail = whirl ? Math.sin(tick * 0.6) * 22 * sc : -dir * 30 * sc;
            body(trail, 0.22); body(trail * 0.5, 0.35);
            if (useFilter) ctx.filter = 'brightness(1.35)';
            body(0, 1);
            ctx.filter = 'none';
            if (whirl) arcs(true);
          } else if (anim) {
            ctx.translate(f.x + dir * anim.x * sc, f.y + anim.y * sc + (st === 'KO' ? -14 * sc : 0));
            ctx.scale(dir, 1);
            if (anim.rot) ctx.rotate(anim.rot);
            ctx.scale(anim.sx, anim.sy);
            if (useFilter) ctx.filter = 'brightness(1.6)';
            if (anim.under) {
              const [ux, uy, uw, uh, uax, uay] = atlas.pack.f[anim.under.row][anim.under.i];
              ctx.drawImage(atlas.im, ux, uy, uw, uh, -uax * k, -uay * k, uw * k, uh * k);
            }
            ctx.drawImage(atlas.im, sx, sy, sw, sh, -ax * k, -ay * k, sw * k, sh * k);
          } else {
            // continuous motion every screen frame, so six drawings do not read as a slideshow
            let mx = 0, my = 0, sy2 = breathe;
            const busy = f._act && f._act.t < f._act.dur ? f._act.t / f._act.dur : -1;
            if (busy >= 0) {
              const push = Math.sin(Math.PI * Math.min(1, busy * 1.15));
              mx = dir * 9 * push * sc; sy2 = 1 - 0.035 * Math.sin(Math.PI * 2 * busy);
            } else if (st === 'WALK') {
              my = -Math.abs(Math.sin((f._runDist || 0) / (stage === 1 ? 30 : 24) * Math.PI)) * 3 * sc;
            } else if (st === 'HITSTUN') mx = Math.sin(tick * 1.7) * 2.5 * sc;
            ctx.translate(f.x + mx, f.y + my + (st === 'KO' ? -14 * sc : 0));
            ctx.scale(dir, sy2);
            if (tilt) ctx.rotate(tilt);
            if (useFilter) ctx.filter = 'brightness(1.6)';
            ctx.drawImage(atlas.im, sx, sy, sw, sh, -ax * k, -ay * k, sw * k, sh * k);
          }
          ctx.restore();

          // Form-Transition Shockwave Ring
          if (f._tfBurstTimer > 0) {
            const prog = 1 - f._tfBurstTimer / 20;
            ctx.save();
            ctx.globalAlpha = (1 - prog) * 0.85;
            ctx.strokeStyle = col;
            ctx.lineWidth = (8 * (1 - prog) + 2) * sc;
            ctx.beginPath();
            ctx.arc(f.x, f.y - 65 * sc, (30 + prog * 115) * sc, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Subtle status overlays
          if (f.burnTimer > 0) {
            ctx.save(); ctx.fillStyle = '#f97316'; ctx.globalAlpha = 0.55;
            for (let i = 0; i < 3; i++) {
              ctx.beginPath();
              ctx.arc(f.x + Math.sin(tick * 0.3 + i * 2) * 20 * sc, f.y - 54 * sc - ((tick * 2 + i * 16) % 48) * sc, 4.5 * sc, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
          if (f.chillTimer > 0) {
            ctx.save(); ctx.fillStyle = '#bae6fd'; ctx.globalAlpha = 0.55;
            for (let i = 0; i < 3; i++) {
              ctx.beginPath();
              ctx.arc(f.x + Math.sin(tick * 0.14 + i * 2.1) * 24 * sc, f.y - 36 * sc - ((tick * 1.1 + i * 28) % 80) * sc, 3 * sc, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
          if (f.stunTimer > 0) {
            ctx.save(); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.ellipse(f.x, f.y - 128 * sc, 18 * sc, 5 * sc, tick * 0.2, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          }

          // Clean Stage Badge above head when transformed
          if (stage > 0 && st !== 'KO') {
            ctx.save();
            ctx.font = `900 ${Math.round(10 * sc)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillStyle = col;
            ctx.fillText(stage === 1 ? '🐺 BEAST' : '⚡ HYBRID', f.x, f.y - (stage === 1 ? 162 : 150) * sc);
            ctx.restore();
          }

          return { tip: { x: f.x + dir * (stage === 1 ? 66 : 56) * sc, y: f.y - 68 * sc }, hdX: f.x, hdY: f.y - 115 * sc };
        }
      }

      // Safe fallback while the atlas decodes (never returns undefined!)
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(0, -64 * sc, 26 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return { tip: { x: f.x + dir * 52 * sc, y: f.y - 68 * sc }, hdX: f.x, hdY: f.y - 110 * sc };
    },

    makePortraitSVG(c, transformed, tfStage) {
      const stage = transformed ? (tfStage === 2 ? 2 : 1) : 0;
      const key = c.id + '_' + stage;
      if (BEAST_PORTRAIT_CACHE[key]) return BEAST_PORTRAIT_CACHE[key];

      const pack = window.SE_BEAST_PACK && window.SE_BEAST_PACK.heroes && window.SE_BEAST_PACK.heroes[c.id];
      const glow = stage === 1 ? (c.tfAccent || '#fbbf24') : (stage === 2 ? (c.hybridAccent || '#38bdf8') : (c.accent || '#38bdf8'));
      if (pack) {
        const src = pack.portrait[stage];
        const badge = stage === 1 ? 'BEAST' : (stage === 2 ? 'HYBRID' : '');
        const badgeHtml = badge
          ? `<span style="position:absolute;bottom:2px;right:3px;font-size:8px;font-weight:900;padding:1px 4px;border-radius:4px;background:rgba(5,8,18,0.85);color:${glow};border:1px solid ${glow}66;">${badge}</span>`
          : '';
        const html = `<div style="position:relative;width:100%;height:100%;border-radius:12px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(circle at 50% 42%, ${glow}4d 0%, #090f1df2 84%);">` +
          `<img src="${src}" alt="${c.name}" style="width:94%;height:94%;object-fit:contain;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.68));pointer-events:none;"/>${badgeHtml}</div>`;
        BEAST_PORTRAIT_CACHE[key] = html;
        return html;
      }

      const v = c.visual || { skin: '#cbd5e1', armor: '#334155', trim: c.accent, eye: '#fff', hornColor: c.accent };
      const tag = stage === 1 ? 'BEAST' : (stage === 2 ? 'HYBRID' : 'BASE');
      return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;border-radius:10px;"><rect width="120" height="120" fill="#090d1a"/><circle cx="60" cy="52" r="24" fill="${v.skin}" stroke="${glow}" stroke-width="3"/><text x="60" y="108" text-anchor="middle" fill="${glow}" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900">${c.name.toUpperCase()} • ${tag}</text></svg>`;
    }
  };

  /* --------------------------------------------------------------------------
     4. UNIQUE TRANSFORMATION TRACK DEFINITIONS (for AudioEngine)
     -------------------------------------------------------------------------- */
  SE.BEAST_TRANSFORM_THEMES = {
    fenrir:   { root: 73.42,  scale: 'minor',         bpm: 158, prog: [0, 5, 3, 6], drums: 'hyper', bass: ['gallop', 'sawtooth', 0.23], lead: ['sawtooth', 3, 0.64, 2, 0.11], pad: ['sine', 0.06],     arp: [1, 'koto', 0.06, 4],     percKind: 'tom' },
    ignis:    { root: 82.41,  scale: 'phrygian',      bpm: 152, prog: [0, 1, 6, 1], drums: 'boss',  bass: ['gallop', 'square', 0.22],   lead: ['sawtooth', 2, 0.62, 2, 0.11], pad: ['sawtooth', 0.06], arp: null,                     percKind: 'tom' },
    valkor:   { root: 110.00, scale: 'lydian',        bpm: 168, prog: [0, 4, 2, 5], drums: 'brk',   bass: ['synth', 'triangle', 0.22],  lead: ['square', 3, 0.70, 1, 0.10],   pad: ['triangle', 0.06], arp: [1, 'triangle', 0.06, 4], percKind: 'clap' },
    mantis:   { root: 92.50,  scale: 'phrygDom',      bpm: 164, prog: [0, 1, 4, 0], drums: 'brk',   bass: ['acid', 'sawtooth', 0.22],   lead: ['square', 3, 0.68, 1, 0.10],   pad: ['sawtooth', 0.05], arp: [2, 'square', 0.05, 4],   percKind: 'conga' },
    kraken:   { root: 65.41,  scale: 'harmonicMinor', bpm: 138, prog: [0, 5, 6, 3], drums: 'heavy', bass: ['eighth', 'sawtooth', 0.25], lead: ['sawtooth', 2, 0.56, 3, 0.11], pad: ['sawtooth', 0.07], arp: [1, 'koto', 0.05, 3],     percKind: 'bell' },
    anubis:   { root: 73.42,  scale: 'phrygDom',      bpm: 148, prog: [0, 1, 5, 4], drums: 'tribal',bass: ['sync', 'sawtooth', 0.23],   lead: ['koto', 3, 0.64, 2, 0.12],     pad: ['triangle', 0.06], arp: [1, 'koto', 0.06, 4],     percKind: 'conga' },
    kodiak:   { root: 61.74,  scale: 'minor',         bpm: 132, prog: [0, 3, 5, 6], drums: 'heavy', bass: ['quarter', 'square', 0.26],  lead: ['sawtooth', 2, 0.52, 3, 0.11], pad: ['sawtooth', 0.06], arp: null,                     percKind: 'tom' },
    nyx:      { root: 98.00,  scale: 'hirajoshi',     bpm: 170, prog: [0, 2, 4, 3], drums: 'hyper', bass: ['synth', 'sawtooth', 0.21],  lead: ['koto', 3, 0.72, 1, 0.11],     pad: ['sine', 0.055],    arp: [2, 'koto', 0.06, 4],     percKind: 'clap' },
    arachna:  { root: 87.31,  scale: 'harmonicMinor', bpm: 156, prog: [0, 6, 5, 4], drums: 'brk',   bass: ['acid', 'triangle', 0.22],   lead: ['koto', 3, 0.66, 2, 0.10],     pad: ['sawtooth', 0.05], arp: [2, 'koto', 0.055, 4],    percKind: 'bell' },
    aurelion: { root: 103.83, scale: 'lydian',        bpm: 154, prog: [0, 4, 5, 1], drums: 'drive', bass: ['gallop', 'triangle', 0.22], lead: ['koto', 3, 0.64, 3, 0.12],     pad: ['triangle', 0.075],arp: [1, 'koto', 0.065, 4],    percKind: 'bell' }
  };
})();
