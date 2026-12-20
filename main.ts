// Hand-in helper: copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR (default ./out)
// and writes dossier.json describing the entry. Run: `node main.ts`
import { cp, mkdir, writeFile } from 'node:fs/promises';
const out = process.env.MAKEFUN_OUTPUT_DIR || 'out';
await mkdir(out, { recursive: true });
await cp('game', `${out}/game`, { recursive: true });
await cp('screenshots', `${out}/screenshots`, { recursive: true });
await writeFile(`${out}/dossier.json`, JSON.stringify({
  title: 'AURORA RELAY — 24 Routes · 72 Rings · 8 Skies · 5 Aircraft · 24 Refits · 28 Feats · 4 Static Fronts',
  competition: 'best-flight-game-20261220-1200',
  entry: 'game/index.html',
  screenshots: ['screenshots/1-start.jpg','screenshots/2-play.jpg','screenshots/3-cockpit.jpg','screenshots/4-end.jpg'],
}, null, 2));
console.log(`wrote ${out}/ (game, screenshots, dossier.json)`);
