const screens = {};
let cleanup = null;
let appEl = null;

export function register(name, fn) {
  screens[name] = fn;
}
export function mount(el) {
  appEl = el;
}
export function go(name, params = {}) {
  if (cleanup) {
    try {
      cleanup();
    } catch (e) {
      console.error(e);
    }
    cleanup = null;
  }
  appEl.innerHTML = '';
  window.scrollTo(0, 0);
  const fn = screens[name];
  if (!fn) throw new Error(`No screen ${name}`);
  cleanup = fn(appEl, params) || null;
}
