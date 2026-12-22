// Plays the game in a real browser using only real input events (keyboard + mouse, or multi-touch).
// The scripted athlete decides what a person would try to do; this file presses the buttons.
// Needs Playwright and a dev server:  npx vite --port 4180 &  node tools/playtest.mjs keys main
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [mode = 'keys', route = 'main', shots = '', out = '.'] = process.argv.slice(2), touch = mode === 'touch', level = ['tutorial', 'climb', 'storm', 'reverse', 'daily'].includes(route) ? route : 'course';
const HZ = 40, at = shots ? shots.split(',').map(Number) : [], W = touch ? 844 : at.length ? 1280 : 420, H = touch ? 390 : at.length ? 720 : 240;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, deviceScaleFactor: at.length ? 2 : 1 }), p = await c.newPage(), errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// The virtual cursor has edges a captured one does not: hop back to the middle and hide that hop from the game.
// Automated Chrome warps its cursor back while captured (every move arrives with its opposite), so play through the uncaptured path.
await p.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('harness')); });
await p.addInitScript(() => addEventListener('mousemove', (e) => { if (window.hop) e.stopImmediatePropagation(); }, true));
if (!at.length) await p.addInitScript(() => { addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '.hud,.hud *{visibility:hidden!important;filter:none!important}' }))); localStorage['slingline.v1'] ??= JSON.stringify({ settings: { quality: 'low' } }); }); // logic runs do not need the expensive renderer
await p.goto('http://localhost:4180/'); await p.waitForFunction('window.game', null, { timeout: 60000 }); await p.waitForTimeout(600);
const press = async (go) => { const b = p.locator(`[data-go="${go}"]:visible`); await (touch ? b.tap() : b.click()); };
if (level !== 'tutorial' && level !== 'daily') await press('courses');
await press(`fly:${level}`);
await p.waitForFunction('game.state === "play"');
await p.evaluate(async ({ route, HZ, shots }) => {
  const g = window.game, { Pilot } = await import('/src/sim/pilot.ts'), R = await import('/tests/routes.ts');
  const D = await import('/src/world/levels/daily.ts'), moves = route === 'daily' ? [0, 1, 2, 3].flatMap((i) => R.dailyPiece(D.dailySpec(D.today()), i)) : R[route];
  const pilot = new Pilot(g.session, moves), frame = g.frame.bind(g); g.adapt = () => {}; g.frame = () => {};
  const comp = g.composer, draw = comp?.render.bind(comp), raw = g.renderer.render.bind(g.renderer), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let ms = performance.now(); g.last = ms;
  if (!shots) document.getElementById('view').style.opacity = 0; // nobody is watching: spare the software compositor
  window.want = (render) => {
    ms += 1000 / HZ; if (comp) comp.render = render ? draw : () => {}; g.renderer.render = render ? raw : () => {}; frame(ms);
    const s = g.session, pl = s.player; pilot.t += 1 / HZ; const m = moves[pilot.i];
    if (m && m.until(s, pilot.t)) { pilot.i++; pilot.t = 0; }
    // After a fall, resume the plan from the checkpoint, as a person would.
    if (s.checkpoint !== window.cp) { window.cp = s.checkpoint; window.cpStep = pilot.i + (pilot.i && moves[pilot.i]?.hold && moves[pilot.i].my !== -1 ? 1 : 0); } if (s.stats.recoveries !== window.rc) { if (window.rc !== undefined) { const near = moves.findIndex((q, j) => j >= window.cpStep && q.to.distanceTo(pl.pos) < 14); pilot.i = near < 0 ? window.cpStep : near; pilot.t = 0; } window.rc = s.stats.recoveries; }
    const i = pilot.input(), a = i.aimDir, on = pl.tether.active;
    // Look where a player would: at the socket while reaching for it, along travel otherwise.
    const yaw = i.tether && !on ? Math.atan2(-a.x, -a.z) : i.yaw, pitch = i.tether && !on ? Math.asin(a.y) : -0.1, k = i.yaw - g.rig.yaw, wait = i.my < 0 && !on ? 0 : 1, mx = wait * (-Math.sin(k) * i.my + Math.cos(k) * i.mx), my = wait * (Math.cos(k) * i.my + Math.sin(k) * i.mx); // stand still until the line is on, then draw
    return { state: g.state, t: s.time, f: -pl.pos.z, x: pl.pos.x, y: pl.pos.y, v: pl.speed, rec: s.stats.recoveries, dyaw: wrap(yaw - g.rig.yaw), dpitch: pitch - g.rig.pitch, mx, my, jump: i.jump,
      // People look first when lining up a slingshot, or when facing the wrong way.
      line: i.tether && (on || (i.my >= 0 && Math.abs(wrap(yaw - g.rig.yaw)) < 0.8) || pilot.t > 1.5 || Math.abs(wrap(yaw - g.rig.yaw)) + Math.abs(pitch - g.rig.pitch) < 0.16), tuck: i.tuck, open: i.open, on: on && (pl.tether.anchor?.id ?? 'line'), target: pl.target?.anchor.id, step: pilot.i };
  };
}, { route, HZ, shots });

