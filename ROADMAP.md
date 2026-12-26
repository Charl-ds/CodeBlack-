# Combat overhaul roadmap (resume here)
- [x] Step 1 hit feel: hit-stop, knockback, combo HUD/scaling, juggle limit, knockdown, camera punch
- [x] Step 2 handling: magnetism, hit-confirm cancels, buffer, Combo Breaker, Shadow Step
- [x] Step 3 readability: guard meter/break, enemy wind-ups + telegraphs, parry/KO moments
- [x] Fixed survival-mode random crash (createGrunt)
- [ ] Step 4: port the same systems into engine3d.js (deal3DDamage has no hit-stop/combo/guard)
- [ ] Step 5: biome combat hooks (lava burn on hit, cloud air-juggle gravity, sea push) in combat.js onHit
- [ ] Step 6: per-hero move tweaks (light3 reach, skill wind-ups by archetype), AI difficulty tiers
Tests (Playwright, headless Chrome): tests/combat_test2.js, tests/soak.js
- [x] v5.2: per-map pad mechanics (mapgimmicks.js) + per-map battle/boss music, ambience, stingers (audio.js)
- [ ] Next idea: map-specific hit SFX (ice shatter, lava sizzle), campaign arenas wider than 1800 so far-right pads are reachable, 3D-mode versions of the pad mechanics
