'use strict';
window.SE = window.SE || {};

/* ============================================================================
   1. 12 PLAYABLE CHARACTERS:
      1 BASIC, SKILL 1 (FLASH), SKILL 2 (SLASHES), SKILL 3 (ULT BARRAGE),
      1 PASSIVE, 1 SEPARATE TRANSFORMATION WITH HALF-FIELD EFFECT + SKILL TREES
   ============================================================================ */
/* Gold is rare: every gold reward is divided by 35 (7,000 -> 200). */
SE.coin = v => v > 0 ? Math.max(1, Math.round(v / 35)) : 0;
SE.ROSTER = [
  { id:'kuro', name:'Kuro', title:'Shadow Ronin', unlock:1, weapon:'katana', weaponLabel:'Katana',
    hp:580, atk:260, def:12, spd:1.08, reach:116, st:5, ac:5, rc:9, crit:0.12, accent:'#38bdf8',
    passiveName:'Iaido Focus', passiveDesc:'+18% counter & post-parry dmg; every 4th hit cuts S1/S2 CD by 0.6s',
    basicName:'Moonlit Katana', basicDesc:'3-hit katana combo + fast Air Slash',
    s1:{ id:'kuro_flash', name:'Shadow Flash', short:'FLASH', cd:180, dmg:1.75, desc:'High-speed katana flash-blink slicing through all foes in a line' },
    s2:{ id:'kuro_slashes', name:'Crescent Twin Slashes', short:'SLASH', cd:270, dmg:2.30, desc:'3 rapid sweeping katana slashes launching a piercing shadow wave' },
    s3:{ id:'kuro_ult', name:'Judgement Slash Barrage', short:'BARRAGE', cd:660, hits:7, dmg:4.90, desc:'7 crisscross anime flashes ending in a massive sheath detonation' },
    tfName:'Eclipse Ronin', tfAccent:'#00f5ff', tfAtk:1.36, tfSpd:1.22, tfDr:0.12, tfLs:0.06, tfDur:11.0, tfStyle:'horns',
    tfFieldName:'Half-Field Eclipse Sever', tfFieldRange:800, tfFieldDmg:4.20, tfFieldKind:'eclipse_slash',
    tfFieldDesc:'Slices half the battlefield (800px) with 9 cyan anime slashes for 4.2x ATK True-Crit & resets S1/S2!',
    tfPerk:'Basic 3rd hits & S2 fire twin crescent waves; +25% Crit Chance',
    branches:[
      { id:'a', name:'Eclipse Edge', desc:'Critical hits cut S1 & S2 cooldowns by 1.0s; +10% Crit' },
      { id:'b', name:'Unseen Iaido', desc:'Perfect Parries heal +12% HP & deal +50% riposte damage' }
    ]
  },
  { id:'akane', name:'Akane', title:'Crimson Kunoichi', unlock:1, weapon:'sai', weaponLabel:'Dual Sai',
    hp:510, atk:23, def:10, spd:1.26, reach:84, st:3, ac:4, rc:7, crit:0.18, accent:'#fb7185',
    passiveName:'Phantom Step', passiveDesc:'Extended 2x-Dash i-frames & +15% Bleed DoT damage',
    basicName:'Twin Sai Flurry', basicDesc:'Blazing 3-hit sai chain + diving Air Slash',
    s1:{ id:'akane_flash', name:'Crimson Blink', short:'BLINK', cd:156, dmg:1.65, desc:'Instant smoke-flash behind target (works mid-air) with bleed backstab' },
    s2:{ id:'akane_slashes', name:'Scarlet Cross-Slashes', short:'X-SLASH', cd:240, dmg:2.25, desc:'4 blinding X-pattern sai slashes + back-flip throwing 3 bleed kunai' },
    s3:{ id:'akane_ult', name:'Blood Blossom Barrage', short:'BLOSSOM', cd:630, hits:8, dmg:4.80, desc:'Untargetable 8-hit omnidirectional blink-slash storm with heavy Bleed' },
    tfName:'Blood Moon Phantom', tfAccent:'#ff1e56', tfAtk:1.35, tfSpd:1.30, tfDr:0.08, tfLs:0.12, tfDur:10.5, tfStyle:'ribbon',
    tfFieldName:'Crimson Moon Domain', tfFieldRange:780, tfFieldDmg:3.95, tfFieldKind:'blood_slash',
    tfFieldDesc:'Paints half the field crimson (780px), slicing all enemies with 8 blood-moon slashes (3.95x ATK) + Bleed!',
    tfPerk:'+12% Lifesteal; all attacks stack crimson Bleed DoT',
    branches:[
      { id:'a', name:'Crimson Executioner', desc:'Bleed deals 2x damage & heals Akane for 50% of ticks' },
      { id:'b', name:'Shadow Mirage', desc:'2x Dash leaves an exploding crimson clone (-25% Dash CD)' }
    ]
  },
  { id:'goro', name:'Goro', title:'Iron Oni', unlock:1, weapon:'kanabo', weaponLabel:'Kanabo Club',
    hp:780, atk:36, def:22, spd:0.88, reach:130, st:8, ac:7, rc:13, crit:0.08, accent:'#f97316',
    passiveName:'Unbreakable Poise', passiveDesc:'Super-Armor during S1/S2/S3 & +10% flat Damage Reduction',
    basicName:'Oni Crusher', basicDesc:'Heavy sweeping kanabo strikes that stagger crowds',
    s1:{ id:'goro_flash', name:'Oni Bull-Flash', short:'RAM', cd:228, dmg:1.95, desc:'Armored high-speed rush smashing through enemies & knocking back' },
    s2:{ id:'goro_slashes', name:'Tectonic Cleave Swings', short:'CLEAVE', cd:312, dmg:2.60, desc:'2 massive guard-breaking horizontal & overhead smashes with shockwaves' },
    s3:{ id:'goro_ult', name:'Calamity Meteor Slam', short:'METEOR', cd:750, hits:3, dmg:5.10, desc:'Leaps high & crashes down with 3 colossal volcanic shockwaves' },
    tfName:'Calamity Titan Oni', tfAccent:'#ff4500', tfAtk:1.45, tfSpd:1.15, tfDr:0.22, tfLs:0.08, tfDur:12.0, tfStyle:'titan',
    tfFieldName:'Tectonic Field Fracture', tfFieldRange:820, tfFieldDmg:4.40, tfFieldKind:'volcano_field',
    tfFieldDesc:'Shatters half the battlefield (820px) with 5 volcanic faultlines (4.4x ATK), shattering blocks & launching foes!',
    tfPerk:'+22% DR, permanent Super-Armor on attacks & block-shatter',
    branches:[
      { id:'a', name:'Juggernaut Titan', desc:'+22% Max HP & 3rd Basic Attack gains Super-Armor' },
      { id:'b', name:'Volcanic Breaker', desc:'S1 & ULT spawn extra seismic waves (+25% Skill DMG)' }
    ]
  },
  { id:'ren', name:'Ren', title:'Gale Monk', unlock:1, weapon:'staff', weaponLabel:'Bo Staff',
    hp:620, atk:24, def:15, spd:1.15, reach:138, st:5, ac:6, rc:9, crit:0.10, accent:'#34d399',
    passiveName:'Chi Flow', passiveDesc:'+25% Transformation Energy gain from hits, parries & dodges',
    basicName:'Whirlwind Bo', basicDesc:'Long-reach polearm strikes controlling mid-range',
    s1:{ id:'ren_flash', name:'Gale Vault Flash', short:'VAULT', cd:192, dmg:1.70, desc:'Streaks forward on wind, piercing & launching enemies skyward' },
    s2:{ id:'ren_slashes', name:'Whirlwind Staff Flurry', short:'FLURRY', cd:300, dmg:2.15, desc:'4 spinning staff slashes deflecting projectiles & healing 10% HP' },
    s3:{ id:'ren_ult', name:'Tempest Dragon Barrage', short:'DRAGON', cd:690, hits:9, dmg:4.75, desc:'Summons a jade cyclone pulling enemies in for a 9-hit staff barrage' },
    tfName:'Tempest Arhat', tfAccent:'#10ffb0', tfAtk:1.33, tfSpd:1.25, tfDr:0.12, tfLs:0.08, tfDur:12.0, tfStyle:'halo',
    tfFieldName:'Sky-Clearing Jade Gale', tfFieldRange:840, tfFieldDmg:3.75, tfFieldKind:'gale_field',
    tfFieldDesc:'Sweeps a massive emerald hurricane across half the field (840px) for 3.75x ATK & heals Ren 25% Max HP!',
    tfPerk:'Regenerates 2.6% Max HP/sec + 8% Lifesteal',
    branches:[
      { id:'a', name:'Celestial Healer', desc:'+2.5% HP/sec passive Regen & S2 grants +20% Energy' },
      { id:'b', name:'Hurricane Sovereign', desc:'S1 & ULT deal +35% dmg with stronger vortex pull' }
    ]
  },
  { id:'kage', name:'Kage', title:'Venom Shinobi', unlock:1, weapon:'kusarigama', weaponLabel:'Kusarigama',
    hp:555, atk:25, def:11, spd:1.18, reach:142, st:5, ac:6, rc:10, crit:0.14, accent:'#a3e635',
    passiveName:'Toxin Edge', passiveDesc:'Every strike inflicts stacking Venom DoT (up to 5 stacks)',
    basicName:'Chain Sickle', basicDesc:'Wide chain-sickle arcs slicing multiple foes',
    s1:{ id:'kage_flash', name:'Viper Zip-Flash', short:'ZIP', cd:192, dmg:1.65, desc:'Lashes chain to yank distant foe in with a venom cut & stun' },
    s2:{ id:'kage_slashes', name:'Twin Sickle Rend', short:'REND', cd:288, dmg:2.35, desc:'3 wide figure-8 chain slashes leaving a 4s Poison Mist cloud' },
    s3:{ id:'kage_ult', name:'Plague Fang Barrage', short:'PLAGUE', cd:690, hits:6, dmg:4.85, desc:'6 huge whirling chain cleaves detonating all Venom stacks' },
    tfName:'Abyssal Viper Wraith', tfAccent:'#84ff00', tfAtk:1.36, tfSpd:1.24, tfDr:0.08, tfLs:0.07, tfDur:11.0, tfStyle:'horns',
    tfFieldName:'Plague Domain Detonation', tfFieldRange:800, tfFieldDmg:3.85, tfFieldKind:'venom_field',
    tfFieldDesc:'Blankets half the field (800px) in emerald toxin (3.85x ATK), applying max Venom & detonating poison!',
    tfPerk:'Double poison damage; Crits trigger toxin bursts',
    branches:[
      { id:'a', name:'Plague Sovereign', desc:'Poison Mist is 40% wider & slows enemies by 35%' },
      { id:'b', name:'Fang Assassin', desc:'+18% Crit Chance vs poisoned targets & +10% Lifesteal' }
    ]
  },
  { id:'sora', name:'Sora', title:'Frost Lancer', unlock:1, weapon:'naginata', weaponLabel:'Naginata',
    hp:615, atk:27, def:15, spd:1.04, reach:148, st:6, ac:6, rc:10, crit:0.12, accent:'#60a5fa',
    passiveName:'Glacial Reach', passiveDesc:'Hits chill enemies, slowing attack & run speed by 28%',
    basicName:'Frost Naginata', basicDesc:'Sweeping polearm arcs with superior reach',
    s1:{ id:'sora_flash', name:'Glacial Piercer Flash', short:'LANCE', cd:204, dmg:1.75, desc:'Dashes forward on frost, skewering foes & firing a piercing ice spear' },
    s2:{ id:'sora_slashes', name:'Permafrost Arc Slashes', short:'SPIKES', cd:288, dmg:2.40, desc:'3 freezing naginata sweeps erupting 3 floor frost spikes upward' },
    s3:{ id:'sora_ult', name:'Absolute Zero Barrage', short:'ZERO', cd:720, hits:6, dmg:4.95, desc:'Deep-freezes foes 1.8s, then unleashes a 6-hit glacial shatter barrage' },
    tfName:'Winter Sovereign', tfAccent:'#bae6fd', tfAtk:1.38, tfSpd:1.20, tfDr:0.15, tfLs:0.06, tfDur:11.5, tfStyle:'crown',
    tfFieldName:'Glacial Absolute Domain', tfFieldRange:820, tfFieldDmg:3.95, tfFieldKind:'frost_field',
    tfFieldDesc:'Flash-freezes half the battlefield (820px) with crystalline ice pillars (3.95x ATK) & freezes foes 2.2s!',
    tfPerk:'+15% DR; Basic combos fire piercing ice shards',
    branches:[
      { id:'a', name:'Permafrost Fortress', desc:'Shattering chilled enemies grants an absorbing Frost Shield' },
      { id:'b', name:'Glacial Piercer', desc:'S1 & S2 ignore 30% of enemy Defense' }
    ]
  },
  { id:'jin', name:'Jin', title:'Iron Brawler', unlock:1, weapon:'gauntlets', weaponLabel:'Iron Gauntlets',
    hp:650, atk:23, def:16, spd:1.22, reach:82, st:4, ac:4, rc:7, crit:0.15, accent:'#fbbf24',
    passiveName:'Combo Fury', passiveDesc:'+5% bonus damage per consecutive combo hit (up to +50%)',
    basicName:'Dragon Fists', basicDesc:'Lightning-fast iron gauntlet rush combos',
    s1:{ id:'jin_flash', name:'Dragon Jet-Flash', short:'JET', cd:168, dmg:1.80, desc:'Explosive jet-step punch (becomes rising Dragon Uppercut mid-air)' },
    s2:{ id:'jin_slashes', name:'Iron Breaker Flurry', short:'BREAK', cd:264, dmg:2.35, desc:'4 rapid guard-shattering shockwave punches stunning blocking foes' },
    s3:{ id:'jin_ult', name:'Hundred Solar Fists', short:'100FIST', cd:660, hits:10, dmg:5.00, desc:'Relentless 10-hit flaming gauntlet barrage ending in explosive uppercut' },
    tfName:'Solar Asura', tfAccent:'#fde047', tfAtk:1.42, tfSpd:1.28, tfDr:0.12, tfLs:0.08, tfDur:10.5, tfStyle:'halo',
    tfFieldName:'Asura Sunburst Impact', tfFieldRange:780, tfFieldDmg:4.30, tfFieldKind:'solar_field',
    tfFieldDesc:'Detonates a golden solar shockwave across half the field (780px) for 4.3x ATK (ignores 40% DEF)!',
    tfPerk:'+48px flaming fist reach & ignores 35% enemy DEF',
    branches:[
      { id:'a', name:'Infinite Combo', desc:'Combo Fury cap rises to +80% & combo timer doubles' },
      { id:'b', name:'Sunfire Knuckles', desc:'Basic hits ignite enemies for bonus fire damage' }
    ]
  },
  { id:'vex', name:'Vex', title:'Phantom Claw', unlock:10, weapon:'claws', weaponLabel:'Shadow Claws',
    hp:585, atk:27, def:12, spd:1.26, reach:94, st:4, ac:4, rc:7, crit:0.20, accent:'#c084fc',
    passiveName:'Shadow Mark', passiveDesc:'Every 4th hit detonates an explosive Shadow Bomb',
    basicName:'Phantom Claws', basicDesc:'Razor-fast twin claw combos with high crit',
    s1:{ id:'vex_flash', name:'Nightmare Blink-Flash', short:'POUNCE', cd:168, dmg:1.85, desc:'Blinks in purple smoke behind foe with a guaranteed-mark claw slash' },
    s2:{ id:'vex_slashes', name:'Feral Claw Shred', short:'SHRED', cd:270, dmg:2.45, desc:'4 savage cross-claw slashes granting 2s Stealth (next hit 2.2x Crit)' },
    s3:{ id:'vex_ult', name:'Abyssal Predator Barrage', short:'PREDATOR', cd:660, hits:7, dmg:5.25, desc:'7 shadow-beast pounce slashes across foes detonating all Shadow Marks' },
    tfName:'Dread Shadow Beast', tfAccent:'#d946ef', tfAtk:1.44, tfSpd:1.32, tfDr:0.08, tfLs:0.16, tfDur:11.0, tfStyle:'beast',
    tfFieldName:'Nightmare Eclipse Hunt', tfFieldRange:840, tfFieldDmg:4.25, tfFieldKind:'shadow_claw_field',
    tfFieldDesc:'Plunges half the field (840px) into shadow, ripping every foe with phantom claws (4.25x ATK) + 20% drain!',
    tfPerk:'+16% Lifesteal; 2x-Dash turns stealth-invisible',
    branches:[
      { id:'a', name:'Nightmare Stalker', desc:'Shadow Mark triggers every 3rd hit instead of 4th' },
      { id:'b', name:'Feral Devourer', desc:'+12% Lifesteal & Shadow Mark bombs heal for 40% of dmg' }
    ]
  },
  { id:'raijin', name:'Raijin', title:'Thunder Hermit', unlock:25, weapon:'sabers', weaponLabel:'Storm Sabers',
    hp:605, atk:29, def:14, spd:1.16, reach:120, st:5, ac:5, rc:8, crit:0.16, accent:'#22d3ee',
    passiveName:'Static Charge', passiveDesc:'Blocking or Parrying shocks attackers with chain lightning',
    basicName:'Storm Sabers', basicDesc:'Electrified twin saber slashes',
    s1:{ id:'raijin_flash', name:'Volt Lightning Flash', short:'VOLT', cd:180, dmg:1.85, desc:'Turns into lightning, flashing through enemies & stunning them' },
    s2:{ id:'raijin_slashes', name:'Thunder Cross-Slashes', short:'STORM', cd:288, dmg:2.50, desc:'3 electric twin-saber arcs activating a 4s orbital Storm Cage' },
    s3:{ id:'raijin_ult', name:'Heavenly Thunder Barrage', short:'THUNDER', cd:690, hits:6, dmg:5.35, desc:'Levitates & calls 6 chaining sky lightning bolts with saber slashes' },
    tfName:'Storm God Avatar', tfAccent:'#67e8f9', tfAtk:1.44, tfSpd:1.28, tfDr:0.12, tfLs:0.06, tfDur:11.5, tfStyle:'float',
    tfFieldName:'Heavenly Thunder Field', tfFieldRange:880, tfFieldDmg:4.45, tfFieldKind:'lightning_field',
    tfFieldDesc:'Calls down 9 towering lightning pillars across half the field (880px) for 4.45x ATK & stuns every foe!',
    tfPerk:'Levitates above arena; every 3rd hit calls sky lightning',
    branches:[
      { id:'a', name:'Tempest Conduit', desc:'Skills & ULT chain lightning to 2 extra enemies' },
      { id:'b', name:'Thunderstep', desc:'-25% S1/S2 Cooldowns & +18% Movement Speed' }
    ]
  },
  { id:'carmilla', name:'Carmilla', title:'Crimson Empress', unlock:45, weapon:'fans', weaponLabel:'Razor War Fans',
    hp:630, atk:29, def:16, spd:1.20, reach:124, st:5, ac:5, rc:8, crit:0.18, accent:'#f43f5e',
    passiveName:'Sanguine Dance', passiveDesc:'10% innate Lifesteal on all Basic hits and Skills',
    basicName:'Crimson Fans', basicDesc:'Graceful wide fan sweeps with built-in drain',
    s1:{ id:'carmilla_flash', name:'Crimson Waltz Flash', short:'WALTZ', cd:180, dmg:1.80, desc:'High-speed petal flash behind target with a 35% lifesteal cut' },
    s2:{ id:'carmilla_slashes', name:'Razor Fan Slashes', short:'FANS', cd:276, dmg:2.45, desc:'2 wide fan slashes + dual returning boomerang fans hitting twice' },
    s3:{ id:'carmilla_ult', name:'Scarlet Lotus Maelstrom', short:'LOTUS', cd:690, hits:6, dmg:5.20, desc:'6-hit crimson petal vortex pulling foes in & draining massive HP' },
    tfName:'Scarlet Empress', tfAccent:'#ff0055', tfAtk:1.40, tfSpd:1.26, tfDr:0.14, tfLs:0.22, tfDur:11.5, tfStyle:'wings',
    tfFieldName:'Blood Rose Sanctuary', tfFieldRange:820, tfFieldDmg:4.05, tfFieldKind:'lotus_field',
    tfFieldDesc:'Erupts a half-field crimson petal storm (820px) for 4.05x ATK & drains 35% Lifesteal from all foes!',
    tfPerk:'Crimson wings; +22% Lifesteal; reflects 20% melee dmg',
    branches:[
      { id:'a', name:'Immortal Rose', desc:'Overhealing converts into an absorbing Blood Shield' },
      { id:'b', name:'Blade Dancer', desc:'S2 throws an extra fan & +30% Crit Damage' }
    ]
  },
  { id:'kurogane', name:'Kurogane', title:'Inferno Shogun', unlock:65, weapon:'odachi', weaponLabel:'Odachi Blade',
    hp:745, atk:37, def:21, spd:1.02, reach:156, st:7, ac:6, rc:11, crit:0.16, accent:'#ef4444',
    passiveName:'Shogun Guard', passiveDesc:'22% passive chance to auto-parry incoming melee strikes',
    basicName:'Odachi Reign', basicDesc:'Massive sweeping greatblade arcs with supreme reach',
    s1:{ id:'kurogane_flash', name:'Warlord Flame Flash', short:'FLAME', cd:216, dmg:2.00, desc:'Armored blazing odachi rush slashing wide crowds & leaving fire' },
    s2:{ id:'kurogane_slashes', name:'Shogunate Twin Cleaves', short:'CLEAVE', cd:300, dmg:2.75, desc:'2 colossal fiery odachi arcs + summons charging phantom samurai' },
    s3:{ id:'kurogane_ult', name:'Hellfire Shogunate Barrage', short:'INFERNO', cd:750, hits:5, dmg:5.60, desc:'5 massive flame-wave slashes + 4 erupting hellfire geysers ahead' },
    tfName:'Hellfire Shogunate', tfAccent:'#ff2a00', tfAtk:1.48, tfSpd:1.22, tfDr:0.20, tfLs:0.08, tfDur:12.0, tfStyle:'crown',
    tfFieldName:'Inferno Half-Field Cleave', tfFieldRange:900, tfFieldDmg:4.65, tfFieldKind:'inferno_field',
    tfFieldDesc:'Cleaves half the battlefield (900px) with a colossal flame odachi arc + 6 hellfire geysers (4.65x ATK)!',
    tfPerk:'+20% DR; finishers launch piercing flame waves',
    branches:[
      { id:'a', name:'Warlord Legion', desc:'S2 summons 2 phantom samurai & +25% Skill DMG' },
      { id:'b', name:'Unbroken Shogun', desc:'Auto-Parry rises to 32% & +18% Max HP' }
    ]
  },
  { id:'umbra', name:'Umbra', title:'Eclipse Sovereign', unlock:80, weapon:'scythe', weaponLabel:'Void Scythe',
    hp:710, atk:35, def:18, spd:1.20, reach:148, st:6, ac:6, rc:9, crit:0.22, accent:'#a855f7',
    passiveName:'Void Resonance', passiveDesc:'+30% Transform Energy gain & hits shred 15% enemy DEF',
    basicName:'Void Reaping', basicDesc:'Wide scythe cleaves tearing through armor',
    s1:{ id:'umbra_flash', name:'Dimensional Rift Flash', short:'RIFT', cd:192, dmg:1.95, desc:'Warps through a void rift behind foes with a gravity pull-cut' },
    s2:{ id:'umbra_slashes', name:'Void Reaping Slashes', short:'STASIS', cd:300, dmg:2.70, desc:'3 wide crescent scythe slashes slowing all enemy time 55% for 3s' },
    s3:{ id:'umbra_ult', name:'Astral Severance Barrage', short:'SEVER', cd:720, hits:8, dmg:5.80, desc:'Warps space for an 8-hit dimensional scythe barrage + singularity' },
    tfName:'Astral Void God', tfAccent:'#e879f9', tfAtk:1.52, tfSpd:1.30, tfDr:0.18, tfLs:0.14, tfDur:13.0, tfStyle:'wings',
    tfFieldName:'Dimensional Horizon Rift', tfFieldRange:940, tfFieldDmg:4.85, tfFieldKind:'void_field',
    tfFieldDesc:'Tears reality across half the field (940px) with a giant violet singularity slash (4.85x ATK) + 4s Time-Slow!',
    tfPerk:'Continuously chills foes; fires void waves + 14% drain',
    branches:[
      { id:'a', name:'Singularity Lord', desc:'Rift & ULT pull radius +45% & +30% Void damage' },
      { id:'b', name:'Eternal Eclipse', desc:'S2 time-slow lasts 4.5s & Transformation lasts +3.5s' }
    ]
  }
];

