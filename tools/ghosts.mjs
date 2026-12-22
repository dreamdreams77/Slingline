// Records the medal ghosts:  node tools/ghosts.mjs   (rewrites src/save/medalGhosts.ts)
// Run it again whenever a course, a medal time or the feel of the athlete changes.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const load = async (f) => { const v = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' }); try { return await f(v); } finally { await v.close(); } };
const only = process.argv[2];
if (only) { process.stdout.write('\n@' + JSON.stringify(await load(async (v) => (await v.ssrLoadModule('/tools/flyMedals.ts')).flyMedals(only)))); process.exit(0); }
const ids = ['course', 'climb', 'reverse', 'storm'], out = {};
await Promise.all(ids.map((id) => new Promise((done, fail) => {
  const p = spawn(process.execPath, ['tools/ghosts.mjs', id], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', (d) => (s += d));
  p.on('close', () => { const [log, json] = s.split('\n@'); console.log(log.trim()); try { out[id] = JSON.parse(json); done(); } catch (e) { fail(e); } });
})));
const all = Object.fromEntries(ids.map((id) => [id, out[id]]));
if (ids.some((id) => Object.keys(all[id]).length !== 3)) { console.error('Some medals have no ghost; nothing written.'); process.exit(1); }
writeFileSync('src/save/medalGhosts.ts', `// Written by tools/ghosts.mjs. Flights by the scripted athlete, in the same format as a shared run.\nexport const MEDAL_GHOSTS: Record<string, Record<'gold' | 'silver' | 'bronze', string>> = ${JSON.stringify(all, null, 2)};\n`);
