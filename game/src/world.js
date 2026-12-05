// Starward Drift — world generation.
// A deterministic sector of star systems, built from a seed so every run of
// the same seed explores the same sky. All names, planets and sites are
// generated here; nothing is loaded from outside the game folder.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const STAR_A = ['Astra', 'Vey', 'Kor', 'Thale', 'Ondine', 'Rurik', 'Selene', 'Vargo', 'Ilya', 'Nerath', 'Osmo', 'Pell'];
const STAR_B = ['minor', 'prime', 'reach', 'fall', 'gate', 'spire', 'haven', 'drift', 'crown', 'veil'];
const SITE_KINDS = [
  { kind: 'ruins', label: 'Weathered Ruins' },
  { kind: 'crash', label: 'Crashed Probe' },
  { kind: 'crystals', label: 'Crystal Field' },
  { kind: 'wreck', label: 'Derelict Wreck' },
  { kind: 'grove', label: 'Signal Grove' },
  { kind: 'vent', label: 'Thermal Vent' },
  { kind: 'monolith', label: 'Quiet Monolith' },
  { kind: 'nest', label: 'Burrowed Nest' },
];

export const PLANET_TYPES = {
  verdant: { label: 'Verdant', base: '#3f9e58', shade: '#1d5c33', glow: '#7be495', land: true },
  ocean: { label: 'Ocean', base: '#2f6fd0', shade: '#173f7d', glow: '#6fc3ff', land: true },
  desert: { label: 'Desert', base: '#d9a441', shade: '#8a5f1c', glow: '#ffd97a', land: true },
  frozen: { label: 'Frozen', base: '#bcd9e8', shade: '#5f87a0', glow: '#eaf7ff', land: true },
  volcanic: { label: 'Volcanic', base: '#c2452d', shade: '#5f1a10', glow: '#ff9a5c', land: true },
  barren: { label: 'Barren', base: '#9a8f83', shade: '#57504a', glow: '#cfc4b4', land: true },
  ruined: { label: 'Ruined World', base: '#7d6ba8', shade: '#3d2f5c', glow: '#b9a5ff', land: true },
  gas: { label: 'Gas Giant', base: '#c98bb8', shade: '#6e4470', glow: '#ffc4ec', land: false },
};
const TYPE_TABLE = ['verdant', 'ocean', 'desert', 'frozen', 'barren', 'verdant', 'desert', 'ruined', 'volcanic', 'gas', 'ocean', 'frozen'];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function makeSites(rng, planet) {
  const count = 2 + Math.floor(rng() * 2); // 2-3 sites
  const sites = [];
  const used = new Set();
  for (let i = 0; i < count; i++) {
    let s = pick(rng, SITE_KINDS);
    let guard = 0;
    while (used.has(s.kind) && guard++ < 8) s = pick(rng, SITE_KINDS);
    used.add(s.kind);
    sites.push({
      kind: s.kind,
      label: s.label,
      done: false,
      minerals: Math.floor(rng() * 14) + 2,
      data: rng() < 0.55 ? Math.floor(rng() * 3) + 1 : 0,
      risk: rng() < 0.3 ? Math.floor(rng() * 9) + 4 : 0,
      lore: '',
    });
  }
  if (planet.relic) {
    sites.push({ kind: 'relic', label: 'The Buried Vault', done: false, minerals: 0, data: 2, risk: 0, lore: '', relic: true });
  }
  return sites;
}

function makePlanet(rng, systemName, index, orbit) {
  const type = pick(rng, TYPE_TABLE);
  const planet = {
    name: `${systemName} ${ROMAN[index]}`,
    type,
    orbit,
    angle: rng() * Math.PI * 2,
    speed: (0.008 + rng() * 0.02) * (rng() < 0.5 ? 1 : 1), // slow drift
    radius: type === 'gas' ? 30 + rng() * 10 : 13 + rng() * 11,
    x: 0,
    y: 0,
    scanned: false,
    landed: false,
    relic: false,
    mineralsRichness: Math.floor(rng() * 20) + 4,
    sites: [],
    seedSpin: rng() * Math.PI * 2,
  };
  planet.sites = makeSites(rng, planet);
  return planet;
}

function makeSystem(rng, name, sx, sy, isHome) {
  const starColors = ['#ffd97a', '#ffb36b', '#fff3c4', '#9fc2ff', '#ff9a7a'];
  const planetCount = isHome ? 3 : 3 + Math.floor(rng() * 3);
  const planets = [];
  let orbit = 260;
  for (let i = 0; i < planetCount; i++) {
    orbit += 190 + rng() * 170;
    planets.push(makePlanet(rng, name, i, orbit));
  }
  const asteroids = [];
  const beltOrbit = orbit + 260;
  const beltCount = isHome ? 6 : 10 + Math.floor(rng() * 10);
  for (let i = 0; i < beltCount; i++) {
    asteroids.push({
      orbit: beltOrbit + (rng() - 0.5) * 130,
      angle: rng() * Math.PI * 2,
      speed: 0.01 + rng() * 0.014,
      radius: 6 + rng() * 11,
      spin: rng() * Math.PI * 2,
      x: 0,
      y: 0,
    });
  }
  return {
    name,
    sx,
    sy,
    isHome,
    starColor: pick(rng, starColors),
    starRadius: 46 + rng() * 14,
    planets,
    asteroids,
    visited: isHome,
  };
}

// Build the whole sector. Exactly three relics are buried on landable planets
// outside the home system, so the expedition always has a finish line.
export function buildSector(seedText) {
  const rng = mulberry32(hashSeed(seedText));
  const systems = [];
  systems.push(makeSystem(rng, 'Hearth', 0, 0, true));
  const usedNames = new Set(['Hearth']);
  for (let i = 0; i < 5; i++) {
    let name = `${pick(rng, STAR_A)} ${pick(rng, STAR_B)}`;
    let guard = 0;
    while (usedNames.has(name) && guard++ < 12) name = `${pick(rng, STAR_A)} ${pick(rng, STAR_B)}`;
    usedNames.add(name);
    const ang = (i / 5) * Math.PI * 2 + rng() * 0.7;
    const dist = 3 + rng() * 2.4;
    systems.push(makeSystem(rng, name, Math.cos(ang) * dist, Math.sin(ang) * dist, false));
  }
  const candidates = [];
  for (const sys of systems) {
    if (sys.isHome) continue;
    for (const p of sys.planets) {
      if (PLANET_TYPES[p.type].land) candidates.push(p);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let i = 0; i < Math.min(3, candidates.length); i++) {
    candidates[i].relic = true;
    candidates[i].sites = makeSites(rng, candidates[i]);
  }
  return { systems, relicTotal: Math.min(3, candidates.length) };
}

export function systemDistance(a, b) {
  return Math.hypot(a.sx - b.sx, a.sy - b.sy);
}
