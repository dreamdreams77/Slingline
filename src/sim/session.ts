import { Vector3 } from 'three';
import { DT, TUNE } from '../core/tune';
import { clamp } from '../core/math';
import { G } from '../save/ghost';
import type { LevelSim } from '../world/types';
import { PhysicsWorld } from './physics';
import { Player, type SimEvent, type StepInput } from './player';

export interface RunStats { gates: number; clean: number; topSpeed: number; recoveries: number; peakFlow: number }

/** What a ghost needs to know about a moment of a run. */
export const flagsOf = (p: Player) => (p.grounded ? G.ground : 0) | (p.diving ? G.dive : 0) | (p.braking ? G.brake : 0) | (p.tether.active ? G.line : 0);

/** One attempt at one level: player, course rules, clock and flow. No rendering, no DOM. */
export class Session {
  phys: PhysicsWorld;
  player: Player;
  time = 0;
  /** The clock starts on the first movement, not on the menu click. */
  running = false;
  finished = false;
  checkpoint = 0;
  splits: number[] = [];
  gatesHit: boolean[];
  streak = 0;
  flow = 0;
  stats: RunStats = { gates: 0, clean: 0, topSpeed: 0, recoveries: 0, peakFlow: 0 };
  events: SimEvent[] = [];
  /** Repeat one section: start at this checkpoint, stop the clock at the next. */
  practice: number | null = null;
  sectionDone = false;
  private flowSpot = new Vector3(1e9, 0, 0);
  private prev = new Vector3();

  constructor(public level: LevelSim) {
    this.phys = new PhysicsWorld(level.colliders);
    this.player = new Player(level, this.phys);
    this.gatesHit = level.gates.map(() => false);
    this.restart();
  }

  restart() {
    this.time = 0; this.running = false; this.finished = false; this.checkpoint = this.practice ?? 0; this.splits = []; this.sectionDone = false;
    this.gatesHit.fill(false); this.streak = 0; this.flow = 0;
    this.stats = { gates: 0, clean: 0, topSpeed: 0, recoveries: 0, peakFlow: 0 };
    this.player.sockets.reset(); this.player.reset(this.level.checkpoints[this.checkpoint].spawn);
    this.prev.copy(this.player.pos);
  }

  recover() {
    if (this.practice !== null) { this.restart(); this.events.push({ type: 'recover' }); return; }
    this.player.reset(this.level.checkpoints[this.checkpoint].spawn);
    this.prev.copy(this.player.pos);
    this.flow *= 0.35; this.streak = 0; this.stats.recoveries++;
    this.events.push({ type: 'recover' });
  }

  step(inp: StepInput) {
    const p = this.player;
    if (!this.running && !this.finished && !this.sectionDone && (inp.mx || inp.my || inp.jump || inp.tether)) this.running = true;
    this.prev.copy(p.pos);
    p.flow = this.flow;
    p.step(inp, DT);
    if (this.running) this.time += DT;
    this.stats.topSpeed = Math.max(this.stats.topSpeed, p.speed);

    for (const e of p.events) {
      if (e.type === 'release' && e.quality > 0.3) { this.addFlow(0.2 * e.quality); if (e.quality > 0.6) this.stats.clean++; }
      if (e.type === 'land') { if (e.clean) this.addFlow(0.06); else this.flow *= 0.5; }
      if (e.type === 'sling') this.addFlow(0.18 * e.quality);
      if (e.type === 'linejump') this.addFlow(0.14 * e.quality);
      if (e.type === 'wallrun') this.addFlow(0.08);
      if (e.type === 'bonk') this.flow *= 0.6;
      this.events.push(e);
    }
    p.events.length = 0;

    this.gates();
    this.checkpoints();
    const idle = p.speed < TUNE.flow.idleSpeed;
    this.flow = clamp(this.flow - (idle ? TUNE.flow.idleDecay : TUNE.flow.decay) * DT);
    this.stats.peakFlow = Math.max(this.stats.peakFlow, this.flow);
    if (p.pos.y < this.level.checkpoints[this.checkpoint].killY && !this.finished) this.recover();
  }

  /** Flow only grows while covering new ground, so there is nothing to farm on the spot. */
  private addFlow(x: number) {
    if (this.player.pos.distanceTo(this.flowSpot) < TUNE.flow.minGap) return;
    this.flowSpot.copy(this.player.pos);
    this.flow = clamp(this.flow + x);
  }

  private crossed(pos: Vector3, dir: Vector3, radius: number) {
    const a = this.prev.clone().sub(pos), b = this.player.pos.clone().sub(pos);
    const da = a.dot(dir), db = b.dot(dir);
    if (!(da < 0 && db >= 0)) return false;
    return a.lerp(b, da / (da - db)).length() < radius;
  }

  private rearm: number[] = [];
  private gates() {
    if (this.level.loop) this.rearm.forEach((at, i) => { if (this.gatesHit[i] && this.time > at) { this.gatesHit[i] = false; this.events.push({ type: 'rearm', index: i }); } });
    this.level.gates.forEach((g, i) => {
      if (this.gatesHit[i] || !this.crossed(g.pos, g.dir, g.radius)) return;
      this.gatesHit[i] = true; this.rearm[i] = this.time + 5; this.streak++; this.stats.gates++;
      this.player.vel.addScaledVector(this.player.vel.clone().normalize(), TUNE.gateBoost);
      this.flow = clamp(this.flow + 0.14);
      this.events.push({ type: 'gate', index: i, streak: this.streak });
    });
  }

  private checkpoints() {
    const cps = this.level.checkpoints, i = this.checkpoint + 1;
    if (this.finished || this.sectionDone || i >= cps.length) return;
    if (!this.crossed(cps[i].pos, cps[i].dir, cps[i].radius)) return;
    if (this.practice !== null) {
      this.sectionDone = true; this.running = false; this.events.push({ type: 'section', index: this.practice, time: this.time }); return;
    }
    this.checkpoint = i; this.splits.push(this.time);
    if (this.level.finish && i === cps.length - 1) {
      this.finished = true; this.running = false;
      this.events.push({ type: 'finish', time: this.time });
    } else this.events.push({ type: 'checkpoint', index: i, time: this.time });
  }

  free() { this.phys.free(); }
}
