import './style.css';
import { mount, register, go } from './router.js';
import { start, pickerScreen } from './screens/start.js';
import { home } from './screens/home.js';
import { lessonsList, lesson } from './screens/lessons.js';
import { songsList, song } from './screens/songs.js';
import { importScreen, piece } from './screens/import.js';
import { fall } from './screens/fall.js';
import { grand } from './screens/grand.js';
import { autoConnect, emit } from './input.js';
import { toast } from './ui.js';

mount(document.getElementById('app'));
register('start', start);
register('home', home);
register('lessons', lessonsList);
register('lesson', lesson);
register('songs', songsList);
register('song', song);
register('picker', pickerScreen);
register('import', importScreen);
register('piece', piece);
register('fall', fall);
register('grand', grand);

// handy for testing: window.__piano.emit('on', 60)
window.__piano = { emit: (t, m, v = 90) => emit(t, m, v, 'midi'), go };

go('start');
autoConnect();

// service worker (offline + installable), and a nudge when a newer build is live
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
const mine = typeof __BUILD__ === 'undefined' ? null : __BUILD__;
async function checkUpdate() {
  if (!mine || !import.meta.env.PROD) return;
  try {
    const res = await fetch(`/index.html?nocache=${Date.now()}`, { cache: 'no-store' });
    const text = await res.text();
    const m = /<meta name="build" content="([^"]*)"/.exec(text);
    if (m && m[1] && m[1] !== mine) {
      const t = toast('A new version is ready. Tap here to update.', 60000);
      t.style.cursor = 'pointer';
      t.addEventListener('click', () => location.reload());
    }
  } catch {
    /* offline */
  }
}
setTimeout(checkUpdate, 4000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkUpdate());