/* ============================================================================
   2. 14 DISTINCT REALM BIOMES WITH UNIQUE MAP EFFECTS (2D & 3D)
   ============================================================================ */
SE.MAPS = [
  { id:'ice', act:1, icon:'❄️', name:'Ice Field', arch:'ice',
    sky:['#061826','#0e4a66','#7dd3fc'], orb:'#f0f9ff', fg:'#081c2e', rock:'#1a4966', wood:'#2b6482', particle:'#e0f2fe', ground3d:0x1b4560,
    gimmick:'slide', padName:'Blizzard Hail', padDesc:'Falling razor hailstones chill and damage any unit hit',
    fxName:'Cryo Frost', fxDesc:'Frost pulses chill foes & +12% Crit Chance (light icy glide)',
    fx:{ critBonus:0.12, frictionMult:0.78, hazard:'frost_pulse' } },
  { id:'lava', act:2, icon:'🌋', name:'Lava Caldera', arch:'lava',
    sky:['#1c0704','#7c220c','#f97316'], orb:'#fed7aa', fg:'#170704', rock:'#3b150a', wood:'#572010', particle:'#fb923c', ground3d:0x3d160c,
    gimmick:'vent', padName:'Meteor Shower', padDesc:'Blazing meteors streak from the sky, exploding on units hit',
    fxName:'Magma Surge', fxDesc:'Periodic lava geysers scorch foes & +18% ATK heat boost',
    fx:{ atkMult:1.18, hazard:'lava_geyser' } },
  { id:'hell', act:3, icon:'🔥', name:'Infernal Hell', arch:'hell',
    sky:['#160204','#6b0912','#ef4444'], orb:'#fecaca', fg:'#120203', rock:'#330a0d', wood:'#4f1215', particle:'#f87171', ground3d:0x2e080a,
    gimmick:'brimstone', padName:'High-G Hellfire', padDesc:'High Gravity (1.42x) slams aerial foes + hellfire meteors',
    fxName:'High-Gravity Hell', fxDesc:'High Gravity (1.42x), +25% DMG & hellfire crush waves',
    fx:{ gravityMult:1.42, atkMult:1.25, hazard:'hell_pillar' } },
  { id:'heaven', act:4, icon:'✨', name:'Celestial Heaven', arch:'heaven',
    sky:['#1e1b4b','#6366f1','#fef08a'], orb:'#ffffff', fg:'#1e2348', rock:'#475569', wood:'#78716c', particle:'#fef08a', ground3d:0x3b4166,
    gimmick:'halo', padName:'Solar Beams', padDesc:'Golden sky pillars heal the player and smite enemies',
    fxName:'Divine Grace', fxDesc:'Golden light beams heal +4% HP & +25% Form Energy gain',
    fx:{ energyMult:1.25, hazard:'heaven_heal' } },
  { id:'clouds', act:5, icon:'☁️', name:'Sky Clouds', arch:'clouds',
    sky:['#0c2a4d','#2563eb','#bae6fd'], orb:'#fffbeb', fg:'#1e3a5f', rock:'#476b8c', wood:'#6488a8', particle:'#ffffff', ground3d:0x4b7499,
    gimmick:'wind', padName:'Wind Boost', padDesc:'Strong updraft launches you high into the sky',
    fxName:'Updraft Gale', fxDesc:'Low Gravity (0.78x) for soaring air combos & +15% Move Speed',
    fx:{ gravityMult:0.78, spdMult:1.15, hazard:'updraft' } },
  { id:'seasand', act:6, icon:'🏖️', name:'Sea & Sand', arch:'seasand',
    sky:['#082f49','#0284c7','#fde68a'], orb:'#fef3c7', fg:'#0c354a', rock:'#92623a', wood:'#b47b47', particle:'#7dd3fc', ground3d:0x8c6d46,
    gimmick:'tide', padName:'Tsunami Wave', padDesc:'Giant ocean waves sweep the stage, damaging and pushing units',
    fxName:'Tidal Surge', fxDesc:'Ocean waves push foes back & +25% bonus Stat Drop rate',
    fx:{ dropBonus:0.25, hazard:'tidal_wave' } },
  { id:'buildings', act:7, icon:'🏙️', name:'Neon Buildings', arch:'buildings',
    sky:['#05061a','#1e1145','#ec4899'], orb:'#67e8f9', fg:'#0b0d26', rock:'#1e1b4b', wood:'#312e81', particle:'#22d3ee', ground3d:0x1b193d,
    gimmick:'spring', padName:'Orbital Lasers', padDesc:'Telegraphed neon drone lasers fire down across the rooftop',
    fxName:'Rooftop Overdrive', fxDesc:'-20% Skill Cooldowns & supercharged jump-pads',
    fx:{ cdMult:0.80, hazard:'neon_boost' } },
  { id:'jungle', act:8, icon:'🌴', name:'Emerald Jungle', arch:'jungle',
    sky:['#041a10','#065f46','#4ade80'], orb:'#dcfce7', fg:'#062114', rock:'#14452b', wood:'#3f2a1d', particle:'#86efac', ground3d:0x143d25,
    gimmick:'shroom', padName:'Toxic Spore Rain', padDesc:'Acid spore pods drop from the canopy into poison clouds',
    fxName:'Venom Canopy', fxDesc:'Forest spores poison foes & +12% Lifesteal',
    fx:{ lifestealBonus:0.12, hazard:'jungle_spores' } },
  { id:'mountains', act:9, icon:'⛰️', name:'Stormy Mountains', arch:'mountains',
    sky:['#0a0f1f','#1e293b','#64748b'], orb:'#e2e8f0', fg:'#0f172a', rock:'#334155', wood:'#475569', particle:'#38bdf8', ground3d:0x2b3648,
    gimmick:'rod', padName:'Thunderbolts', padDesc:'Crackling sky thunderbolts strike and stun units hit',
    fxName:'Sky Thunder', fxDesc:'Periodic lightning strikes foes & +20% Crit Damage',
    fx:{ critDmgBonus:0.20, hazard:'sky_lightning' } },
  { id:'bamboo', act:10, icon:'🎋', name:'Shadow Bamboo', arch:'dojo',
    sky:['#210c12','#7c2231','#f29e5b'], orb:'#fde68a', fg:'#15090c', rock:'#261419', wood:'#3d211d', particle:'#fbbf24', ground3d:0x2a161b,
    gimmick:'smoke', padName:'Petal Blade Gale', padDesc:'Razor wind waves slice horizontally across the dojo',
    fxName:'Shadow Veil', fxDesc:'+15% Crit Chance & -25% Dash Cooldown',
    fx:{ critBonus:0.15, dashCdMult:0.75, hazard:'none' } },
  { id:'crystal', act:11, icon:'💎', name:'Crystal Cavern', arch:'crystal',
    sky:['#0c0524','#3b0764','#22d3ee'], orb:'#a5f3fc', fg:'#11082e', rock:'#2b1457', wood:'#155e75', particle:'#67e8f9', ground3d:0x24134a,
    gimmick:'prism', padName:'Crystal Fall', padDesc:'Crystal stalactites glint overhead and crash down',
    fxName:'Mana Resonance', fxDesc:'+20% Skill Damage & passive +3 Form Energy/sec',
    fx:{ skillDmgMult:1.20, passiveEnergy:3, hazard:'crystal_pulse' } },
  { id:'desert', act:12, icon:'🏜️', name:'Desert Ruins', arch:'desert',
    sky:['#261205','#9a3412','#f59e0b'], orb:'#fef08a', fg:'#211005', rock:'#5c2d0e', wood:'#783c14', particle:'#fcd34d', ground3d:0x6e4320,
    gimmick:'spikes', padName:'Sand Tornadoes', padDesc:'Swirling dust devils roam the ruins, tossing anyone caught',
    fxName:'Sandstorm Haste', fxDesc:'+18% Attack & Run Speed + extra loot crates',
    fx:{ spdMult:1.18, hazard:'sand_gust' } },
  { id:'crypt', act:13, icon:'🪦', name:'Eclipse Crypt', arch:'crypt',
    sky:['#090512','#311042','#a855f7'], orb:'#e9d5ff', fg:'#0d0718', rock:'#241538', wood:'#36214d', particle:'#c084fc', ground3d:0x1f1330,
    gimmick:'soulwell', padName:'Soul Wraiths', padDesc:'Spectral reapers swoop across the crypt, draining HP + energy',
    fxName:'Soul Harvest', fxDesc:'Every KO restores +6% HP & drops bonus Soul Energy',
    fx:{ killHealPct:0.06, hazard:'none' } },
  { id:'void', act:14, icon:'🌌', name:'Cosmic Void', arch:'void',
    sky:['#03030d','#1e1b4b','#a855f7'], orb:'#f0abfc', fg:'#070518', rock:'#1e153d', wood:'#2d1f59', particle:'#e879f9', ground3d:0x150e2b,
    gimmick:'gravwell', padName:'Low-G Rift', padDesc:'Low Gravity (0.58x) + periodic Zero-G float pulses',
    fxName:'Zero-G Rift', fxDesc:'Low Gravity (0.58x) & +30% Form Energy charge rate',
    fx:{ gravityMult:0.58, energyMult:1.30, hazard:'void_rift' } }
];

