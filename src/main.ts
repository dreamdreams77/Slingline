import { Game } from './game';
import { initPhysics } from './sim/physics';
import { setUpInstall } from './ui/install';

setUpInstall();

const load = Object.assign(document.createElement('div'), { className: 'screen load', textContent: 'Slingline' });
document.body.append(load);
try {
  await initPhysics(); await document.fonts?.ready;
  const game = new Game(document.getElementById('view') as HTMLCanvasElement);
  if (location.hash === '#dev' || import.meta.env.DEV) (window as unknown as Record<string, unknown>).game = game;
  const loop = (t: number) => { game.frame(t); requestAnimationFrame(loop); };
  requestAnimationFrame((t) => { loop(t); load.classList.add('off'); setTimeout(() => load.remove(), 600); });
} catch (e) {
  console.error(e);
  load.innerHTML = '<p style="max-width:32ch;text-align:center;font:500 17px/1.5 system-ui">Slingline needs WebGL 2 and WebAssembly. Try a current version of Chrome, Safari, Firefox or Edge.</p>';
}
