// Starward Drift — the game itself: state, flight, scanning, surveying,
// docking, warping, and the win/lose arc. Rendering lives in render.js,
// world generation in world.js; this file is the rules and the loop.

import { buildSector, PLANET_TYPES, systemDistance } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const input = new Input(canvas);
const renderer = new Renderer(canvas);
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const seedText = params.get('seed') || 'drift-7';

const SITE_LORE = {
  ruins: ['Fallen arches and a plaza open to the sky. Whoever built this left in a hurry.', 'Statues face the horizon, worn smooth. A plaque reads only: WE LISTENED.'],
  crash: ['A probe older than the station itself, its memory core still warm.', 'The beacon died a century ago. The data core did not.'],
  crystals: ['The crystals hum when the ship passes overhead. Samples sing in the hold.', 'A field of tuning forks the size of houses, all ringing one low note.'],
  wreck: ['A freighter split clean in two, cargo long gone, log half intact.', 'Someone parked this wreck very carefully, a long time ago, and never came back.'],
  grove: ['Trees of copper wire, grown toward a signal that stopped years ago.', 'Every branch points at the same empty patch of sky.'],
  vent: ['Steam, sulphur, and rich ore in the runoff channels.', 'The vent breathes on a nine-minute cycle. The crew learns to time it.'],
  monolith: ['A black slab, warm to the touch, with no seams at all.', 'It casts two shadows. Nobody mentions the second one.'],
  nest: ['Something burrowed here and lined the tunnels with polished stone.', 'Eggshells, all hatched, all huge. The log entry ends there.'],
  relic: ['Under the vault door: a star-shaped mechanism, still turning, still patient.', 'The Astra Relic lifts itself into the light and waits to be carried home.'],
};

export class Game {
  constructor() {
    this.reset(seedText);
  }

  reset(seed) {
    this.sector = buildSector(seed);
    this.systemIndex = 0;
    this.mode = 'title';
    this.ship = { x: 340, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2 };
    this.camera = { x: 340, y: 0 };
    this.fuel = 100;
    this.fuelMax = 100;
    this.hull = 100;
    this.minerals = 6;
    this.data = 0;
    this.relics = 0;
    this.day = 1;
    this.dayClock = 0;
    this.scans = 0;
    this.sitesDone = 0;
    this.particles = [];
    this.nearPlanet = null;
    this.nearStation = false;
    this.thrusting = false;
    this.hurtCooldown = 0;
    this.skimClock = 0;
    this.log = [];
    this.surveyPlanet = null;
    this.over = false;
    this.updateStation();
    this.renderLog();
    this.syncHud();
  }

  get system() {
    return this.sector.systems[this.systemIndex];
  }

  get score() {
    return this.scans * 50 + this.sitesDone * 30 + this.data * 15 + this.relics * 400;
  }

  updateStation() {
    const a = 2.1;
    this.station = { x: Math.cos(a) * 175, y: Math.sin(a) * 175 };
  }

  addLog(text) {
    this.log.unshift({ day: Math.floor(this.day), text });
    if (this.log.length > 42) this.log.pop();
    this.renderLog();
  }

  renderLog() {
    $('log').innerHTML = this.log.map((e) => `<li><span class="day">D${e.day}</span> ${e.text}</li>`).join('');
  }

  syncHud() {
    $('hud-fuel').textContent = `${Math.floor(this.fuel)} / ${this.fuelMax}`;
    $('hud-fuel').parentElement.classList.toggle('low', this.fuel < 25);
    $('hud-hull').textContent = `${Math.max(0, Math.ceil(this.hull))}%`;
    $('hud-hull').parentElement.classList.toggle('low', this.hull < 35);
    $('hud-min').textContent = `${this.minerals}`;
    $('hud-data').textContent = `${this.data}`;
    $('hud-relic').textContent = `${this.relics} / ${this.sector.relicTotal}`;
    $('hud-day').textContent = `${Math.floor(this.day)}`;
    $('hud-score').textContent = `${this.score}`;
    $('hud-system').textContent = this.system.name;
  }

  start() {
    this.mode = 'space';
    $('title-screen').classList.add('hidden');
    this.addLog('Departed Hearth Station aboard the Kestrel-9. Find the three Astra Relics and bring them home.');
    sound.dock();
  }