/* Stat Enhancement Drops for Survival Mode (2D & 3D) */
SE.STAT_DROPS = [
  { kind:'stat_atk',    label:'+4% ATK',     short:'ATK',  icon:'⚔', color:'#f43f5e', stat:'atk',   val:0.04 },
  { kind:'stat_def',    label:'+4% DEF+SHD', short:'DEF',  icon:'🛡', color:'#f59e0b', stat:'def',   val:0.04 },
  { kind:'stat_spd',    label:'+3% SPD+CDR', short:'SPD',  icon:'⚡', color:'#22d3ee', stat:'spd',   val:0.03 },
  { kind:'stat_crit',   label:'+3% CRIT',    short:'CRIT', icon:'💥', color:'#c084fc', stat:'crit',  val:0.03 },
  { kind:'stat_hp',     label:'+4% MAX HP',  short:'HP+',  icon:'💚', color:'#10b981', stat:'hp',    val:0.04 },
  { kind:'stat_energy', label:'+20 ENERGY',  short:'PWR',  icon:'🔥', color:'#facc15', stat:'skill', val:0.05 }
];

SE.ACTS = [
  { act:1,  mapIdx:9,  boss:'Vex, Phantom Claw',      bossId:'vex',      note:'Unlocks Vex at Lv 10' },
  { act:2,  mapIdx:0,  boss:'Tetsuo, Iron Butcher',   bossId:'goro',     note:'Ice Field Boss' },
  { act:3,  mapIdx:8,  boss:'Raijin, Storm Hermit',   bossId:'raijin',   note:'Unlocks Raijin at Lv 25' },
  { act:4,  mapIdx:5,  boss:'Vespera, Gale Hornet',   bossId:'sora',     note:'Tidal Coast Boss' },
  { act:5,  mapIdx:7,  boss:'Carmilla, Crimson Widow',bossId:'carmilla', note:'Unlocks Carmilla at Lv 45' },
  { act:6,  mapIdx:1,  boss:'Boreas, Molten Warden',  bossId:'ren',      note:'Lava Caldera Boss' },
  { act:7,  mapIdx:2,  boss:'Kurogane, Inferno Shogun',bossId:'kurogane',note:'Unlocks Kurogane at Lv 65' },
  { act:8,  mapIdx:13, boss:'Umbra, Eclipse Sovereign',bossId:'umbra',   note:'Unlocks Umbra at Lv 80' },
  { act:9,  mapIdx:6,  boss:'Six-Shadow Amalgam',     bossId:'kage',     note:'Neon Skyline Champion' },
  { act:10, mapIdx:3,  boss:'CHRONOS TITAN',          bossId:'goro',     note:'Final 100th Trial Boss' }
];

