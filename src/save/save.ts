/** Who flies with you. `next` is the medal you have not won yet, then your own best. */
export type GhostPick = 'next' | 'best' | 'gold' | 'silver' | 'bronze' | 'off';
export interface Settings {
  sensitivity: number; touchSensitivity: number; invertY: boolean; assist: number;
  shake: number; motion: number;
  master: number; sfx: number; music: number;
  ghost: GhostPick; quality: 'auto' | 'low' | 'high';
}
export interface Best { time: number; splits: number[]; ghost?: string; /** Daily Line only: the date this was set. */ day?: string }
interface Data { settings: Settings; best: Record<string, Best>; learned: boolean; /** Best time for each section, practised on its own. */ sections: Record<string, (number | null)[]> }

const KEY = 'slingline.v1';
const defaults = (): Data => ({
  settings: { sensitivity: 1, touchSensitivity: 1, invertY: false, assist: 0.5, shake: 0.7, motion: 1, master: 0.8, sfx: 1, music: 0.6, ghost: 'next', quality: 'auto' },
  best: {}, learned: false, sections: {},
});

/** Local, best-effort persistence. The game plays identically if storage is blocked. */
class Save {
  data = defaults();
  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Data> | null;
      if (raw) { const d = defaults(), g = raw.settings?.ghost as unknown; if (typeof g === 'boolean') raw.settings!.ghost = g ? 'next' : 'off'; // it used to be a tick box
        this.data = { settings: { ...d.settings, ...raw.settings }, best: raw.best ?? {}, learned: !!raw.learned, sections: raw.sections ?? {} }; }
    } catch { /* private mode or corrupt data: start fresh */ }
  }
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* full or blocked */ } }
}
export const save = new Save();
