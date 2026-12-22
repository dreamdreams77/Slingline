import { rng } from '../src/core/math';
import { DT } from '../src/core/tune';
import { GHOST_HZ, GhostRecorder } from '../src/save/ghost';
import { encodeRun } from '../src/save/share';
import { initPhysics } from '../src/sim/physics';
import { Pilot, type Move } from '../src/sim/pilot';
import { flagsOf, Session } from '../src/sim/session';
import { BUILD, entry, type LevelId } from '../src/world/catalog';
import * as routes from '../tests/routes';

const MAX_REST = 7;

/**
 * Nothing is slowed down or cut. A slower medal is the same athlete having a more ordinary day:
 * short rests on the decks, and now and then a fall and another go from the checkpoint. So sockets,
 * wheels and gusts are always where the ghost's line says they are.
 */
function fly(sim: Session['level'], moves: Move[], starts: readonly number[], rests: number[], falls: number[]) {
  const s = new Session(sim), p = new Pilot(s, moves), rec = new GhostRecorder(), pl = s.player, slips = [...falls]; let tick = 0, at = 0, rest = 0, stop = 0, slipping = false, fell = 0;
  while (!s.finished && s.time < 100 && s.stats.recoveries <= falls.length) {
    if (s.stats.recoveries > fell) { fell = s.stats.recoveries; if (!slipping) break; slipping = false; at = p.i = starts[s.checkpoint]; p.t = 0; rest = Math.min(MAX_REST, rests[stop++] ?? 0) * 0.5; }
    else if (p.i !== at) {
      const was = at; at = p.i;
      if (pl.grounded && !pl.tether.active && /ledge|deck|terrace|foot|balcony/.test(moves[was].note ?? '')) rest = Math.min(MAX_REST, rests[stop++] ?? 0);
      if (slips.length && at >= slips[0]) { if (!pl.grounded) { slips.shift(); slipping = true; } else slips[0]++; }
    }
    const v = Math.hypot(pl.vel.x, pl.vel.z), idle = { ...p.input(), mx: 0, my: 0, jump: false, tether: false, tuck: 0, open: 0 };
    if (slipping) s.step(idle);
    else if (rest > 0) { rest -= DT; s.step({ ...idle, my: v > 1.5 ? 1 : 0, yaw: Math.atan2(pl.vel.x, pl.vel.z) }); } // dig in, then stand
    else p.step();
    if (s.running && ++tick % (120 / GHOST_HZ) === 0) rec.push(pl.pos, flagsOf(pl), pl.tether.active ? pl.tether.pivot : null);
    s.events.length = 0; if (p.i >= moves.length && ++tick > 1e6) break;
  }
  const r = { ok: s.finished && s.stats.recoveries === falls.length, time: s.time, stops: stop, rec }; s.free(); return r;
}

export async function flyMedals(id: LevelId) {
  await initPhysics();
  const c = entry(id)!, sim = BUILD[id]().sim, out: Record<string, string> = {}, moves = (id === 'course' ? routes.main : routes[id as 'climb' | 'storm' | 'reverse']) as Move[], starts = routes.pickUp[id as keyof typeof routes.pickUp];
  for (const medal of ['gold', 'silver', 'bronze'] as const) {
    const goal = c.medals[medal] - 0.25, slack = goal - fly(sim, moves, starts, [], []).time, few = medal === 'gold' ? 0 : Math.max(1, Math.round(slack / 15)); let tries = 0;
    search: for (let seed = 1; seed <= 260; seed++) {
      const r = rng(seed * 131 + medal.length), n = Math.max(0, few + (medal === 'gold' ? 0 : (seed % 3) - 1)), w = Array.from({ length: 30 }, () => 0.4 + r());
      const falls = Array.from({ length: n }, () => 2 + Math.floor(r() * (moves.length - 4))).sort((a, b) => a - b); let k = 1.2;
      for (let j = 0; j < 5; j++) {
        const f = fly(sim, moves, starts, w.map((x) => x * k), falls); tries++; if (!f.ok) break;
        if (Math.abs(f.time - goal) < 0.22) { out[medal] = await encodeRun({ level: id, time: f.time, ghost: f.rec.encode() }); console.log(id, medal, f.time.toFixed(2), `falls ${n}, rests ${f.stops} of ${(0.9 * k).toFixed(1)}s, ${tries} tries`); break search; }
        k += (goal - f.time) / (0.9 * Math.max(1, f.stops)); if (k < 0.1 || k > 7) break;
      }
    }
    if (!out[medal]) console.log('NO GHOST', id, medal, slack.toFixed(1), tries);
  }
  return out;
}
