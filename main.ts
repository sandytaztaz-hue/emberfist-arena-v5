// main.ts — hands the Emberfist Arena entry in.
// Copies game/ and screenshots/ from this repository to /output and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Node 22 standard library only. No timestamps, no randomness: two runs write
// identical bytes. The output directory itself is never removed — only its
// contents are emptied (the server mounts /output and removing it crashes).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function emptyDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) cpSync(from, to);
  }
}

emptyDir(out);
copyTree(join(repoRoot, 'game'), join(out, 'game'));
copyTree(join(repoRoot, 'screenshots'), join(out, 'screenshots'));

const dossier = buildDossier(repoRoot, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000
});
writeFileSync(join(out, 'dossier.json'), dossier);

// Sanity echo for a local run (stdout only; nothing is written besides /output).
const names = readdirSync(join(out, 'screenshots')).sort();
console.log(`emberfist-arena-v5: ${names.length} screenshots, dossier ${dossier.length} bytes`);
console.log(`screenshots: ${names.join(', ')}`);
void readFileSync;
