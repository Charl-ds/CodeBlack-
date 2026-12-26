/* maps2d.js — Distinct 2D perspectives, obstacles & biome effects for Shadow Eclipse */
window.Maps2D = {
  _skyCacheKey: '',
  _skyGrad: null,

  drawBackdrop(ctx, vw, vh, map, worldScale, floorScreenY, Camera, Game, ENV_PARTICLES, FLOOR_Y) {
    const key = `${map.id}_${Math.round(floorScreenY)}`;
    if (this._skyCacheKey !== key) {
      this._skyCacheKey = key;
      const g = ctx.createLinearGradient(0, 0, 0, Math.max(120, floorScreenY));
      g.addColorStop(0, map.sky[0]);
      g.addColorStop(0.56, map.sky[1]);
      g.addColorStop(1, map.sky[2]);
      this._skyGrad = g;
    }
    ctx.fillStyle = this._skyGrad;
    ctx.fillRect(0, 0, vw, vh);

    if (Game.p1?.transformed && Game.mode !== 'LOBBY') {
      ctx.fillStyle = Game.p1.char.tfAccent;
      ctx.globalAlpha = 0.08 + Math.sin(Game.tick * 0.08) * 0.03;
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 1;
    }
    if (Game.stasisTimer > 0) {
      ctx.fillStyle = 'rgba(88,28,135,0.24)';
      ctx.fillRect(0, 0, vw, vh);
    }

    const t = Game.tick * 0.03;
    const realFloorY = floorScreenY - Camera.y * worldScale;
    const orbX = vw * 0.5 - ((Camera.x - Game.stageW * 0.5) * 0.008) % (vw * 0.4);
    const orbR = Math.min(vw, vh) * 0.12;
    const orbY = Math.max(orbR + 22, floorScreenY * 0.33 - Camera.y * 0.12);

    // Distinct sky centerpiece per biome
    ctx.save();
    if (map.arch === 'hell') {
      // Blood eclipse rift
      ctx.fillStyle = '#090002';
      ctx.beginPath(); ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff2a48';
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.72 + Math.sin(t * 2) * 0.2;
      ctx.beginPath(); ctx.arc(orbX, orbY, orbR + 4, 0, Math.PI * 2); ctx.stroke();
    } else if (map.arch === 'lava') {
      // Volcanic haze sun
      const rg = ctx.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, orbR * 1.8);
      rg.addColorStop(0, 'rgba(255,200,110,0.85)');
      rg.addColorStop(0.5, 'rgba(249,115,22,0.35)');
      rg.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(orbX, orbY, orbR * 1.8, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = map.orb;
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2); ctx.fill();
      if (map.arch === 'void' || map.arch === 'crypt') {
        ctx.fillStyle = map.sky[0];
        ctx.beginPath(); ctx.arc(orbX, orbY, orbR * 0.82, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // Soft sky clouds
    ctx.save();
    ctx.fillStyle = map.orb;
    for (let i = 0; i < Game.clouds.length; i++) {
      const cl = Game.clouds[i];
      const cx = cl.x - ((Camera.x * 0.08) % vw);
      const cy = floorScreenY - 260 + cl.y * 0.45 - Camera.y * 0.32;
      ctx.globalAlpha = map.arch === 'clouds' ? Math.min(0.65, cl.alpha * 1.8) : cl.alpha;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cl.w * 0.5, cl.h * 0.45, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cl.w * 0.28, cy + 5, cl.w * 0.34, cl.h * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cl.w * 0.28, cy + 6, cl.w * 0.36, cl.h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Parallax midground horizon silhouettes
    if (window.SE && SE.ExtraMaps2D && SE.ExtraMaps2D.drawMidground(ctx, vw, vh, map, realFloorY, Camera, Game)) {
      /* handled by ExtraMaps2D */
    }
    const mOff = -((Camera.x * 0.18) % vw);
    ctx.fillStyle = map.fg;
    ctx.globalAlpha = 0.48;
    for (let rep = -1; rep <= 1; rep++) {
      const bx = mOff + rep * vw;
      if (map.arch === 'ice') {
        // Jagged glacier spires
        ctx.beginPath(); ctx.moveTo(bx, realFloorY);
        ctx.lineTo(bx + vw * 0.12, realFloorY - 230);
        ctx.lineTo(bx + vw * 0.26, realFloorY - 125);
        ctx.lineTo(bx + vw * 0.44, realFloorY - 275);
        ctx.lineTo(bx + vw * 0.62, realFloorY - 140);
        ctx.lineTo(bx + vw * 0.80, realFloorY - 245);
        ctx.lineTo(bx + vw, realFloorY); ctx.closePath(); ctx.fill();
      } else if (map.arch === 'lava' || map.arch === 'hell') {
        // Steep volcanic calderas
        ctx.beginPath(); ctx.moveTo(bx, realFloorY);
        ctx.lineTo(bx + vw * 0.2, realFloorY - 180);
        ctx.lineTo(bx + vw * 0.34, realFloorY - 165);
        ctx.lineTo(bx + vw * 0.52, realFloorY - 255);
        ctx.lineTo(bx + vw * 0.68, realFloorY - 240);
        ctx.lineTo(bx + vw * 0.86, realFloorY - 150);
        ctx.lineTo(bx + vw, realFloorY); ctx.closePath(); ctx.fill();
      } else if (map.arch === 'seasand') {
        // Distant islands + ocean horizon
        ctx.fillStyle = 'rgba(14,116,144,0.42)';
        ctx.fillRect(bx, realFloorY - 58, vw, 58);
        ctx.fillStyle = map.fg;
        ctx.beginPath(); ctx.moveTo(bx, realFloorY - 58);
        ctx.quadraticCurveTo(bx + vw * 0.22, realFloorY - 135, bx + vw * 0.46, realFloorY - 58);
        ctx.quadraticCurveTo(bx + vw * 0.72, realFloorY - 120, bx + vw, realFloorY - 58);
        ctx.closePath(); ctx.fill();
      } else if (map.arch === 'clouds') {
        for (let c = 0; c < 6; c++) {
          const cx = bx + c * (vw / 6) + 60;
          const cy = realFloorY - 45 - (c % 3) * 55;
          ctx.beginPath(); ctx.ellipse(cx, cy, 105, 36, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else if (map.arch === 'buildings') {
        for (let b = 0; b < 9; b++) {
          const bw = vw / 9, bh = 115 + ((b * 73) % 195);
          ctx.fillRect(bx + b * bw + 4, realFloorY - bh, bw - 8, bh);
        }
      } else if (map.arch === 'jungle') {
        for (let j = 0; j < 7; j++) {
          const tx = bx + j * (vw / 7) + 40, th = 140 + ((j * 53) % 110);
          ctx.fillRect(tx - 10, realFloorY - th, 20, th);
          ctx.beginPath(); ctx.arc(tx, realFloorY - th, 55 + (j % 3) * 16, 0, Math.PI * 2); ctx.fill();
        }
      } else if (map.arch === 'desert') {
        for (let p = 0; p < 3; p++) {
          const px = bx + p * (vw / 3) + 40;
          ctx.beginPath(); ctx.moveTo(px, realFloorY); ctx.lineTo(px + 115, realFloorY - 190 - (p % 2) * 45); ctx.lineTo(px + 230, realFloorY); ctx.closePath(); ctx.fill();
        }
      } else if (map.arch === 'heaven') {
        for (let p = 0; p < 6; p++) {
          const px = bx + p * (vw / 6) + 30;
          ctx.fillRect(px, realFloorY - 220, 26, 220);
          ctx.fillRect(px - 10, realFloorY - 230, 46, 12);
        }
      } else {
        // Mountains / general steep ridges
        ctx.beginPath(); ctx.moveTo(bx, realFloorY);
        ctx.lineTo(bx + vw * 0.18, realFloorY - 225);
        ctx.lineTo(bx + vw * 0.38, realFloorY - 120);
        ctx.lineTo(bx + vw * 0.58, realFloorY - 268);
        ctx.lineTo(bx + vw * 0.80, realFloorY - 145);
        ctx.lineTo(bx + vw, realFloorY); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // World-space architectural landmarks
    ctx.save();
    ctx.translate(vw * 0.5, floorScreenY);
    ctx.scale(worldScale, worldScale);
    ctx.translate(-Camera.x, -FLOOR_Y - Camera.y);
    const startA = Math.max(0, Math.floor((Camera.x - 1200) / 480) * 480);
    const endA = Math.min(Game.stageW, Camera.x + 1200);
    for (let x = startA; x <= endA; x += 480) {
      ctx.fillStyle = map.fg;
      ctx.globalAlpha = 0.65;
      if (map.arch === 'buildings') {
        ctx.fillRect(x, 120, 108, 336);
        ctx.fillStyle = map.particle; ctx.globalAlpha = 0.6;
        ctx.fillRect(x + 14, 148, 80, 6); ctx.fillRect(x + 14, 178, 56, 6); ctx.fillRect(x + 14, 208, 72, 6);
      } else if (map.arch === 'ice' || map.arch === 'crystal') {
        ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x + 32, 165); ctx.lineTo(x + 72, 235); ctx.lineTo(x + 96, 180); ctx.lineTo(x + 128, FLOOR_Y); ctx.fill();
      } else if (map.arch === 'lava' || map.arch === 'hell') {
        ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x + 18, 190); ctx.lineTo(x + 54, 258); ctx.lineTo(x + 92, 156); ctx.lineTo(x + 124, FLOOR_Y); ctx.fill();
      } else if (map.arch === 'jungle') {
        ctx.fillRect(x + 44, 180, 22, 276);
        ctx.beginPath(); ctx.arc(x + 55, 180, 68, 0, Math.PI * 2); ctx.fill();
      } else if (map.arch === 'seasand') {
        ctx.fillRect(x + 48, 210, 14, 246);
        ctx.beginPath(); ctx.ellipse(x + 55, 206, 62, 16, -0.25, 0, Math.PI * 2); ctx.fill();
      } else if (map.arch === 'heaven') {
        ctx.fillRect(x + 20, 160, 20, 296); ctx.fillRect(x + 86, 160, 20, 296);
        ctx.beginPath(); ctx.arc(x + 63, 165, 44, Math.PI, 0); ctx.lineWidth = 14; ctx.strokeStyle = map.fg; ctx.stroke();
      } else if (map.arch === 'crypt') {
        ctx.beginPath(); ctx.moveTo(x + 20, FLOOR_Y); ctx.lineTo(x + 20, 280); ctx.arc(x + 56, 280, 36, Math.PI, 0); ctx.lineTo(x + 92, FLOOR_Y); ctx.fill();
      } else {
        ctx.fillRect(x, 215, 14, 241); ctx.fillRect(x + 104, 215, 14, 241);
        ctx.fillRect(x - 22, 212, 162, 14); ctx.fillRect(x - 8, 240, 134, 9);
      }
    }
    ctx.restore();

    // Ambient weather particles
    ctx.fillStyle = map.particle;
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < ENV_PARTICLES.length; i++) {
      const ep = ENV_PARTICLES[i];
      ctx.fillRect(ep.nx * vw, ep.ny * vh, ep.s, ep.s);
    }
    ctx.globalAlpha = 1;

    // Sky Clouds has NO solid floor — open sky drop back down to the surface biome!
    if (map.id === 'clouds') {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 230 + (Camera.x * 0.15)) % (vw + 260)) - 130;
        const cy = realFloorY + 26 + (i % 3) * 28;
        ctx.beginPath(); ctx.ellipse(cx, cy, 95, 22, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      return;
    }
    // Distinct Ground Plane with vanishing-point perspective lines
    const floorH = Math.max(0, vh - realFloorY + 60);
    if (map.arch === 'ice') ctx.fillStyle = '#0c273d';
    else if (map.arch === 'lava') ctx.fillStyle = '#240b06';
    else if (map.arch === 'hell') ctx.fillStyle = '#1d0407';
    else if (map.arch === 'seasand') ctx.fillStyle = '#6b4f2d';
    else if (map.arch === 'clouds') ctx.fillStyle = '#2c4d75';
    else ctx.fillStyle = '#090c14';
    ctx.fillRect(0, realFloorY, vw, floorH);

    // Vanishing-point perspective rays for depth
    if (['ice', 'lava', 'hell', 'mountains', 'buildings', 'heaven', 'void', 'seasand', 'clouds'].includes(map.arch)) {
      ctx.save();
      ctx.strokeStyle = map.arch === 'lava' ? 'rgba(255,110,30,0.34)'
        : map.arch === 'hell' ? 'rgba(255,40,70,0.30)'
        : map.arch === 'ice' ? 'rgba(180,235,255,0.28)'
        : map.arch === 'seasand' ? 'rgba(253,230,138,0.24)'
        : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      for (let i = -5; i <= 5; i++) {
        const shift = ((Camera.x * 0.25) % 80) * (i === 0 ? 0 : 0.4);
        ctx.beginPath();
        ctx.moveTo(vw * 0.5 + i * 52 - shift * 0.2, realFloorY);
        ctx.lineTo(vw * 0.5 + i * 235 - shift, realFloorY + floorH);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Animated shoreline shimmer for Sea & Sand / glowing lava rim
    if (map.arch === 'seasand') {
      const waveX = Math.sin(t * 2.2) * 18;
      ctx.fillStyle = 'rgba(125,211,252,0.45)';
      ctx.fillRect(0, realFloorY + 2, vw, 6 + Math.sin(t * 3) * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(waveX, realFloorY, vw, 3);
    } else if (map.arch === 'lava' || map.arch === 'hell') {
      ctx.fillStyle = map.arch === 'lava' ? '#f97316' : '#ef4444';
      ctx.globalAlpha = 0.5 + Math.sin(t * 4) * 0.2;
      ctx.fillRect(0, realFloorY, vw, 4);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = map.sky[2];
      ctx.globalAlpha = 0.52;
      ctx.fillRect(0, realFloorY, vw, 3);
      ctx.globalAlpha = 1;
    }
  }
};