SE.ENEMY_TITLES = [
  'Shadow Initiate','Dusk Disciple','Mist Stalker','Ash Assassin','Obsidian Guard',
  'Iron Ronin','Crimson Blade','Storm Acolyte','Void Sentinel','Eclipse Executioner'
];

/* ============================================================================
   3. 36 UNIQUE ITEMS ACROSS 6 MLBB SLOTS (6 TIERS EACH) + 4 CONSUMABLES
   ============================================================================ */
SE.SLOTS = [
  { key:'weapon', label:'Weapon', icon:'⚔' },
  { key:'armor',  label:'Armor',  icon:'🛡' },
  { key:'boots',  label:'Boots',  icon:'👢' },
  { key:'charm',  label:'Charm',  icon:'🧿' },
  { key:'relic',  label:'Relic',  icon:'💎' },
  { key:'mythic', label:'Mythic', icon:'👑' }
];

SE.ITEMS = [
  /* SLOT 1: WEAPONS */
  { id:'blood_katana',  slot:'weapon', icon:'🩸', name:'Bloodlust Blade',      gold:12,  orbs:0,  color:'#fb7185', desc:'+14 ATK • +10% Lifesteal • Hits inflict Bleed DoT', fx:{ atk:14, ls:0.10, bleedHit:true } },
  { id:'swift_katana',  slot:'weapon', icon:'🌬', name:'Swift Shadow Katana',  gold:28,  orbs:4,  color:'#67e8f9', desc:'+22 ATK • +14% Attack Speed • Every 4th hit fires a piercing wind blade', fx:{ atk:22, spd:0.14, windWave:true } },
  { id:'thunder_blade', slot:'weapon', icon:'⚡', name:'Thunderfury Edge',     gold:48,  orbs:10, color:'#38bdf8', desc:'+30 ATK • Every 3rd hit triggers Chain Lightning arcing to 2 foes', fx:{ atk:30, chainLight:true } },
  { id:'demon_hunter',  slot:'weapon', icon:'🗡', name:'Demon Hunter Edge',    gold:72,  orbs:18, color:'#a855f7', desc:'+36 ATK • +8% Lifesteal • Hits deal +4% target Max HP (Boss Shred)', fx:{ atk:36, ls:0.08, hpShred:0.04 } },
  { id:'despair_blade', slot:'weapon', icon:'💀', name:'Blade of Despair',     gold:102, orbs:28, color:'#f43f5e', desc:'+56 ATK • +32% Execute damage vs enemies below 40% HP', fx:{ atk:56, execute:0.32 } },
  { id:'endless_edge',  slot:'weapon', icon:'🌟', name:'Endless Eclipse Blade',gold:145, orbs:42, color:'#fde047', desc:'+48 ATK • +12% Lifesteal • After any Skill, next Basic deals +80% True DMG', fx:{ atk:48, ls:0.12, spellBlade:true } },

  /* SLOT 2: ARMOR */
  { id:'guardian_helm', slot:'armor',  icon:'💚', name:'Guardian Helm',        gold:13,  orbs:0,  color:'#34d399', desc:'+240 HP • +2.2% Max HP/sec Regen (Doubles out of combat)', fx:{ hp:240, regen:0.022, oocRegen:true } },
  { id:'blade_armor',   slot:'armor',  icon:'🦔', name:'Blade Armor',          gold:29,  orbs:5,  color:'#94a3b8', desc:'+26 DEF • +220 HP • Reflects 25% of incoming melee damage back', fx:{ def:26, hp:220, reflect:0.25 } },
  { id:'dominance_ice', slot:'armor',  icon:'❄',  name:'Dominance Frost Plate',gold:49,  orbs:12, color:'#60a5fa', desc:'+32 DEF • +300 HP • Chills attackers (-25% enemy speed) & -10% Skill CD', fx:{ def:32, hp:300, cdMult:0.90, chillAttacker:true } },
  { id:'antique_cuirass',slot:'armor', icon:'🛡', name:'Antique Shogun Plate', gold:74,  orbs:20, color:'#fbbf24', desc:'+38 DEF • +440 HP • Attackers deal -18% reduced damage for 3s', fx:{ def:38, hp:440, weakenAttacker:true } },
  { id:'queens_wings',  slot:'armor',  icon:'🦇', name:"Crimson Queen's Wings",gold:106, orbs:30, color:'#e11d48', desc:'+540 HP • +10% Lifesteal • Below 40% HP: +35% DR & +25% Lifesteal (5s)', fx:{ hp:540, ls:0.10, queenWings:true } },
  { id:'immortality',   slot:'armor',  icon:'🔥', name:'Immortality Aegis',    gold:150, orbs:45, color:'#f59e0b', desc:'+620 HP • +24 DEF • Revive once/match with 40% HP, Shield & Fire Nova', fx:{ hp:620, def:24, revive:true } },

  /* SLOT 3: BOOTS */
  { id:'swift_boots',   slot:'boots',  icon:'👟', name:'Swift Ninja Tabi',     gold:11,  orbs:0,  color:'#67e8f9', desc:'+14% Run & Attack Speed • -18% 2x-Dash Cooldown', fx:{ spd:0.14, dashMult:0.82 } },
  { id:'magic_shoes',   slot:'boots',  icon:'🔮', name:'Arcane CDR Greaves',   gold:26,  orbs:4,  color:'#c084fc', desc:'-18% S1/S2/S3 Cooldowns • +10% Movement Speed', fx:{ cdMult:0.82, spd:0.10 } },
  { id:'warrior_boots', slot:'boots',  icon:'🥾', name:'Iron Warrior Greaves', gold:44,  orbs:9,  color:'#fb923c', desc:'+24 DEF • +160 HP • Blocking takes 0 chip damage', fx:{ def:24, hp:160, zeroChip:true } },
  { id:'wind_striders', slot:'boots',  icon:'🕊', name:'Sky Wind Striders',    gold:66,  orbs:16, color:'#38bdf8', desc:'+16% Air Jump Height • +22% Air Slash DMG • Air Jumps emit wind bursts', fx:{ jump:1.16, airDmg:0.22, airBurst:true } },
  { id:'phantom_treads',slot:'boots',  icon:'👻', name:'Phantom Phase Treads', gold:95,  orbs:26, color:'#a78bfa', desc:'+20% Speed • -30% Dash CD • +6 frames Dash Invulnerability', fx:{ spd:0.20, dashMult:0.70, dashIfr:6 } },
  { id:'eclipse_boots', slot:'boots',  icon:'⚡', name:'Eclipse Flash Greaves',gold:132, orbs:36, color:'#22d3ee', desc:'+22% Speed • Dashing through enemies shocks them for 100% ATK & heals 5%', fx:{ spd:0.22, dashShock:true } },

  /* SLOT 4: CHARMS */
  { id:'vamp_fang',     slot:'charm',  icon:'🧛', name:'Vampiric Fang',        gold:14,  orbs:0,  color:'#f43f5e', desc:'+14% Lifesteal • +12% Skill Spell-Vamp', fx:{ ls:0.14, skillVamp:0.12 } },
  { id:'oracle_jade',   slot:'charm',  icon:'🌿', name:'Oracle Jade Pendant',  gold:31,  orbs:6,  color:'#34d399', desc:'+30% All Healing, Lifesteal, Regen & Shields • +1.5% HP/s Regen', fx:{ healAmp:0.30, regen:0.015 } },
  { id:'berserker_fury',slot:'charm',  icon:'💢', name:"Berserker's Fury",     gold:52,  orbs:14, color:'#ef4444', desc:'+22% Crit Chance • +42% Crit Damage', fx:{ crit:0.22, critMult:0.42 } },
  { id:'malefic_roar',  slot:'charm',  icon:'🦁', name:'Malefic Roar Seal',    gold:76,  orbs:22, color:'#f59e0b', desc:'+32 ATK • Ignores 35% of enemy Defense (Armor Penetration)', fx:{ atk:32, armorPen:0.35 } },
  { id:'concentrated',  slot:'charm',  icon:'🌀', name:'Concentrated Eclipse', gold:108, orbs:32, color:'#e879f9', desc:'+22% Skill Spell-Vamp • +35% Transform Energy Gain • +2.5s Form Dur', fx:{ skillVamp:0.22, energyAmp:0.35, tfBonus:2.5 } },
  { id:'athena_shield', slot:'charm',  icon:'💠', name:"Athena's Prism Shield",gold:142, orbs:40, color:'#38bdf8', desc:'+320 HP • Auto-generates an absorbing 25% Max HP Shield every 10s', fx:{ hp:320, shieldPct:0.25 } },

  /* SLOT 5: RELICS */
  { id:'parry_talisman',slot:'relic',  icon:'🛡', name:'Golden Parry Seal',    gold:15,  orbs:0,  color:'#fde047', desc:'+6f Parry Window • Perfect Parry heals 14% HP & deals +40% riposte', fx:{ parryBonus:6, parryHeal:0.14, parryMult:1.40 } },
  { id:'cursed_idol',   slot:'relic',  icon:'🔥', name:'Cursed Magma Idol',    gold:34,  orbs:7,  color:'#f97316', desc:'+280 HP • Burns nearby enemies every 0.8s for 42% ATK Fire Aura', fx:{ hp:280, fireAura:true } },
  { id:'lightning_trun',slot:'relic',  icon:'🌩', name:'Lightning Truncheon',  gold:56,  orbs:15, color:'#22d3ee', desc:'+26 ATK • Casting S1 or S2 calls a sky lightning bolt on nearest foe', fx:{ atk:26, skillBolt:true } },
  { id:'venom_chalice', slot:'relic',  icon:'☠',  name:'Venom Shadow Chalice', gold:80,  orbs:24, color:'#a3e635', desc:'+24 ATK • +12% Lifesteal • All attacks inflict Venom Poison DoT', fx:{ atk:24, ls:0.12, poisonHit:true } },
  { id:'soul_lantern',  slot:'relic',  icon:'🏮', name:'Soul Harvest Lantern', gold:112, orbs:34, color:'#d946ef', desc:'On Enemy KO: Heal 15% HP, +25% Form Energy & explode a Soul Nova', fx:{ killNova:true, energyAmp:0.15 } },
  { id:'rose_gold',     slot:'relic',  icon:'🌹', name:'Rose Gold Meteor',     gold:152, orbs:44, color:'#fda4af', desc:'+38 ATK • +10% Lifesteal • Below 35% HP grants a huge 35% HP Shield', fx:{ atk:38, ls:0.10, roseShield:true } },

  /* SLOT 6: MYTHICS */
  { id:'wind_chant',    slot:'mythic', icon:'🌪', name:'Wind of Nature',       gold:38,  orbs:8,  color:'#a3e635', desc:'+20 ATK • +15% Lifesteal • Perfect Parry grants 2.5s Damage Immunity', fx:{ atk:20, ls:0.15, parryImmune:true } },
  { id:'winter_trun',   slot:'mythic', icon:'🧊', name:'Winter Truncheon',     gold:64,  orbs:18, color:'#7dd3fc', desc:'+25 DEF • +280 HP • Perfect Parry Flash-Freezes nearby enemies 1.5s', fx:{ def:25, hp:280, parryFreeze:true } },
  { id:'holy_crystal',  slot:'mythic', icon:'💎', name:'Holy Eclipse Crystal', gold:94,  orbs:28, color:'#38bdf8', desc:'+45 ATK • -15% Skill CD • +3.0s Transformation Duration', fx:{ atk:45, cdMult:0.85, tfBonus:3.0 } },
  { id:'ice_queen',     slot:'mythic', icon:'❄',  name:'Ice Queen Wand',       gold:124, orbs:38, color:'#60a5fa', desc:'+34 ATK • +16% Spell-Vamp • ULT Barrage freezes hit enemies', fx:{ atk:34, skillVamp:0.16, ultChill:true } },
  { id:'phoenix_crown', slot:'mythic', icon:'🦅', name:'Phoenix Rebirth Crown',gold:168, orbs:52, color:'#f59e0b', desc:'+520 HP • +3% HP/s Regen • Revive once/match with 100% Form Energy!', fx:{ hp:520, regen:0.03, revive:true, reviveEnergy:true } },
  { id:'eclipse_heart', slot:'mythic', icon:'🌌', name:'Heart of the Eclipse', gold:220, orbs:70, color:'#e879f9', desc:'+55 ATK • +450 HP • +15% Lifesteal • +18% Crit • +4s Form & -18% CD', fx:{ atk:55, hp:450, ls:0.15, crit:0.18, tfBonus:4.0, cdMult:0.82 } }
];

