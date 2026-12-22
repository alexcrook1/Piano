// The layout shared by lessons and songs: top bar, progress, stave area, keyboard.
import { h, midiPill } from './ui.js';
import { createKeyboard } from './keyboard.js';
import { subscribe, emit } from './input.js';
import { noteOn, noteOff } from './audio.js';
import { updateSettings } from './store.js';

export function playShell(root, { title, profile, onBack, extras = [], onHint, hint = true, persistHint = false, info = false }) {
  let hintOn = hint;
  const progress = h('div', { class: 'bar-fill' });
  const staff = h('div', { class: 'staff' });
  const feedback = h('div', { class: 'feedback' });
  const kbEl = h('div', { class: 'kb' });
  const infoEl = info ? h('div', { class: 'noteinfo' }) : null;
  const pill = midiPill();

  const namesBtn = h('button', { class: 'chip', type: 'button', title: 'Show note names on keys' }, 'Aa');
  const hintBtn = h('button', { class: 'chip', type: 'button', title: 'Highlight the key to press' }, '💡');
  const paint = () => {
    namesBtn.classList.toggle('on', profile.settings.names);
    hintBtn.classList.toggle('on', hintOn);
  };

  const header = h(
    'header',
    { class: 'bar' },
    h('button', { class: 'icon-btn', type: 'button', onclick: onBack, 'aria-label': 'Back' }, '←'),
    h('div', { class: 'title' }, title),
    h('div', { class: 'spacer' }),
    extras,
    namesBtn,
    hintBtn,
    pill,
  );
  const el = h(
    'div',
    { class: 'play' },
    header,
    h('div', { class: 'bar-track' }, progress),
    h('main', { class: 'stage' }, h('div', { class: 'staff-card' }, staff, feedback)),
    infoEl,
    kbEl,
  );
  root.append(el);

  const kb = createKeyboard(kbEl, {
    showNames: profile.settings.names,
    onDown: (m) => {
      if (profile.settings.sound) noteOn(m, 90);
      emit('on', m, 90, 'screen');
    },
    onUp: (m) => {
      noteOff(m);
      emit('off', m, 0, 'screen');
    },
  });
  // show real piano presses on the on-screen keys too
  const unsub = subscribe((ev) => {
    if (ev.source === 'midi') kb.press(ev.midi, ev.type === 'on');
  });

  namesBtn.addEventListener('click', () => {
    updateSettings(profile, { names: !profile.settings.names });
    kb.setNames(profile.settings.names);
    paint();
  });
  hintBtn.addEventListener('click', () => {
    hintOn = !hintOn;
    if (persistHint) updateSettings(profile, { hint: hintOn });
    paint();
    onHint && onHint(hintOn);
  });
  paint();

  return {
    el,
    hint: () => hintOn,
    staff,
    info: infoEl,
    kb,
    feedback,
    setProgress: (f) => (progress.style.width = `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`),
    say(text, kind = '') {
      feedback.textContent = text;
      feedback.className = `feedback ${kind} ${text ? 'show' : ''}`;
    },
    destroy() {
      unsub();
      pill.destroy && pill.destroy();
      kb.destroy();
      for (const m of [...document.querySelectorAll('.kb .key.down')]) m.classList.remove('down');
    },
  };
}

/** 100% / 75% / 50% chips, remembered in the profile. onChange(speed) gets 1, 0.75 or 0.5. */
export const SPEEDS = [1, 0.75, 0.5];
export const songSpeed = (profile) => (SPEEDS.includes(profile.settings.songSpeed) ? profile.settings.songSpeed : 1);
export function speedChips(profile, onChange) {
  const chips = SPEEDS.map((v) =>
    h('button', {
      class: 'chip', type: 'button', 'aria-label': `Speed ${v * 100} percent`,
      onclick: () => {
        updateSettings(profile, { songSpeed: v });
        paint();
        onChange(v);
      },
    }, `${v * 100}%`),
  );
  const paint = () => chips.forEach((c, i) => c.classList.toggle('on', SPEEDS[i] === songSpeed(profile)));
  paint();
  return h('div', { class: 'speed' }, h('span', { class: 'speed-l' }, '🐢 Speed'), ...chips);
}
