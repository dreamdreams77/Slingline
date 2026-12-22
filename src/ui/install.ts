/** Putting the game on a home screen, and keeping it playable without a connection. Hosted copy only. */
interface InstallPrompt extends Event { prompt(): Promise<unknown> }
declare const __HOSTED__: boolean;
let offer: InstallPrompt | null = null;
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function setUpInstall() {
  if (!__HOSTED__) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallPrompt; });
  addEventListener('appinstalled', () => (offer = null));
  navigator.serviceWorker?.register('./sw.js').catch(() => { /* the game does not need it */ });
}
export const canInstall = () => !!offer;
export async function install() { const o = offer; offer = null; await o?.prompt(); }
/** iPhones and iPads never offer a button, so say where it is. */
export const installHint = () => (__HOSTED__ && !installed() && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? '<p class="hint">To keep Slingline on your home screen: tap Share, then Add to Home Screen.</p>' : '');
