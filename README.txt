Shadow Eclipse v5.0 — 2D + 3D Battleground Edition
===================================================

What's New in v5.0:
1. Smooth, Clean UI & Custom Sprites
   - Redesigned Home/Lobby with Hero Showcase Card, procedural SVG hero portraits,
     layered 2D warrior sprites, and logical mode cards (Campaign, 2D Survival, 3D Mode).
   - Visual Node-Graph Skill Tree: click any node across 3 clean tiers to inspect &
     upgrade without cluttered text walls.

2. True 3D Battle & 3D Survival Mode (Three.js)
   - Dedicated 3D Arena Duels (1v1 against all 10 Act Bosses) and 3D Wave Survival
     with articulated 3D fighters, chase camera, 3D slash arcs, and floating damage numbers.

3. Crisp Ground Physics (No More Sliding)
   - Stabilized landing deceleration and crisp ground stopping friction across all maps
     (with intentional reduced traction only on the Ice Field biome).

4. Survival Rebalance & Stat Enhancement Drops
   - Stopped all enemy HP regeneration & lifesteal in Survival mode.
   - Reduced Survival enemy HP scaling and added a +35% execution finisher below 18% HP.
   - Defeated enemies drop glowing Stat Enhancement Orbs (+ATK, +DEF, +SPD, +CRIT, +HP, -CD).

5. Distance-Based Biome Shifting & 14 Unique Maps
   - Traveling 220m (2D) or 150m (3D) in Survival automatically shifts the battlefield
     to a new biome!
   - 14 Biomes with unique gameplay effects: Ice Field, Lava Caldera, Infernal Hell,
     Celestial Heaven, Sky Clouds, Sea & Sand, Neon Buildings, Emerald Jungle,
     Stormy Mountains, Shadow Bamboo, Crystal Cavern, Desert Ruins, Eclipse Crypt, Cosmic Void.

Controls:
- Move: A / D (2D) or W / A / S / D (3D) or On-Screen Joystick
- Jump: Space (or W in 2D) | Dash: Shift
- Attack: J | Parry: F | Skills: Q / E / R | Awaken Form: T
- Potions: H (Blood Vial), G (Shadow Elixir), B (Rage Tonic), V (Chrono Scroll)
- Pause: Escape


==========================================================================
v5.1 COMBAT OVERHAUL  (combat.js — tunables in SE.Combat.CFG)
==========================================================================
HIT FEEL
 - Weighted hit-stop (light 3f, finisher 6f, skills 6f, crits +2f), defender shake, camera punch.
 - Light 1/2 keep enemies close for combos; Light 3 launches and ends in a knockdown bounce.
 - Combo counter (left side) with rank + damage total + damage scaling readout.
 - Damage scales down after the 3rd hit; hit-stun shrinks every hit; after 9 hits the target is
   launched and gets brief armor (no infinite combos, for you or the enemy).
 - Ice biome: enemies slide further when hit.
HANDLING
 - Attack magnetism: attacks lunge/aim toward the nearest enemy (respects the direction you hold).
 - Hit-confirm cancels: after a hit connects you can chain / dash-cancel / skill-cancel much earlier.
   Whiffed attacks keep the old (punishable) recovery.
 - Input buffer is longer and no longer drains during hit-stop.
 - COMBO BREAKER: tap DASH while stuck in hit-stun (6s cooldown) - safe shove, no damage.
 - SHADOW STEP: dash through an incoming hit = slow-motion + 25% damage for 2.5s + dash refund.
READABILITY
 - Guard meter above every fighter. Blocking builds it; at 100 = GUARD BREAK (long stun).
 - Enemy attack telegraphs: ! / !! above the head during wind-up; enemy skills now have a visible
   wind-up (ring closes in) and can be INTERRUPTED by hitting them (bosses resist light hits).
 - Parry and KO moments have extra hit-stop / slow-mo / rings.
FIXES
 - Survival/Gang mode crashed on most starts (grunt pick was re-rolled per roster entry). Fixed in 2D and 3D.
NOTE: 3D mode uses its own combat code (engine3d.js) and was NOT changed beyond that crash fix.


