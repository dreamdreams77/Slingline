import '@fontsource-variable/unbounded/wght.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './style.css';
import { formatTime } from '../core/math';
import { save, type Settings } from '../save/save';
import type { RunStats } from '../sim/session';
import { COURSES, type Entry } from '../world/catalog';
import { today } from '../world/levels/daily';
import { canInstall, installHint } from './install';

export type Medal = 'gold' | 'silver' | 'bronze' | 'none';
export interface ResultView { level: string; time: number; medal: Medal; prev: number | null; splits: number[]; prevSplits: number[] | null; names: string[]; stats: RunStats; medals?: { gold: number; silver: number; bronze: number }; totalGates: number; /** The time being chased, when racing a shared run. */ rival: number | null }

const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const rich = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const delta = (d: number) => `<span class="${d <= 0 ? 'ahead' : 'behind'}">${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}</span>`;
const KEYS = `<dl class="keys"><dt>WASD</dt><dd>Run, lean on the line, steer in the air</dd><dt>Space</dt><dd>Jump</dd><dt>Left mouse</dt><dd>Hold to catch and swing, release to launch</dd><dt>Line + S</dt><dd>On the ground: back away to draw it, then let go</dd><dt>Line + Space</dt><dd>In a swing: spend the pull on height</dd><dt>Shift</dt><dd>Reel in on the line, dive off it</dd><dt>Right mouse or Q</dt><dd>Pay out on the line, air-brake off it</dd><dt>R</dt><dd>Back to checkpoint. <b>T</b> restarts the run</dd></dl>`;
const TOUCH_KEYS = `<dl class="keys"><dt>Left thumb</dt><dd>Run, lean on the line, steer in the air</dd><dt>Line</dt><dd>Hold to catch and swing, release to launch</dd><dt>Line, stick back</dt><dd>On the ground: draw it, then let go</dd><dt>Line, then Jump</dt><dd>In a swing: spend the pull on height</dd><dt>Slide on Line</dt><dd>Up reels in, down pays out, sideways looks</dd><dt>Dive, Brake</dt><dd>In the air: trade height for speed, or slow down</dd><dt>Open sky</dt><dd>Drag to look around</dd></dl>`;

export class Ui {
  onAction: (a: string) => void = () => {};
  onSetting: () => void = () => {};
  pad: HTMLElement;
  private root = document.getElementById('ui')!;
  private hud: HTMLElement; private title: HTMLElement; private sheet: HTMLElement; private el: Record<string, HTMLElement | SVGElement> = {};
  private callT = 0; private splitT = 0; private lessonKey = ''; private last: Record<string, string> = {};

