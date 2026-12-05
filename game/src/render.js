// Starward Drift — all canvas drawing: the system view (star, planets,
// belt, station, ship) and the sector map. HUD text lives in the page DOM;
// this file only paints the world.

import { PLANET_TYPES, systemDistance } from './world.js';

function makeField(seed, count, spread) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({ x: rnd() * spread, y: rnd() * spread, r: 0.6 + rnd() * 1.6, tw: rnd() * Math.PI * 2 });
  }
  return stars;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.fields = [makeField(1234, 130, 2200), makeField(987, 90, 2200), makeField(555, 55, 2200)];
    this.nebula = null;
    this.nebulaKey = '';
  }

  buildNebula(system) {
    const key = system.name;
    if (this.nebulaKey === key) return;
    this.nebulaKey = key;
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 900;
    const g = c.getContext('2d');
    let a = 77;
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const hues = [[64, 42, 120], [18, 70, 96], [96, 40, 84], [20, 52, 110]];
    for (let i = 0; i < 7; i++) {
      const [r, gg, b] = hues[Math.floor(rnd() * hues.length)];
      const x = rnd() * 900;
      const y = rnd() * 900;
      const rad = 190 + rnd() * 300;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(${r},${gg},${b},0.20)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 900, 900);
    }
    this.nebula = c;
  }

  drawSpace(state, t) {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    const cam = state.camera;
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, W, H);

    this.buildNebula(state.system);
    // Nebula drifts at a third of camera speed for depth.
    const nx = -((cam.x * 0.3) % 900);
    const ny = -((cam.y * 0.3) % 900);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        ctx.drawImage(this.nebula, nx + i * 900, ny + j * 900);
      }
    }
    // Starfields at three parallax depths.
    const depths = [0.2, 0.45, 0.75];
    for (let layer = 0; layer < 3; layer++) {
      const f = this.fields[layer];
      const d = depths[layer];
      ctx.fillStyle = layer === 2 ? '#dfe9ff' : '#8fa5cc';
      for (const s of f) {
        const sx = ((s.x - cam.x * d) % 2200 + 2200) % 2200 - 100;
        const sy = ((s.y - cam.y * d) % 2200 + 2200) % 2200 - 100;
        if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10) continue;
        const tw = 0.65 + 0.35 * Math.sin(t * 0.0016 + s.tw);
        ctx.globalAlpha = tw * (0.35 + layer * 0.3);
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    const toScreen = (x, y) => [x - cam.x + W / 2, y - cam.y + H / 2];
    const sys = state.system;

    // Orbit rings.
    ctx.strokeStyle = 'rgba(130,160,220,0.13)';
    ctx.lineWidth = 1;
    for (const p of sys.planets) {
      const [cx, cy] = toScreen(0, 0);
      ctx.beginPath();
      ctx.arc(cx, cy, p.orbit, 0, Math.PI * 2);
      ctx.stroke();
    }

    // The star.
    {
      const [sx, sy] = toScreen(0, 0);
      const R = sys.starRadius;
      const glow = ctx.createRadialGradient(sx, sy, R * 0.4, sx, sy, R * 3.4);
      glow.addColorStop(0, 'rgba(255,220,150,0.5)');
      glow.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - R * 3.4, sy - R * 3.4, R * 6.8, R * 6.8);
      const body = ctx.createRadialGradient(sx - R * 0.3, sy - R * 0.3, R * 0.2, sx, sy, R);
      body.addColorStop(0, '#fff7dd');
      body.addColorStop(0.7, sys.starColor);
      body.addColorStop(1, '#e08b3a');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(sx, sy, R, 0, Math.PI * 2);
      ctx.fill();
    }

    // Home station.
    if (sys.isHome) {
      const [sx, sy] = toScreen(state.station.x, state.station.y);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.0004);
      ctx.strokeStyle = '#9fd8e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.strokeRect(12, -3, 14, 6);
      }
      ctx.restore();
      ctx.fillStyle = '#bfe9f5';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HEARTH STATION', sx, sy + 36);
    }

    for (const p of sys.planets) this.drawPlanet(state, p, t, toScreen);
    for (const a of sys.asteroids) {
      const [ax, ay] = toScreen(a.x, a.y);
      if (ax < -40 || ay < -40 || ax > W + 40 || ay > H + 40) continue;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(a.spin + t * 0.0002);
      ctx.fillStyle = '#6d6a63';
      ctx.strokeStyle = '#8d897e';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const rr = a.radius * (0.75 + ((i * 37) % 10) / 28);
        const px = Math.cos(ang) * rr;
        const py = Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particles under the ship.
    for (const pt of state.particles) {
      const [px, py] = toScreen(pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(px, py, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.drawShip(state, toScreen, t);
  }

  drawPlanet(state, p, t, toScreen) {
    const { ctx } = this;
    const [x, y] = toScreen(p.x, p.y);
    if (x < -80 || y < -80 || x > this.canvas.width + 80 || y > this.canvas.height + 80) return;
    const info = PLANET_TYPES[p.type];
    const R = p.radius;
    const glow = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.1);
    glow.addColorStop(0, info.glow + '55');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - R * 2.1, y - R * 2.1, R * 4.2, R * 4.2);

    const body = ctx.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.15, x, y, R);
    body.addColorStop(0, info.glow);
    body.addColorStop(0.45, info.base);
    body.addColorStop(1, info.shade);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = info.shade;
    const off = Math.sin(p.seedSpin) * R * 0.5;
    if (p.type === 'gas' || p.type === 'desert') {
      for (let i = -2; i < 3; i++) ctx.fillRect(x - R, y + i * R * 0.36 + off * 0.2, R * 2, R * 0.15);
    } else if (p.type === 'volcanic') {
      ctx.strokeStyle = '#ffb347';
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const lx = x + Math.sin(p.seedSpin + i * 1.7) * R * 0.6;
        ctx.moveTo(lx, y - R * 0.7 + i * 4);
        ctx.lineTo(lx + 6, y);
        ctx.lineTo(lx - 3, y + R * 0.7);
        ctx.stroke();
      }
    } else if (p.type === 'frozen') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - R * 0.7 + i * 5, y + Math.cos(p.seedSpin + i) * R * 0.5);
        ctx.lineTo(x + R * 0.4, y + Math.sin(p.seedSpin + i * 2) * R * 0.6);
        ctx.stroke();
      }
    } else if (p.type === 'ruined') {
      ctx.fillStyle = '#2c2145';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.sin(p.seedSpin + i * 2.4) * R * 0.55, y + Math.cos(p.seedSpin + i * 1.9) * R * 0.55, R * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.sin(p.seedSpin + i * 2.1) * R * 0.55, y + Math.cos(p.seedSpin + i * 1.6) * R * 0.5, R * (0.14 + (i % 3) * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    if (p.type === 'ruined') {
      ctx.strokeStyle = 'rgba(185,165,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, R * 1.5, R * 0.45, -0.5, 0.3, Math.PI * 1.5);
      ctx.stroke();
    }

    if (p.scanned) {
      ctx.strokeStyle = state.nearPlanet === p ? '#ffe9a3' : 'rgba(160,220,255,0.55)';
      ctx.lineWidth = state.nearPlanet === p ? 2 : 1;
      ctx.beginPath();
      ctx.arc(x, y, R + 7 + Math.sin(t * 0.004) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#dceeff';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.name, x, y - R - 14);
      ctx.fillStyle = 'rgba(190,215,245,0.8)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(info.label, x, y + R + 18);
      if (p.relic && !p.relicTaken) {
        ctx.fillStyle = '#ffd94d';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText('◆ RELIC SIGNATURE', x, y + R + 33);
      }
    }
  }

  drawShip(state, toScreen, t) {
    const { ctx } = this;
    const s = state.ship;
    const [x, y] = toScreen(s.x, s.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    if (state.thrusting) {
      const flick = 10 + Math.sin(t * 0.05) * 4 + Math.random() * 3;
      const flame = ctx.createLinearGradient(-8, 0, -8 - flick, 0);
      flame.addColorStop(0, 'rgba(255,200,90,0.95)');
      flame.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-8 - flick, 0);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e8eef7';
    ctx.strokeStyle = '#7f95b5';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#57c8ff';
    ctx.beginPath();
    ctx.arc(4, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawMap(state, t) {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, W, H);
    const f = this.fields[0];
    ctx.fillStyle = '#8fa5cc';
    for (const s of f) {
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc((s.x / 2200) * W, (s.y / 2200) * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const px = (sys) => [W / 2 + sys.sx * 62, H / 2 + sys.sy * 62];
    const current = state.system;
    // Routes from the current system.
    for (const sys of state.sector.systems) {
      if (sys === current) continue;
      const [x1, y1] = px(current);
      const [x2, y2] = px(sys);
      const cost = Math.ceil(systemDistance(current, sys) * 6);
      const afford = state.fuel >= cost;
      ctx.strokeStyle = afford ? 'rgba(120,190,255,0.35)' : 'rgba(255,110,110,0.25)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = afford ? 'rgba(170,215,255,0.85)' : 'rgba(255,150,150,0.8)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${cost} fuel`, (x1 + x2) / 2, (y1 + y2) / 2 - 4);
    }
    state.mapNodes = [];
    for (const sys of state.sector.systems) {
      const [x, y] = px(sys);
      state.mapNodes.push({ sys, x, y });
      const isCurrent = sys === current;
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
      glow.addColorStop(0, sys.starColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = sys.visited ? 0.85 : 0.45;
      ctx.fillStyle = glow;
      ctx.fillRect(x - 26, y - 26, 52, 52);
      ctx.globalAlpha = 1;
      ctx.fillStyle = sys.starColor;
      ctx.beginPath();
      ctx.arc(x, y, isCurrent ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      if (isCurrent) {
        ctx.strokeStyle = '#ffe9a3';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 13 + Math.sin(t * 0.005) * 1.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = sys.visited ? '#e6efff' : 'rgba(200,215,240,0.6)';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sys.name + (sys.isHome ? ' ⌂' : ''), x, y + 26);
    }
  }
}
