import { h, stars, overlay } from '../ui.js';
import { go } from '../router.js';
import { getActive, recordResult } from '../store.js';
import { LEVELS, levelById } from '../lessons.js';
import { drawTarget } from '../notation.js';
import { playShell } from '../playShell.js';
import { subscribe } from '../input.js';
import { blip } from '../audio.js';
import { starsFor, spokenName } from '../music.js';

export function lessonsList(root) {
  const p = getActive();
  const recommended = LEVELS.find((l) => !(p.lessons[l.id] && p.lessons[l.id].stars));
  root.append(
    h(
      'div',
      { class: 'screen' },
      h('header', { class: 'bar' }, h('button', { class: 'icon-btn', type: 'button', onclick: () => go('home') }, '←'), h('div', { class: 'title' }, 'Reading lessons')),
      h(
        'div',
        { class: 'list' },
        LEVELS.map((l, i) => {
          const r = p.lessons[l.id];
          return h(
            'button',
            { class: `row-card ${recommended === l ? 'rec' : ''}`, type: 'button', onclick: () => go('lesson', { id: l.id }) },
            h('span', { class: 'num' }, i + 1),
            h('span', { class: 'grow' }, h('b', {}, l.title), h('small', {}, l.clef === 'grand' ? 'Both clefs' : l.clef === 'bass' ? 'Bass clef · left hand' : 'Treble clef · right hand')),
            recommended === l ? h('span', { class: 'tag' }, 'Next') : null,
            stars(r ? r.stars : 0),
          );
        }),
      ),
    ),
  );
}

const TOTAL = 12;

function makeQueue(pool, n) {
  const out = [];
  while (out.length < n) {
    const bag = [...pool].sort(() => Math.random() - 0.5);
    for (const note of bag) {
      if (out.length && out[out.length - 1].midi === note.midi) continue;
      out.push(note);
      if (out.length === n) break;
    }
  }
  return out;
}

export function lesson(root, { id, skipIntro = false }) {
  const p = getActive();
  const level = levelById(id);
  let cleanup = () => {};
  root.append(h('div', { class: 'screen' }));
  const host = root.firstChild;

  const intro = () => {
    host.innerHTML = '';
    host.append(
      h(
        'header',
        { class: 'bar' },
        h('button', { class: 'icon-btn', type: 'button', onclick: () => go('lessons') }, '←'),
        h('div', { class: 'title' }, `Level ${LEVELS.indexOf(level) + 1}`),
      ),
      h(
        'div',
        { class: 'intro card' },
        h('h2', {}, level.title),
        level.intro.map((t) => h('p', {}, t)),
        h('button', { class: 'btn primary big', type: 'button', onclick: () => { host.remove(); start(); } }, 'Start'),
      ),
    );
  };

  const start = () => {
    const holder = h('div', { class: 'screen nopad' });
    root.append(holder);
    const shell = playShell(holder, {
      title: level.title,
      profile: p,
      onBack: () => go('lessons'),
      hint: level.hint,
      onHint: () => showTarget(),
    });
    const queue = makeQueue(level.pool, TOTAL);
    let i = 0;
    let missesNow = 0;
    let firstTry = 0;
    const times = [];
    let t0 = 0;
    let locked = false;

    function showTarget() {
      const target = queue[i];
      shell.kb.setTarget(shell.hint() || missesNow >= 2 ? [target.midi] : []);
    }

    function show() {
      const target = queue[i];
      missesNow = 0;
      locked = false;
      drawTarget(shell.staff, { note: target, clef: level.clef });
      shell.kb.focus([target.midi]);
      showTarget();
      shell.setProgress(i / TOTAL);
      shell.say('');
      t0 = performance.now();
    }

    const unsub = subscribe((ev) => {
      if (ev.type !== 'on' || locked) return;
      const target = queue[i];
      if (ev.midi === target.midi) {
        locked = true;
        if (missesNow === 0) firstTry++;
        times.push(performance.now() - t0);
        shell.kb.flash(ev.midi, 'ok');
        drawTarget(shell.staff, { note: target, clef: level.clef, state: 'ok' });
        shell.say(spokenName(target), 'ok');
        if (p.settings.sound) blip(true);
        setTimeout(() => {
          i++;
          if (i >= TOTAL) finish();
          else show();
        }, 520);
      } else {
        missesNow++;
        shell.kb.flash(ev.midi, 'bad');
        drawTarget(shell.staff, { note: target, clef: level.clef, state: 'bad' });
        shell.say('Not quite', 'bad');
        if (p.settings.sound) blip(false);
        if (missesNow >= 2) shell.kb.setTarget([target.midi]);
        setTimeout(() => {
          if (!locked) {
            drawTarget(shell.staff, { note: target, clef: level.clef });
            shell.say('');
          }
        }, 450);
      }
    });

    function finish() {
      locked = true;
      shell.setProgress(1);
      const acc = firstTry / TOTAL;
      const s = starsFor(acc);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const { improved, streak } = recordResult(p, 'lessons', level.id, { stars: s, accuracy: acc, avgMs: avg });
      const idx = LEVELS.indexOf(level);
      const next = LEVELS[idx + 1];
      const o = overlay([
        h('h2', {}, s === 3 ? 'Brilliant!' : s === 2 ? 'Well done!' : 'Level complete'),
        stars(s),
        h('p', {}, `${firstTry} of ${TOTAL} right first time`),
        h('p', { class: 'muted' }, `About ${(avg / 1000).toFixed(1)} seconds per note`),
        improved ? h('p', { class: 'good' }, 'New best!') : null,
        streak > 1 ? h('p', { class: 'muted' }, `🔥 ${streak} days in a row`) : null,
        h(
          'div',
          { class: 'actions' },
          h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); go('lesson', { id: level.id, skipIntro: true }); } }, 'Again'),
          next ? h('button', { class: 'btn primary', type: 'button', onclick: () => { o.close(); go('lesson', { id: next.id }); } }, 'Next level') : null,
          h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); go('lessons'); } }, 'All levels'),
        ),
      ]);
    }

    cleanup = () => {
      unsub();
      shell.destroy();
    };
    show();
  };

  if (skipIntro) {
    host.remove();
    start();
  } else intro();
  return () => {
    cleanup();
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
  };
}