/* ============================================================================
   4. PER-BUTTON CUSTOMIZABLE HUD WIDGET REGISTRY & PRESETS
   ============================================================================ */
SE.WIDGET_IDS = ['minimap','joy','basic','s1','s2','s3','tf','parry','dash','jump','blood','shadow','rage','chrono'];

SE.makePresetLayout = function(preset) {
  if (preset === 'claw') {
    return {
      minimap:{ x:11, y:28, s:92, o:92 }, joy:{ x:13, y:76, s:104, o:86 },
      basic:{ x:89, y:81, s:106, o:92 }, s1:{ x:76, y:86, s:98, o:90 }, s2:{ x:79, y:70, s:98, o:90 }, s3:{ x:89, y:62, s:100, o:92 },
      tf:{ x:88, y:43, s:102, o:94 }, parry:{ x:22, y:44, s:98, o:90 }, dash:{ x:68, y:79, s:96, o:88 }, jump:{ x:13, y:46, s:100, o:90 },
      blood:{ x:38, y:91, s:95, o:88 }, shadow:{ x:45, y:91, s:95, o:88 }, rage:{ x:52, y:91, s:95, o:88 }, chrono:{ x:59, y:91, s:95, o:88 }
    };
  }
  if (preset === 'slim') {
    return {
      minimap:{ x:10, y:28, s:84, o:84 }, joy:{ x:12, y:79, s:90, o:72 },
      basic:{ x:91, y:84, s:92, o:80 }, s1:{ x:81, y:89, s:86, o:76 }, s2:{ x:83, y:75, s:86, o:76 }, s3:{ x:91, y:68, s:88, o:80 },
      tf:{ x:91, y:52, s:88, o:84 }, parry:{ x:73, y:87, s:86, o:76 }, dash:{ x:74, y:73, s:84, o:76 }, jump:{ x:81, y:61, s:84, o:76 },
      blood:{ x:39, y:92, s:85, o:74 }, shadow:{ x:45, y:92, s:85, o:74 }, rage:{ x:51, y:92, s:85, o:74 }, chrono:{ x:57, y:92, s:85, o:74 }
    };
  }
  return {
    minimap:{ x:11.5, y:28, s:96, o:92 }, joy:{ x:12.5, y:77, s:100, o:84 },
    basic:{ x:89.5, y:82, s:104, o:92 }, s1:{ x:78, y:88, s:96, o:90 }, s2:{ x:80.5, y:71.5, s:96, o:90 }, s3:{ x:90, y:64, s:98, o:92 },
    tf:{ x:90.5, y:46, s:100, o:94 }, parry:{ x:68.5, y:84.5, s:96, o:88 }, dash:{ x:71, y:68.5, s:94, o:88 }, jump:{ x:79.5, y:55, s:94, o:88 },
    blood:{ x:40.5, y:91, s:95, o:86 }, shadow:{ x:47, y:91, s:95, o:86 }, rage:{ x:53.5, y:91, s:95, o:86 }, chrono:{ x:60, y:91, s:95, o:86 }
  };
};