  toggleMap(open) {
    this.mode = open ? 'map' : 'space';
    $('prompt').textContent = open ? 'Click a system to warp — or press M to stay. Warps burn fuel.' : '';
  }

  warpTo(sys) {
    const cost = Math.ceil(systemDistance(this.system, sys) * 6);
    if (sys === this.system) { this.toggleMap(false); return; }
    if (this.fuel < cost) { sound.deny(); this.toast(`Not enough fuel — the jump to ${sys.name} needs ${cost}.`); return; }
    this.fuel -= cost;
    this.day += 1;
    this.systemIndex = this.sector.systems.indexOf(sys);
    sys.visited = true;
    this.ship.x = 420;
    this.ship.y = 0;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.camera.x = this.ship.x;
    this.camera.y = this.ship.y;
    this.updateStation();
    this.mode = 'space';
    $('prompt').textContent = '';
    this.addLog(`Warped to ${sys.name} (−${cost} fuel).`);
    sound.warp();
    this.syncHud();
  }

  toast(text, ms = 2600) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  scan(planet) {
    planet.scanned = true;
    this.scans += 1;
    const info = PLANET_TYPES[planet.type];
    let extra = '';
    if (planet.relic) extra = ' A relic signature sleeps under the surface.';
    if (!info.land) extra = ' Gas giant — skim its upper clouds to siphon fuel.';
    this.addLog(`Scanned ${planet.name}: ${info.label.toLowerCase()} world, mineral richness ${planet.mineralsRichness}.${extra}`);
    sound.scan();
    this.syncHud();
  }

  openSurvey(planet) {
    this.mode = 'survey';
    this.surveyPlanet = planet;
    planet.landed = true;
    const panel = $('survey');
    panel.classList.remove('hidden');
    $('survey-title').textContent = `${planet.name} — ${PLANET_TYPES[planet.type].label}`;
    this.renderSurvey();
    sound.dock();
  }

  renderSurvey() {
    const planet = this.surveyPlanet;
    const body = $('survey-sites');
    body.innerHTML = '';
    const remaining = planet.sites.filter((s) => !s.done);
    $('survey-note').textContent = remaining.length
      ? `Surveying a site costs 3 fuel. The Kestrel-9 waits in orbit.`
      : 'Every site here has been surveyed. The planet keeps its remaining secrets.';
    for (const site of planet.sites) {
      const btn = document.createElement('button');
      btn.className = 'site' + (site.done ? ' done' : '');
      btn.disabled = site.done || this.fuel < 3;
      btn.innerHTML = `<strong>${site.label}</strong><span>${site.done ? 'Surveyed' : site.relic ? 'A sealed vault, humming faintly.' : 'Unsurveyed'}</span>`;
      btn.addEventListener('click', () => this.surveySite(site));
      body.appendChild(btn);
    }
  }

  surveySite(site) {
    const planet = this.surveyPlanet;
    if (site.done || this.fuel < 3) return;
    this.fuel -= 3;
    site.done = true;
    this.sitesDone += 1;
    const lore = SITE_LORE[site.kind][Math.floor(Math.random() * SITE_LORE[site.kind].length)];
    let gains = [];
    if (site.relic) {
      planet.relicTaken = true;
      this.relics += 1;
      gains.push('ASTRA RELIC RECOVERED');
      sound.relic();
    }
    if (site.minerals) { this.minerals += site.minerals; gains.push(`+${site.minerals} minerals`); }
    if (site.data) { this.data += site.data; gains.push(`+${site.data} data cores`); }
    if (site.risk) {
      this.hull -= site.risk;
      gains.push(`the ground shifts — hull −${site.risk}%`);
      sound.hurt();
    } else if (!site.relic) {
      sound.pickup();
    }
    this.addLog(`${planet.name}, ${site.label}: ${lore}${gains.length ? ` (${gains.join(', ')})` : ''}`);
    if (this.hull <= 0) { this.closeSurvey(); this.destroy(); return; }
    this.renderSurvey();
    this.syncHud();
  }

  closeSurvey() {
    this.mode = 'space';
    this.surveyPlanet = null;
    $('survey').classList.add('hidden');
  }

