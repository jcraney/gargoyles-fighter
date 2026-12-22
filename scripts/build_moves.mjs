// Draws every move set again from scripts/styles, measures how smooth it is, and only then puts it in assets/moves.
//   npm run moves               all of them
//   npm run moves -- vixen mma  just these
//   npm run moves -- --check    only measure what is there
// A set with rough moments is still written; the list says where to look (scripts/check_moves.py). Change the style, run it again, until the list is short.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(ROOT, ...p);
/** Who stays on the ground, and so needs no climbing or gliding. */
const GROUND = new Set(['mma', 'vixen', 'police', 'brawler', 'tactical', 'operative', 'commander', 'sorcerer', 'animal']);
const SETS = ['gargoyle', 'warlord', 'bruiser', 'serpent', 'valkyrie', 'mma', 'vixen', 'police', 'animal', 'brawler', 'tactical', 'operative', 'commander', 'sorcerer'], TARN = 'muay-thai';

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  for (const r of [path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Blender'), 'C:/Program Files/Blender Foundation']) {
    if (!existsSync(r)) continue;
    for (const d of readdirSync(r).sort().reverse()) if (existsSync(path.join(r, d, 'blender.exe'))) return path.join(r, d, 'blender.exe');
  }
  return 'blender';
}
const BLENDER = findBlender(), work = mkdtempSync(path.join(tmpdir(), 'moves-'));
const run = (script, args) => new Promise((done, fail) => {
  const p = spawn(BLENDER, ['-b', '--python-exit-code', '1', '--python', at('scripts', script), '--', ...args], { cwd: ROOT, windowsHide: true });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('error', fail); p.on('close', (code) => (code ? fail(new Error(`${script}: ${out.split(/\r?\n/).slice(-8).join('\n')}`)) : done(out)));
});
async function build(name, only) {
  const set = at('assets/moves', `${name}.blend`);
  if (!only && name === TARN) await run('export_moves.py', ['--rig', at('assets/models-src/rigs/tarn.blend'), '--out', set]);
  else if (!only) {
    const rig = path.join(work, `${name}.blend`);
    await run('rig_tarn.py', ['--parts', at('assets/models-src/tarn/parts.glb'), '--style', name, '--out', rig]);
    await run('export_moves.py', ['--rig', rig, '--out', set, ...(GROUND.has(name) ? ['--ground'] : [])]);
  }
  console.log((await run('check_moves.py', ['--set', set])).split(/\r?\n/).filter((l) => l.startsWith('[check]')).join('\n'));
}
const args = process.argv.slice(2), only = args.includes('--check'), picked = args.filter((a) => !a.startsWith('--')), jobs = picked.length ? picked : [...SETS, TARN];
let bad = 0;
await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift()); ) await build(j, only).catch((e) => { bad++; console.error(`${j} failed. ${e.message}`); }); }));
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