  constructor(private touch: () => boolean) {
    this.title = h(`<section class="screen title" hidden><h1 class="logo">Slingline<svg viewBox="0 0 610 30" preserveAspectRatio="none" aria-hidden="true"><path d="M2 4 C 120 40, 250 34, 330 14 S 520 -6, 608 20"/></svg></h1><nav class="menu"></nav></section>`);
    this.hud = h(`<section class="hud" hidden>
      <div class="clock"><span data-k="time">0:00.00</span><small data-k="sub"></small></div><div class="split" data-k="split"></div>
      <div class="speed"><span data-k="speed">0</span><small>km/h</small></div>
      <svg class="flow" viewBox="0 0 400 34" preserveAspectRatio="none" aria-hidden="true"><path class="bg" data-k="flowbg"/><path class="fg" data-k="flow"/></svg>
      <svg class="ret" viewBox="0 0 54 54" aria-hidden="true"><circle class="dot" cx="27" cy="27" r="2.6"/><circle class="arc" data-k="arc" cx="27" cy="27" r="22" stroke-dasharray="0 200"/></svg>
      <svg class="mark" data-k="mark" viewBox="0 0 46 46" aria-hidden="true"><path d="M4 14V4h10M32 4h10v10M42 32v10H32M14 42H4V32"/></svg>
      <div class="call" data-k="call"></div><div class="lesson" data-k="lesson" role="status"></div><div class="fade" data-k="fade"></div></section>`);
    this.pad = h(`<div class="pad" hidden><div class="stick"><div class="knob"></div></div><div class="tb line" data-act="line">Line</div><div class="tb jump" data-act="jump">Jump</div><div class="tb dive" data-act="dive">Dive</div><div class="tb brake" data-act="brake">Brake</div><div class="tb sm recover" data-act="recover">Reset</div><div class="tb sm pause" data-act="pause">II</div></div>`);
    this.sheet = h('<section class="screen sheet" hidden></section>');
    this.root.append(this.title, this.hud, this.pad, this.sheet);
    this.hud.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.el[e.dataset.k!] = e));
    this.root.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go; if (a) this.onAction(a); });
    addEventListener('keydown', (e) => {
      const scr = !this.sheet.hidden ? this.sheet : !this.title.hidden ? this.title : null; if (!scr) return;
      if (e.code === 'Escape' && scr === this.sheet) { const b = scr.querySelector<HTMLElement>('[data-esc]'); if (b) { e.stopImmediatePropagation(); b.click(); } return; }
      const d = /^(ArrowDown|KeyS)$/.test(e.code) ? 1 : /^(ArrowUp|KeyW)$/.test(e.code) ? -1 : 0;
      if (d && !(document.activeElement instanceof HTMLInputElement) && !(document.activeElement instanceof HTMLSelectElement)) { const b = [...scr.querySelectorAll<HTMLElement>('button, summary')].filter((x) => x.offsetParent && !(x as HTMLButtonElement).disabled), i = b.indexOf(document.activeElement as HTMLElement); b[(i + d + b.length) % b.length]?.focus(); e.preventDefault(); }
    }, true);
  }

  private set(k: string, v: string, f: (e: HTMLElement) => void) { if (this.last[k] !== v) { this.last[k] = v; f(this.el[k] as HTMLElement); } }

  // --- screens ---------------------------------------------------------------
  showTitle() {
    const d = save.data, learned = d.learned, done = COURSES.filter((c) => d.best[c.id]).length, day = d.best.daily?.day === today() ? d.best.daily : null;
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const items: [string, string, string][] = [
      ['courses', 'Courses', done ? `${this.dots()}${done} of ${COURSES.length} flown` : 'Four flights against the clock'],
      ['fly:daily', 'Daily Line', `${date}. ${day ? `Best ${formatTime(day.time)}` : 'A new course for everyone, every day'}`],
      ['fly:tutorial', 'First Line', !learned ? 'Start here: nine short rooms' : (d.best.tutorial?.splits.length ?? 0) < 9 ? 'Three new rooms: slingshot, line jump, wall run' : 'Learned. Fly it again any time'], ['fly:yard', 'The Yard', 'Untimed practice, every toy'], ['settings', 'Settings', 'Controls, camera, sound'],
    ];
    if (!learned) items.unshift(...items.splice(2, 1));
    const nav = this.title.querySelector('.menu')!;
    nav.innerHTML = `<svg class="thread" aria-hidden="true"><path/></svg>` + items.map(([a, b, c]) => `<button data-go="${a}"><b>${b}</b><span>${c}</span></button>`).join('');
    const btn = [...nav.querySelectorAll('button')], path = nav.querySelector('path')!;
    // The menu cursor is the tether: it bends toward whatever you are about to pick.
    const pick = (b: HTMLElement) => { btn.forEach((x) => x.classList.toggle('on', x === b)); const y = b.offsetTop + b.offsetHeight / 2, H = (nav as HTMLElement).offsetHeight; path.setAttribute('d', `M2 0 C2 ${y - 34} 3 ${y - 20} 20 ${y} C3 ${y + 20} 2 ${y + 34} 2 ${H}`); };
    btn.forEach((b) => { b.addEventListener('pointerenter', () => pick(b)); b.addEventListener('focus', () => pick(b)); });
    this.show('title'); pick(btn[0]);
  }
  /** One dot per course, in the colour of the medal you hold. */
  private dots() { return `<span class="dots">${COURSES.map((c) => `<i style="--c:${this.medalColour(c)}"></i>`).join('')}</span>`; }
  private medalColour(c: Entry) { const t = save.data.best[c.id]?.time, m = c.medals; return t === undefined ? 'transparent' : t <= m.gold ? 'var(--gold)' : t <= m.silver ? 'var(--silver)' : t <= m.bronze ? 'var(--bronze)' : 'rgba(246,236,215,.4)'; }

  showCourses() {
    const row = (c: Entry) => {
      const b = save.data.best[c.id], m = c.medals, s = save.data.sections[c.id] ?? [];
      return `<li><button class="go" data-go="fly:${c.id}"><i class="dot" style="--c:${this.medalColour(c)}"></i><b>${c.name}</b><span>${c.line}</span><span class="pips"><i style="--c:var(--gold)">${m.gold}s</i><i style="--c:var(--silver)">${m.silver}s</i><i style="--c:var(--bronze)">${m.bronze}s</i>${b ? `<em>Best ${formatTime(b.time)}</em>` : ''}</span></button>
        <details><summary>Practise a section</summary><div class="chips">${c.sections.map((n, i) => `<button data-go="section:${c.id}:${i}">${n}${s[i] ? ` <small>${s[i]!.toFixed(2)}</small>` : ''}</button>`).join('')}</div></details></li>`;
    };
    this.sheet.innerHTML = `<div class="card list"><h2>Courses</h2><ul class="courses">${COURSES.map(row).join('')}</ul>
      <div class="code"><label for="code">Race a friend</label><input id="code" type="text" placeholder="Paste their link or code" autocomplete="off" autocapitalize="off" spellcheck="false"><button data-go="code">Race</button><p role="status"></p></div>
      <div class="acts"><button data-go="title" data-esc>Back</button></div></div>`;
    this.sheet.querySelector('#code')!.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); this.onAction('code'); } });
    this.sheet.scrollTop = 0; this.show('sheet'); this.sheet.querySelector<HTMLElement>('.go')!.focus({ preventScroll: true });
  }
  codeText() { return this.sheet.querySelector<HTMLInputElement>('#code')?.value ?? ''; }
  codeError() { const p = this.sheet.querySelector('.code p'); if (p) p.textContent = 'That is not a run this version can read. Copy the whole link or code and try again.'; }
  showChallenge(name: string, time: number) {
    this.sheet.innerHTML = `<div class="card"><h2>Someone set a line</h2><p class="lead">${name.replace(/[<&]/g, '')} in <strong>${formatTime(time)}</strong>. Their ghost flies it with you.</p><div class="acts"><button class="main" data-go="race">Race it</button><button data-go="quit" data-esc>Menu</button></div></div>`;
    this.show('sheet'); this.sheet.querySelector<HTMLElement>('.main')!.focus();
  }
  private shareButton() { return this.sheet.querySelector<HTMLButtonElement>('[data-go=share]'); }
  shareReady() { const b = this.shareButton(); if (b) b.disabled = false; }
  shared(link: boolean) { const b = this.shareButton(); if (b) b.textContent = link ? 'Link copied' : 'Code copied'; }
  /** Clipboard refused: show the text, already selected. */
  shareManual(text: string) { const b = this.shareButton(); if (!b) return; const t = document.createElement('textarea'); t.className = 'manual'; t.readOnly = true; t.value = text; t.setAttribute('aria-label', 'Copy this run'); b.closest('.acts')!.after(t); b.remove(); t.focus(); t.select(); }

  show(s: 'title' | 'play' | 'sheet') {
    this.title.hidden = s !== 'title'; this.sheet.hidden = s !== 'sheet'; this.hud.hidden = s !== 'play'; this.syncTouch();
  }
  syncTouch() { const t = this.touch(); this.pad.hidden = this.hud.hidden || !t; this.root.classList.toggle('touch', t); this.lessonKey = ''; }

  showPause(o: { name: string; section: string | null; index: number; practising: boolean }) {
    const extra = !o.section ? '' : o.practising ? '<button data-go="whole">Fly the whole course</button>' : `<button data-go="section::${o.index}">Practise ${o.section}</button>`;
    this.sheet.innerHTML = `<div class="card"><h2>${o.practising ? o.section : o.name}</h2>${this.touch() ? TOUCH_KEYS : KEYS}<div class="acts"><button class="main" data-go="resume" data-esc>Resume</button><button data-go="restart">Restart</button>${extra}<button data-go="settings">Settings</button><button data-go="quit">Menu</button></div></div>`;
    this.show('sheet'); this.sheet.querySelector<HTMLElement>('.main')!.focus();
  }

  showSettings() {
    const s = save.data.settings, r = (k: keyof Settings, label: string, min: number, max: number) => `<label>${label}<input type="range" id="s-${k}" data-s="${k}" min="${min}" max="${max}" step="0.05" value="${s[k]}"></label>`, c = (k: keyof Settings, label: string) => `<label>${label}<input type="checkbox" id="s-${k}" data-s="${k}" ${s[k] ? 'checked' : ''}></label>`;
    this.sheet.innerHTML = `<div class="card wide"><h2>Settings</h2><div class="set">${this.touch() ? r('touchSensitivity', 'Look sensitivity', 0.3, 2.5) : r('sensitivity', 'Mouse sensitivity', 0.2, 3)}${r('assist', 'Camera follows travel', 0, 1)}${r('motion', 'Speed lens and tilt', 0, 1)}${r('shake', 'Camera shake', 0, 1)}${r('master', 'Volume', 0, 1)}${r('sfx', 'Effects', 0, 1)}${r('music', 'Music', 0, 1)}${c('invertY', 'Invert vertical look')}<label>Race against<select id="s-ghost" data-s="ghost">${([['next', 'Next medal, then my best'], ['best', 'My best run'], ['gold', 'Gold'], ['silver', 'Silver'], ['bronze', 'Bronze'], ['off', 'Nobody']] as const).map(([v, n]) => `<option value="${v}" ${s.ghost === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Graphics<select id="s-quality" data-s="quality">${['auto', 'low', 'high'].map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q === 'auto' ? 'Automatic' : q === 'low' ? 'Fast' : 'Full'}</option>`).join('')}</select></label></div>${installHint()}<div class="acts"><button class="main" data-go="back" data-esc>Done</button>${canInstall() ? '<button data-go="install">Add to home screen</button>' : ''}</div></div>`;
    this.sheet.querySelectorAll<HTMLInputElement>('[data-s]').forEach((i) => i.addEventListener('input', () => {
      const k = i.dataset.s as keyof Settings; (s as unknown as Record<string, unknown>)[k] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value; save.write(); this.onSetting();
    }));
    this.show('sheet');
  }

  showResults(r: ResultView) {
    const pb = r.prev === null || r.time < r.prev, col = { gold: 'var(--gold)', silver: 'var(--silver)', bronze: 'var(--bronze)', none: 'rgba(246,236,215,.3)' }[r.medal];
    const next = !r.medals ? null : r.medal === 'gold' ? null : r.medal === 'silver' ? ['gold', r.medals.gold] : r.medal === 'bronze' ? ['silver', r.medals.silver] : ['bronze', r.medals.bronze];
    const race = r.rival === null ? '' : r.time < r.rival ? `You beat their ${formatTime(r.rival)} by ${(r.rival - r.time).toFixed(2)}s. Send yours back.` : `${(r.time - r.rival).toFixed(2)}s behind their ${formatTime(r.rival)}.`;
    const note = !r.medals ? 'You know the line. Now go and use it.' : race ? race : [r.prev === null ? 'First finish.' : pb ? `New best, by ${(r.prev - r.time).toFixed(2)}s.` : `${(r.time - r.prev).toFixed(2)}s off your best.`, next ? `${(r.time - (next[1] as number)).toFixed(2)}s from ${next[0]}.` : 'Nothing left to win but the clock.'].join(' ');
    const rows = r.medals ? r.splits.map((t, i) => { const d = r.prevSplits?.[i]; return `<tr><td>${r.names[i]}</td><td>${formatTime(t)} ${d !== undefined ? delta(t - d) : ''}</td></tr>`; }).join('') : '';
    this.sheet.innerHTML = `<div class="res"><svg class="medal in" viewBox="0 0 120 150" role="img" aria-label="${r.medal === 'none' ? 'No medal' : r.medal + ' medal'}"><path d="M60 -40V42" stroke="var(--line)" stroke-width="4"/><path d="M60 38a50 50 0 1 0 .1 0Z" fill="${r.medals ? col : 'var(--teal)'}"/><path d="M60 52a36 36 0 1 0 .1 0Z" fill="rgba(16,34,46,.88)"/><path d="M38 72c0 34 44 12 44 40" stroke="${r.medals ? col : 'var(--line)'}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M49 30h22v14H49z" fill="var(--coral)"/></svg>
      <div><div class="time">${formatTime(r.time)}</div><p class="note">${note}</p><table>${rows}<tr><td>Top speed</td><td>${Math.round(r.stats.topSpeed * 3.6)} km/h</td></tr><tr><td>Gates threaded</td><td>${r.stats.gates} of ${r.totalGates}</td></tr><tr><td>Clean releases</td><td>${r.stats.clean}</td></tr></table>
      <div class="acts"><button class="main" data-go="${r.medals ? 'restart' : 'fly:course'}">${r.medals ? 'Run it again' : 'Fly Coral Meridian'}</button>${r.medals ? '<button data-go="share" disabled>Share this run</button><button data-go="courses">Courses</button>' : '<button data-go="restart">Again</button>'}<button data-go="quit" data-esc>Menu</button></div></div></div>`;
    this.show('sheet'); this.sheet.querySelector<HTMLElement>('.main')!.focus();
  }

  // --- in run ------------------------------------------------------------------
  time(t: number | null, sub: string) { this.set('time', t === null ? '' : formatTime(t), (e) => (e.textContent = this.last.time)); this.set('sub', sub, (e) => (e.textContent = sub)); }
  meters(speed: number, tension: number, charge: number, flow: number, t: number, target: { x: number; y: number } | null) {
    this.set('speed', String(Math.round(speed * 3.6)), (e) => (e.textContent = this.last.speed));
    this.set('arc', (charge * 138.2).toFixed(0), (e) => { e.setAttribute('stroke-dasharray', `${this.last.arc} 200`); e.style.stroke = charge > 0.6 ? 'var(--gold)' : 'var(--line)'; });
    // Flow is a string: slack and dull when you dawdle, tight and bright when you are linked up.
    const wave = (n: number, amp: number) => { let d = ''; for (let i = 0; i <= 28; i++) { const x = i / 28, y = 17 + (1 - flow) * 13 * Math.sin(x * Math.PI) + Math.sin(x * 22 - t * 14) * amp * Math.sin(x * Math.PI); d += `${i ? 'L' : 'M'}${(x * 400 * n).toFixed(1)} ${y.toFixed(1)}`; if (x * 1 > 1) break; } return d; };
    const full = wave(1, flow * 3.2 + tension * 2.5); this.el.flowbg.setAttribute('d', full); this.el.flow.setAttribute('d', full);
    (this.el.flow as SVGElement).style.cssText = `stroke:${flow > 0.66 ? 'var(--gold)' : 'var(--line)'};stroke-dasharray:${(flow * 405).toFixed(0)} 900;opacity:${flow > 0.02 ? 1 : 0}`;
    const m = this.el.mark as HTMLElement; m.classList.toggle('on', !!target); if (target) m.style.transform = `translate(${target.x.toFixed(1)}px,${target.y.toFixed(1)}px)`;
  }
  call(text: string, color = 'var(--cream)') { const e = this.el.call as HTMLElement; e.textContent = text; e.style.color = color; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); this.callT = 1; }
  split(name: string, t: number, d: number | null) { const e = this.el.split as HTMLElement; e.innerHTML = `<b>${name}</b>${formatTime(t)} ${d === null ? '' : delta(d)}`; e.classList.add('on'); this.splitT = 2.6; }
  lesson(l: { keys: string; touch: string } | null) { const s = l ? (this.touch() ? l.touch : l.keys) : ''; if (s === this.lessonKey) return; this.lessonKey = s; const e = this.el.lesson as HTMLElement; if (s) e.innerHTML = rich(s); e.classList.toggle('on', !!s); }
  fade(a: number) { this.set('fade', a.toFixed(2), (e) => (e.style.opacity = this.last.fade)); }
  update(dt: number) { this.callT -= dt; if (this.splitT > 0 && (this.splitT -= dt) <= 0) this.el.split.classList.remove('on'); }
  clear() { this.el.split.classList.remove('on'); this.el.call.classList.remove('go'); this.lesson(null); this.fade(0); }
}
