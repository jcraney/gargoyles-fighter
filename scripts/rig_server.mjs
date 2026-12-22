// Local helper for the rig studio (http://localhost:4317/?studio). Runs Blender on this computer; nothing leaves the machine.
//   npm run studio
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4318;
const PAGES = new Set(['http://localhost:4317', 'http://127.0.0.1:4317']);
const at = (...p) => path.join(ROOT, ...p);
const CLIPS = at('assets/mixamo/clips'), STYLES = at('assets/moves');

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const roots = [path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Blender'), 'C:/Program Files/Blender Foundation'];
  for (const r of roots) {
    if (!existsSync(r)) continue;
    for (const d of readdirSync(r).sort().reverse()) if (existsSync(path.join(r, d, 'blender.exe'))) return path.join(r, d, 'blender.exe');
  }
  return 'blender';
}
const BLENDER = findBlender();

/** The plain model a skeleton is built on, never an already rigged copy. */
const source = (id) => [at('assets/models-src', id, 'parts.glb'), at('assets/models-src', `${id}_static.glb`), at('assets/models', `${id}.glb`)].find(existsSync);
const rigFile = (id) => at('assets/models-src/rigs', `${id}.blend`);
// not under assets/models: the dev server watches that and would reload the studio in the middle of the work
/** Tarn has a build of his own, scripts/rig_tarn.py: the points in the studio move its joints. */
const TARN = 'tarn', TARN_POINTS = at('scripts/tarn_points.json');
const built = (id) => at('assets/models-src/results', `${id}.glb`);
const shown = (id) => (id === TARN && !existsSync(built(id)) ? at('assets/models', `${id}.glb`) : built(id));
const pointsFile = (id) => at('assets/rig-points', `${id}.json`);
/** The move sets in assets/moves (scripts/export_moves.py makes them), by name. */
const styles = () => readdirSync(STYLES).filter((f) => f.endsWith('.blend')).map((f) => f.slice(0, -6));
/** Before there was a choice, `builtIn: true` meant Muay Thai. */
const styleOf = (m) => { const s = m.style ?? (m.builtIn ? 'muay-thai' : ''); return styles().includes(s) ? s : ''; };
/** What each character fights with: { style: 'gargoyle', files: { l1: 'Jab.fbx' } }. */
const movesFile = (id) => at('assets/rig-points', `${id}.moves.json`);
const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };

const saved = async (id) => { const m = await readJson(movesFile(id), {}); return { style: styleOf(m), chosen: m.files ?? {} }; };

/** Saved positions of the points, one file each: { name, at, auto, points }. */
const versionDir = (id) => at('assets/rig-points/versions', id);
async function versions(id) {
  const list = [];
  if (existsSync(versionDir(id))) for (const f of readdirSync(versionDir(id)).filter((f) => /^\d+\.json$/.test(f))) list.push({ key: f.slice(0, -5), ...(await readJson(path.join(versionDir(id), f), {})) });
  list.sort((a, b) => Number(b.key) - Number(a.key));
  if (id === TARN) list.push({ key: 'original', name: 'Original Tarn', at: 0, ...(await readJson(TARN_POINTS, {})) });
  return list.filter((v) => v.points);
}
const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((n) => b[n]?.every((x, i) => Math.abs(x - a[n][i]) < 1e-6)); };
const isPoints = (p) => !!p && typeof p === 'object' && Object.entries(p).every(([k, v]) => /^\w{1,30}$/.test(k) && Array.isArray(v) && v.length === 3 && v.every(Number.isFinite));
async function keepVersion(id, name, points, auto) {
  if (auto && (await versions(id)).some((v) => same(v.points, points))) return;       // building the same points twice is not news
  const t = Date.now();
  await mkdir(versionDir(id), { recursive: true });
  await writeFile(path.join(versionDir(id), `${t}.json`), JSON.stringify({ name, at: t, auto, points }, null, 2));
}