  dock() {
    let changed = false;
    while (this.minerals > 0 && this.fuel < this.fuelMax) { this.minerals -= 1; this.fuel = Math.min(this.fuelMax, this.fuel + 4); changed = true; }
    while (this.minerals > 0 && this.hull < 100) { this.minerals -= 1; this.hull = Math.min(100, this.hull + 5); changed = true; }
    if (changed) {
      this.addLog('Hearth Station traded minerals for fuel and hull plating.');
      sound.dock();
    } else if (this.minerals === 0) {
      this.toast('The station trades in minerals — the hold is empty.');
      sound.deny();
    } else {
      this.toast('Tanks full, hull sound. The station crew waves you off.');
    }
    if (this.relics >= this.sector.relicTotal) this.complete();
    this.syncHud();
  }

  complete() {
    this.over = true;
    this.mode = 'done';
    const el = $('end-screen');
    el.classList.remove('hidden');
    $('end-title').textContent = 'Expedition Complete';
    $('end-body').textContent = `All ${this.sector.relicTotal} Astra Relics are home, on stardate ${Math.floor(this.day)}. Final score ${this.score} — ${this.scans} worlds scanned, ${this.sitesDone} sites surveyed, ${this.data} data cores archived. The vault mechanisms are still turning. Whatever they were counting down to, it is ours now.`;
    sound.win();
  }

  destroy() {
    this.over = true;
    this.mode = 'dead';
    const el = $('end-screen');
    el.classList.remove('hidden');
    $('end-title').textContent = 'The Kestrel-9 Breaks Up';
    $('end-body').textContent = `Hull gone on stardate ${Math.floor(this.day)}, score ${this.score}. The beacon will carry the log home without you: ${this.scans} worlds scanned, ${this.relics} relic(s) found. Hearth will send another ship.`;
    sound.hurt();
  }