const down = new Set(), key = async (k, on) => { if (on === down.has(k)) return; on ? down.add(k) : down.delete(k); await p.keyboard[on ? 'down' : 'up'](k); };
const btnState = {}, mouse = async (b2, on) => { if (!!btnState[b2] === on) return; btnState[b2] = on; await p.mouse[on ? 'down' : 'up']({ button: b2 }); };
let mxp = W / 2, myp = H / 2; const clampN = (v, n) => Math.max(-n, Math.min(n, v));
const cdp = await c.newCDPSession(p), pts = new Map(), boxes = {};
if (touch) for (const a of ['line', 'jump', 'dive', 'brake']) { const r = await p.locator(`[data-act="${a}"]`).boundingBox(); boxes[a] = [r.x + r.width / 2, r.y + r.height / 2]; }
const send = async (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, q]) => ({ x: q[0], y: q[1], id })) });
const finger = async (id, pos) => { const had = pts.has(id); if (!pos) { if (had) { const q = pts.get(id); pts.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: q[0], y: q[1], id }] }); } return; // CDP wants only the finger being lifted
    } if (had && Math.hypot(pos[0] - pts.get(id)[0], pos[1] - pts.get(id)[1]) < 0.7) return; pts.set(id, pos); await send(had ? 'touchMove' : 'touchStart'); };

const t0 = Date.now(); let last, n = 0, recSeen = 0, stepWas = -1, stepAt = 0; const seen = []; if (process.env.TRACE) { const push = seen.push.bind(seen); seen.push = (x) => { console.log(((Date.now() - t0) / 1000).toFixed(1), n, x); return push(x); }; }
for (; n < 110 * HZ; n++) {
  const shoot = at.length && last && last.t >= at[0]; last = await p.evaluate(`want(${!!shoot})`);
  if (shoot) { await p.waitForTimeout(80); await p.screenshot({ path: `${out}/${mode}-${route}-${at.shift()}.png` }); }
  if (last.rec > recSeen) { recSeen = last.rec; seen.push(`recovered at f${last.f.toFixed(0)} step ${last.step}`); if (recSeen > 2) break; }
  if (last.step !== stepWas) { if (process.env.TRACE) seen.push(`#${last.step} t${last.t.toFixed(1)} f${last.f.toFixed(0)} x${last.x.toFixed(0)} y${last.y.toFixed(0)} v${last.v.toFixed(0)}`); stepWas = last.step; stepAt = n; }
  if (process.env.FROM && last.step >= +process.env.FROM && n % 8 === 0) seen.push(`  ${last.t.toFixed(1)} #${last.step} f${last.f.toFixed(0)} x${last.x.toFixed(0)} y${last.y.toFixed(0)} v${last.v.toFixed(0)} ${last.on ? 'ON ' + last.on : last.line ? 'reach' : '-'} m${last.mx.toFixed(1)},${last.my.toFixed(1)} dy${last.dyaw.toFixed(2)} aim:${last.target ?? ''}`);
  if (last.state !== 'play') break;
  if (n - stepAt > 9 * HZ) { seen.push('stalled'); break; }
  const s = last;
  if (!touch) {
    await key('KeyW', s.my > 0.38); await key('KeyS', s.my < -0.38); await key('KeyD', s.mx > 0.38); await key('KeyA', s.mx < -0.38); await key('Space', s.jump); await key('ShiftLeft', s.tuck > 0.3); await mouse('right', s.open > 0.3);
    // Turn the view by moving the mouse, at a human rate.
    const dx = n % 2 ? 0 : clampN(-s.dyaw / 0.0021 * 0.5, 110), dy = n % 2 ? 0 : clampN(-s.dpitch / 0.0021 * 0.4, 80);
    if (mxp + dx < 70 || mxp + dx > W - 70 || myp + dy < 50 || myp + dy > H - 50) { await p.mouse.move(mxp, myp); await p.evaluate('window.hop = true'); mxp = W / 2; myp = H / 2; await p.mouse.move(mxp, myp); await p.evaluate('window.hop = false'); }
    if (Math.abs(dx) + Math.abs(dy) > 2) { mxp += dx; myp += dy; await p.mouse.move(mxp, myp); }
    await mouse('left', s.line);
  } else {
    const l = Math.hypot(s.mx, s.my) || 1; await finger(0, pts.has(0) ? [112 + (s.mx / l) * 50, 280 - (s.my / l) * 50] : [112, 280]);
    await finger(1, s.line ? [boxes.line[0], boxes.line[1] - (s.on ? (s.tuck - s.open) * 46 : 0)] : null);
    await finger(2, s.jump ? boxes.jump : !s.line && s.tuck > 0.3 ? boxes.dive : !s.line && s.open > 0.3 ? boxes.brake : null);
    // The same right thumb drags open sky when it is not on a button.
    const dx = clampN(-s.dyaw / 0.0052 * 0.3, 26), dy = clampN(-s.dpitch / 0.0052 * 0.25, 18);
    if (!s.line && Math.abs(dx) + Math.abs(dy) > 1 && !pts.has(2)) { const q = pts.get(3) ?? [560, 200]; const nx = q[0] + dx, ny = q[1] + dy; if (nx < 400 || nx > 680 || ny < 90 || ny > 330) await finger(3, null); else await finger(3, [nx, ny]); } else await finger(3, null);
  }
}
if (last.state === 'results') { await p.evaluate('game.frame = Object.getPrototypeOf(game).frame'); await p.waitForTimeout(1500); if (shots) await p.screenshot({ path: `${out}/${mode}-${route}-results.png` }); }
console.log(JSON.stringify({ mode, route, state: last.state, time: +last.t.toFixed(2), f: +last.f.toFixed(0), v: +last.v.toFixed(0), step: last.step, frames: n, msPerFrame: Math.round((Date.now() - t0) / n), seen, errors: errors.slice(0, 3) }));
if (last.state === 'results') { // instant retry must drop straight back into a live run
  const r = p.locator('.sheet .main'); console.log('results:', (await p.locator('.res .note').innerText()), '| button:', await r.innerText()); if (route !== 'tutorial') { touch ? await r.tap() : await r.click(); await p.waitForTimeout(300); console.log('retry ->', await p.evaluate('game.state + " ghost:" + !!game.play + " t=" + game.session.time.toFixed(2)')); }
}
await b.close();
