// Starward Drift — hand-in program for the make.fun space exploration
// bounty. The game itself is the static site in game/ (open game/index.html
// in a browser and play; it needs no network and no build step). This
// program's one job is delivery: copy game/ and screenshots/ into the
// output directory and write dossier.json with the vendored library, in
// exactly the shape the grader rebuilds and compares.
//
// Run it locally the way the grader does:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps mirror the competition gate's own limits, so the dossier built
// here is byte-identical to the one the gate builds from the same files.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
console.log(`Starward Drift handed in: ${outDir}/dossier.json written.`);
