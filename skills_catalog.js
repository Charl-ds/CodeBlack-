'use strict';
window.SE = window.SE || {};

/* ============================================================================
   75 ADDITIONAL REPLACEABLE SKILLS (25 S1 + 25 S2 + 25 S3)
   Equippable on ANY hero's S1, S2, or S3 slot in both 2D & 3D combat.
   ============================================================================ */
SE.SKILL_SCHOOLS = [
  { id:'all',    label:'All Schools', icon:'⚡' },
  { id:'flame',  label:'Flame',       icon:'🔥' },
  { id:'frost',  label:'Frost',       icon:'❄️' },
  { id:'storm',  label:'Storm',       icon:'⚡' },
  { id:'shadow', label:'Shadow',      icon:'🌑' },
  { id:'light',  label:'Celestial',   icon:'✨' },
  { id:'blood',  label:'Blood',       icon:'🩸' },
  { id:'wind',   label:'Wind',        icon:'🌪️' },
  { id:'earth',  label:'Earth',       icon:'⛰️' }
];

SE.EXTRA_SKILLS = [
  /* ===================== 25 S1 SKILLS (FLASH / MOBILITY / STRIKE) ===================== */
  { id:'ex_s1_01', slot:'s1', school:'flame',  icon:'🔥', color:'#f97316', name:'Ember Dash',         short:'EMBER',  cd:168, dmg:1.85, kind:'dash',        fx:'burn',   desc:'Blazing forward surge scorching every enemy in your path.' },
  { id:'ex_s1_02', slot:'s1', school:'flame',  icon:'🌋', color:'#ea580c', name:'Magma Uppercut',     short:'MAGMA',  cd:186, dmg:1.95, kind:'slam',        fx:'launch', desc:'Eruptive rising flame punch launching foes skyward.' },
  { id:'ex_s1_03', slot:'s1', school:'flame',  icon:'☄️', color:'#fb923c', name:'Cinder Dart',        short:'CINDER', cd:150, dmg:1.70, kind:'proj',        fx:'burn',   desc:'Fires 2 searing fireballs that ignite targets on impact.' },
  { id:'ex_s1_04', slot:'s1', school:'frost',  icon:'❄️', color:'#38bdf8', name:'Frostbite Blink',    short:'FROST',  cd:174, dmg:1.75, kind:'blink',       fx:'freeze', desc:'Blinks behind the nearest enemy with a chilling back-cut.' },
  { id:'ex_s1_05', slot:'s1', school:'frost',  icon:'🧊', color:'#0ea5e9', name:'Icicle Lance',       short:'ICICLE', cd:162, dmg:1.80, kind:'proj',        fx:'freeze', desc:'Launches a piercing glacial spear that chills & slows foes.' },
  { id:'ex_s1_06', slot:'s1', school:'frost',  icon:'🌨️', color:'#7dd3fc', name:'Glacial Slide',      short:'GLIDE',  cd:168, dmg:1.75, kind:'dash',        fx:'shield', desc:'Low frost-glide slicing enemies while gaining a cryo shield.' },
  { id:'ex_s1_07', slot:'s1', school:'storm',  icon:'⚡', color:'#facc15', name:'Spark Step',         short:'SPARK',  cd:156, dmg:1.80, kind:'blink',       fx:'stun',   desc:'Teleports as a lightning bolt, stunning the struck target.' },
  { id:'ex_s1_08', slot:'s1', school:'storm',  icon:'🌩️', color:'#eab308', name:'Arc Javelin',        short:'ARC',    cd:168, dmg:1.85, kind:'proj',        fx:'stun',   desc:'Hurls a high-voltage thunder spear with brief micro-stun.' },
  { id:'ex_s1_09', slot:'s1', school:'storm',  icon:'🔋', color:'#fde047', name:'Static Rush',        short:'STATIC', cd:162, dmg:1.80, kind:'dash',        fx:'haste',  desc:'Electrified sprint through foes boosting movement speed.' },
  { id:'ex_s1_10', slot:'s1', school:'shadow', icon:'🌑', color:'#a855f7', name:'Phantom Ambush',     short:'AMBUSH', cd:162, dmg:1.90, kind:'blink',       fx:'crit',   desc:'Shadow-warps behind a foe for a high-crit ambush slash.' },
  { id:'ex_s1_11', slot:'s1', school:'shadow', icon:'🕳️', color:'#9333ea', name:'Gravity Snap',       short:'SNAP',   cd:180, dmg:1.75, kind:'vortex',      fx:'pull',   desc:'Creates a mini void rift yanking nearby enemies toward you.' },
  { id:'ex_s1_12', slot:'s1', school:'shadow', icon:'👁️', color:'#c084fc', name:'Umbral Kunai',       short:'KUNAI',  cd:144, dmg:1.65, kind:'proj',        fx:'poison', desc:'Throws 3 dark shadow daggers inflicting venom.' },
  { id:'ex_s1_13', slot:'s1', school:'light',  icon:'✨', color:'#fef08a', name:'Radiant Lunge',      short:'RADIANT',cd:174, dmg:1.80, kind:'dash',        fx:'heal',   desc:'Golden dash piercing foes while restoring 6% Max HP.' },
  { id:'ex_s1_14', slot:'s1', school:'light',  icon:'☀️', color:'#fde68a', name:'Solar Bolt',         short:'SOLAR',  cd:156, dmg:1.85, kind:'proj',        fx:'burn',   desc:'Fires a blinding beam of sunlight across the battlefield.' },
  { id:'ex_s1_15', slot:'s1', school:'light',  icon:'🛡️', color:'#fef9c3', name:'Aegis Charge',       short:'AEGIS',  cd:186, dmg:1.75, kind:'heal_shield', fx:'shield', desc:'Holy shield bash granting a protective light barrier.' },
  { id:'ex_s1_16', slot:'s1', school:'blood',  icon:'🩸', color:'#f43f5e', name:'Vampiric Fang',      short:'FANG',   cd:174, dmg:1.85, kind:'blink',       fx:'drain',  desc:'Blinks to a foe and drains 35% of damage dealt as HP.' },
  { id:'ex_s1_17', slot:'s1', school:'blood',  icon:'🗡️', color:'#e11d48', name:'Crimson Skewer',     short:'SKEWER', cd:168, dmg:1.90, kind:'dash',        fx:'bleed',  desc:'Piercing scarlet thrust leaving heavy bleeding wounds.' },
  { id:'ex_s1_18', slot:'s1', school:'blood',  icon:'🧪', color:'#10b981', name:'Venom Fang Shot',    short:'VENOM',  cd:156, dmg:1.70, kind:'proj',        fx:'poison', desc:'Spits 2 corrosive venom orbs that melt enemy armor.' },
  { id:'ex_s1_19', slot:'s1', school:'wind',   icon:'🌪️', color:'#2dd4bf', name:'Zephyr Cut',         short:'ZEPHYR', cd:144, dmg:1.75, kind:'dash',        fx:'haste',  desc:'Ultra-fast gale dash with short cooldown and haste.' },
  { id:'ex_s1_20', slot:'s1', school:'wind',   icon:'🍃', color:'#34d399', name:'Gale Crescent',      short:'GALE',   cd:156, dmg:1.80, kind:'proj',        fx:'launch', desc:'Sends a slicing wind arc that pops enemies upward.' },
  { id:'ex_s1_21', slot:'s1', school:'wind',   icon:'🦅', color:'#5eead4', name:'Skyward Vault',      short:'SKY',    cd:168, dmg:1.85, kind:'slam',        fx:'launch', desc:'Acrobatic air-kick launching yourself and foes upward.' },
  { id:'ex_s1_22', slot:'s1', school:'earth',  icon:'⛰️', color:'#d97706', name:'Boulder Tackle',     short:'TACKLE', cd:192, dmg:2.05, kind:'dash',        fx:'stun',   desc:'Armored stone shoulder-ram smashing through crowds.' },
  { id:'ex_s1_23', slot:'s1', school:'earth',  icon:'🪨', color:'#b45309', name:'Quake Stomp',        short:'STOMP',  cd:180, dmg:1.95, kind:'nova',        fx:'stun',   desc:'Heavy foot stomp cracking the ground in a shockwave.' },
  { id:'ex_s1_24', slot:'s1', school:'earth',  icon:'💎', color:'#22d3ee', name:'Crystal Shard',      short:'SHARD',  cd:156, dmg:1.80, kind:'proj',        fx:'crit',   desc:'Launches razor prism crystals with elevated crit rate.' },
  { id:'ex_s1_25', slot:'s1', school:'shadow', icon:'⚔️', color:'#818cf8', name:'Mirage Feint',       short:'MIRAGE', cd:150, dmg:1.85, kind:'blink',       fx:'haste',  desc:'Phase-steps behind target, leaving an exploding decoy.' },

  /* ===================== 25 S2 SKILLS (TECH / AOE / COMBO) ===================== */
  { id:'ex_s2_01', slot:'s2', school:'flame',  icon:'🔥', color:'#f97316', name:'Inferno Ring',       short:'RING',   cd:264, dmg:2.45, kind:'nova',        fx:'burn',   desc:'Detonates a 360° ring of fire around your warrior.' },
  { id:'ex_s2_02', slot:'s2', school:'flame',  icon:'🌋', color:'#ea580c', name:'Lava Pillars',       short:'PILLAR', cd:288, dmg:2.60, kind:'meteor',      fx:'burn',   desc:'Erupts 3 volcanic magma pillars beneath nearby foes.' },
  { id:'ex_s2_03', slot:'s2', school:'flame',  icon:'🐉', color:'#fb923c', name:'Flame Fang Flurry',  short:'PYRO',   cd:258, dmg:2.50, kind:'barrage',     fx:'burn',   hits:4, desc:'4 blazing weapon arcs scorching everything ahead.' },
  { id:'ex_s2_04', slot:'s2', school:'frost',  icon:'❄️', color:'#38bdf8', name:'Blizzard Vortex',    short:'BLIZZ',  cd:276, dmg:2.40, kind:'vortex',      fx:'freeze', desc:'Swirling frost cyclone pulling and freezing enemies.' },
  { id:'ex_s2_05', slot:'s2', school:'frost',  icon:'🧊', color:'#0ea5e9', name:'Cryo Shatter',       short:'SHATTER',cd:264, dmg:2.55, kind:'nova',        fx:'freeze', desc:'Explodes outward in jagged ice shards chilling all foes.' },
  { id:'ex_s2_06', slot:'s2', school:'frost',  icon:'🛡️', color:'#7dd3fc', name:'Permafrost Aegis',   short:'ICEWALL',cd:288, dmg:2.20, kind:'heal_shield', fx:'shield', desc:'Freezes nearby foes and grants a heavy 25% HP frost shield.' },
  { id:'ex_s2_07', slot:'s2', school:'storm',  icon:'⚡', color:'#facc15', name:'Chain Lightning',    short:'CHAIN',  cd:270, dmg:2.50, kind:'meteor',      fx:'stun',   desc:'Calls down 3 arcing thunderbolts onto nearby targets.' },
  { id:'ex_s2_08', slot:'s2', school:'storm',  icon:'🌀', color:'#eab308', name:'Volt Spin',          short:'V-SPIN', cd:252, dmg:2.40, kind:'barrage',     fx:'stun',   hits:4, desc:'4 electrified whirling slashes shocking surrounding foes.' },
  { id:'ex_s2_09', slot:'s2', school:'storm',  icon:'🌩️', color:'#fde047', name:'Tempest Pulse',      short:'PULSE',  cd:264, dmg:2.45, kind:'nova',        fx:'haste',  desc:'Magnetic shockwave blasting enemies back & granting haste.' },
  { id:'ex_s2_10', slot:'s2', school:'shadow', icon:'🌑', color:'#a855f7', name:'Void Singularity',   short:'VOID',   cd:282, dmg:2.55, kind:'vortex',      fx:'pull',   desc:'Implodes space to drag all nearby enemies into a dark crush.' },
  { id:'ex_s2_11', slot:'s2', school:'shadow', icon:'🗡️', color:'#9333ea', name:'Eclipse Cross',      short:'CROSS',  cd:258, dmg:2.50, kind:'barrage',     fx:'crit',   hits:4, desc:'4 razor-sharp X-slashes with guaranteed high crit scaling.' },
  { id:'ex_s2_12', slot:'s2', school:'shadow', icon:'👻', color:'#c084fc', name:'Wraith Barrage',     short:'WRAITH', cd:270, dmg:2.45, kind:'proj',        fx:'poison', desc:'Unleashes 3 homing phantom blades across the arena.' },
  { id:'ex_s2_13', slot:'s2', school:'light',  icon:'✨', color:'#fef08a', name:'Sanctuary Wave',     short:'HEAL',   cd:294, dmg:2.20, kind:'heal_shield', fx:'heal',   desc:'Radiant shockwave dealing damage and healing 16% Max HP.' },
  { id:'ex_s2_14', slot:'s2', school:'light',  icon:'☀️', color:'#fde68a', name:'Judgement Beams',    short:'BEAMS',  cd:276, dmg:2.60, kind:'meteor',      fx:'stun',   desc:'Summons 3 heavenly light pillars striking enemies from above.' },
  { id:'ex_s2_15', slot:'s2', school:'light',  icon:'🌟', color:'#fef9c3', name:'Starburst Nova',     short:'STAR',   cd:264, dmg:2.50, kind:'nova',        fx:'crit',   desc:'Blinding starburst detonation around your hero.' },
  { id:'ex_s2_16', slot:'s2', school:'blood',  icon:'🩸', color:'#f43f5e', name:'Sanguine Vortex',    short:'SIPHON', cd:276, dmg:2.40, kind:'vortex',      fx:'drain',  desc:'Crimson whirl pulling enemies in and draining 40% damage as HP.' },
  { id:'ex_s2_17', slot:'s2', school:'blood',  icon:'🥀', color:'#e11d48', name:'Crimson Petals',     short:'PETALS', cd:258, dmg:2.45, kind:'proj',        fx:'bleed',  desc:'Launches a spread of 3 razor blood-petals inflicting Bleed.' },
  { id:'ex_s2_18', slot:'s2', school:'blood',  icon:'☠️', color:'#10b981', name:'Plague Nova',        short:'PLAGUE', cd:270, dmg:2.40, kind:'nova',        fx:'poison', desc:'Releases a toxic emerald blast poisoning all nearby enemies.' },
  { id:'ex_s2_19', slot:'s2', school:'wind',   icon:'🌪️', color:'#2dd4bf', name:'Cyclone Slash',      short:'CYCLONE',cd:252, dmg:2.45, kind:'vortex',      fx:'launch', desc:'Tornado spin lifting surrounding enemies off the ground.' },
  { id:'ex_s2_20', slot:'s2', school:'wind',   icon:'💨', color:'#34d399', name:'Razor Gale Volley',  short:'VOLLEY', cd:246, dmg:2.35, kind:'proj',        fx:'haste',  desc:'Fires 3 rapid wind sickles while accelerating your speed.' },
  { id:'ex_s2_21', slot:'s2', school:'wind',   icon:'🌀', color:'#5eead4', name:'Tempest Dance',      short:'DANCE',  cd:258, dmg:2.55, kind:'barrage',     fx:'crit',   hits:5, desc:'5 blinding aerial wind-blade slashes.' },
  { id:'ex_s2_22', slot:'s2', school:'earth',  icon:'⛰️', color:'#d97706', name:'Tectonic Slam',      short:'QUAKE',  cd:288, dmg:2.75, kind:'slam',        fx:'stun',   desc:'Leaps and slams the earth with a crushing stun shockwave.' },
  { id:'ex_s2_23', slot:'s2', school:'earth',  icon:'🛡️', color:'#b45309', name:'Iron Fortress',      short:'IRON',   cd:294, dmg:2.30, kind:'heal_shield', fx:'shield', desc:'Shatters nearby armor and grants a massive 30% HP stone shield.' },
  { id:'ex_s2_24', slot:'s2', school:'earth',  icon:'💎', color:'#22d3ee', name:'Prism Eruption',     short:'PRISM',  cd:270, dmg:2.60, kind:'meteor',      fx:'crit',   desc:'Summons 3 crystalline spikes exploding from the ground.' },
  { id:'ex_s2_25', slot:'s2', school:'flame',  icon:'💣', color:'#fb7185', name:'Solar Flare Bomb',   short:'FLARE',  cd:264, dmg:2.65, kind:'slam',        fx:'burn',   desc:'Aerial dive-bomb igniting a huge fiery crater.' },

  /* ===================== 25 S3 ULTIMATE SKILLS (HIGH-IMPACT BURST) ===================== */
  { id:'ex_s3_01', slot:'s3', school:'flame',  icon:'☄️', color:'#f97316', name:'Cataclysm Meteor',   short:'CATACLY',cd:690, dmg:5.40, kind:'meteor',      fx:'burn',   hits:5, desc:'Calls 5 colossal flaming meteors crashing across the field.' },
  { id:'ex_s3_02', slot:'s3', school:'flame',  icon:'🔥', color:'#ea580c', name:'Supernova Eruption', short:'SNOVA',  cd:660, dmg:5.25, kind:'nova',        fx:'burn',   hits:4, desc:'Massive solar detonation vaporizing everything in range.' },
  { id:'ex_s3_03', slot:'s3', school:'flame',  icon:'🐉', color:'#fb923c', name:'Dragonfire Storm',   short:'DRAGFIR',cd:690, dmg:5.35, kind:'barrage',     fx:'burn',   hits:7, desc:'7 ferocious flame-dragon slashes sweeping the arena.' },
  { id:'ex_s3_04', slot:'s3', school:'frost',  icon:'❄️', color:'#38bdf8', name:'Glacial Apocalypse', short:'APOCICE',cd:700, dmg:5.30, kind:'nova',        fx:'freeze', hits:5, desc:'Flash-freezes the battlefield before shattering all foes.' },
  { id:'ex_s3_05', slot:'s3', school:'frost',  icon:'🧊', color:'#0ea5e9', name:'Ice Queen Verdict',  short:'VERDICT',cd:680, dmg:5.20, kind:'meteor',      fx:'freeze', hits:6, desc:'Drops 6 giant glacial monoliths crushing frozen enemies.' },
  { id:'ex_s3_06', slot:'s3', school:'frost',  icon:'🌨️', color:'#7dd3fc', name:'Cryo Tempest',       short:'CRYOST', cd:660, dmg:5.15, kind:'vortex',      fx:'freeze', hits:7, desc:'Sub-zero hurricane pulling enemies into 7 frost cuts.' },
  { id:'ex_s3_07', slot:'s3', school:'storm',  icon:'⚡', color:'#facc15', name:'Zeus Judgement',     short:'ZEUS',   cd:690, dmg:5.45, kind:'meteor',      fx:'stun',   hits:6, desc:'6 sky-splitting thunderbolts annihilating every target.' },
  { id:'ex_s3_08', slot:'s3', school:'storm',  icon:'🌩️', color:'#eab308', name:'Plasma Overdrive',   short:'PLASMA', cd:660, dmg:5.30, kind:'barrage',     fx:'stun',   hits:8, desc:'8 hyper-speed lightning flashes tearing through crowds.' },
  { id:'ex_s3_09', slot:'s3', school:'storm',  icon:'🌀', color:'#fde047', name:'Maelstrom Core',     short:'MAELSTR',cd:680, dmg:5.20, kind:'vortex',      fx:'haste',  hits:6, desc:'Electromagnetic vortex pulling foes in while overcharging speed.' },
  { id:'ex_s3_10', slot:'s3', school:'shadow', icon:'🌑', color:'#a855f7', name:'Black Hole Collapse',short:'BLKHOLE',cd:710, dmg:5.55, kind:'vortex',      fx:'pull',   hits:7, desc:'Crushes all enemies inside a collapsing dark singularity.' },
  { id:'ex_s3_11', slot:'s3', school:'shadow', icon:'⚔️', color:'#9333ea', name:'Ten-Thousand Cuts',  short:'10KCUTS',cd:670, dmg:5.50, kind:'barrage',     fx:'crit',   hits:10,desc:'10 blinding dimensional slashes with lethal crit power.' },
  { id:'ex_s3_12', slot:'s3', school:'shadow', icon:'👁️', color:'#c084fc', name:'Nightmare Eclipse',  short:'ECLIPSE',cd:690, dmg:5.40, kind:'nova',        fx:'poison', hits:6, desc:'Plunges the field in darkness and detonates shadow waves.' },
  { id:'ex_s3_13', slot:'s3', school:'light',  icon:'✨', color:'#fef08a', name:'Heavenly Ascension', short:'ASCEND', cd:700, dmg:5.10, kind:'heal_shield', fx:'heal',   hits:5, desc:'Golden burst dealing massive damage & restoring 30% Max HP.' },
  { id:'ex_s3_14', slot:'s3', school:'light',  icon:'☀️', color:'#fde68a', name:'Solar Guillotine',   short:'GUILLOT',cd:690, dmg:5.60, kind:'slam',        fx:'stun',   hits:4, desc:'Leaps into the sun and cleaves down with divine wrath.' },
  { id:'ex_s3_15', slot:'s3', school:'light',  icon:'🌟', color:'#fef9c3', name:'Starfall Symphony',  short:'STARFAL',cd:680, dmg:5.35, kind:'meteor',      fx:'crit',   hits:7, desc:'Rains 7 celestial stars exploding on enemies.' },
  { id:'ex_s3_16', slot:'s3', school:'blood',  icon:'🩸', color:'#f43f5e', name:'Blood Moon Requiem', short:'REQUIEM',cd:690, dmg:5.30, kind:'nova',        fx:'drain',  hits:6, desc:'Crimson moon explosion draining 45% of damage dealt as HP.' },
  { id:'ex_s3_17', slot:'s3', school:'blood',  icon:'🗡️', color:'#e11d48', name:'Scarlet Slaughter',  short:'SLAUGHT',cd:670, dmg:5.45, kind:'barrage',     fx:'bleed',  hits:9, desc:'9 savage blood-blade flashes inflicting extreme Bleed.' },
  { id:'ex_s3_18', slot:'s3', school:'blood',  icon:'☠️', color:'#10b981', name:'Venom Apocalypse',   short:'TOXIC',  cd:680, dmg:5.25, kind:'vortex',      fx:'poison', hits:6, desc:'Swirling poison storm melting enemies inside a toxic core.' },
  { id:'ex_s3_19', slot:'s3', school:'wind',   icon:'🌪️', color:'#2dd4bf', name:'Hurricane Sovereign',short:'HURRIC', cd:660, dmg:5.20, kind:'vortex',      fx:'launch', hits:8, desc:'Colossal tornado launching and shredding every foe.' },
  { id:'ex_s3_20', slot:'s3', school:'wind',   icon:'💨', color:'#34d399', name:'Sky-Splitter Gale',  short:'SPLITTR',cd:650, dmg:5.35, kind:'barrage',     fx:'haste',  hits:8, desc:'8 sonic wind-blade slashes across the entire battlefield.' },
  { id:'ex_s3_21', slot:'s3', school:'earth',  icon:'⛰️', color:'#d97706', name:'Worldbreaker Slam',  short:'W-BREAK',cd:720, dmg:5.75, kind:'slam',        fx:'stun',   hits:4, desc:'Earth-shattering meteoric slam with gigantic shockwaves.' },
  { id:'ex_s3_22', slot:'s3', school:'earth',  icon:'💎', color:'#22d3ee', name:'Crystal Cataclysm',  short:'CRYSTAL',cd:690, dmg:5.45, kind:'meteor',      fx:'crit',   hits:6, desc:'Summons 6 towering prism spires exploding in crit shards.' },
  { id:'ex_s3_23', slot:'s3', school:'earth',  icon:'🛡️', color:'#b45309', name:'Titan Bastion',      short:'TITAN',  cd:700, dmg:5.15, kind:'heal_shield', fx:'shield', hits:4, desc:'Crushes enemies around you and grants a 45% HP Titan Shield.' },
  { id:'ex_s3_24', slot:'s3', school:'light',  icon:'👑', color:'#f59e0b', name:'Emperor Decree',     short:'DECREE', cd:680, dmg:5.50, kind:'nova',        fx:'stun',   hits:6, desc:'Golden shockwave of absolute command stunning all foes.' },
  { id:'ex_s3_25', slot:'s3', school:'shadow', icon:'🌌', color:'#818cf8', name:'Cosmic Annihilation',short:'COSMIC', cd:720, dmg:5.85, kind:'barrage',     fx:'crit',   hits:9, desc:'9 astral void-slashes tearing reality apart across the field.' }
];

SE.EXTRA_SKILL_MAP = {};
SE.EXTRA_SKILLS.forEach(s => { SE.EXTRA_SKILL_MAP[s.id] = s; });

SE.getActiveSkill = function(heroId, slotKey, saveObj) {
  const sv = saveObj || SE.save;
  const customId = sv && sv.customSkills && sv.customSkills[heroId] && sv.customSkills[heroId][slotKey];
  if (customId && SE.EXTRA_SKILL_MAP[customId]) {
    return Object.assign({ isCustom: true }, SE.EXTRA_SKILL_MAP[customId]);
  }
  const ch = (SE.ROSTER || []).find(x => x.id === heroId) || (SE.ROSTER || [])[0];
  return ch ? ch[slotKey] : null;
};

SE.equipCustomSkill = function(heroId, slotKey, skillId) {
  if (!SE.save.customSkills) SE.save.customSkills = {};
  if (!SE.save.customSkills[heroId]) SE.save.customSkills[heroId] = { s1: null, s2: null, s3: null };
  SE.save.customSkills[heroId][slotKey] = skillId || null;
  if (SE.SaveManager) SE.SaveManager.save(SE.save);
};
