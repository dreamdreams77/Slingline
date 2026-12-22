import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Audio } from './audio/audio';
import { clamp, formatTime } from './core/math';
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
import { MEDAL_GHOSTS } from './save/medalGhosts';
import { save } from './save/save';
import { decodeRun, encodeRun, type SharedRun } from './save/share';
import type { StepInput } from './sim/player';
import { flagsOf, Session } from './sim/session';
import { install } from './ui/install';
import { Ui } from './ui/ui';
import { basis, type BuiltLevel } from './world/kit';
import { BUILD, DAILY_SECTIONS, entry, type LevelId } from './world/catalog';
import { today } from './world/levels/daily';

type State = 'title' | 'play' | 'pause' | 'results';
interface RunPlan { practice?: number; day?: string }
const medalFor = (t: number, m?: { gold: number; silver: number; bronze: number }) => (!m ? 'none' : t <= m.gold ? 'gold' : t <= m.silver ? 'silver' : t <= m.bronze ? 'bronze' : 'none');

export class Game {
  state: State = 'title';
  session!: Session;
  private built!: BuiltLevel; private view!: LevelView; private id: LevelId = 'course'; private day = ''; private plan: RunPlan = {}; private rival: SharedRun | null = null; private shareText = ''; private sectionT = 0;
  private hemi = new THREE.HemisphereLight('#9fd4f5', '#d8a878', 1.15);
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
    this.input.onCommand = (c) => { if (this.state !== 'play') return; if (c === 'pause') this.pause(); else if (c === 'recover') this.session.recover(); else this.begin(this.id, this.plan); };
    this.ui.onAction = (a) => this.action(a); this.ui.onSetting = () => this.audio.levels();
    this.maxRatio = Math.min(devicePixelRatio || 1, this.quality ? 1.75 : 1.5); this.ratio = this.maxRatio;
    if (this.quality) this.post();
    addEventListener('resize', () => this.resize()); this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(); this.audio.suspend(); } });
    this.load('course'); this.toTitle(); void this.challenge(location.hash);
    addEventListener('hashchange', () => void this.challenge(location.hash));
  }

  private light() {
    const s = this.sun; s.castShadow = true; const sz = this.quality ? 2048 : 1024; s.shadow.mapSize.set(sz, sz); const c = s.shadow.camera, e = this.quality ? 62 : 46; c.left = c.bottom = -e; c.right = c.top = e; c.near = 10; c.far = 320; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.12;
    this.scene.add(s, s.target, this.hemi);
    const env = new THREE.Scene(), sky = new Sky(0); env.add(sky.group.children[0].clone());
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(env, 0.02).texture; this.scene.environmentIntensity = 0.55; pm.dispose();
  }
  private post() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt); this.composer.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.0); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
  }
  private resize() { const w = innerWidth, hh = innerHeight; this.cam.aspect = w / hh; this.cam.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, hh, false); if (this.composer) { this.composer.setPixelRatio(this.ratio); this.composer.setSize(w, hh); } }

  // --- flow of the app ----------------------------------------------------------
  private load(id: LevelId, day = '') {
    if (this.session && this.id === id && this.day === day) return;
    if (this.view) { this.scene.remove(this.view.group); this.view.dispose(); this.session.free(); }
    this.id = id; this.day = day; this.built = BUILD[id](day || undefined); this.view = new LevelView(this.built.sim, this.built.kit, this.mats); this.scene.add(this.view.group); this.session = new Session(this.built.sim);
    const w = this.built.sim.storm ?? 0; this.sky.storm.value = w; (this.scene.fog as THREE.FogExp2).density = 0.00135 + 0.0004 * w;
    this.sun.intensity = 4.4 - 1.3 * w; this.sun.color.set('#ffdcae').lerp(new THREE.Color('#ffb184'), w); this.hemi.intensity = 1.15 - 0.2 * w; this.scene.environmentIntensity = 0.55 - 0.2 * w;
  }
  /** What a run on this level is filed under when it is saved or shared. */
  private get code() { return this.id === 'daily' ? `daily-${this.day}` : this.id; }
  private get best() { const b = save.data.best[this.id]; return b && (this.id !== 'daily' || b.day === this.day) ? b : undefined; }
  private get sections() { return this.id === 'daily' ? DAILY_SECTIONS : entry(this.id)?.sections ?? []; }
  private toTitle() { this.load('course'); this.rival = null; this.plan = {}; this.state = 'title'; this.input.active = false; this.input.unlock(); this.input.release(); this.ghost.visible = false; this.ghostLine.hide(); this.view.resetGates(); this.fx.clear(); this.ui.clear(); this.ui.showTitle(); this.me.snap(new THREE.Vector3(1, 1, -84)); }
  begin(id: LevelId, plan: RunPlan = {}) {
    this.load(id, id === 'daily' ? plan.day ?? today() : ''); this.plan = plan; if (this.rival && this.rival.level !== this.code) this.rival = null;
    const s = this.session; s.practice = plan.practice ?? null; this.sectionT = 0; this.shareText = ''; s.restart(); s.events.length = 0; this.view.resetGates(); this.fx.clear(); this.line.hide(); this.ghostLine.hide(); this.rec.clear(); this.tick = 0; this.acc = 0; this.finishT = 0; this.ui.clear();
    void this.pickGhost();
    this.ghost.visible = false; this.respawnView(); this.state = 'play'; this.input.release(); this.input.active = true; this.ui.show('play'); this.input.lock();
  }
  /** Someone's shared run first, then whoever the settings ask for. Unpacking takes a few milliseconds, so it may join just after the start. */
  private async pickGhost() {
    const turn = ++this.ghostTurn; this.play = null; this.ghost.tint(null); if (this.plan.practice !== undefined) return;
    const set = save.data.settings.ghost, best = this.best, medals = this.built.sim.medals, pack = MEDAL_GHOSTS[this.id];
    let who = 'Racing them', time = this.rival?.time ?? 0, ghost = this.rival?.ghost, medal: 'gold' | 'silver' | 'bronze' | null = null;
    if (!ghost) {
      if (set === 'off' || !medals) return;
      const won = best ? medalFor(best.time, medals) : 'none';
      if (pack && set !== 'best') medal = set !== 'next' ? set : won === 'none' ? 'bronze' : won === 'bronze' ? 'silver' : won === 'silver' ? 'gold' : null;
      if (medal) { const run = await decodeRun(pack[medal]); if (turn !== this.ghostTurn || !run) return; ghost = run.ghost; time = run.time; who = `Racing ${medal}`; this.ghost.tint(medal); }
      else { ghost = best?.ghost; time = best?.time ?? 0; who = 'Racing your best'; }
    }
    if (ghost) try { this.play = new GhostPlayer(ghost); this.ui.split(who, time, null); } catch { /* unreadable ghost */ }
  }
  private ghostTurn = 0;
  private respawnView() { const cp = this.built.sim.checkpoints[this.session.checkpoint]; this.prev.copy(this.session.player.pos); this.rig.snap(this.session.player.pos, cp.yaw); this.me.snap(this.session.player.pos); }
  private pause() { if (this.state !== 'play') return; this.state = 'pause'; this.input.active = false; this.input.release(); this.input.unlock(); this.pauseSheet(); }
  private pauseSheet() { const n = this.session.practice ?? this.session.checkpoint; this.ui.showPause({ name: this.built.sim.name, section: this.sections[n] ?? null, index: n, practising: this.session.practice !== null }); }
  private action(a: string) {
    this.audio.start(); this.audio.ui(); const [verb, arg = '', n = ''] = a.split(':');
    if (verb === 'fly') { this.rival = null; this.begin(arg as LevelId); }
    else if (verb === 'section') this.begin(arg ? (arg as LevelId) : this.id, { practice: +n, day: this.day || undefined });
    else if (verb === 'whole') this.begin(this.id, { day: this.day || undefined });
    else if (verb === 'restart') this.begin(this.id, this.plan);
    else if (verb === 'resume') { this.state = 'play'; this.input.active = true; this.ui.show('play'); this.input.lock(); }
    else if (verb === 'courses') this.ui.showCourses();
    else if (verb === 'settings') { this.settingsFrom = this.state; this.ui.showSettings(); }
    else if (verb === 'back') { if (this.settingsFrom === 'title') this.ui.showTitle(); else this.pauseSheet(); }
    else if (verb === 'title') { if (this.state === 'title') this.ui.showTitle(); else this.toTitle(); }
    else if (verb === 'race' && this.rival) this.race();
    else if (verb === 'code') void this.challenge(this.ui.codeText(), true);
    else if (verb === 'share') this.share();
    else if (verb === 'install') void install().then(() => this.ui.showSettings());
    else if (verb === 'quit') this.toTitle();
  }

  // --- racing someone else ----------------------------------------------------------
  /** A run arrives as a link or a pasted code. Nothing is fetched; the text is the run. */
  private async challenge(text: string, typed = false) {
    if (!typed && !/^#g=/.test(text)) return;
    const run = await decodeRun(text), daily = /^daily-(.+)$/.exec(run?.level ?? '');
    if (!run || !(daily || entry(run.level as LevelId))) { if (typed) this.ui.codeError(); return; }
    if (this.state !== 'title') { if (this.state === 'play') this.pause(); this.toTitle(); }
    this.rival = run; this.ui.showChallenge(daily ? `Daily Line, ${daily[1]}` : entry(run.level as LevelId)!.name, run.time);
  }
  private race() { const d = /^daily-(.+)$/.exec(this.rival!.level); this.begin(d ? 'daily' : (this.rival!.level as LevelId), { day: d?.[1] }); }
  private async prepareShare(run: SharedRun) {
    const code = await encodeRun(run); let top = false; try { top = window.top === window; } catch { /* framed */ }
    // Inside a frame the page's own address is not one anybody else can open, so hand over the bare code.
    this.shareText = top && /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}#g=${code}` : code; this.ui.shareReady();
  }
  private share() {
    const t = this.shareText; if (!t) return; const link = t.startsWith('http');
    const copied = navigator.clipboard?.writeText(t); if (copied) copied.then(() => this.ui.shared(link), () => this.ui.shareManual(t)); else this.ui.shareManual(t);
  }

  private results() {
    const s = this.session, m = s.level.medals, t = s.time, was = this.best, old = was?.splits.length === s.splits.length ? was : undefined, /* a longer level than last time starts afresh */ rival = this.rival?.time ?? null, ghost = m ? this.rec.encode() : undefined;
    if (this.id === 'tutorial') save.data.learned = true;
    if (!old || t < old.time) save.data.best[this.id] = { time: t, splits: [...s.splits], ghost, day: this.day || undefined };
    save.write(); this.state = 'results'; this.input.active = false; this.input.release(); this.input.unlock();
    this.ui.showResults({ level: s.level.name, time: t, medal: medalFor(t, m), prev: old?.time ?? null, splits: s.splits, prevSplits: old?.splits ?? null, names: this.sections, stats: s.stats, medals: m, totalGates: s.level.gates.length, rival });
    if (ghost) void this.prepareShare({ level: this.code, time: t, ghost });
  }

  /** One section, over and over: the clock stops at the next checkpoint and you are straight back at the start of it. */
  private sectionEnd(i: number, t: number) {
    const store = this.sectionBests, was = store[i] ?? null;
    if (was === null || t < was) { store[i] = t; save.write(); }
    this.ui.split(this.sections[i] ?? '', t, was === null ? null : t - was); this.audio.checkpoint(); if (was !== null && t < was) this.ui.call('Best yet', 'var(--gold)'); this.sectionT = 1.1;
  }
  /** Daily sections only matter today, so they live in memory; the rest are saved. */
  private get sectionBests() { if (this.id !== 'daily') return (save.data.sections[this.id] ??= []); if (this.dailyBests.day !== this.day) this.dailyBests = { day: this.day, t: [] }; return this.dailyBests.t; }
  private dailyBests: { day: string; t: (number | null)[] } = { day: '', t: [] };

  // --- frame ----------------------------------------------------------------------
  frame(ms: number) {
    const raw = Math.min(0.25, Math.max(0, (ms - this.last) / 1000)); this.last = ms; const dt = Math.min(raw, 1 / 20); this.now += dt; this.adapt(raw);
    if (this.state === 'title') this.titleShot(dt);
    else {
      if (this.state === 'play') { this.simulate(dt); this.present(dt); }
      else if (this.state === 'results') { this.present(dt); }
      if (this.state !== 'play') this.audio.update(0, 0, false, 0, false);
    }
    this.view.update(this.now, this.session.player.sockets); this.sky.update(this.now, this.cam.position);
    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.cam);
  }

  private inputStep(): StepInput {
    const c = this.input.read(), r = this.rig;
    return { mx: c.mx, my: c.my, yaw: r.yaw, aimOrigin: this.cam.position, aimDir: r.dir(), jump: c.jump, tether: c.tether, tuck: c.tuck, open: c.open, assist: this.input.touch ? 1.55 : 1, ...this.override?.() };
  }

  private simulate(dt: number) {
    const s = this.session, p = s.player; if (s.finished) { this.finishT += dt; if (this.finishT > 1.15) { this.results(); return; } dt *= 0.35; }
    if (s.sectionDone && (this.sectionT -= dt) <= 0) { this.begin(this.id, this.plan); return; }
    this.acc += dt;
    while (this.acc >= DT) {
      this.prev.copy(p.pos); const inp = this.inputStep(); if (s.finished || s.sectionDone) { inp.tether = false; inp.tuck = 0; inp.open = 0.5; } s.step(inp); this.acc -= DT;
      if (s.running && s.practice === null && ++this.tick % (120 / GHOST_HZ) === 0) this.rec.push(p.pos, flagsOf(p), p.tether.active ? p.tether.pivot : null);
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
      case 'plant': a.plant(); this.line.fire(); break;
      case 'sling': a.sling(e.quality); this.fx.dust(p.pos, p.vel, 18); this.fx.burst(this.me.hand, p.vel, e.quality); this.rig.kick(0.3 + 0.4 * e.quality); if (e.quality > 0.9) { this.ui.call('Full draw', 'var(--gold)'); this.me.flourish(0); } break;
      case 'linejump': a.lineJump(e.quality); this.fx.burst(this.me.hand, p.vel, e.quality * 0.7); if (e.quality > 0.6) this.ui.call('Line jump', 'var(--line)'); this.me.flourish([1, -1][this.step++ % 2]); break;
      case 'wallrun': a.wall(); this.fx.dust(p.pos, p.vel, 8); break;
      case 'walljump': a.jump(); this.fx.dust(p.pos, p.vel, 10); this.rig.kick(0.15); break;
      case 'snap': a.snap(); this.fx.attach(p.hand); this.rig.kick(0.25); this.ui.call('Gone', 'var(--gold)'); break;
      case 'section': this.sectionEnd(e.index, e.time); break;
      case 'land': a.land(e.impact, e.clean); this.fx.dust(p.pos, p.vel, clamp(e.impact, 5, 24)); this.rig.kick(clamp(e.impact / 45)); if (!e.clean) this.ui.call('Heavy', 'var(--cream)'); break;
      case 'bonk': a.bonk(); this.rig.kick(0.7); this.fx.dust(p.pos, p.vel, 14); break;
      case 'gate': { const g = s.level.gates[e.index], [x, y] = basis(g.dir); a.gate(e.streak); this.view.hitGate(e.index, this.now); this.fx.gate(g.pos, g.radius, x, y); break; }
      case 'rearm': this.view.rearmGate(e.index); break;
      case 'checkpoint': { a.checkpoint(); const b = this.best?.splits[e.index - 1]; this.ui.split(this.sections[e.index] ?? s.level.checkpoints[e.index].name, e.time, b !== undefined && s.level.medals ? e.time - b : null); break; }
      case 'finish': a.finish(); this.ui.call('Finish', 'var(--gold)'); for (let i = 0; i < 3; i++) this.fx.burst(p.pos, p.vel, 1); break;
      case 'recover': a.recover(); if (s.practice !== null) this.view.resetGates(); this.fadeT = 1; this.line.hide(); this.respawnView(); break;
    }
  }

  private present(dt: number) {
    const s = this.session, p = s.player, set = save.data.settings, pos = this.prev.clone().lerp(p.pos, clamp(this.acc / DT)), t = p.tether, hand = pos.clone().setY(pos.y + 0.75), dir = t.active ? t.pivot.clone().sub(hand).normalize() : null;
    const flat = Math.hypot(p.vel.x, p.vel.z), facing = p.planted && dir ? Math.atan2(-dir.x, -dir.z) : flat > 1.2 ? Math.atan2(-p.vel.x, -p.vel.z) : this.rig.yaw, live = this.state === 'play';
    this.rig.update(pos, p.vel, { grounded: p.grounded, line: dir, assist: Math.max(set.assist, this.input.touch ? 0.35 : 0) * (this.input.touch ? 1.5 : 0.75), motion: set.motion, shake: set.shake, wall: p.wall, planted: p.planted }, this.session.phys, dt);
    const beat = this.me.step; this.me.update({ pos, vel: p.vel, facing, grounded: p.grounded, diving: p.diving, braking: p.braking, reel: this.input.read().tuck, line: dir, tension: t.tension, planted: p.planted, wall: p.wall } satisfies AthleteState, dt, this.now);
    if (this.me.step !== beat && (p.grounded || p.wall) && live) { this.audio.step(); if (flat > 9) this.fx.dust(pos, p.vel, 1); }
    if (t.active) this.line.update(t.nodes.map((n) => n.p), this.me.hand, Math.max(0, t.live - t.pivot.distanceTo(p.hand)), t.tension, dt, this.now); else this.line.update(null, this.me.hand, 0, 0, dt, this.now);
    if (live && !p.grounded && p.speed > 20 && Math.random() < dt * 60 * (0.3 + s.flow)) this.fx.trail(pos, p.vel, s.flow);
    this.fx.update(dt, p.vel, set.motion); this.runGhost(dt); this.follow(pos);
    if (!live) return;
    this.audio.update(p.speed, t.tension, !p.grounded, s.flow, true);
    const timed = s.level.finish, sb = s.practice !== null ? this.sectionBests[s.practice] : null; this.ui.time(timed ? s.time : null, s.practice !== null ? `${this.sections[s.practice]}${sb ? `, best ${formatTime(sb)}` : ', practice'}` : timed ? (this.sections[s.checkpoint] ?? s.level.checkpoints[s.checkpoint].name) : s.level.name);
    let mark = null; if (p.target && !t.active) { const v = p.target.point.clone().project(this.cam); if (v.z < 1) mark = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }
    this.ui.meters(p.speed, t.tension, t.charge, s.flow, this.now, mark); // Courses explain a new piece until you have finished them once.
    this.ui.lesson(s.level.medals && this.best ? null : s.level.lessons.find((l) => l.pos.distanceTo(pos) < l.radius) ?? null);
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