let busy = false;
function blender(script, args) {
  return new Promise((resolve) => {
    const p = spawn(BLENDER, ['-b', '--python-exit-code', '1', '--python', at('scripts', script), '--', ...args], { cwd: ROOT, windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('error', (e) => resolve({ ok: false, log: [`Blender could not start: ${e.message}`] }));
    p.on('close', (code) => {
      const log = out.split(/\r?\n/).filter((l) => /^\[(rig|fit|tarn)\]|Error:/.test(l)).map((l) => l.replace(/^\[\w+\] /, ''));
      resolve({ ok: code === 0, log: code === 0 ? log : [...log, ...(log.some((l) => l.startsWith('STOPPED')) ? [] : out.split(/\r?\n/).slice(-6))] });
    });
  });
}
async function fit(id) {
  const m = await readJson(movesFile(id), {}), style = styleOf(m), list = path.join(tmpdir(), `rig-studio-${id}.json`);
  await writeFile(list, JSON.stringify(m.files ?? {}));
  return blender('fit_mixamo.py', ['--rig', rigFile(id), '--clips', CLIPS, '--moves', list, '--out', built(id), ...(style ? ['--set', path.join(STYLES, `${style}.blend`)] : [])]);
}

async function buildTarn() {
  const rigged = at('assets/models-src/tarn/rigged.blend'), parts = at('assets/models-src/tarn/parts.glb');
  const r = await blender('rig_tarn.py', ['--parts', parts, '--out', rigged, '--points', pointsFile(TARN)]);
  if (!r.ok) return r;
  const w = await blender('add_extra_bones.py', ['--rigged', rigged, '--parts', parts, '--out', path.join(tmpdir(), 'rig-studio-tarn.glb'), '--blend', rigFile(TARN), '--fps', '60', '--points', pointsFile(TARN), '--base', TARN_POINTS]);
  return w.ok ? r : w;
}

async function body(req) {
  let s = '';
  for await (const c of req) { s += c; if (s.length > 1e6) throw new Error('too large'); }
  return JSON.parse(s || '{}');
}
function modelIds() {
  const ids = new Set(readdirSync(at('assets/models')).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)));
  for (const d of readdirSync(at('assets/models-src'))) if (existsSync(at('assets/models-src', d, 'parts.glb'))) ids.add(d);
  return [...ids].sort().map((id) => ({ id, rigged: existsSync(rigFile(id)), points: existsSync(pointsFile(id)) }));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin ?? '';
  // only the game's own pages may use this, and only through a local address
  if ((origin && !PAGES.has(origin)) || !/^(localhost|127\.0\.0\.1):4318$/.test(req.headers.host ?? '') || (req.method === 'POST' && !origin)) { res.writeHead(403).end(); return; }
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Access-Control-Allow-Headers', 'content-type'); res.setHeader('Vary', 'Origin'); }
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  const json = (v, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
  const file = async (f) => { if (!f || !existsSync(f)) return json({ error: 'not found' }, 404); res.writeHead(200, { 'content-type': 'model/gltf-binary', 'cache-control': 'no-store' }); res.end(await readFile(f)); };
  try {
    const [, what, id = ''] = new URL(req.url, 'http://x').pathname.split('/');
    if (id && !/^\w{1,40}$/.test(id)) return json({ error: 'bad name' }, 400);
    const route = `${req.method} ${what}`;
    if (route === 'GET models') return json(modelIds());
    if (route === 'GET source') return file(source(id));
    if (route === 'GET result') return file(shown(id));
    if (route === 'GET points') return json(await readJson(pointsFile(id), {}));
    if (route === 'GET clips') return json({ files: existsSync(CLIPS) ? readdirSync(CLIPS).filter((f) => /\.fbx$/i.test(f)) : [], styles: styles(), ...(id ? await saved(id) : {}) });
    if (route === 'GET versions') return json(id ? await versions(id) : []);
    if (route === 'POST versions' || route === 'POST unversion') {
      if (!id || !source(id)) return json({ ok: false, log: ['No such model.'] }, 404);
      const { name, points, key } = await body(req);
      if (what === 'versions') {
        if (!isPoints(points) || !Object.keys(points).length) return json({ ok: false, log: ['There are no points to save yet.'] }, 400);
        await keepVersion(id, String(name ?? '').trim().slice(0, 60) || 'Untitled', points, false);
      } else {
        const f = path.join(versionDir(id), `${key}.json`);
        if (!/^\d+$/.test(key ?? '') || !existsSync(f)) return json({ ok: false, log: ['That version cannot be deleted.'] }, 400);
        await unlink(f);
      }
      return json({ ok: true, log: [] });
    }
    if (route === 'POST moves') {
      if (!id || !source(id)) return json({ ok: false, log: ['No such model.'] }, 404);
      const { style = '', files } = await body(req);
      if (style && !styles().includes(style)) return json({ ok: false, log: ['There is no such fighting style.'] }, 400);
      await mkdir(path.dirname(movesFile(id)), { recursive: true });
      await writeFile(movesFile(id), JSON.stringify({ style, files: files ?? {} }, null, 2));
      return json({ ok: true, log: [] });
    }
    if (route === 'POST rig' || route === 'POST fit') {
      if (!id || !source(id)) return json({ ok: false, log: ['No such model.'] }, 404);
      if (busy) return json({ ok: false, log: ['Blender is still working on the last request.'] }, 409);
      busy = true;
      try {
        let log = [];
        if (what === 'rig') {
          const { points } = await body(req);
          if (!isPoints(points)) return json({ ok: false, log: ['Those points cannot be read.'] }, 400);
          await keepVersion(id, 'Built', points, true);
          await mkdir(path.dirname(pointsFile(id)), { recursive: true });
          await writeFile(pointsFile(id), JSON.stringify({ points }, null, 2));
          if (existsSync(rigFile(id))) await copyFile(rigFile(id), rigFile(`${id}_previous`));   // one step back is always possible
          const r = id === TARN ? await buildTarn() : await blender('rig_from_points.py', ['--in', source(id), '--points', pointsFile(id), '--out', rigFile(id)]);
          if (!r.ok) return json(r);
          log = r.log;
        } else if (!existsSync(rigFile(id))) return json({ ok: false, log: ['Build the skeleton first.'] });
        const r = await fit(id);
        return json({ ok: r.ok, log: [...log, ...r.log] });
      } finally { busy = false; }
    }
    if (route === 'POST install') {
      if (id.startsWith('test_')) return json({ ok: false, log: ['Test models stay out of the game.'] });
      if (!id || !existsSync(built(id))) return json({ ok: false, log: ['Nothing to install yet.'] });
      const live = at('assets/models', `${id}.glb`), plain = at('assets/models-src', `${id}_static.glb`);
      // the plain model stays available, so a bad rig can always be undone or redone
      if (!existsSync(plain) && source(id) === live) await copyFile(live, plain);
      if (existsSync(live)) await copyFile(live, at('assets/models-src', `${id}_before_install.glb`));
      await copyFile(built(id), live);
      return json({ ok: true, log: [`${id} is in the game (${(statSync(live).size / 1e6).toFixed(1)} MB). The version it replaced is kept in assets/models-src.`] });
    }
    json({ error: 'not found' }, 404);
  } catch (e) { json({ ok: false, log: [String(e.message ?? e)] }, 500); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`Rig studio helper ready. Blender: ${BLENDER}\nOpen http://localhost:4317/?studio`));