/* ============================================================================
   5. PROGRESSION MATH, SKILL TREE STATS & SAVE MANAGER (v6)
   ============================================================================ */
SE.getLevelConfig = function(lv) {
  const isBoss = lv % 10 === 0, isElite = (lv % 5 === 0) && !isBoss;
  const actIdx = Math.floor((lv - 1) / 10), act = SE.ACTS[actIdx], mapObj = SE.MAPS[act.mapIdx], t = lv - 1;
  const hp = Math.round((480 + 54 * t + 0.36 * t * t) * (isBoss ? 2.05 : (isElite ? 1.35 : 1.0)));
  const atk = Math.round((15 + 2.05 * t + 0.013 * t * t) * (isBoss ? 1.24 : (isElite ? 1.10 : 1.0)));
  const def = Math.round((8 + 1.15 * t + 0.002 * t * t) * (isBoss ? 1.15 : 1.0));
  const reactMs = Math.max(155, Math.round(420 - 2.3 * lv - (isBoss ? 30 : 0)));
  const blockProb = Math.min(0.72, 0.24 + 0.0044 * lv + (isBoss ? 0.08 : 0));
  const dashProb = Math.min(0.56, 0.18 + 0.0036 * lv + (isBoss ? 0.07 : 0));
  const comboProb = Math.min(0.70, 0.16 + 0.0046 * lv + (isBoss ? 0.08 : 0));
  const gold = SE.coin((95 + 30 * lv + 0.65 * lv * lv) * (isBoss ? 2.5 : (isElite ? 1.45 : 1.0)));
  const orbs = Math.round((5 + 1.0 * lv) * (isBoss ? 3.0 : (isElite ? 1.6 : 1.0)));
  const charTemplate = isBoss ? SE.ROSTER.find(c => c.id === act.bossId) : SE.ROSTER[(lv * 3 + actIdx) % SE.ROSTER.length];
  const enemyName = isBoss ? act.boss : (isElite ? `Elite ${SE.ENEMY_TITLES[(lv - 1) % 10]}` : `${SE.ENEMY_TITLES[(lv - 1) % 10]} #${lv}`);
  return {
    lv, act: actIdx + 1, actIdx, actInfo: act, mapObj, isBoss, isElite,
    type: isBoss ? 'BOSS' : (isElite ? 'ELITE' : 'NORMAL'),
    enemyName, charTemplate, scale: lv === 100 ? 1.22 : (isBoss ? 1.10 : 1.0),
    hp, atk, def, reactMs, blockProb, dashProb, comboProb, gold, orbs
  };
};

SE.getUpgradeGoldCost = r => Math.round((45 + 32 * r + 4.2 * r * r) / 10);
SE.getUpgradeOrbCost = (k, r) => (k === 'awaken' || k === 'lifesteal') ? Math.round(4 + 1.5 * r + 0.06 * r * r) : (((r + 1) % 5 === 0) ? Math.round(6 + 1.5 * r) : 0);

SE.getHeroTree = function(save, heroId) {
  if (!save.trees) save.trees = {};
  const t = save.trees[heroId];
  if (!t) save.trees[heroId] = { passive:1, basic:1, s1:1, s2:1, s3:1, tf:1, branch:null };
  else {
    if (!t.s3) t.s3 = t.ult || 1;
    if (!t.tf) t.tf = 1;
  }
  return save.trees[heroId];
};

