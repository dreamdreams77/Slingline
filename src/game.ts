import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Audio } from './audio/audio';
import { clamp } from './core/math';
import { DT } from './core/tune';
import { Input } from './input/input';
import { Sky, SUN, installFog } from './render/atmosphere';
import { Athlete, type AthleteState } from './render/athlete';
import { CameraRig } from './render/camera';
import { Fx } from './render/fx';
import { LevelView } from './render/levelView';
import { createMaterials, type Materials } from './render/materials';
import { TetherView } from './render/tetherView';
import { G, GHOST_HZ, GhostPlayer, GhostRecorder } from './save/ghost';
import { save } from './save/save';
import type { StepInput } from './sim/player';
import { Session } from './sim/session';
import { Ui, type Action, type Medal } from './ui/ui';
import { basis, type BuiltLevel } from './world/kit';
import { buildCourse } from './world/levels/course';
import { buildTutorial, buildYard } from './world/levels/training';

type LevelId = 'course' | 'tutorial' | 'yard';
type State = 'title' | 'play' | 'pause' | 'results';
const BUILD: Record<LevelId, () => BuiltLevel> = { course: buildCourse, tutorial: buildTutorial, yard: buildYard };

export class Game {
  state: State = 'title';
  session!: Session;
  private built!: BuiltLevel; private view!: LevelView; private id: LevelId = 'course';
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(66, 1, 0.12, 2600); rig = new CameraRig(this.cam);
  private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null; private sun = new THREE.DirectionalLight('#ffdcae', 4.4);
  private sky: Sky; private mats: Materials; private me: Athlete; private line: TetherView; private ghost: Athlete; private ghostLine: TetherView; private fx: Fx;
  private ui: Ui; private input: Input; private audio = new Audio();
  private rec = new GhostRecorder(); private play: GhostPlayer | null = null;
  private acc = 0; private now = 0; private last = 0; private prev = new THREE.Vector3(); private fadeT = 0; private tick = 0; private ratio = 1; private slow = 0; private fast = 0; private maxRatio = 1; private step = 0;
  private quality: number; private settingsFrom: State = 'title'; private finishT = 0;
  /** Test hook: lets automated playtests supply controls through the normal step. */
  override: (() => Partial<StepInput>) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const coarse = matchMedia('(pointer: coarse)').matches, q = save.data.settings.quality;
    this.quality = q === 'low' ? 0 : q === 'high' ? 1 : coarse ? 0 : 1;
    installFog();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality === 0, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 0.86;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.scene.fog = new THREE.FogExp2('#ffffff', 0.00135);
    this.sky = new Sky(this.quality); this.scene.add(this.sky.group);
    this.mats = createMaterials(this.quality);
    this.light();
    this.me = new Athlete(this.scene); this.line = new TetherView(this.scene); this.ghost = new Athlete(this.scene, true); this.ghostLine = new TetherView(this.scene, true); this.ghost.visible = false; this.fx = new Fx(this.scene);
    this.ui = new Ui(() => this.input?.touch ?? coarse); this.input = new Input(canvas, this.ui.pad);
    this.input.onLook = (x, y) => { if (this.state === 'play') this.rig.turn(x, y); };
    this.input.onTouchMode = () => this.ui.syncTouch();
    this.input.onCommand = (c) => { if (this.state !== 'play') return; if (c === 'pause') this.pause(); else if (c === 'recover') this.session.recover(); else this.begin(this.id); };
    this.ui.onAction = (a) => this.action(a); this.ui.onSetting = () => this.audio.levels();
    this.maxRatio = Math.min(devicePixelRatio || 1, this.quality ? 1.75 : 1.5); this.ratio = this.maxRatio;
    if (this.quality) this.post();
    addEventListener('resize', () => this.resize()); this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(); this.audio.suspend(); } });
    this.load('course'); this.toTitle();
  }

  private light() {
    const s = this.sun; s.castShadow = true; const sz = this.quality ? 2048 : 1024; s.shadow.mapSize.set(sz, sz); const c = s.shadow.camera, e = this.quality ? 62 : 46; c.left = c.bottom = -e; c.right = c.top = e; c.near = 10; c.far = 320; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.12;
    this.scene.add(s, s.target, new THREE.HemisphereLight('#9fd4f5', '#d8a878', 1.15));
    const env = new THREE.Scene(), sky = new Sky(0); env.add(sky.group.children[0].clone());
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(env, 0.02).texture; this.scene.environmentIntensity = 0.55; pm.dispose();
  }
  private post() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt); this.composer.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.0); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
  }
  private resize() { const w = innerWidth, hh = innerHeight; this.cam.aspect = w / hh; this.cam.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, hh, false); if (this.composer) { this.composer.setPixelRatio(this.ratio); this.composer.setSize(w, hh); } }

  // --- flow of the app ----------------------------------------------------------
  private load(id: LevelId) {
    if (this.session && this.id === id) return;
    if (this.view) { this.scene.remove(this.view.group); this.view.dispose(); this.session.free(); }
    this.id = id; this.built = BUILD[id](); this.view = new LevelView(this.built.sim, this.built.kit, this.mats); this.scene.add(this.view.group); this.session = new Session(this.built.sim);
  }
  private toTitle() { this.load('course'); this.state = 'title'; this.input.active = false; this.input.unlock(); this.input.release(); this.ghost.visible = false; this.ghostLine.hide(); this.view.resetGates(); this.fx.clear(); this.ui.clear(); this.ui.showTitle(this.built.sim.medals!); this.me.snap(new THREE.Vector3(1, 1, -84)); }
  begin(id: LevelId) {
    this.load(id); const s = this.session; s.restart(); s.events.length = 0; this.view.resetGates(); this.fx.clear(); this.line.hide(); this.ghostLine.hide(); this.rec.clear(); this.tick = 0; this.acc = 0; this.finishT = 0; this.ui.clear();
    const best = save.data.best[id]; this.play = null; if (best?.ghost && save.data.settings.ghost && id === 'course') try { this.play = new GhostPlayer(best.ghost); } catch { /* unreadable ghost */ }
    this.ghost.visible = false; this.respawnView(); this.state = 'play'; this.input.release(); this.input.active = true; this.ui.show('play'); this.input.lock();
  }
  private respawnView() { const cp = this.built.sim.checkpoints[this.session.checkpoint]; this.prev.copy(this.session.player.pos); this.rig.snap(this.session.player.pos, cp.yaw); this.me.snap(this.session.player.pos); }
  private pause() { if (this.state !== 'play') return; this.state = 'pause'; this.input.active = false; this.input.release(); this.input.unlock(); this.ui.showPause(this.built.sim.name); }
  private action(a: Action) {
    this.audio.start(); this.audio.ui();
    if (a === 'course' || a === 'tutorial' || a === 'yard') this.begin(a);
    else if (a === 'restart') this.begin(this.id);
    else if (a === 'resume') { this.state = 'play'; this.input.active = true; this.ui.show('play'); this.input.lock(); }
    else if (a === 'settings') { this.settingsFrom = this.state; this.ui.showSettings(); }
    else if (a === 'back') { if (this.settingsFrom === 'title') this.ui.showTitle(this.built.sim.medals!); else this.ui.showPause(this.built.sim.name); }
    else if (a === 'quit') this.toTitle();
  }

  private results() {
    const s = this.session, m = s.level.medals, t = s.time, old = save.data.best[this.id], medal: Medal = !m ? 'none' : t <= m.gold ? 'gold' : t <= m.silver ? 'silver' : t <= m.bronze ? 'bronze' : 'none';
    if (this.id === 'tutorial') save.data.learned = true;
    if (!old || t < old.time) save.data.best[this.id] = { time: t, splits: [...s.splits], ghost: this.id === 'course' ? this.rec.encode() : undefined };
    save.write(); this.state = 'results'; this.input.active = false; this.input.release(); this.input.unlock();
    // The section you just cleared is named by the checkpoint that opened it.
    const names = s.level.checkpoints.slice(0, -1).map((c, i) => (i ? c.name : 'The Cradle'));
    this.ui.showResults({ level: s.level.name, time: t, medal, prev: old?.time ?? null, splits: s.splits, prevSplits: old?.splits ?? null, names, stats: s.stats, medals: m, totalGates: s.level.gates.length });
  }

  // --- frame ----------------------------------------------------------------------
  frame(ms: number) {
    const raw = Math.min(0.25, Math.max(0, (ms - this.last) / 1000)); this.last = ms; const dt = Math.min(raw, 1 / 20); this.now += dt; this.adapt(raw);
    if (this.state === 'title') this.titleShot(dt);
    else {
      if (this.state === 'play') { this.simulate(dt); this.present(dt); }
      else if (this.state === 'results') { this.present(dt); }
      if (this.state !== 'play') this.audio.update(0, 0, false, 0, false);
    }
    this.view.update(this.now); this.sky.update(this.now, this.cam.position);
    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.cam);
  }

  private inputStep(): StepInput {
    const c = this.input.read(), r = this.rig;
    return { mx: c.mx, my: c.my, yaw: r.yaw, aimOrigin: this.cam.position, aimDir: r.dir(), jump: c.jump, tether: c.tether, tuck: c.tuck, open: c.open, assist: this.input.touch ? 1.55 : 1, ...this.override?.() };
  }

  private simulate(dt: number) {
    const s = this.session, p = s.player; if (s.finished) { this.finishT += dt; if (this.finishT > 1.15) { this.results(); return; } dt *= 0.35; }
    this.acc += dt;
    while (this.acc >= DT) {
      this.prev.copy(p.pos); const inp = this.inputStep(); if (s.finished) { inp.tether = false; inp.tuck = 0; inp.open = 0.5; } s.step(inp); this.acc -= DT;
      if (s.running && ++this.tick % (120 / GHOST_HZ) === 0) this.rec.push(p.pos, (p.grounded ? G.ground : 0) | (p.diving ? G.dive : 0) | (p.braking ? G.brake : 0) | (p.tether.active ? G.line : 0), p.tether.active ? p.tether.pivot : null);
      this.events();
    }
  }

  private events() {
    const s = this.session, p = s.player, a = this.audio;
    for (const e of s.events.splice(0)) switch (e.type) {
      case 'attach': a.attach(); this.line.fire(); this.fx.attach(p.tether.nodes[0].p); break;
      case 'whiff': a.whiff(); break;
      case 'wrap': a.wrap(); break;
      case 'jump': a.jump(); this.fx.dust(p.pos, p.vel, 6); break;
      case 'vault': a.step(); break;
      case 'release':
        a.release(e.quality); if (e.quality > 0.25) this.fx.burst(this.me.hand, p.vel, e.quality);
        if (e.quality > 0.85) this.ui.call('Perfect line', 'var(--gold)'); else if (e.quality > 0.6) this.ui.call('Clean', 'var(--line)');
        if (e.quality > 0.7) { this.me.flourish([0, 1, -1][this.step++ % 3]); this.rig.kick(0.35); } break;
      case 'land': a.land(e.impact, e.clean); this.fx.dust(p.pos, p.vel, clamp(e.impact, 5, 24)); this.rig.kick(clamp(e.impact / 45)); if (!e.clean) this.ui.call('Heavy', 'var(--cream)'); break;
      case 'bonk': a.bonk(); this.rig.kick(0.7); this.fx.dust(p.pos, p.vel, 14); break;
      case 'gate': { const g = s.level.gates[e.index], [x, y] = basis(g.dir); a.gate(e.streak); this.view.hitGate(e.index, this.now); this.fx.gate(g.pos, g.radius, x, y); break; }
      case 'rearm': this.view.rearmGate(e.index); break;
      case 'checkpoint': { a.checkpoint(); const b = save.data.best[this.id]?.splits[e.index - 1]; this.ui.split(s.level.checkpoints[e.index].name, e.time, this.id === 'course' && b !== undefined ? e.time - b : null); break; }
      case 'finish': a.finish(); this.ui.call('Finish', 'var(--gold)'); for (let i = 0; i < 3; i++) this.fx.burst(p.pos, p.vel, 1); break;
      case 'recover': a.recover(); this.fadeT = 1; this.line.hide(); this.respawnView(); break;
    }
  }

  private present(dt: number) {
    const s = this.session, p = s.player, set = save.data.settings, pos = this.prev.clone().lerp(p.pos, clamp(this.acc / DT)), t = p.tether, hand = pos.clone().setY(pos.y + 0.75), dir = t.active ? t.pivot.clone().sub(hand).normalize() : null;
    const flat = Math.hypot(p.vel.x, p.vel.z), facing = flat > 1.2 ? Math.atan2(-p.vel.x, -p.vel.z) : this.rig.yaw, live = this.state === 'play';
    this.rig.update(pos, p.vel, { grounded: p.grounded, line: dir, assist: Math.max(set.assist, this.input.touch ? 0.35 : 0) * (this.input.touch ? 1.5 : 0.75), motion: set.motion, shake: set.shake }, this.session.phys, dt);
    const beat = this.me.step; this.me.update({ pos, vel: p.vel, facing, grounded: p.grounded, diving: p.diving, braking: p.braking, reel: this.input.read().tuck, line: dir, tension: t.tension } satisfies AthleteState, dt, this.now);
    if (this.me.step !== beat && p.grounded && live) { this.audio.step(); if (flat > 9) this.fx.dust(pos, p.vel, 1); }
    if (t.active) this.line.update(t.nodes.map((n) => n.p), this.me.hand, Math.max(0, t.live - t.pivot.distanceTo(p.hand)), t.tension, dt, this.now); else this.line.update(null, this.me.hand, 0, 0, dt, this.now);
    if (live && !p.grounded && p.speed > 20 && Math.random() < dt * 60 * (0.3 + s.flow)) this.fx.trail(pos, p.vel, s.flow);
    this.fx.update(dt, p.vel, set.motion); this.runGhost(dt); this.follow(pos);
    if (!live) return;
    this.audio.update(p.speed, t.tension, !p.grounded, s.flow, true);
    const timed = s.level.finish; this.ui.time(timed ? s.time : null, timed ? s.level.checkpoints[s.checkpoint].name === 'Start' ? 'The Cradle' : s.level.checkpoints[s.checkpoint].name : s.level.name);
    let mark = null; if (p.target && !t.active) { const v = p.target.point.clone().project(this.cam); if (v.z < 1) mark = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }
    this.ui.meters(p.speed, t.tension, t.charge, s.flow, this.now, mark); this.ui.lesson(s.level.lessons.find((l) => l.pos.distanceTo(pos) < l.radius) ?? null);
    this.fadeT = Math.max(0, this.fadeT - dt * 2.6); this.ui.fade(this.fadeT * this.fadeT); this.ui.update(dt);
  }

  private runGhost(dt: number) {
    const f = this.play && this.session.running ? this.play.at(this.session.time) : null, near = f && f.pos.distanceTo(this.session.player.pos) < 2.2; this.ghost.visible = !!f && !near;
    if (!f) { this.ghostLine.hide(); return; }
    const line = f.pivot ? f.pivot.clone().sub(f.pos).normalize() : null, flat = Math.hypot(f.vel.x, f.vel.z); this.ghostYaw = flat > 1 ? Math.atan2(-f.vel.x, -f.vel.z) : this.ghostYaw;
    this.ghost.update({ pos: f.pos, vel: f.vel, facing: this.ghostYaw, grounded: !!(f.flags & G.ground), diving: !!(f.flags & G.dive), braking: !!(f.flags & G.brake), reel: 0, line, tension: line ? 0.5 : 0 }, dt, this.now);
    if (f.pivot && !near) this.ghostLine.update([f.pivot], this.ghost.hand, 0, 0.2, dt, this.now); else this.ghostLine.hide();
  }
  private ghostYaw = 0;

  /** Keeps the shadow frustum on the athlete, snapped to texels so edges do not crawl. */
  private follow(p: THREE.Vector3) {
    const c = p.clone().addScaledVector(this.rig.dir().setY(0), this.quality ? 26 : 16), s = this.sun, texel = (s.shadow.camera.right * 2) / s.shadow.mapSize.x, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), SUN), l = c.applyQuaternion(q.clone().invert());
    l.x = Math.round(l.x / texel) * texel; l.y = Math.round(l.y / texel) * texel; l.applyQuaternion(q); s.target.position.copy(l); s.position.copy(l).addScaledVector(SUN, 170);
  }

  private titleShot(dt: number) {
    // The athlete hangs in the Cradle's first arch, swinging on the same line you are about to use.
    const t = this.now, port = innerWidth < innerHeight, amp = port ? 0.24 : 0.62, A = new THREE.Vector3(0, 18, -84), L = 13.2, a = amp * Math.sin(t * 1.12), w = amp * 1.12 * Math.cos(t * 1.12), dir = new THREE.Vector3(Math.sin(a) * 0.86, -Math.cos(a), -Math.sin(a) * 0.5).normalize(), pos = A.clone().addScaledVector(dir, L), vel = new THREE.Vector3(0.86, 0, -0.5).multiplyScalar(w * L);
    const line = dir.clone().negate();
    this.me.update({ pos, vel, facing: -1, grounded: false, diving: false, braking: false, reel: 0, line, tension: 0.55 }, dt, t); this.line.fire(); this.line.update([A, A.clone().addScaledVector(dir, 0.02)], this.me.hand, 0, 0.35, dt, t);
    const k = t * 0.05, eye = new THREE.Vector3(-3.4 + Math.sin(k) * 1.2, 3.4 + Math.sin(k * 1.7) * 0.4, -76.6), look = new THREE.Vector3(port ? 0 : -3.6, port ? 2.4 : 5.9, -86); this.cam.position.copy(eye); this.cam.fov = port ? 78 : 58; this.cam.updateProjectionMatrix(); this.cam.lookAt(look); this.cam.updateMatrixWorld();
    this.rig.yaw = 0; this.follow(new THREE.Vector3(0, 0, -84)); this.fx.update(dt, new THREE.Vector3(), 0);
  }

  /** Dynamic resolution: trades pixels, never physics, for a steady frame. */
  private adapt(dt: number) {
    if (dt > 1 / 50) { this.slow += dt; this.fast = 0; } else { this.fast += dt; this.slow = Math.max(0, this.slow - dt * 2); }
    if (this.slow > 0.9 && this.ratio > 0.62) { this.ratio = Math.max(0.6, this.ratio * 0.84); this.slow = 0; this.resize(); }
    else if (this.fast > 9 && this.ratio < this.maxRatio) { this.ratio = Math.min(this.maxRatio, this.ratio * 1.1); this.fast = 0; this.resize(); }
  }
  /** Test hook. */ get info() { return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, ratio: this.ratio }; }
}
