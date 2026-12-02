// main.ts — Aurora Grand Prix hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json there with buildDossier from the kit's
// vendor/makefun-game.ts, exactly as the scorer rebuilds it.
//
// The output directory is MAKEFUN_OUTPUT_DIR outside the grader and /output
// inside it. Only the output directory is written, never the repository
// itself, and the output directory itself is never removed: both runs of
// this program write the same bytes.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Resolve the repository from this file, never from the working directory:
// the grader runs with its working directory at `/`, not at the repo root.
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const gameDir = join(repoRoot, 'game');
const screenshotsDir = join(repoRoot, 'screenshots');
const outputGameDir = join(outputDir, 'game');
const outputScreenshotsDir = join(outputDir, 'screenshots');

mkdirSync(outputGameDir, { recursive: true });
mkdirSync(outputScreenshotsDir, { recursive: true });
cpSync(gameDir, outputGameDir, { recursive: true });
cpSync(screenshotsDir, outputScreenshotsDir, { recursive: true });

writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
