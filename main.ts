// AURORA RELAY hand-in entrypoint.
// Copies the static game and its screenshots into the output folder,
// then asks the vendored make.fun library to build dossier.json there.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(target, { recursive: true });
for (const part of ["game", "screenshots"]) {
  const from = join(here, part);
  if (existsSync(from)) cpSync(from, join(target, part), { recursive: true });
}

const dossier = buildDossier(target, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(target, "dossier.json"), dossier);
console.log("aurora-relay dossier bytes:", dossier.length, "->", target);