  update(dt, t) {
    // Bodies drift in every mode, so the title screen and the survey panel
    // both sit over a living system.
    const sys = this.system;
    for (const p of sys.planets) {
      p.angle += p.speed * dt;
      p.x = Math.cos(p.angle) * p.orbit;
      p.y = Math.sin(p.angle) * p.orbit;
    }
    for (const a of sys.asteroids) {
      a.angle += a.speed * dt;
      a.x = Math.cos(a.angle) * a.orbit;
      a.y = Math.sin(a.angle) * a.orbit;
    }
    if (sys.isHome) {
      const a = 2.1 + t * 0.00002;
      this.station.x = Math.cos(a) * 175;
      this.station.y = Math.sin(a) * 175;
    }

    if (this.mode === 'map') {
      if (input.tap('KeyM', 'Tab', 'Escape')) this.toggleMap(false);
      if (input.mouse.clicked && this.mapNodes) {
        for (const node of this.mapNodes) {
          if (Math.hypot(input.mouse.x - node.x, input.mouse.y - node.y) < 20) this.warpTo(node.sys);
        }
      }
      input.endFrame();
      return;
    }
    if (this.mode !== 'space') { input.endFrame(); return; }

    const s = this.ship;
    const turn = 2.6;
    if (input.down('KeyA', 'ArrowLeft')) s.angle -= turn * dt;
    if (input.down('KeyD', 'ArrowRight')) s.angle += turn * dt;
    this.thrusting = false;
    if (input.down('KeyW', 'ArrowUp') && this.fuel > 0) {
      const accel = 150;
      s.vx += Math.cos(s.angle) * accel * dt;
      s.vy += Math.sin(s.angle) * accel * dt;
      this.fuel = Math.max(0, this.fuel - 2.4 * dt);
      this.thrusting = true;
      if (Math.random() < 0.6) {
        this.particles.push({
          x: s.x - Math.cos(s.angle) * 12, y: s.y - Math.sin(s.angle) * 12,
          vx: -s.vx * 0.2 + (Math.random() - 0.5) * 22, vy: -s.vy * 0.2 + (Math.random() - 0.5) * 22,
          life: 0.5, maxLife: 0.5, color: '#ffb35c', size: 2.2,
        });
      }
    }
    if (input.down('KeyS', 'ArrowDown')) { s.vx *= 1 - 1.8 * dt; s.vy *= 1 - 1.8 * dt; }
    const speed = Math.hypot(s.vx, s.vy);
    const maxSpeed = 300;
    if (speed > maxSpeed) { s.vx = (s.vx / speed) * maxSpeed; s.vy = (s.vy / speed) * maxSpeed; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    // Solar scoop: drift close to the star to sip fuel; come closer and cook.
    const starDist = Math.hypot(s.x, s.y);
    if (starDist < 300 && this.fuel < this.fuelMax) {
      this.fuel = Math.min(this.fuelMax, this.fuel + 2.2 * dt);
      if (Math.random() < 0.2) this.particles.push({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14, life: 0.7, maxLife: 0.7, color: '#ffd97a', size: 1.8 });
    }
    if (starDist < 120) {
      this.hull -= 5 * dt;
      if (Math.random() < 0.3) this.toast('Too close to the star — hull heating!', 900);
      if (this.hull <= 0) { this.destroy(); input.endFrame(); return; }
    }

    // Asteroid strikes.
    this.hurtCooldown -= dt;
    for (const a of sys.asteroids) {
      if (Math.hypot(s.x - a.x, s.y - a.y) < a.radius + 9 && this.hurtCooldown <= 0) {
        this.hull -= 6;
        this.hurtCooldown = 1.1;
        const push = Math.atan2(s.y - a.y, s.x - a.x);
        s.vx = Math.cos(push) * 130;
        s.vy = Math.sin(push) * 130;
        this.addLog('Struck an asteroid in the belt. The hull rings like a bell.');
        sound.hurt();
        if (this.hull <= 0) { this.destroy(); input.endFrame(); return; }
      }
    }

    // Proximity: station and planets.
    this.nearStation = sys.isHome && Math.hypot(s.x - this.station.x, s.y - this.station.y) < 62;
    this.nearPlanet = null;
    for (const p of sys.planets) {
      if (Math.hypot(s.x - p.x, s.y - p.y) < p.radius + 74) { this.nearPlanet = p; break; }
    }
    let prompt = '';
    if (this.nearStation) prompt = 'E — Dock at Hearth Station (trade minerals for fuel & repairs)';
    else if (this.nearPlanet) {
      const p = this.nearPlanet;
      const info = PLANET_TYPES[p.type];
      if (!p.scanned) prompt = `E — Scan ${p.name}`;
      else if (info.land) prompt = `E — Land and survey ${p.name}`;
      else prompt = `Skimming ${p.name}'s clouds… +fuel`;
    } else if (this.fuel <= 0.5) prompt = 'Fuel dry — drift toward the star and let the solar scoop sip, or skim a gas giant.';
    $('prompt').textContent = prompt;

    // Gas giant skimming.
    if (this.nearPlanet && !PLANET_TYPES[this.nearPlanet.type].land) {
      this.skimClock += dt;
      if (this.skimClock > 0.25) {
        this.skimClock = 0;
        if (this.fuel < this.fuelMax) {
          this.fuel = Math.min(this.fuelMax, this.fuel + 1.6);
          this.particles.push({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 18, vy: (Math.random() - 0.5) * 18, life: 0.6, maxLife: 0.6, color: '#ffc4ec', size: 2 });
        }
      }
    }

    if (input.tap('KeyE')) {
      if (this.nearStation) this.dock();
      else if (this.nearPlanet) {
        if (!this.nearPlanet.scanned) this.scan(this.nearPlanet);
        else if (PLANET_TYPES[this.nearPlanet.type].land) this.openSurvey(this.nearPlanet);
      }
    }
    if (input.tap('KeyM', 'Tab')) this.toggleMap(true);
    if (input.tap('KeyX')) { sound.muted = !sound.muted; this.toast(sound.muted ? 'Sound off.' : 'Sound on.'); }

    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    this.camera.x += (s.x - this.camera.x) * Math.min(1, dt * 4);
    this.camera.y += (s.y - this.camera.y) * Math.min(1, dt * 4);

    this.dayClock += dt;
    if (this.dayClock > 90) { this.dayClock = 0; this.day += 1; }
    this.syncHud();
    input.endFrame();
  }

  draw(t) {
    if (this.mode === 'map') renderer.drawMap(this, t);
    else renderer.drawSpace(this, t);
  }
}

const game = new Game();
window.__drift = game;

$('start-btn').addEventListener('click', () => game.start());
$('restart-btn').addEventListener('click', () => location.reload());
$('survey-close').addEventListener('click', () => game.closeSurvey());
window.addEventListener('keydown', (e) => {
  if (game.mode === 'survey' && (e.code === 'KeyE' || e.code === 'Escape')) game.closeSurvey();
  if (game.mode === 'title' && e.code === 'Enter') game.start();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt, now);
  game.draw(now);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) stageShot(game, shot, params);
requestAnimationFrame(frame);