SE.getEquippedFx = function(eq) {
  const o = {
    hp:0, atk:0, def:0, crit:0, critMult:0, spd:0, ls:0, regen:0,
    parryBonus:0, parryHeal:0.06, parryMult:0.95, cdMult:1, dashMult:1, dashIfr:0, jump:1, tfBonus:0,
    hpShred:0, execute:0, reflect:0, shieldPct:0, airDmg:0, skillVamp:0, armorPen:0, healAmp:0, energyAmp:0,
    zeroChip:false, revive:false, reviveEnergy:false, bleedHit:false, poisonHit:false, windWave:false,
    chainLight:false, spellBlade:false, oocRegen:false, chillAttacker:false, weakenAttacker:false,
    queenWings:false, airBurst:false, dashShock:false, fireAura:false, skillBolt:false, killNova:false,
    roseShield:false, parryImmune:false, parryFreeze:false, ultChill:false
  };
  SE.SLOTS.forEach(sl => {
    const it = SE.ITEMS.find(x => x.id === eq?.[sl.key]);
    if (!it) return;
    const f = it.fx;
    ['hp','atk','def','crit','critMult','spd','ls','regen','parryBonus','dashIfr','tfBonus','hpShred','execute','reflect','shieldPct','airDmg','skillVamp','armorPen','healAmp','energyAmp'].forEach(k => { if (f[k]) o[k] += f[k]; });
    if (f.parryHeal) o.parryHeal = Math.max(o.parryHeal, f.parryHeal);
    if (f.parryMult) o.parryMult = Math.max(o.parryMult, f.parryMult);
    if (f.cdMult) o.cdMult *= f.cdMult; if (f.dashMult) o.dashMult *= f.dashMult; if (f.jump) o.jump *= f.jump;
    ['zeroChip','revive','reviveEnergy','bleedHit','poisonHit','windWave','chainLight','spellBlade','oocRegen','chillAttacker','weakenAttacker','queenWings','airBurst','dashShock','fireAura','skillBolt','killNova','roseShield','parryImmune','parryFreeze','ultChill'].forEach(k => { if (f[k]) o[k] = true; });
  });
  return o;
};

SE.getHeroArchetype = function(c) {
  if (!c) return { id: 'balanced', label: '⚔️ BALANCED', moveBias: 1.0, hpMult: 1.0, drBonus: 0, lsBonus: 0.04, regenBonus: 0, dashMult: 1.0, critBonus: 0 };
  const id = String(c.id || '').toLowerCase();
  const fastIds = ['akane','vex','kage','raijin','valkor','mantis','fenrir','nyx','jin'];
  const tankIds = ['goro','kurogane','kraken','ignis','titan','behemoth','ursa','rhino','colossus','baku'];
  const lsIds   = ['carmilla','umbra','ren','serpent','lycan','dracula','viper','hydra'];
  if (tankIds.includes(id) || (c.hp >= 700 || c.def >= 19)) {
    return { id: 'tank', label: '🛡️ TANK', moveBias: 0.88, hpMult: 1.18, drBonus: 0.08, lsBonus: 0.02, regenBonus: 0.005, dashMult: 1.08, critBonus: 0 };
  }
  if (lsIds.includes(id) || (c.tfLs && c.tfLs >= 0.11)) {
    return { id: 'lifesteal', label: '🩸 LIFESTEALER', moveBias: 1.00, hpMult: 1.02, drBonus: 0.02, lsBonus: 0.11, regenBonus: 0.012, dashMult: 1.00, critBonus: 0.02 };
  }
  if (fastIds.includes(id) || (c.spd && c.spd >= 1.16)) {
    return { id: 'fast', label: '⚡ SPEEDSTER', moveBias: 1.10, hpMult: 0.94, drBonus: 0, lsBonus: 0.03, regenBonus: 0, dashMult: 0.88, critBonus: 0.05 };
  }
  return { id: 'balanced', label: '⚔️ BALANCED', moveBias: 1.02, hpMult: 1.04, drBonus: 0.03, lsBonus: 0.05, regenBonus: 0.004, dashMult: 0.96, critBonus: 0.02 };
};

SE.computePlayerStats = function(c, save) {
  const r = save.ranks, fx = SE.getEquippedFx({}), tr = SE.getHeroTree(save, c.id);
  const arch = SE.getHeroArchetype(c);
  let hp = Math.round((c.hp + (r.hp || 0) * 120 + 2.5 * (r.hp || 0) ** 2 + fx.hp) * arch.hpMult);
  let atk = Math.round(c.atk + (r.atk || 0) * 8.5 + 0.24 * (r.atk || 0) ** 2 + fx.atk);
  let def = Math.round(c.def + (r.def || 0) * 4.5 + 0.045 * (r.def || 0) ** 2 + fx.def);
  if (c.id === 'goro' && tr.branch === 'a') hp = Math.round(hp * 1.22);
  if (c.id === 'kurogane' && tr.branch === 'b') hp = Math.round(hp * 1.18);

  const passiveScale = 1 + (tr.passive - 1) * 0.25;
  const basicMult = 1 + (tr.basic - 1) * 0.12;
  const s1Mult = 1 + (tr.s1 - 1) * 0.16;
  const s2Mult = 1 + (tr.s2 - 1) * 0.16;
  const s3Mult = 1 + (tr.s3 - 1) * 0.18;
  const tfFieldMult = 1 + (tr.tf - 1) * 0.20;

  let cdMult = fx.cdMult;
  if (c.id === 'raijin' && tr.branch === 'b') cdMult *= 0.75;
  let dashMult = fx.dashMult * arch.dashMult;
  if (c.id === 'akane' && tr.branch === 'b') dashMult *= 0.75;

  let ls = 0.03 + arch.lsBonus + (c.id === 'carmilla' ? 0.10 * passiveScale : 0) + (r.lifesteal || 0) * 0.005 + fx.ls;
  if ((c.id === 'kage' && tr.branch === 'b') || (c.id === 'vex' && tr.branch === 'b')) ls += 0.10;
  let regenPct = 0.008 + arch.regenBonus + (r.regen || 0) * 0.0012 + fx.regen;
  if (c.id === 'ren' && tr.branch === 'a') regenPct += 0.025;

  let critChance = c.crit + arch.critBonus + (r.crit || 0) * 0.0084 + fx.crit;
  if (c.id === 'kuro' && tr.branch === 'a') critChance += 0.10;
  let critMult = 1.50 + (r.crit || 0) * 0.016 + fx.critMult;
  if (c.id === 'carmilla' && tr.branch === 'b') critMult += 0.30;

  let spdMult = c.spd * (1 + Math.min(0.28, (r.spd || 0) * 0.006) + fx.spd * 0.7 + (tr.basic - 1) * 0.025);
  if (c.id === 'raijin' && tr.branch === 'b') spdMult *= 1.10;
  const moveSpdMult = Math.max(0.80, Math.min(1.24, arch.moveBias * (0.94 + Math.min(0.18, (r.spd || 0) * 0.004))));

  let awakenDur = c.tfDur + (r.awaken || 0) * 0.16 + (tr.tf - 1) * 1.2 + fx.tfBonus;
  if (c.id === 'umbra' && tr.branch === 'b') awakenDur += 3.5;

  let parryHeal = fx.parryHeal, parryMult = fx.parryMult;
  if (c.id === 'kuro' && tr.branch === 'b') { parryHeal = Math.max(parryHeal, 0.12); parryMult *= 1.5; }

  return {
    hp, atk, def, dr: Math.min(0.68, (def / (def + 120)) + arch.drBonus),
    spdMult, moveSpdMult, archetype: arch, critChance: Math.min(0.75, critChance), critMult,
    awakenDur, awakenMult: c.tfAtk + (r.awaken || 0) * 0.008 + (tr.tf - 1) * 0.07,
    lifesteal: Math.min(0.70, ls), regenPct: Math.min(0.15, regenPct),
    parryWindow: 16 + fx.parryBonus, parryHeal, parryMult,
    cdMult, dashMult, dashIfr: fx.dashIfr, jumpMult: fx.jump,
    tree: tr, passiveScale, basicMult, s1Mult, s2Mult, s3Mult, tfFieldMult,
    s1CdMult: Math.max(0.50, 1 - (tr.s1 - 1) * 0.08) * cdMult,
    s2CdMult: Math.max(0.50, 1 - (tr.s2 - 1) * 0.08) * cdMult,
    s3CdMult: Math.max(0.50, 1 - (tr.s3 - 1) * 0.07) * cdMult,
    fx
  };
};

const SAVE_VERSION = 6, SAVE_KEY = 'shadow_eclipse_save_v1', SAVE_BAK = 'shadow_eclipse_save_v1_bak';
SE.defaultUI = () => ({ joyUpJump: false, globalScale: 100, widgets: SE.makePresetLayout('mlbb'), slots: { 1: null, 2: null } });
SE.createDefaultSave = () => ({
  version: SAVE_VERSION, maxCleared: 0, bestWave: 0, bestWave3D: 0, raidsCleared: 0, championClaimed: false,
  savageTier: 1, savageWins: 0, savageUnlocked: [],
  selectedId: 'kuro', gold: 30, orbs: 15, sp: 4, gangMapIdx: 0, map3dIdx: 0,
  ranks: { hp:0, atk:0, def:0, spd:0, crit:0, awaken:0, lifesteal:0, regen:0 },
  trees: {}, customSkills: {}, ownedItems: [],
  equipped: { weapon:null, armor:null, boots:null, charm:null, relic:null, mythic:null },
  potions: { blood: 2, shadow: 1, rage: 1, chrono: 1 },
  settings: { sound: true, bgmMode: 'random', bgmTrack: 'mp3:theme', bgmPlaylist: ['mp3:theme','mp3:phonk','mp3:rock','mp3:cyber'], bgmPlaylistShuffle: false, bgmVol: 35, sfxVol: 100, showControls: true, reduceMotion: false, showHitbox: false },
  ui: SE.defaultUI()
});

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));

function sanitizeWidgets(rawW) {
  const def = SE.makePresetLayout('mlbb'), out = {};
  SE.WIDGET_IDS.forEach(id => {
    const src = rawW && rawW[id];
    out[id] = src ? { x: clampNum(src.x, 3, 97), y: clampNum(src.y, 5, 96), s: clampInt(src.s, 60, 160), o: clampInt(src.o, 25, 100) } : Object.assign({}, def[id]);
  });
  return out;
}

