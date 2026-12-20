import { h, midiPill, stars, modal, toast } from '../ui.js';
import { go } from '../router.js';
import { getActive, totalStars, currentStreak, updateProfile, updateSettings, cycleAvatar, getProfiles, deleteProfile } from '../store.js';
import { LEVELS } from '../lessons.js';
import { SONGS } from '../songs.js';
import { midi, connectMidi, onStatus } from '../input.js';

export function home(root) {
  const p = getActive();
  if (!p) return go('start');
  const streak = currentStreak(p);
  const nextLevel = LEVELS.find((l) => !(p.lessons[l.id] && p.lessons[l.id].stars)) || LEVELS[LEVELS.length - 1];
  const nextSong = SONGS.find((s) => !(p.songs[s.id] && p.songs[s.id].stars)) || SONGS[0];
  const pill = midiPill();

  const lessonDone = LEVELS.filter((l) => p.lessons[l.id] && p.lessons[l.id].stars).length;
  const songDone = SONGS.filter((s) => p.songs[s.id] && p.songs[s.id].stars).length;

  root.append(
    h(
      'div',
      { class: 'screen' },
      h(
        'header',
        { class: 'bar home-bar' },
        h('button', { class: 'who', type: 'button', onclick: () => go('picker') }, h('span', { class: 'avatar sm' }, p.avatar), h('span', {}, p.name)),
        h('div', { class: 'spacer' }),
        h('span', { class: 'badge', title: 'Days in a row' }, `🔥 ${streak}`),
        h('span', { class: 'badge', title: 'Stars earned' }, `⭐ ${totalStars(p)}`),
        pill,
        h('button', { class: 'icon-btn', type: 'button', onclick: () => settings(p), 'aria-label': 'Settings' }, '⚙'),
      ),
      h(
        'div',
        { class: 'tiles two' },
        h(
          'button',
          { class: 'tile big lessons', type: 'button', onclick: () => go('lessons') },
          h('span', { class: 'tile-emoji' }, '📖'),
          h('span', { class: 'tile-title' }, 'Lessons'),
          h('span', { class: 'tile-sub' }, `${lessonDone} of ${LEVELS.length} levels done`),
          h('span', { class: 'tile-next' }, `Next: ${nextLevel.title}`),
        ),
        h(
          'button',
          { class: 'tile big songs', type: 'button', onclick: () => go('songs') },
          h('span', { class: 'tile-emoji' }, '🎵'),
          h('span', { class: 'tile-title' }, 'Songs'),
          h('span', { class: 'tile-sub' }, `${songDone} of ${SONGS.length} songs played`),
          h('span', { class: 'tile-next' }, `Try: ${nextSong.title}`),
        ),
      ),
    ),
  );
}

function settings(p) {
  const row = (label, on, onChange) => {
    const b = h('button', { class: `switch ${on ? 'on' : ''}`, type: 'button', role: 'switch', 'aria-checked': on }, h('i'));
    b.addEventListener('click', () => {
      on = !on;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on);
      onChange(on);
    });
    return h('div', { class: 'row' }, h('span', {}, label), b);
  };
  const nameIn = h('input', { class: 'input', value: p.name, maxlength: '20' });
  nameIn.addEventListener('change', () => nameIn.value.trim() && updateProfile(p, { name: nameIn.value.trim() }));
  const avatarBtn = h('button', { class: 'avatar sm btn-ish', type: 'button', onclick: () => { cycleAvatar(p); avatarBtn.textContent = p.avatar; } }, p.avatar);
  const log = h('pre', { class: 'log' });
  const status = h('div', { class: 'muted small' });
  const paint = () => {
    status.textContent = midi.connected
      ? `Connected: ${midi.names.join(', ')}`
      : midi.error || (midi.supported ? 'Not connected yet.' : 'This browser cannot connect to a piano. On Android use Chrome.');
    log.textContent = midi.log.length ? midi.log.join('\n') : 'Play a key on the piano to see messages here.';
  };
  paint();
  const off = onStatus(paint);
  const timer = setInterval(paint, 700);

  const body = h(
    'div',
    { class: 'settings' },
    h('div', { class: 'row' }, avatarBtn, nameIn),
    row('Note names on the keys', p.settings.names, (v) => updateSettings(p, { names: v })),
    row('Highlight the key to press', p.settings.hint, (v) => updateSettings(p, { hint: v })),
    row('Sounds (on-screen keys and beeps)', p.settings.sound, (v) => updateSettings(p, { sound: v })),
    h('h3', {}, 'Piano connection'),
    status,
    h('button', { class: 'btn', type: 'button', onclick: async () => { await connectMidi(); paint(); } }, 'Connect piano'),
    log,
    h('div', { class: 'muted small' }, `Version ${typeof __BUILD__ === 'undefined' ? 'dev' : __BUILD__}`),
    getProfiles().length > 1
      ? h('button', { class: 'btn danger', type: 'button', onclick: () => {
          if (confirm(`Delete ${p.name} and all their progress?`)) {
            deleteProfile(p.id);
            document.querySelector('.overlay')?.remove();
            go('start');
          }
        } }, `Delete ${p.name}`)
      : null,
  );
  const m = modal('Settings', body, [{ label: 'Done', primary: true, onClick: (close) => { off(); clearInterval(timer); close(); go('home'); } }]);
  return m;
}
