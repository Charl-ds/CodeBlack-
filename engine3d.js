'use strict';
window.SE = window.SE || {};

/* ============================================================================
   SHADOW ECLIPSE v5 — THREE.JS 3D BATTLE & 3D SURVIVAL ENGINE
   Supports 3D Arena Duel (1v1) & 3D Survival Mode with:
   - 14 Dynamic 3D Biomes (Ice Field, Lava, Hell, Heaven, Clouds, Sea/Sand,
     Neon Buildings, Emerald Jungle, Stormy Mountains, etc.)
   - Distance-based Biome Shifting every 150m in 3D Survival
   - Unique Biome Map Effects + Zero Enemy Regeneration + Balanced HP
   - Glowing 3D Stat Enhancement Drops
   ============================================================================ */
SE.Game3D = (function() {
  let renderer = null, scene = null, camera = null;
  let rafId = null, lastTs = 0, tick = 0;
  let hemiLight = null, dirLight = null, groundMesh = null, gridHelper = null;
  let envGroup = null, fxGroup = null, dropGroup = null;
  let containerEl = null, dmgLayerEl = null;

  const state = {
    active: false,
    mode: '3D_SURVIVAL', // '3D_SURVIVAL' | '3D_DUEL'
    paused: false,
    mapIdx: 0,
    mapObj: null,
    wave: 1,
    waveQueue: 0,
    waveSpawnTimer: 0,
    waveIntermission: 0,
    waveState: 'ACTIVE',
    kills: 0,
    distTraveled: 0,
    nextMapDist: 150,
    lastPx: 0, lastPz: 0,
    raidGold: 0, raidOrbs: 0, raidSp: 0,
    survBuffs: { atk: 0, def: 0, spd: 0, crit: 0, hp: 0, skill: 0 },
    biomeHazardTimer: 180,
    camYaw: 0,
    shake: 0,
    duelActIdx: 0,
    player: null,
    enemies: [],
    drops: [],
    particles: [],
    slashes: [],
    floatTexts: []
  };

  function ensureThree() {
    if (typeof window.THREE === 'undefined') {
      if (SE.UI && SE.UI.toast) SE.UI.toast('3D Engine (Three.js) is loading — please check your internet connection.', 'warn');
      return false;
    }
    containerEl = document.getElementById('canvas3d');
    dmgLayerEl = document.getElementById('dmg3dLayer');
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.5, 420);

      hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.85);
      scene.add(hemiLight);

      dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
      dirLight.position.set(22, 42, 24);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.camera.near = 5;
      dirLight.shadow.camera.far = 140;
      const d = 42;
      dirLight.shadow.camera.left = -d; dirLight.shadow.camera.right = d;
      dirLight.shadow.camera.top = d; dirLight.shadow.camera.bottom = -d;
      scene.add(dirLight);
      scene.add(dirLight.target);

      const gGeo = new THREE.PlaneGeometry(600, 600);
      const gMat = new THREE.MeshStandardMaterial({ color: 0x1b4560, roughness: 0.85, metalness: 0.1 });
      groundMesh = new THREE.Mesh(gGeo, gMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.receiveShadow = true;
      scene.add(groundMesh);

      gridHelper = new THREE.GridHelper(320, 64, 0x38bdf8, 0x1e293b);
      gridHelper.position.y = 0.03;
      gridHelper.material.opacity = 0.22;
      gridHelper.material.transparent = true;
      scene.add(gridHelper);

      envGroup = new THREE.Group(); scene.add(envGroup);
      fxGroup = new THREE.Group(); scene.add(fxGroup);
      dropGroup = new THREE.Group(); scene.add(dropGroup);

      window.addEventListener('resize', onResize3D);
    }
    return true;
  }

  function onResize3D() {
    if (!renderer || !camera) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function clearGroup(g) {
    while (g.children.length > 0) {
      const obj = g.children[0];
      g.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    }
  }

  function hexToInt(hex) {
    if (typeof hex === 'number') return hex;
    return parseInt(String(hex || '#38bdf8').replace('#', ''), 16);
  }

  /* Build 3D Biome Environment around center (cx, cz) */
  function build3DBiome(mapObj, cx = 0, cz = 0) {
    state.mapObj = mapObj;
    const skyCol = hexToInt(mapObj.sky[1]);
    const fogCol = hexToInt(mapObj.sky[0]);
    const accCol = hexToInt(mapObj.particle);
    scene.background = new THREE.Color(fogCol);
    scene.fog = new THREE.FogExp2(fogCol, 0.0115);

    hemiLight.color.setHex(hexToInt(mapObj.sky[2]));
    hemiLight.groundColor.setHex(fogCol);
    dirLight.color.setHex(hexToInt(mapObj.orb));

    groundMesh.material.color.setHex(mapObj.ground3d || hexToInt(mapObj.rock));
    groundMesh.position.set(cx, 0, cz);
    gridHelper.position.set(cx, 0.04, cz);

    clearGroup(envGroup);

    const propCount = 38;
    const arch = mapObj.arch;
    for (let i = 0; i < propCount; i++) {
      const ang = (i / propCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = 16 + Math.random() * 58;
      const px = cx + Math.cos(ang) * dist;
      const pz = cz + Math.sin(ang) * dist;
      let mesh = null;

      if (arch === 'ice' || arch === 'crystal') {
        const h = 3.5 + Math.random() * 7.5;
        mesh = new THREE.Mesh(
          new THREE.ConeGeometry(1.1 + Math.random() * 1.4, h, 5),
          new THREE.MeshStandardMaterial({ color: accCol, emissive: accCol, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.4 })
        );
        mesh.position.set(px, h * 0.5, pz);
      } else if (arch === 'lava' || arch === 'hell') {
        const h = 4 + Math.random() * 8;
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 2.2, h, 6),
          new THREE.MeshStandardMaterial({ color: 0x1c0806, emissive: accCol, emissiveIntensity: 0.45, roughness: 0.7 })
        );
        mesh.position.set(px, h * 0.5, pz);
      } else if (arch === 'heaven') {
        const h = 7 + Math.random() * 6;
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.75, 0.85, h, 10),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfef08a, emissiveIntensity: 0.2, roughness: 0.3 })
        );
        mesh.position.set(px, h * 0.5, pz);
      } else if (arch === 'clouds') {
        const grp = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xbae6fd, emissiveIntensity: 0.15, roughness: 0.9 });
        for (let k = 0; k < 3; k++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(2.2 + Math.random() * 1.4, 8, 8), mat);
          s.position.set((k - 1) * 1.8, 0, 0); grp.add(s);
        }
        grp.position.set(px, 2.5 + Math.random() * 9, pz);
        mesh = grp;
      } else if (arch === 'seasand') {
        const grp = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 5.5, 6), new THREE.MeshStandardMaterial({ color: 0x78350f }));
        trunk.position.y = 2.75; grp.add(trunk);
        const top = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.8, 6), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
        top.position.y = 5.8; grp.add(top);
        grp.position.set(px, 0, pz);
        mesh = grp;
      } else if (arch === 'buildings') {
        const h = 8 + Math.random() * 18;
        const w = 2.8 + Math.random() * 3.5;
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, w),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: accCol, emissiveIntensity: 0.22, roughness: 0.4, metalness: 0.6 })
        );
        mesh.position.set(px, h * 0.5, pz);
      } else if (arch === 'jungle') {
        const grp = new THREE.Group();
        const h = 5 + Math.random() * 5;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.65, h, 7), new THREE.MeshStandardMaterial({ color: 0x3f2a1d }));
        trunk.position.y = h * 0.5; grp.add(trunk);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6 + Math.random() * 1.2, 0), new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x14532d, emissiveIntensity: 0.25 }));
        crown.position.y = h + 1.2; grp.add(crown);
        grp.position.set(px, 0, pz);
        mesh = grp;
      } else if (arch === 'mountains' || arch === 'desert') {
        const h = 6 + Math.random() * 12;
        mesh = new THREE.Mesh(
          new THREE.ConeGeometry(3.2 + Math.random() * 2.5, h, 4),
          new THREE.MeshStandardMaterial({ color: hexToInt(mapObj.rock), roughness: 0.9 })
        );
        mesh.position.set(px, h * 0.5, pz);
      } else {
        const h = 4 + Math.random() * 6;
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, h, 1.4),
          new THREE.MeshStandardMaterial({ color: hexToInt(mapObj.rock), emissive: accCol, emissiveIntensity: 0.2, roughness: 0.6 })
        );
        mesh.position.set(px, h * 0.5, pz);
      }
      if (mesh) { mesh.castShadow = true; envGroup.add(mesh); }
    }

    /* Arena Perimeter Ring in Duel Mode */
    if (state.mode === '3D_DUEL') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(21.5, 22.4, 48),
        new THREE.MeshBasicMaterial({ color: accCol, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      envGroup.add(ring);
    }
  }

  /* Create Articulated 3D Fighter Mesh */
  /* 3D Sprite Billboard Helpers (9-Frame High-Precision Character Sprites) */
  const texCache3D = {};
  function getUserHeroTex3D(hid, poseName) {
    const p = poseName || 'base';
    const key = hid + '_' + p;
    if (texCache3D[key]) return texCache3D[key];
    const entry = SE.Sprites && SE.Sprites.HERO_IMGS && SE.Sprites.HERO_IMGS[hid];
    const img = entry && (entry[p] || entry.base);
    if (!img || !img.complete || !img.naturalWidth) return null;
    try {
      const tex = new THREE.Texture(img);
      tex.needsUpdate = true;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      texCache3D[key] = tex;
      return tex;
    } catch (_) { return null; }
  }

  function attach3DSpriteBillboard(grp, charObj, displayName, bodyMeshes) {
    const hid = (SE.Sprites && SE.Sprites.resolveSpriteHeroId)
      ? SE.Sprites.resolveSpriteHeroId({ char: charObj, name: displayName })
      : ((charObj && charObj.id) || 'kuro');
    const obj = { sprite: null, hid, pose: 'base', bodyMeshes: bodyMeshes || [], bound: false };
    try {
      const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.08, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.y = 1.68;
      sp.visible = false;
      grp.add(sp);
      obj.sprite = sp;
      const applyPose = (poseName) => {
        const tex = getUserHeroTex3D(hid, poseName);
        if (!tex) return false;
        sp.material.map = tex;
        sp.material.needsUpdate = true;
        const ratio = (tex.image && tex.image.naturalWidth && tex.image.naturalHeight)
          ? (tex.image.naturalWidth / tex.image.naturalHeight) : 0.85;
        const h = (poseName === 'tf') ? 3.55 : 3.25;
        sp.scale.set(h * ratio, h, 1);
        sp.visible = true;
        obj.bound = true;
        obj.pose = poseName;
        for (let i = 0; i < obj.bodyMeshes.length; i++) obj.bodyMeshes[i].visible = false;
        return true;
      };
      obj.applyPose = applyPose;
      if (!applyPose('base')) {
        const entry = SE.Sprites && SE.Sprites.HERO_IMGS && SE.Sprites.HERO_IMGS[hid];
        if (entry && entry.base && entry.base.addEventListener) {
          entry.base.addEventListener('load', () => { if (!obj.bound) applyPose('base'); }, { once: true });
        }
      }
      return obj;
    } catch (_) { return null; }
  }

  function sync3DSpriteBillboard(f, tick, spd) {
    const so = f && f.spriteObj;
    if (!so || !so.sprite) return;
    let targetPose = 'base';
    if (f.transformed) targetPose = 'tf';
    else if (f.stunTimer > 0 || f.dead) targetPose = 'hit';
    else if (f.parryTimer > 0) targetPose = 'guard';
    else if (f.atkTimer > 0) targetPose = (f.atkCombo >= 2 ? 'atk2' : 'atk1');
    else if (!f.grounded) targetPose = 'jump';
    else if (spd > 0.025) targetPose = 'run';
    if (!so.bound || so.pose !== targetPose) so.applyPose(targetPose);
    if (!so.bound) return;
    const bob = spd > 0.025 ? Math.abs(Math.sin(tick * 0.34)) * 0.18 : Math.sin(tick * 0.12) * 0.05;
    so.sprite.position.y = 1.68 + bob;
    if (f.flashTimer > 0) so.sprite.material.color.setHex(0xffb4b4);
    else if (f.chillTimer > 0) so.sprite.material.color.setHex(0xbae6fd);
    else so.sprite.material.color.setHex(0xffffff);
  }

  function create3DFighter(charObj, stats, isPlayer, displayName, role = 'duelist', scale = 1.0) {
    const grp = new THREE.Group();
    const acc = hexToInt(charObj.accent);
    const v = (SE.Sprites && SE.Sprites.HERO_VISUALS[charObj.id]) || { armor: '#1e293b' };
    const armorCol = hexToInt(v.armor);

    const bodyMat = new THREE.MeshStandardMaterial({ color: armorCol, roughness: 0.45, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 0.55, roughness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b101d, roughness: 0.7 });

    /* Torso */
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.58), bodyMat);
    torso.position.y = 1.65; torso.castShadow = true; grp.add(torso);

    /* Chest Core Strip */
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.62), trimMat);
    core.position.y = 1.68; grp.add(core);

    /* Head & Glowing Visor */
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), darkMat);
    head.position.y = 2.65; head.castShadow = true; grp.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.25), trimMat);
    visor.position.set(0, 2.68, 0.26); grp.add(visor);

    /* Hero Headgear / Horns / Crown */
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.34, 6), trimMat);
    helm.position.y = 3.04; grp.add(helm);

    /* Flowing Cape */
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.35, 0.08), trimMat);
    cape.position.set(0, 1.55, -0.38); cape.rotation.x = 0.22; grp.add(cape);

    /* Legs */
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.0, 0.34), darkMat);
    lLeg.position.set(-0.25, 0.5, 0); lLeg.castShadow = true; grp.add(lLeg);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.0, 0.34), darkMat);
    rLeg.position.set(0.25, 0.5, 0); rLeg.castShadow = true; grp.add(rLeg);

    /* Right Arm + Glowing 3D Weapon Pivot */
    const armPivot = new THREE.Group();
    armPivot.position.set(0.62, 2.05, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.85, 0.26), bodyMat);
    rArm.position.y = -0.35; armPivot.add(rArm);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.2), trimMat);
    blade.position.set(0, -0.75, 1.05); armPivot.add(blade);
    grp.add(armPivot);

    /* Aura Ring (visible when transformed or parrying) */
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({ color: hexToInt(charObj.tfAccent || charObj.accent), transparent: true, opacity: 0.8 })
    );
    aura.rotation.x = Math.PI / 2; aura.position.y = 0.15; aura.visible = false;
    grp.add(aura);

    /* Overhead HP Bar for Enemies */
    let hpFill = null;
    if (!isPlayer) {
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.18), new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide }));
      bg.position.y = 3.55; grp.add(bg);
      hpFill = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.14), new THREE.MeshBasicMaterial({ color: role === 'boss' ? 0xf43f5e : 0xfb923c, side: THREE.DoubleSide }));
      hpFill.position.set(0, 3.55, 0.02); grp.add(hpFill);
    }

    const bodyMeshes = [torso, core, head, visor, helm, cape, lLeg, rLeg, armPivot];
    const spriteObj = attach3DSpriteBillboard(grp, charObj, displayName, bodyMeshes);

    grp.scale.setScalar(scale);
    scene.add(grp);

    return {
      isPlayer, char: charObj, stats, displayName, role, scale,
      mesh: grp, lLeg, rLeg, armPivot, cape, aura, hpFill, trimMat, spriteObj,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
      grounded: true,
      hp: stats.hp, maxHp: stats.hp, shieldHp: 0,
      meter: isPlayer ? 25 : 0,
      transformed: false, tfTimer: 0,
      cds: { s1: 0, s2: 0, s3: 0, dash: 0 },
      atkTimer: 0, atkCombo: 0, parryTimer: 0, dashTimer: 0, stunTimer: 0,
      invulnTimer: 0, chillTimer: 0, flashTimer: 0, rageTimer: 0, lsBuffTimer: 0,
      aiAttackCd: 45, dead: false, deadTimer: 0,
      inputQueue: []
    };
  }

  function spawn3DFloatText(wx, wy, wz, text, color = '#fff', size = 16) {
    if (!dmgLayerEl) return;
    const el = document.createElement('div');
    el.className = 'dmg3d-txt';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = size + 'px';
    dmgLayerEl.appendChild(el);
    state.floatTexts.push({ el, x: wx, y: wy, z: wz, life: 44, maxLife: 44 });
  }

  function spawn3DSlash(x, y, z, yaw, radius, colorHex, dur = 14) {
    const geo = new THREE.RingGeometry(radius * 0.55, radius, 18, 1, -Math.PI * 0.55, Math.PI * 1.1);
    const mat = new THREE.MeshBasicMaterial({ color: hexToInt(colorHex), side: THREE.DoubleSide, transparent: true, opacity: 0.88 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y + 1.4, z);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -yaw + Math.PI / 2;
    fxGroup.add(m);
    state.slashes.push({ mesh: m, life: dur, maxLife: dur });
  }

  function spawn3DBurst(x, y, z, colorHex, count = 10) {
    const col = hexToInt(colorHex);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
      );
      m.position.set(x, y + 1.2, z);
      fxGroup.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.08 + Math.random() * 0.22;
      state.particles.push({ mesh: m, vx: Math.cos(ang) * spd, vy: 0.10 + Math.random() * 0.18, vz: Math.sin(ang) * spd, life: 24, maxLife: 24 });
    }
  }

  function spawn3DStatDrop(x, z, forceStat = true) {
    const list = SE.STAT_DROPS || [];
    const sd = (forceStat && list.length) ? list[Math.floor(Math.random() * list.length)] : null;
    const kind = sd ? sd.kind : (Math.random() < 0.6 ? 'hp' : 'energy');
    const col = sd ? sd.color : (kind === 'hp' ? '#10b981' : '#c084fc');
    const geo = new THREE.OctahedronGeometry(0.55, 0);
    const mat = new THREE.MeshStandardMaterial({ color: hexToInt(col), emissive: hexToInt(col), emissiveIntensity: 0.85, roughness: 0.2 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 1.1, z);
    dropGroup.add(m);
    state.drops.push({ mesh: m, x, z, kind, sd, color: col, life: 900 });
  }

  function create3DEnemy(eqLv, role, x, z, hpScale = 0.28, nameOverride = null) {
    const cfg = SE.getLevelConfig(Math.max(1, Math.min(85, eqLv)));
    const pool = { assassin:['akane','vex','kage'], bruiser:['goro','kurogane','jin'], ranged:['sora','raijin','carmilla'], duelist:['kuro','ren','umbra'] }[role] || ['kuro'];
    const pickId = pool[Math.floor(Math.random() * pool.length)];   /* v5.1 fix: pick once */
    const ch = SE.ROSTER.find(c => c.id === pickId) || SE.ROSTER[0];
    const eStats = {
      hp: Math.round(cfg.hp * hpScale), atk: Math.round(cfg.atk * 0.58), def: Math.round(cfg.def * 0.75),
      dr: (cfg.def * 0.75) / (cfg.def * 0.75 + 120), spdMult: ch.spd * (role === 'assassin' ? 0.96 : 0.84),
      critChance: 0.06, critMult: 1.35, lifesteal: 0, regenPct: 0
    };
    const lbl = nameOverride || (role === 'boss' ? `Wave ${state.wave} Boss` : (role === 'bruiser' ? '3D Enforcer' : 'Shadow Striker'));
    const f = create3DFighter(ch, eStats, false, lbl, role, role === 'boss' ? 1.28 : 1.0);
    f.x = x; f.z = z; f.mesh.position.set(x, 0, z);
    spawn3DBurst(x, 0.5, z, ch.accent, 8);
    return f;
  }

  function begin3DWave(waveNum) {
    state.wave = waveNum; state.waveState = 'ACTIVE';
    const total = Math.min(14, 3 + Math.floor(waveNum * 1.5));
    const immediate = Math.min(4, total);
    state.waveQueue = total - immediate; state.waveSpawnTimer = 55;
    const eqLv = Math.min(80, Math.round(1 + (waveNum - 1) * 2.2));
    const roles = ['assassin', 'duelist', 'ranged', 'bruiser'];
    const p = state.player;
    for (let i = 0; i < immediate; i++) {
      const ang = (i / immediate) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 12 + Math.random() * 6;
      const ex = p.x + Math.cos(ang) * dist, ez = p.z + Math.sin(ang) * dist;
      if (waveNum % 5 === 0 && i === 0) state.enemies.push(create3DEnemy(eqLv + 3, 'boss', ex, ez, 0.82, `3D Wave ${waveNum} Boss`));
      else state.enemies.push(create3DEnemy(eqLv, roles[(waveNum + i) % roles.length], ex, ez, 0.27));
    }
    SE.showBanner(`3D WAVE ${waveNum} • ${state.mapObj.icon} ${state.mapObj.name.toUpperCase()}`, 56);
    SE.SFX.gong();
  }

  function advance3DBiome() {
    state.mapIdx = (state.mapIdx + 1) % SE.MAPS.length;
    const nextMap = SE.MAPS[state.mapIdx];
    build3DBiome(nextMap, state.player.x, state.player.z);
    if (window.AudioEngine) window.AudioEngine.setMap(nextMap.id);
    SE.SFX.transform();
    SE.showBanner(`${nextMap.icon} 3D REALM SHIFT: ${nextMap.name.toUpperCase()} — ${nextMap.fxName.toUpperCase()}!`, 76);
    spawn3DStatDrop(state.player.x + Math.sin(state.player.yaw) * 4, state.player.z + Math.cos(state.player.yaw) * 4, true);
  }

  function deal3DDamage(att, def, rawDmg, label = null, isSkill = false) {
    if (def.dead || def.invulnTimer > 0) return;
    if (def.parryTimer > 0) {
      def.parryTimer = 0; def.meter = Math.min(100, def.meter + 24);
      att.stunTimer = 42;
      SE.SFX.parry();
      spawn3DFloatText(def.x, def.y + 3.2, def.z, 'PARRY!', '#fde047', 19);
      spawn3DBurst(def.x, def.y + 1.5, def.z, '#fde047', 12);
      deal3DDamage(def, att, def.stats.atk * 1.4, 'COUNTER!', true);
      return;
    }
    const bFx = state.mapObj?.fx || {};
    let dmg = rawDmg * (0.94 + Math.random() * 0.12);
    if (bFx.atkMult) dmg *= bFx.atkMult;
    if (att.transformed) dmg *= (att.stats.awakenMult || 1.38);
    if (att.rageTimer > 0) dmg *= 1.30;
    if (isSkill && att.isPlayer) {
      if (bFx.skillDmgMult) dmg *= bFx.skillDmgMult;
      if (state.survBuffs.skill > 0) dmg *= (1 + state.survBuffs.skill * 0.10);
    }
    /* Execution bonus vs low HP enemies in 3D Survival */
    if (state.mode === '3D_SURVIVAL' && att.isPlayer && !def.isPlayer && def.hp <= def.maxHp * 0.18) dmg *= 1.35;

    const critProb = (att.stats.critChance || 0.12) + (att.isPlayer ? (bFx.critBonus || 0) : 0);
    const isCrit = Math.random() < critProb;
    if (isCrit) dmg *= ((att.stats.critMult || 1.5) + (att.isPlayer ? (bFx.critDmgBonus || 0) : 0));

    dmg = Math.max(2, Math.round(dmg * (1 - (def.stats.dr || 0))));
    if (def.shieldHp > 0) {
      const abs = Math.min(def.shieldHp, dmg);
      def.shieldHp -= abs; dmg -= abs;
    }
    def.hp = Math.max(0, def.hp - dmg);
    def.flashTimer = 6;
    if (!def.isPlayer && def.hpFill) {
      const ratio = Math.max(0.001, def.hp / def.maxHp);
      def.hpFill.scale.x = ratio;
    }

    /* Player Lifesteal ONLY — ZERO enemy lifesteal/regeneration in 3D Survival! */
    if (att.isPlayer) {
      const ls = (att.stats.lifesteal || 0) + (att.lsBuffTimer > 0 ? 0.15 : 0) + (bFx.lifestealBonus || 0);
      if (ls > 0) att.hp = Math.min(att.maxHp, att.hp + Math.max(1, Math.round(dmg * ls)));
      att.meter = Math.min(100, att.meter + (isSkill ? 6 : 8) * (bFx.energyMult || 1));
    }

    const dx = def.x - att.x, dz = def.z - att.z;
    const len = Math.hypot(dx, dz) || 1;
    def.vx += (dx / len) * 0.35; def.vz += (dz / len) * 0.35;
    if (def.stunTimer < 10) def.stunTimer = 10;

    state.shake = Math.max(state.shake, isCrit ? 0.45 : 0.2);
    SE.SFX.hit(isCrit || isSkill, isCrit, 2);
    spawn3DBurst(def.x, def.y + 1.4, def.z, isCrit ? '#fde047' : att.char.accent, isCrit ? 12 : 6);
    spawn3DFloatText(def.x, def.y + 3.0, def.z, label || (isCrit ? `CRIT ${dmg}!` : `-${dmg}`), isCrit ? '#fde047' : '#ffffff', isCrit ? 20 : 15);

    if (def.hp <= 0) handle3DKO(att, def);
  }

  function handle3DKO(att, def) {
    if (def.dead) return;
    def.dead = true; def.deadTimer = 0;
    if (def.isPlayer) {
      SE.SFX.gong();
      setTimeout(() => finish3DMatch(false), 800);
      return;
    }
    state.kills++;
    spawn3DBurst(def.x, def.y + 1.4, def.z, '#fde047', 16);
    if (state.mode === '3D_DUEL') {
      SE.SFX.gong();
      setTimeout(() => finish3DMatch(true), 800);
      return;
    }
    /* Eclipse Crypt Soul Harvest */
    if (state.mapObj?.fx?.killHealPct && state.player) {
      const kh = Math.round(state.player.maxHp * state.mapObj.fx.killHealPct);
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + kh);
    }
    const dropRate = Math.min(0.92, 0.68 + (state.mapObj?.fx?.dropBonus || 0));
    if (def.role === 'boss') {
      spawn3DStatDrop(def.x - 1.2, def.z, true);
      spawn3DStatDrop(def.x + 1.2, def.z, true);
    } else if (Math.random() < dropRate) {
      spawn3DStatDrop(def.x, def.z, Math.random() < 0.72);
    }
  }

  function perform3DAction(p, act) {
    if (p.dead || p.stunTimer > 0) return;
    const bFx = state.mapObj?.fx || {};
    const cdMult = (bFx.cdMult || 1.0) * Math.max(0.55, 1 - state.survBuffs.spd * 0.08) / (p.transformed ? 1.22 : 1.0);
    const col = p.transformed ? p.char.tfAccent : p.char.accent;

    /* Auto-face nearest enemy in range */
    const alive = state.enemies.filter(e => !e.dead);
    let nearest = null, bestD = 18;
    for (const e of alive) {
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    if (nearest && act !== 'jump' && act !== 'dash') {
      p.yaw = Math.atan2(nearest.x - p.x, nearest.z - p.z);
    }

    if (act === 'jump') {
      p.vy = 0.42; p.grounded = false;
      SE.SFX.jump(true);
      spawn3DBurst(p.x, p.y, p.z, '#bae6fd', 5);
    } else if (act === 'dash' && p.cds.dash <= 0) {
      p.cds.dash = Math.round(52 * (bFx.dashCdMult || 1));
      p.dashTimer = 11; p.invulnTimer = 14;
      p.vx = Math.sin(p.yaw) * 0.92; p.vz = Math.cos(p.yaw) * 0.92;
      SE.SFX.dash();
      spawn3DBurst(p.x, p.y + 1, p.z, col, 8);
    } else if (act === 'parry') {
      p.parryTimer = 18;
      p.aura.visible = true;
      SE.SFX.clang(1.2);
    } else if (act === 'light' && p.atkTimer <= 0) {
      p.atkCombo = (p.atkCombo + 1) % 3;
      p.atkTimer = 14;
      SE.SFX.slash(p.atkCombo === 2);
      spawn3DSlash(p.x + Math.sin(p.yaw) * 1.4, p.y, p.z + Math.cos(p.yaw) * 1.4, p.yaw, 3.2, col, 12);
      for (const e of alive) {
        if (Math.hypot(e.x - p.x, e.z - p.z) < 4.8) {
          deal3DDamage(p, e, p.stats.atk * (p.atkCombo === 2 ? 1.45 : 1.0), null, false);
        }
      }
    } else if ((act === 's1' || act === 's2' || act === 's3') && p.cds[act] <= 0) {
      const sk = SE.getActiveSkill ? SE.getActiveSkill(p.char.id, act, SE.save) : p.char[act];
      const isUlt = act === 's3';
      const slotCdMult = act === 's1' ? (p.stats.s1CdMult || 1) : (act === 's2' ? (p.stats.s2CdMult || 1) : (p.stats.s3CdMult || 1));
      const slotDmgMult = act === 's1' ? (p.stats.s1Mult || 1) : (act === 's2' ? (p.stats.s2Mult || 1) : (p.stats.s3Mult || 1));
      const skCol = sk.isCustom ? sk.color : col;
      p.cds[act] = Math.round(sk.cd * cdMult * slotCdMult);
      p.atkTimer = isUlt ? 24 : 17;
      if (act === 's1' || isUlt) p.invulnTimer = Math.max(p.invulnTimer, isUlt ? 28 : 16);

      if (isUlt) { SE.SFX.transform(); SE.showBanner(sk.name.toUpperCase() + '!', 36); }
      else SE.SFX.skill(act === 's1' ? 1.0 : 1.2);
      spawn3DFloatText(p.x, p.y + 3.4, p.z, sk.name.toUpperCase(), skCol, isUlt ? 18 : 15);

      const kind = sk.isCustom ? sk.kind : (act === 's1' ? 'dash' : (act === 's2' ? 'nova' : 'barrage'));
      const sx = p.x, sz = p.z;
      const near = alive.reduce((b, e) => (!b || Math.hypot(e.x - p.x, e.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z)) ? e : b, null);
      if (kind === 'blink' && near && Math.hypot(near.x - p.x, near.z - p.z) < 22) {
        p.x = near.x - Math.sin(p.yaw) * 2.2; p.z = near.z - Math.cos(p.yaw) * 2.2;
        spawn3DBurst(sx, p.y + 1.4, sz, skCol, 12);
      } else if (kind === 'dash') {
        p.x += Math.sin(p.yaw) * 6.8; p.z += Math.cos(p.yaw) * 6.8;
      } else if (kind === 'slam') {
        p.vy = 0.28; state.shake = Math.max(state.shake, isUlt ? 1.2 : 0.7);
      }
      if (sk.fx === 'heal') {
        const healAmt = Math.round(p.maxHp * (isUlt ? 0.30 : (act === 's2' ? 0.16 : 0.08)));
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        spawn3DFloatText(p.x, p.y + 4.1, p.z, '+' + healAmt + ' HP', '#34d399', 14);
      } else if (sk.fx === 'shield') {
        const sh = Math.round(p.maxHp * (isUlt ? 0.45 : (act === 's2' ? 0.25 : 0.15)));
        p.shieldHp = Math.min(p.maxHp, (p.shieldHp || 0) + sh);
        spawn3DFloatText(p.x, p.y + 4.1, p.z, '+' + sh + ' SHIELD', '#38bdf8', 14);
      }

      const radius = isUlt ? 12.0 : (kind === 'proj' || kind === 'meteor' ? 11.5 : (act === 's2' ? 7.8 : 6.0));
      spawn3DSlash(p.x, p.y, p.z, p.yaw, isUlt ? 9.5 : (act === 's2' ? 6.4 : 4.8), skCol, isUlt ? 26 : 18);
      if (kind === 'barrage' || kind === 'vortex' || isUlt) {
        spawn3DSlash(p.x, p.y + 0.6, p.z, p.yaw + Math.PI, isUlt ? 8.5 : 5.8, '#ffffff', 18);
        spawn3DBurst(p.x, p.y + 1.5, p.z, skCol, isUlt ? 24 : 14);
      }
      for (const e of alive) {
        const d1 = Math.hypot(e.x - p.x, e.z - p.z), d2 = Math.hypot(e.x - (sx + p.x) * 0.5, e.z - (sz + p.z) * 0.5);
        if (d1 < radius || (kind === 'dash' && d2 < 4.8)) {
          if (kind === 'vortex' || sk.fx === 'pull') { e.x += (p.x - e.x) * 0.55; e.z += (p.z - e.z) * 0.55; }
          if (sk.fx === 'stun' || sk.fx === 'freeze') e.atkCd = Math.max(e.atkCd, isUlt ? 95 : 55);
          if (sk.fx === 'drain') p.hp = Math.min(p.maxHp, p.hp + Math.round(p.stats.atk * sk.dmg * 0.28));
          const critBoost = sk.fx === 'crit' ? 1.28 : 1.0;
          deal3DDamage(p, e, p.stats.atk * sk.dmg * slotDmgMult * critBoost, isUlt ? 'ULTIMATE!' : (sk.fx ? sk.fx.toUpperCase() : null), true);
        }
      }
    } else if (act === 'transform' && p.meter >= 100 && !p.transformed) {
      p.transformed = true; p.tfTimer = p.stats.awakenDur || 11; p.meter = 100;
      p.aura.visible = true; p.invulnTimer = 30;
      SE.SFX.transform();
      SE.showBanner(`${p.char.tfName.toUpperCase()} — 3D FIELD AWAKENING!`, 56);
      spawn3DSlash(p.x, p.y, p.z, 0, 14, p.char.tfAccent, 32);
      spawn3DBurst(p.x, p.y + 1.5, p.z, p.char.tfAccent, 28);
      for (const e of alive) {
        if (Math.hypot(e.x - p.x, e.z - p.z) < 16) deal3DDamage(p, e, p.stats.atk * p.char.tfFieldDmg, 'FIELD SEVER!', true);
      }
    }
  }

  function apply3DStatDrop(p, d) {
    SE.SFX.heal();
    if (d.sd) {
      const sd = d.sd;
      state.survBuffs[sd.stat] = (state.survBuffs[sd.stat] || 0) + 1;
      if (sd.stat === 'atk') p.stats.atk = Math.round(p.stats.atk * (1 + sd.val));
      else if (sd.stat === 'def') { p.stats.def = Math.round(p.stats.def + Math.max(4, p.stats.def * sd.val)); p.stats.dr = p.stats.def / (p.stats.def + 120); p.shieldHp = Math.min(p.maxHp, p.shieldHp + Math.round(p.maxHp * 0.20)); }
      else if (sd.stat === 'spd') p.stats.spdMult = Math.min(2.2, p.stats.spdMult * (1 + sd.val));
      else if (sd.stat === 'crit') { p.stats.critChance = Math.min(0.95, p.stats.critChance + sd.val); p.stats.critMult += 0.15; }
      else if (sd.stat === 'hp') { const add = Math.round(p.maxHp * sd.val); p.maxHp += add; p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25)); }
      else if (sd.stat === 'skill') p.meter = Math.min(100, p.meter + 45);
      spawn3DFloatText(p.x, p.y + 3.4, p.z, `${sd.icon} ${sd.label}!`, sd.color, 18);
    } else if (d.kind === 'hp') {
      const h = Math.round(p.maxHp * 0.22);
      p.hp = Math.min(p.maxHp, p.hp + h);
      spawn3DFloatText(p.x, p.y + 3.4, p.z, `+${h} HP`, '#10b981', 17);
    } else {
      p.meter = Math.min(100, p.meter + 35);
      spawn3DFloatText(p.x, p.y + 3.4, p.z, '+35 FORM', '#c084fc', 17);
    }
    spawn3DBurst(p.x, p.y + 1.2, p.z, d.color, 10);
  }

  function step3D() {
    if (!state.active || state.paused || !state.player) return;
    tick++;
    const p = state.player;
    const bFx = state.mapObj?.fx || {};
    const grav = 0.024 * (bFx.gravityMult || 1.0);

    /* Timers */
    if (p.cds.s1 > 0) p.cds.s1--; if (p.cds.s2 > 0) p.cds.s2--; if (p.cds.s3 > 0) p.cds.s3--; if (p.cds.dash > 0) p.cds.dash--;
    if (p.atkTimer > 0) p.atkTimer--; if (p.parryTimer > 0) p.parryTimer--; if (p.dashTimer > 0) p.dashTimer--;
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - 2); if (p.invulnTimer > 0) p.invulnTimer--;
    if (p.rageTimer > 0) p.rageTimer--; if (p.lsBuffTimer > 0) p.lsBuffTimer--;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.03);

    if (p.transformed) {
      p.tfTimer -= 1 / 60;
      p.meter = Math.max(0, (p.tfTimer / (p.stats.awakenDur || 11)) * 100);
      if (p.tfTimer <= 0) { p.transformed = false; p.meter = 0; p.aura.visible = false; }
    } else {
      if (tick % 20 === 0) p.meter = Math.min(100, p.meter + 1.2 * (bFx.energyMult || 1));
      if (p.parryTimer <= 0) p.aura.visible = false;
    }

    /* Player Input Queue */
    while (p.inputQueue.length > 0) {
      perform3DAction(p, p.inputQueue.shift());
    }

    /* 3D Movement (Crisp Ground Acceleration & Instant Landing Stabilization — Zero Unstable Sliding!) */
    let ix = 0, iz = 0;
    if (SE.keys.KeyA || SE.keys.ArrowLeft) ix -= 1;
    if (SE.keys.KeyD || SE.keys.ArrowRight) ix += 1;
    if (SE.keys.KeyW || SE.keys.ArrowUp) iz -= 1;
    if (SE.keys.KeyS || SE.keys.ArrowDown) iz += 1;
    if (SE.joy.active) { ix += SE.joy.nx; iz += SE.joy.ny; }

    const mag = Math.hypot(ix, iz);
    const maxSpd = 0.28 * (p.stats.spdMult || 1.0) * (bFx.spdMult || 1.0) * (p.transformed ? 1.2 : 1.0);
    if (p.dashTimer <= 0 && p.stunTimer <= 0 && !p.dead) {
      if (mag > 0.15) {
        const nx = ix / Math.max(1, mag), nz = iz / Math.max(1, mag);
        const accel = p.grounded ? (state.mapObj.id === 'ice' ? 0.25 : 0.45) : 0.22;
        p.vx += (nx * maxSpd - p.vx) * accel;
        p.vz += (nz * maxSpd - p.vz) * accel;
        p.yaw = Math.atan2(nx, nz);
      } else {
        const fric = p.grounded ? (bFx.frictionMult || 0.44) : 0.92;
        p.vx *= fric; p.vz *= fric;
        if (Math.abs(p.vx) < 0.01) p.vx = 0;
        if (Math.abs(p.vz) < 0.01) p.vz = 0;
      }
    } else {
      p.vx *= 0.88; p.vz *= 0.88;
    }

    const wasG = p.grounded;
    p.x += p.vx; p.z += p.vz; p.y += p.vy;
    if (state.mode === '3D_DUEL') {
      const r = Math.hypot(p.x, p.z);
      if (r > 21) { p.x = (p.x / r) * 21; p.z = (p.z / r) * 21; }
    }
    if (p.y <= 0) {
      p.y = 0; p.vy = 0; p.grounded = true;
      if (!wasG) { p.vx *= 0.3; p.vz *= 0.3; }
    } else {
      p.grounded = false; p.vy -= grav;
    }

    /* Update Player 3D Mesh & Walk/Slash Animation */
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.y = p.yaw;
    const spd = Math.hypot(p.vx, p.vz);
    const swing = spd > 0.03 ? Math.sin(tick * 0.32) * 0.65 : 0;
    p.lLeg.rotation.x = swing; p.rLeg.rotation.x = -swing;
    p.cape.rotation.x = 0.22 + spd * 1.4 + Math.sin(tick * 0.15) * 0.08;
    p.armPivot.rotation.x = p.atkTimer > 0 ? -1.8 + (14 - p.atkTimer) * 0.22 : -swing * 0.4;
    if (p.aura.visible) p.aura.rotation.z += 0.08;
    sync3DSpriteBillboard(p, tick, spd);

    /* Distance Tracking & Biome Shifting in 3D Survival */
    if (state.mode === '3D_SURVIVAL') {
      const moved = Math.hypot(p.x - state.lastPx, p.z - state.lastPz);
      if (moved < 8) state.distTraveled += moved;
      state.lastPx = p.x; state.lastPz = p.z;
      groundMesh.position.set(p.x, 0, p.z);
      gridHelper.position.set(Math.floor(p.x / 5) * 5, 0.04, Math.floor(p.z / 5) * 5);

      if (state.distTraveled >= state.nextMapDist) {
        state.nextMapDist += 150;
        advance3DBiome();
      }
    }

    /* Biome Environmental Effects */
    state.biomeHazardTimer--;
    if (state.biomeHazardTimer <= 0) {
      state.biomeHazardTimer = 240;
      const aliveFoes = state.enemies.filter(e => !e.dead);
      const tgt = aliveFoes.length ? aliveFoes[Math.floor(Math.random() * aliveFoes.length)] : null;
      if (bFx.hazard === 'heaven_heal') {
        const h = Math.round(p.maxHp * 0.04); p.hp = Math.min(p.maxHp, p.hp + h); p.meter = Math.min(100, p.meter + 8);
        spawn3DFloatText(p.x, p.y + 3.2, p.z, `✨ GRACE +${h}`, '#fef08a', 15);
      } else if ((bFx.hazard === 'lava_geyser' || bFx.hazard === 'hell_pillar' || bFx.hazard === 'sky_lightning') && tgt) {
        deal3DDamage(p, tgt, p.stats.atk * 0.95, bFx.hazard === 'sky_lightning' ? '⚡ THUNDER!' : '🌋 ERUPTION!', true);
      } else if (bFx.hazard === 'frost_pulse' && tgt) {
        tgt.chillTimer = 150; spawn3DFloatText(tgt.x, tgt.y + 3.0, tgt.z, '❄ CHILLED!', '#7dd3fc', 14);
      } else if (bFx.hazard === 'tidal_wave' && aliveFoes.length) {
        aliveFoes.forEach(e => { const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1; e.vx += (dx / l) * 0.7; e.vz += (dz / l) * 0.7; });
        spawn3DFloatText(p.x, p.y + 3.2, p.z, '🌊 TIDAL SURGE!', '#7dd3fc', 15);
      }
    }

    /* Update Enemies (Zero Regeneration in Survival!) */
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.dead) {
        e.deadTimer++;
        e.mesh.position.y = Math.max(-1.2, e.mesh.position.y - 0.04);
        e.mesh.rotation.x = Math.min(Math.PI * 0.5, e.mesh.rotation.x + 0.08);
        if (e.deadTimer > 45) { scene.remove(e.mesh); state.enemies.splice(i, 1); }
        continue;
      }
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - 2);
      if (e.chillTimer > 0) e.chillTimer--;
      if (e.atkTimer > 0) e.atkTimer--;
      if (e.aiAttackCd > 0) e.aiAttackCd--;

      const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1;
      /* Reposition stragglers in 3D Survival */
      if (state.mode === '3D_SURVIVAL' && dist > 38) {
        e.x = p.x + Math.sin(p.yaw) * 14 + (Math.random() - 0.5) * 6;
        e.z = p.z + Math.cos(p.yaw) * 14 + (Math.random() - 0.5) * 6;
      }
      if (e.stunTimer <= 0) {
        e.yaw = Math.atan2(dx, dz);
        const eSpd = 0.13 * (e.stats.spdMult || 0.9) * (e.chillTimer > 0 ? 0.62 : 1.0);
        if (dist > 2.6) {
          e.vx += ((dx / dist) * eSpd - e.vx) * 0.25;
          e.vz += ((dz / dist) * eSpd - e.vz) * 0.25;
        } else {
          e.vx *= 0.5; e.vz *= 0.5;
          if (e.aiAttackCd <= 0) {
            e.aiAttackCd = e.role === 'boss' ? 46 : 64;
            e.atkTimer = 14;
            spawn3DSlash(e.x + (dx / dist) * 1.1, e.y, e.z + (dz / dist) * 1.1, e.yaw, 2.8, e.char.accent, 10);
            if (dist < 3.4) deal3DDamage(e, p, e.stats.atk * (e.role === 'boss' ? 1.15 : 0.85), null, false);
          }
        }
      } else {
        e.vx *= 0.78; e.vz *= 0.78;
      }
      e.x += e.vx; e.z += e.vz;
      e.mesh.position.set(e.x, e.y, e.z);
      e.mesh.rotation.y = e.yaw;
      const es = Math.hypot(e.vx, e.vz);
      const esw = es > 0.02 ? Math.sin(tick * 0.28 + i) * 0.55 : 0;
      e.lLeg.rotation.x = esw; e.rLeg.rotation.x = -esw;
      e.armPivot.rotation.x = e.atkTimer > 0 ? -1.6 : 0;
      sync3DSpriteBillboard(e, tick + i * 7, es);
      if (e.hpFill) e.hpFill.parent.children.forEach(c => { if (c === e.hpFill || c.position.y > 3.4) c.lookAt(camera.position); });
    }

    /* 3D Survival Wave Director */
    if (state.mode === '3D_SURVIVAL') {
      const alive = state.enemies.filter(e => !e.dead).length;
      if (state.waveState === 'ACTIVE') {
        if (state.waveSpawnTimer > 0) state.waveSpawnTimer--;
        if (state.waveQueue > 0 && alive < 5 && state.waveSpawnTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const eqLv = Math.min(80, Math.round(1 + (state.wave - 1) * 2.2));
          const roles = ['assassin', 'duelist', 'ranged', 'bruiser'];
          state.enemies.push(create3DEnemy(eqLv, roles[(state.wave + state.waveQueue) % roles.length], p.x + Math.cos(ang) * 15, p.z + Math.sin(ang) * 15, 0.27));
          state.waveQueue--; state.waveSpawnTimer = 50;
        }
        if (alive === 0 && state.waveQueue === 0) {
          const wGold = SE.coin(130 + state.wave * 80);
          const wOrbs = Math.round(6 + state.wave * 2);
          state.raidGold += wGold; state.raidOrbs += wOrbs; state.raidSp += 1;
          SE.save.gold += wGold; SE.save.orbs += wOrbs; SE.save.sp += 1;
          SE.save.bestWave3D = Math.max(SE.save.bestWave3D || 0, state.wave);
          SE.SaveManager.save(SE.save);
          p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.22));
          spawn3DStatDrop(p.x + Math.sin(p.yaw) * 3.5, p.z + Math.cos(p.yaw) * 3.5, true);
          state.waveState = 'INTERMISSION'; state.waveIntermission = 75;
          SE.SFX.heal(); SE.showBanner(`3D WAVE ${state.wave} CLEARED! +${wGold}G +1 SP`, 64);
        }
      } else {
        state.waveIntermission--;
        if (state.waveIntermission <= 0) begin3DWave(state.wave + 1);
      }
    }

    /* Spinning 3D Stat Drops Collection */
    for (let i = state.drops.length - 1; i >= 0; i--) {
      const d = state.drops[i];
      d.life--;
      d.mesh.rotation.y += 0.06;
      d.mesh.position.y = 1.1 + Math.sin(tick * 0.1 + i) * 0.25;
      if (Math.hypot(p.x - d.x, p.z - d.z) < 2.2) {
        apply3DStatDrop(p, d);
        dropGroup.remove(d.mesh); state.drops.splice(i, 1);
        continue;
      }
      if (d.life <= 0) { dropGroup.remove(d.mesh); state.drops.splice(i, 1); }
    }

    /* Update 3D Slashes & Particles */
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      const s = state.slashes[i]; s.life--;
      s.mesh.material.opacity = (s.life / s.maxLife) * 0.88;
      s.mesh.scale.setScalar(1 + (1 - s.life / s.maxLife) * 0.35);
      if (s.life <= 0) { fxGroup.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); state.slashes.splice(i, 1); }
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i]; pt.life--;
      pt.mesh.position.x += pt.vx; pt.mesh.position.y += pt.vy; pt.mesh.position.z += pt.vz;
      pt.vy -= 0.012;
      pt.mesh.material.opacity = pt.life / pt.maxLife;
      if (pt.life <= 0) { fxGroup.remove(pt.mesh); pt.mesh.geometry.dispose(); pt.mesh.material.dispose(); state.particles.splice(i, 1); }
    }

    /* Smooth Third-Person Chase Camera */
    const camDist = 13.5, camH = 8.2;
    const tx = p.x + Math.sin(state.camYaw) * camDist;
    const tz = p.z + Math.cos(state.camYaw) * camDist;
    const sx = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const sy = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    camera.position.x += (tx - camera.position.x) * 0.14 + sx;
    camera.position.y += (p.y + camH - camera.position.y) * 0.14 + sy;
    camera.position.z += (tz - camera.position.z) * 0.14;
    camera.lookAt(p.x, p.y + 1.8, p.z);
    dirLight.position.set(p.x + 18, 36, p.z + 20);
    dirLight.target.position.set(p.x, 0, p.z);

    /* Project Floating 3D Damage Numbers to Screen */
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i]; ft.life--; ft.y += 0.035;
      const vec = new THREE.Vector3(ft.x, ft.y, ft.z).project(camera);
      if (vec.z > 1 || ft.life <= 0) {
        ft.el.remove(); state.floatTexts.splice(i, 1);
      } else {
        ft.el.style.transform = `translate(-50%, -50%) translate(${(vec.x * 0.5 + 0.5) * w}px, ${(-vec.y * 0.5 + 0.5) * h}px)`;
        ft.el.style.opacity = Math.min(1, ft.life / 14).toFixed(2);
      }
    }

    if (tick % 3 === 0 && SE.UI && SE.UI.update3DHUD) SE.UI.update3DHUD();
  }

  function loop3D(ts) {
    if (!state.active) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    step3D();
    if (renderer && scene && camera) renderer.render(scene, camera);
    rafId = requestAnimationFrame(loop3D);
  }

  function finish3DMatch(won) {
    state.paused = true;
    const isSurv = state.mode === '3D_SURVIVAL';
    let gold = state.raidGold, orbs = state.raidOrbs, sp = state.raidSp;
    if (!isSurv && won) {
      const cfg = SE.getLevelConfig((state.duelActIdx + 1) * 10);
      gold = Math.round(cfg.gold * 1.6); orbs = Math.round(cfg.orbs * 1.5); sp = 2;
      SE.save.gold += gold; SE.save.orbs += orbs; SE.save.sp += sp;
      SE.SaveManager.save(SE.save);
    }
    document.getElementById('resTitle').textContent = isSurv ? `3D Survival Ended — Wave ${state.wave}` : (won ? '3D Arena Victory!' : '3D Arena Defeat');
    document.getElementById('resBody').innerHTML = `
      <div><b>Mode:</b> ${isSurv ? '3D Endless Survival' : '3D Arena Duel'}</div>
      <div><b>KOs:</b> ${state.kills} ${isSurv ? `• <b>Distance:</b> ${Math.round(state.distTraveled)}m` : ''}</div>
      <div><b>Rewards:</b> <span style="color:#fcd34d">+${gold.toLocaleString()} G</span> • <span style="color:#e879f9">+${orbs} Orbs</span> • <span style="color:#86efac">+${sp} SP</span></div>
    `;
    document.getElementById('resUnlock').style.display = 'none';
    document.getElementById('resNext').style.display = 'none';
    document.getElementById('modalResult').classList.add('open');
  }

  function startSession(mode, mapIdx, duelActIdx = 0) {
    if (!ensureThree()) return;
    stop();
    SE.Game.is3D = true;
    SE.Game.mode = mode;
    SE.Game.paused = false;

    state.active = true; state.mode = mode; state.paused = false;
    state.mapIdx = (mapIdx || 0) % SE.MAPS.length;
    state.duelActIdx = duelActIdx;
    state.kills = 0; state.wave = 1; state.distTraveled = 0; state.nextMapDist = 150;
    state.lastPx = 0; state.lastPz = 0;
    state.raidGold = 0; state.raidOrbs = 0; state.raidSp = 0;
    state.survBuffs = { atk: 0, def: 0, spd: 0, crit: 0, hp: 0, skill: 0 };
    state.biomeHazardTimer = 180;

    /* Clear previous entities */
    if (state.player) { scene.remove(state.player.mesh); state.player = null; }
    state.enemies.forEach(e => scene.remove(e.mesh)); state.enemies.length = 0;
    clearGroup(dropGroup); state.drops.length = 0;
    clearGroup(fxGroup); state.slashes.length = 0; state.particles.length = 0;
    state.floatTexts.forEach(ft => ft.el.remove()); state.floatTexts.length = 0;

    build3DBiome(SE.MAPS[state.mapIdx], 0, 0);
    if (window.AudioEngine) window.AudioEngine.startBGM(mode === '3D_DUEL' ? 'boss' : 'battle', SE.MAPS[state.mapIdx].id);

    const ch = SE.ROSTER.find(c => c.id === SE.save.selectedId) || SE.ROSTER[0];
    const pStats = SE.computePlayerStats(ch, SE.save);
    state.player = create3DFighter(ch, pStats, true, ch.name, 'hero', 1.0);
    state.player.x = 0; state.player.z = 4;

    if (mode === '3D_DUEL') {
      const act = SE.ACTS[duelActIdx] || SE.ACTS[0];
      const bossLv = (duelActIdx + 1) * 10;
      const boss = create3DEnemy(bossLv, 'boss', 0, -8, 0.95, act.boss);
      state.enemies.push(boss);
      SE.showBanner(`3D ARENA: ${act.boss.toUpperCase()}`, 62);
      SE.SFX.gong();
    } else {
      begin3DWave(1);
    }

    document.getElementById('lobbyLayer').classList.add('hidden');
    SE.UI.closeDrawers();
    document.getElementById('modalResult').classList.remove('open');
    document.getElementById('modalPause').classList.remove('open');
    containerEl.classList.add('active');
    dmgLayerEl.classList.add('active');
    document.getElementById('fightHud').classList.add('active');
    document.getElementById('controlsOverlay').classList.toggle('active', SE.save.settings.showControls);
    SE.UI.syncHeroSkillButtons3D();
    SE.UI.update3DHUD(true);

    lastTs = performance.now();
    rafId = requestAnimationFrame(loop3D);
  }

  function stop() {
    state.active = false;
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    if (containerEl) containerEl.classList.remove('active');
    if (dmgLayerEl) { dmgLayerEl.classList.remove('active'); dmgLayerEl.innerHTML = ''; }
    state.floatTexts.length = 0;
  }

  function pushInput(act) {
    if (state.active && !state.paused && state.player) state.player.inputQueue.push(act);
  }

  function usePotion3D(kind) {
    const p = state.player;
    if (!p || p.dead || SE.save.potions[kind] <= 0) return;
    SE.save.potions[kind]--; SE.SaveManager.save(SE.save);
    if (kind === 'blood') {
      const h = Math.round(p.maxHp * 0.35); p.hp = Math.min(p.maxHp, p.hp + h); p.lsBuffTimer = 480;
      SE.SFX.heal(); spawn3DFloatText(p.x, p.y + 3.4, p.z, `+${h} HP & LS!`, '#fb7185', 17);
    } else if (kind === 'shadow') {
      p.meter = Math.min(100, p.meter + 60); SE.SFX.heal(); spawn3DFloatText(p.x, p.y + 3.4, p.z, '+60 FORM!', '#e879f9', 17);
    } else if (kind === 'rage') {
      p.rageTimer = 480; SE.SFX.transform(); spawn3DFloatText(p.x, p.y + 3.4, p.z, 'RAGE +30% ATK!', '#fde047', 17);
    } else if (kind === 'chrono') {
      p.cds.s1 = 0; p.cds.s2 = 0; p.cds.s3 = 0; p.cds.dash = 0; SE.SFX.parry(); spawn3DFloatText(p.x, p.y + 3.4, p.z, 'ALL CDs RESET!', '#67e8f9', 17);
    }
    if (SE.UI && SE.UI.update3DHUD) SE.UI.update3DHUD(true);
  }

  SE.start3DSurvival = mapIdx => startSession('3D_SURVIVAL', mapIdx ?? SE.save.map3dIdx ?? 0);
  SE.start3DBattle = (actIdx, mapIdx) => startSession('3D_DUEL', mapIdx ?? SE.save.map3dIdx ?? 0, actIdx || 0);

  return { state, get active() { return state.active; }, stop, pushInput, usePotion3D };
})();