SE.migrateSave = function(raw) {
  const def = SE.createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const s = Object.assign({}, def);
  s.maxCleared = clampInt(raw.maxCleared, 0, 100);
  s.bestWave = clampInt(raw.bestWave, 0, 9999);
  s.bestWave3D = clampInt(raw.bestWave3D, 0, 9999);
  s.raidsCleared = clampInt(raw.raidsCleared, 0, 9999);
  s.championClaimed = Boolean(raw.championClaimed);
  s.gold = clampInt(raw.gold, 0, 99999999);
  s.orbs = clampInt(raw.orbs, 0, 9999999);
  s.sp = clampInt(raw.sp !== undefined ? raw.sp : 4, 0, 9999);
  s.gangMapIdx = clampInt(raw.gangMapIdx !== undefined ? raw.gangMapIdx : 0, 0, SE.MAPS.length - 1);
  s.map3dIdx = clampInt(raw.map3dIdx !== undefined ? raw.map3dIdx : 0, 0, SE.MAPS.length - 1);
  const found = SE.ROSTER.find(c => c.id === raw.selectedId);
  s.savageTier = clampInt(raw.savageTier || 1, 1, 999);
  s.savageWins = clampInt(raw.savageWins || 0, 0, 9999);
  s.savageUnlocked = Array.isArray(raw.savageUnlocked) ? raw.savageUnlocked.filter(x => typeof x === 'string') : [];
  const beastIds = ['fenrir','ignis','valkor','mantis','kraken','anubis','kodiak','nyx','arachna','aurelion'];
  const isUnlockedHero = (found && (found.unlock === 1 || s.maxCleared >= found.unlock || s.savageUnlocked.includes(found.id)));
  s.selectedId = isUnlockedHero ? found.id : (beastIds.includes(raw.selectedId) ? raw.selectedId : 'kuro');
  if (raw.ranks && typeof raw.ranks === 'object') Object.keys(s.ranks).forEach(k => { s.ranks[k] = clampInt(raw.ranks[k], 0, 50); });
  s.customSkills = {};
  if (raw.customSkills && typeof raw.customSkills === 'object') {
    for (const hid of Object.keys(raw.customSkills)) {
      const cs = raw.customSkills[hid];
      if (cs && typeof cs === 'object') {
        s.customSkills[hid] = {
          s1: typeof cs.s1 === 'string' ? cs.s1 : null,
          s2: typeof cs.s2 === 'string' ? cs.s2 : null,
          s3: typeof cs.s3 === 'string' ? cs.s3 : null
        };
      }
    }
  }
  if (raw.trees && typeof raw.trees === 'object') {
    SE.ROSTER.forEach(c => {
      const rt = raw.trees[c.id];
      if (rt) s.trees[c.id] = {
        passive: clampInt(rt.passive || 1, 1, 5), basic: clampInt(rt.basic || 1, 1, 5),
        s1: clampInt(rt.s1 || 1, 1, 5), s2: clampInt(rt.s2 || 1, 1, 5),
        s3: clampInt(rt.s3 || rt.ult || 1, 1, 5), tf: clampInt(rt.tf || 1, 1, 5),
        branch: (rt.branch === 'a' || rt.branch === 'b') ? rt.branch : null
      };
    });
  }
  if (Array.isArray(raw.ownedItems)) s.ownedItems = raw.ownedItems.filter(id => SE.ITEMS.some(i => i.id === id));
  if (raw.equipped && typeof raw.equipped === 'object') {
    SE.SLOTS.forEach(sl => {
      const id = raw.equipped[sl.key];
      s.equipped[sl.key] = (id && s.ownedItems.includes(id) && SE.ITEMS.some(i => i.id === id && i.slot === sl.key)) ? id : null;
    });
  }
  if (raw.potions && typeof raw.potions === 'object') Object.keys(s.potions).forEach(k => { s.potions[k] = clampInt(raw.potions[k], 0, 99); });
  if (raw.settings && typeof raw.settings === 'object') {
    ['sound','showControls','reduceMotion','showHitbox'].forEach(k => { if (k in raw.settings) s.settings[k] = Boolean(raw.settings[k]); });
    if (raw.settings.bgmMode === 'single' || raw.settings.bgmMode === 'random' || raw.settings.bgmMode === 'playlist') s.settings.bgmMode = raw.settings.bgmMode;
    if (Array.isArray(raw.settings.bgmPlaylist)) s.settings.bgmPlaylist = raw.settings.bgmPlaylist.filter(x => typeof x === 'string');
    if ('bgmPlaylistShuffle' in raw.settings) s.settings.bgmPlaylistShuffle = Boolean(raw.settings.bgmPlaylistShuffle);
    if (typeof raw.settings.bgmTrack === 'string' && raw.settings.bgmTrack.length) s.settings.bgmTrack = raw.settings.bgmTrack;
    if (raw.settings.bgmVol !== undefined) s.settings.bgmVol = clampInt(raw.settings.bgmVol, 0, 100);
    if (raw.settings.sfxVol !== undefined) s.settings.sfxVol = clampInt(raw.settings.sfxVol, 0, 100);
  }
  if (raw.ui && typeof raw.ui === 'object') {
    s.ui.joyUpJump = Boolean(raw.ui.joyUpJump);
    s.ui.globalScale = clampInt(raw.ui.globalScale || 100, 70, 135);
    s.ui.widgets = sanitizeWidgets(raw.ui.widgets);
    if (raw.ui.slots) {
      s.ui.slots[1] = raw.ui.slots[1] ? sanitizeWidgets(raw.ui.slots[1]) : null;
      s.ui.slots[2] = raw.ui.slots[2] ? sanitizeWidgets(raw.ui.slots[2]) : null;
    }
  }
  return s;
};

SE.SaveManager = {
  load() {
    for (const key of [SAVE_KEY, SAVE_BAK]) {
      try { const t = localStorage.getItem(key); if (t) return SE.migrateSave(JSON.parse(t)); } catch (e) {}
    }
    return SE.createDefaultSave();
  },
  save(st) {
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) localStorage.setItem(SAVE_BAK, prev);
      localStorage.setItem(SAVE_KEY, JSON.stringify(st));
    } catch (e) {}
  },
  exportB64(st) {
    const b = new TextEncoder().encode(JSON.stringify(st));
    let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return '1' + btoa(s);
  },
  importB64(str) {
    const c = (str || '').trim();
    if (!c.startsWith('1')) throw new Error('Invalid save prefix.');
    const bin = atob(c.slice(1)), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return SE.migrateSave(JSON.parse(new TextDecoder().decode(b)));
  }
};

SE.save = SE.SaveManager.load();
try {
  if (!localStorage.getItem('se_gold_v12')) {
    if (localStorage.length && SE.save.gold > 30) { SE.save.gold = SE.coin(SE.save.gold); SE.SaveManager.save(SE.save); }
    localStorage.setItem('se_gold_v12', '1');
  }
} catch (e) {}

/* ============================================================================
   6. PROCEDURAL WEB AUDIO SFX ENGINE
   ============================================================================ */
SE.SFX = {
  ctx: null, noiseBuf: null,
  ensure() {
    if (!SE.save.settings.sound) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 0.55;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  slash(heavy = false) {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = heavy ? 2.4 : 4;
    f.frequency.setValueAtTime(heavy ? 680 : 1650, t); f.frequency.exponentialRampToValueAtTime(heavy ? 170 : 400, t + (heavy ? 0.2 : 0.11));
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.22 : 0.12));
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.24);
  },
  dash() {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.16);
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.19);
  },
  jump(air = false) {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(air ? 360 : 220, t); o.frequency.exponentialRampToValueAtTime(air ? 680 : 420, t + 0.10);
    const g = c.createGain(); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.13);
  },
  hit(heavy = false, crit = false, combo = 1) {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, osc = c.createOscillator(); osc.type = crit ? 'sawtooth' : 'triangle';
    const boost = Math.pow(1.028, Math.min(combo, 14));
    osc.frequency.setValueAtTime((heavy ? 135 : 190) * boost, t); osc.frequency.exponentialRampToValueAtTime(36, t + (heavy ? 0.17 : 0.09));
    const g = c.createGain(); g.gain.setValueAtTime(crit ? 0.30 : (heavy ? 0.24 : 0.16), t); g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.19 : 0.11));
    osc.connect(g); g.connect(c.destination); osc.start(t); osc.stop(t + 0.21);
    if (crit) this.clang(1.38);
  },
  clang(pitch = 1.0) {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime;
    [320, 518, 790, 1140].forEach(freq => {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = freq * pitch;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2000 * pitch; f.Q.value = 6;
      const g = c.createGain(); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      o.connect(f); f.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.21);
    });
  },
  parry() {
    this.clang(1.65);
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1760, t + 0.18);
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.34);
  },
  lightning() {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(980, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.14);
    const g = c.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.17);
  },
  skill(pitch = 1.0) {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(220 * pitch, t); o.frequency.exponentialRampToValueAtTime(520 * pitch, t + 0.18);
    const g = c.createGain(); g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.24);
  },
  heal() {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t + i * 0.05);
      g.gain.linearRampToValueAtTime(0.11, t + i * 0.05 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.28);
      o.connect(g); g.connect(c.destination); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.3);
    });
  },
  transform() {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime;
    [95, 145, 220, 330, 440].forEach((freq, i) => {
      const o = c.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 2.1, t + 0.55);
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.75);
    });
  },
  gong() {
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime;
    [130, 196, 282].forEach(freq => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      const g = c.createGain(); g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.95);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1.0);
    });
  }
};
