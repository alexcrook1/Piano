// On-screen 88-key keyboard. Shows all keys on wide screens, a sliding window on phones.
import { LOWEST, HIGHEST, isBlack, pitchName } from './music.js';

const WHITE = [];
for (let m = LOWEST; m <= HIGHEST; m++) if (!isBlack(m)) WHITE.push(m);
const whiteIndex = new Map(WHITE.map((m, i) => [m, i]));
const TOTAL_WHITE = WHITE.length; // 52

function visibleWhiteKeys(width) {
  if (width >= 1000) return TOTAL_WHITE;
  if (width >= 700) return 28;
  if (width >= 480) return 21;
  return 15;
}

/**
 * createKeyboard(container, {onDown, onUp}) -> controller
 */
export function createKeyboard(container, { onDown, onUp, showNames = true } = {}) {
  container.classList.add('kb-wrap');
  const view = document.createElement('div');
  view.className = 'kb-view';
  const strip = document.createElement('div');
  strip.className = 'kb-strip';
  view.appendChild(strip);
  const left = document.createElement('button');
  left.className = 'kb-nav kb-left';
  left.textContent = '◀';
  left.setAttribute('aria-label', 'Scroll keyboard down');
  const right = document.createElement('button');
  right.className = 'kb-nav kb-right';
  right.textContent = '▶';
  right.setAttribute('aria-label', 'Scroll keyboard up');
  container.append(view, left, right);

  const keys = new Map(); // midi -> element
  let kw = 30;
  let offset = 0; // px
  let centerKey = whiteIndex.get(60) + 0.5; // centre of the window, in white-key units (starts at middle C)
  let manualUntil = 0;
  let minVisible = 0; // set by fit(): never show fewer white keys than this
  let animate = true;
  let names = showNames;
  const pointers = new Map(); // pointerId -> midi
  let targets = [];
  const downSet = new Set();

  function build() {
    strip.innerHTML = '';
    keys.clear();
    const width = container.clientWidth || 360;
    const vis = Math.min(TOTAL_WHITE, Math.max(visibleWhiteKeys(width), minVisible));
    kw = width / vis;
    strip.style.width = `${kw * TOTAL_WHITE}px`;
    container.classList.toggle('kb-full', vis === TOTAL_WHITE);
    const bw = kw * 0.62;
    for (let m = LOWEST; m <= HIGHEST; m++) {
      const el = document.createElement('div');
      el.dataset.midi = m;
      if (isBlack(m)) {
        el.className = 'key black';
        const wi = whiteIndex.get(m - 1);
        el.style.left = `${(wi + 1) * kw - bw / 2}px`;
        el.style.width = `${bw}px`;
      } else {
        el.className = 'key white';
        el.style.left = `${whiteIndex.get(m) * kw}px`;
        el.style.width = `${kw}px`;
        const label = document.createElement('span');
        label.className = 'lbl';
        const oct = Math.floor(m / 12) - 1;
        label.textContent = pitchName(m) + (pitchName(m) === 'C' ? oct : '');
        el.appendChild(label);
      }
      keys.set(m, el);
      strip.appendChild(el);
    }
    container.classList.toggle('kb-names', names);
    // a rebuild (after a resize) must not lose what is highlighted or held
    targets.forEach((m) => keys.get(m) && keys.get(m).classList.add('target'));
    downSet.forEach((m) => keys.get(m) && keys.get(m).classList.add('down'));
    applyCenter(true);
  }

  function applyCenter(instant) {
    const w = container.clientWidth || 360;
    applyOffset(centerKey * kw - w / 2, instant);
  }

  function maxOffset() {
    return Math.max(0, kw * TOTAL_WHITE - container.clientWidth);
  }
  function applyOffset(px, instant) {
    offset = Math.min(maxOffset(), Math.max(0, px));
    centerKey = (offset + (container.clientWidth || 360) / 2) / kw;
    strip.style.transition = instant || !animate ? 'none' : 'transform .35s ease';
    strip.style.transform = `translateX(${-offset}px)`;
    left.style.visibility = offset > 1 ? 'visible' : 'hidden';
    right.style.visibility = offset < maxOffset() - 1 ? 'visible' : 'hidden';
  }
  function xOf(midi) {
    let m = midi;
    if (isBlack(m)) m -= 1;
    return whiteIndex.get(m) * kw + kw / 2;
  }

  // pointer handling (multi-touch, slides between keys)
  function keyFromEvent(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const k = el && el.closest && el.closest('.key');
    return k && strip.contains(k) ? +k.dataset.midi : null;
  }
  strip.addEventListener('pointerdown', (e) => {
    const m = keyFromEvent(e);
    if (m == null) return;
    e.preventDefault();
    try {
      strip.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    pointers.set(e.pointerId, m);
    down(m);
    onDown && onDown(m);
  });
  strip.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const m = keyFromEvent(e);
    const prev = pointers.get(e.pointerId);
    if (m != null && m !== prev) {
      pointers.set(e.pointerId, m);
      up(prev);
      onUp && onUp(prev);
      down(m);
      onDown && onDown(m);
    }
  });
  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const m = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    up(m);
    onUp && onUp(m);
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);

  left.addEventListener('click', () => {
    manualUntil = Date.now() + 4000;
    applyOffset(offset - kw * 7);
  });
  right.addEventListener('click', () => {
    manualUntil = Date.now() + 4000;
    applyOffset(offset + kw * 7);
  });

  function down(m) {
    downSet.add(m);
    const k = keys.get(m);
    k && k.classList.add('down');
  }
  function up(m) {
    downSet.delete(m);
    const k = keys.get(m);
    k && k.classList.remove('down');
  }

  const ro = new ResizeObserver(() => build());
  ro.observe(container);
  build();

  return {
    setNames(on) {
      names = on;
      container.classList.toggle('kb-names', on);
    },
    /** highlight the keys the player should press */
    setTarget(midis) {
      keys.forEach((el) => el.classList.remove('target'));
      targets = midis || [];
      (midis || []).forEach((m) => keys.get(m) && keys.get(m).classList.add('target'));
    },
    /** show a key being pressed from real MIDI input */
    press(m, on) {
      on ? down(m) : up(m);
    },
    flash(m, kind) {
      const k = keys.get(m);
      if (!k) return;
      k.classList.remove('ok', 'bad');
      void k.offsetWidth;
      k.classList.add(kind);
      setTimeout(() => k.classList.remove(kind), 450);
    },
    /** scroll so these notes are in view (phones) */
    focus(midis) {
      if (container.classList.contains('kb-full') || !midis || !midis.length) return;
      if (Date.now() < manualUntil) return;
      const xs = midis.map(xOf);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      const w = container.clientWidth || 360;
      const visibleLeft = offset + kw;
      const visibleRight = offset + w - kw;
      if (Math.min(...xs) < visibleLeft || Math.max(...xs) > visibleRight) {
        centerKey = mid / kw; // remembered, so a re-layout keeps it in view
        applyCenter(false);
      }
    },
    /** make sure the lowest and highest notes of a piece are both on show, centred */
    fit(lo, hi) {
      const wl = whiteIndex.get(isBlack(lo) ? lo - 1 : lo);
      const wh = whiteIndex.get(isBlack(hi) ? Math.min(HIGHEST, hi + 1) : hi);
      minVisible = wh - wl + 3;
      centerKey = (wl + wh + 1) / 2;
      build();
    },
    setAnimate(on) {
      animate = on;
    },
    /** where a key is, in pixels across the keyboard (for drawing falling notes above it) */
    geometry(m) {
      const bw = kw * 0.62;
      if (isBlack(m)) return { x: (whiteIndex.get(m - 1) + 1) * kw - bw / 2 - offset, w: bw, black: true };
      return { x: whiteIndex.get(m) * kw - offset, w: kw, black: false };
    },
    destroy() {
      ro.disconnect();
    },
  };
}