==========================================================================
v5.2 MAP MECHANICS + MUSIC OVERHAUL  (mapgimmicks.js, audio.js)
==========================================================================
Before: all 14 maps shared the same cyan WIND BOOST pad and nearly the same terrain.
Now every map has its OWN pad mechanic and its own terrain mix (see LAYOUT in generateChunkedMap):
  Ice Field       Glacier Slide  - slick strip, running on it accelerates you to 18 speed
  Lava Caldera    Magma Vent     - glows red, then erupts: burns (4% HP) and launches anyone above it
  Infernal Hell   Brimstone Pit  - burning pit, 1.2% HP every 0.5s while you stand in it
  Celestial Heaven Halo Lift     - soft lift, heals the player 2% + Form Energy
  Sky Clouds      Wind Boost     - the original big updraft (now ONLY here)
  Sea & Sand      Riptide        - current drags everyone along, direction flips every ~3s
  Neon Buildings  Neon Spring    - mega jump, refreshes air jumps + dash
  Emerald Jungle  Spore Shroom   - bounce + poison spore cloud
  Stormy Mountains Lightning Rod - step on it: after a short charge it strikes the nearest foe
  Shadow Bamboo   Smoke Bomb     - vanish: next hit is a guaranteed crit (player only)
  Crystal Cavern  Prism Gate     - teleports to the next prism ahead (blink 450px in small arenas)
  Desert Ruins    Spike Trap     - warns, pops up: damage + bleed + knock-up
  Eclipse Crypt   Soul Well      - drains a little HP, floods Form Energy
  Cosmic Void     Gravity Well   - long zero-G float
Hazards hurt enemies too and never kill (HP floors at 1), like poison. Survival realm shifts now rebuild
the terrain, so the new biome brings its own pads and layout.

MUSIC (all procedural Web Audio, no files):
 - 14 battle themes (one per map, own scale/tempo/drums/instruments) + 14 boss remixes (faster, darker, siren)
 - Home theme; ambient bed per map (wind, rumble, waves, crickets...) + random one-shots (thunder, bells, birds)
 - 1s crossfade on map/biome change, volume ducks when paused, denser mix when you or the boss are low on HP
 - Victory / defeat stingers; SFX for every pad.
 - 3D mode music hooked up too (3D uses battle/boss themes of its biome).
 API: AudioEngine.startBGM(kind, mapId) / setMap / setIntensity / setPaused / stinger / play(name) / info()
Tests (headless Chrome via Playwright): see tests/ in the chat session; all 14 maps x 2 tracks verified.

v11 (plus.js / plus.css): class-based skill effects, item build + sell, 32 items, rarer match gold,
hurt/stun sounds, smoother Survival/Savage crowds, skill signatures, compact UI, AI details.

v12
- Sound: louder effects with a layer phone speakers can play, iPhone silent-switch and resume fixes.
- Green beast spin replaced by an upright whirlwind; area effects are no longer solid discs.
- Gold rewards are 1/35 of before (existing wallet converted once); lobby prices are 1/10.
- Every match item has a named passive. Hero passive is shown when a match starts.
- Story Mode (lobby): 9 chapters, 3 fights each, each unlocks a hero.
- Clash, counter call-outs, impact bursts, KO slow motion, light shafts, particles, parallax, vignette.
New files: extras.js. Upload every file in the zip to the repository root.

v13 (built on a copy of v12)
- Lobby "Multiplayer QR": host shows a QR, friend scans it, host scans the reply. Needs https (GitHub Pages).
- New hit / parry / KO / swing / voice clips (voice.js).
- Map rules: ice wind, breaking clouds, jungle trees (climb or cut), space war strikes, time freeze / fast / slow / rewind,
  branching lightning, and particles for every arena (world.js).
- Match shop strip with tap to buy and AUTO, steady match gold, Skills & Items book, Instinct mode (button or G) (arena.js).
New files: world.js voice.js qr.js link.js arena.js. Upload every file.

v14 (built on a copy of v13)
- Sound: sweep on attack, "aah" on KO; other fighters are quieter and fights you are not in are silent.
- Fixed fighters turning see-through, and Jin (and other heroes) sliding back on attack frames.
- Transformed Jin has a large asura spirit behind him.
- Element cycle: Fire > Nature > Earth > Volt > Water > Fire; Shadow and Light are strong against each other.
- Breakable standing obstacles differ per map; breakable gunships in Space Belt.
- New maps: Deep Ocean Dive, Tidal Isles.
- Settings: Instinct Auto On. Fewer magic circles; new shield and parry graphics.
- New file: fx.js (upload it with the rest).

v15 (patches on v14)
- Sound now plays on the music's own audio channel (no <audio> players), so it cannot stop the BGM.
- Settings > SFX tab has a Sound test row.
- Water, light and shade are drawn behind fighters, not over them.
- Each of the 22 heroes has an extra dash effect and their own instinct. Jin counters on parry and blasts on jump.
- Story: 12 chapters of 5 fights, ending in a boss. Battle rewards are added automatically.
- New file: hero.js (upload it with the rest).

v16 - animation and alignment
- Beast heroes (10): every frame re-anchored, calm idle, consistent run, basic attacks use melee frames only, motion updates every screen frame. New files: beast_align.js, anim.js.
- Classic heroes (12): see-through holes in the sprites repaired (sprites_data.js), every pose centred on the hips (new file: hero_align.js), eased wind-up / strike / settle motion.
- Upload ALL files to GitHub, including the three new ones.
