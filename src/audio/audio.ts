import { clamp } from '../core/math';
import { save } from '../save/save';

/** Every sound is synthesised here at runtime: no samples, nothing to license. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private verb!: ConvolverNode;
  private noise!: AudioBuffer;
  private wind!: { g: GainNode; f: BiquadFilterNode; hi: GainNode; hf: BiquadFilterNode }; private hum!: { g: GainNode; o: OscillatorNode[]; f: BiquadFilterNode };
  private next = 0; private beat = 0; private energy = 0;

  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx; this.master = c.createGain(); const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; this.master.connect(lim).connect(c.destination);
    this.sfx = c.createGain(); this.music = c.createGain(); this.sfx.connect(this.master); this.music.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.4; this.verb.connect(vg).connect(this.master);

    const loop = (type: BiquadFilterType, q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.sfx); s.start(0, Math.random()); return { f, g }; };
    const lo = loop('lowpass', 0.7), hi = loop('bandpass', 1.6); this.wind = { g: lo.g, f: lo.f, hi: hi.g, hf: hi.f };
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = c.createGain(); g.gain.value = 0; f.connect(g).connect(this.sfx);
    const o = [1, 1.503, 2.01].map((m, i) => { const x = c.createOscillator(); x.type = i ? 'triangle' : 'sawtooth'; x.frequency.value = 70 * m; const a = c.createGain(); a.gain.value = [0.3, 0.4, 0.18][i]; x.connect(a).connect(f); x.start(); return x; });
    this.hum = { g, o, f }; this.next = c.currentTime + 0.3; this.levels();
  }
  suspend() { void this.ctx?.suspend(); }
  levels() { if (!this.ctx) return; const s = save.data.settings, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(s.master, t, 0.05); this.sfx.gain.setTargetAtTime(s.sfx, t, 0.05); this.music.gain.setTargetAtTime(s.music * 0.55, t, 0.05); }

  private tone(freq: number, dur: number, vol: number, o: { type?: OscillatorType; to?: number; at?: number; attack?: number; bus?: AudioNode; wet?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), x = c.createOscillator(), g = c.createGain(); x.type = o.type ?? 'sine'; x.frequency.setValueAtTime(freq, t); if (o.to) x.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (o.attack ?? 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); x.connect(g).connect(o.bus ?? this.sfx);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w).connect(this.verb); } x.start(t); x.stop(t + dur + 0.05);
  }
  private hiss(dur: number, vol: number, from: number, to: number, o: { q?: number; type?: BiquadFilterType; at?: number; wet?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.sfx);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w).connect(this.verb); } s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  attach() { this.hiss(0.09, 0.4, 5200, 1500, { q: 2 }); this.tone(1250, 0.12, 0.16, { type: 'triangle', to: 420, at: 0.05 }); this.tone(150, 0.16, 0.5, { to: 75, at: 0.06 }); this.tone(2100, 0.35, 0.05, { at: 0.06, wet: 0.6 }); }
  whiff() { this.hiss(0.16, 0.14, 1800, 500); }
  release(q: number) { this.hiss(0.12 + q * 0.2, 0.22 + q * 0.3, 900, 5200, { q: 0.9, wet: 0.3 }); this.tone(190 + q * 90, 0.2, 0.32, { type: 'triangle', to: 620 + q * 700 }); if (q > 0.6) { this.tone(880, 0.5, 0.09, { at: 0.04, wet: 0.8 }); this.tone(1318, 0.6, 0.07, { at: 0.09, wet: 0.8 }); } }
  plant() { this.tone(120, 0.3, 0.16, { type: 'triangle', to: 90 }); this.hiss(0.2, 0.16, 700, 300, { type: 'lowpass' }); }
  sling(q: number) { this.release(0.5 + q * 0.5); this.tone(70, 0.4, 0.5 * q + 0.1, { to: 190 }); }
  lineJump(q: number) { this.hiss(0.16, 0.2 + q * 0.2, 1200, 4800); this.tone(260, 0.26, 0.22, { type: 'triangle', to: 700 + q * 500 }); }
  wall() { this.hiss(0.16, 0.16, 1500, 600, { q: 0.8 }); this.tone(170, 0.12, 0.14, { to: 230 }); }
  snap() { this.hiss(0.1, 0.4, 6000, 900, { q: 2 }); this.tone(980, 0.14, 0.16, { type: 'triangle', to: 260 }); this.tone(1470, 0.3, 0.08, { at: 0.03, to: 700, wet: 0.5 }); }
  jump() { this.hiss(0.12, 0.12, 700, 1500); this.tone(210, 0.12, 0.12, { to: 330 }); }
  land(i: number, clean: boolean) { const v = clamp(i / 28, 0.12, 1); this.tone(clean ? 120 : 82, 0.2, 0.5 * v, { to: 42 }); this.hiss(0.18, 0.35 * v, 1300, 260, { type: 'lowpass' }); }
  bonk() { this.tone(96, 0.24, 0.5, { to: 44, type: 'triangle' }); this.hiss(0.12, 0.3, 900, 250); }
  step() { this.hiss(0.05, 0.075, 1100 + Math.random() * 500, 480, { q: 0.8 }); }
  wrap() { this.tone(300 + Math.random() * 60, 0.07, 0.07, { type: 'triangle', to: 210 }); }
  gate(n: number) { const s = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21], f = 392 * Math.pow(2, s[Math.min(n - 1, 9)] / 12); this.tone(f, 0.7, 0.2, { wet: 0.7 }); this.tone(f * 2.01, 0.5, 0.08, { wet: 0.6, at: 0.03 }); this.hiss(0.22, 0.14, 2500, 7000); }
  checkpoint() { [392, 587, 784].forEach((f, i) => this.tone(f, 0.8, 0.15, { at: i * 0.07, wet: 0.7, type: 'triangle' })); }
  finish() { [392, 494, 587, 784, 988, 1175].forEach((f, i) => this.tone(f, 1.6, 0.17, { at: i * 0.085, wet: 0.9, type: 'triangle' })); this.tone(98, 1.6, 0.4, { to: 97 }); this.hiss(1.2, 0.2, 1500, 8000, { wet: 0.8 }); }
  recover() { this.hiss(0.4, 0.2, 3200, 380); }
  ui() { this.tone(660, 0.07, 0.07, { type: 'triangle' }); }

  update(speed: number, tension: number, air: boolean, flow: number, playing: boolean) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, k = clamp(speed / 52), a = playing ? 1 : 0;
    this.wind.g.gain.setTargetAtTime(a * (0.02 + k * k * 0.5) * (air ? 1 : 0.4), t, 0.09); this.wind.f.frequency.setTargetAtTime(220 + k * 1300, t, 0.09);
    this.wind.hi.gain.setTargetAtTime(a * Math.pow(k, 3) * 0.22 * (air ? 1 : 0.3), t, 0.09); this.wind.hf.frequency.setTargetAtTime(1000 + k * 2400, t, 0.12);
    this.hum.g.gain.setTargetAtTime(a * Math.pow(tension, 1.4) * 0.15, t, 0.04); this.hum.o.forEach((o, i) => o.frequency.setTargetAtTime([1, 1.503, 2.01][i] * (58 + tension * 74), t, 0.05)); this.hum.f.frequency.setTargetAtTime(260 + tension * 1500, t, 0.05);
    // Score: a mallet figure over slow pads, thickening with flow.
    this.energy += ((playing ? 0.35 + flow * 0.65 : 0.2) - this.energy) * 0.01;
    if (this.next < t - 0.5) this.next = t + 0.1;
    while (this.next < t + 0.25) {
      const at = this.next - t, b = this.beat++, roots = [0, 0, -4, -4, 3, 3, -2, -2], root = 220 * Math.pow(2, roots[(b >> 4) % 8] / 12), sc = [0, 3, 7, 10, 14, 15, 19, 22];
      if (b % 16 === 0) for (const s of [0, 7, 15]) this.tone(root * Math.pow(2, s / 12), 3.4, 0.05, { type: 'triangle', attack: 1, at, bus: this.music, wet: 0.35 });
      if (b % 8 === 0) this.tone(root / 4, 0.8, 0.22 * this.energy + 0.04, { at, bus: this.music });
      const h = ((b * 7 + (b >> 3) * 3) % 11) / 11; if (h < this.energy * 0.85) this.tone(root * Math.pow(2, sc[(b * 5 + (b >> 4) * 2) % 8] / 12) * 2, 0.34, 0.05 + 0.035 * this.energy, { at, bus: this.music, type: 'sine', wet: 0.4 });
      if (this.energy > 0.6 && b % 2 === 1) this.hiss(0.03, 0.022, 7000, 9000, { at });
      this.next += 0.152;
    }
  }
}
