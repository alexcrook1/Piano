import { h, stars, overlay } from '../ui.js';
import { go } from '../router.js';
import { getActive, recordResult } from '../store.js';
import { SONGS, songById } from '../songs.js';
import { LIBRARY, libraryEntry } from '../library.js';
import { listPieces } from '../imports.js';
import { drawSongPage, pagesFor, pageOfEvent } from '../notation.js';
import { playShell } from '../playShell.js';
import { subscribe, held } from '../input.js';
import { blip, noteOn, noteOff } from '../audio.js';
import { starsFor } from '../music.js';

export function songsList(root) {
  const p = getActive();
  root.append(
    h(
      'div',
      { class: 'screen' },
      h('header', { class: 'bar' }, h('button', { class: 'icon-btn', type: 'button', onclick: () => go('home') }, '←'), h('div', { class: 'title' }, 'Songs')),
      h(
        'div',
        { class: 'list' },
        h('button', { class: 'btn primary big', type: 'button', onclick: () => go('import') }, '＋ Import music'),
        listPieces().length ? h('h3', { class: 'section' }, 'My imports') : null,
        listPieces().map((it) =>
          h(
            'button',
            { class: 'row-card', type: 'button', onclick: () => go('piece', { id: it.id }) },
            h('span', { class: 'num emoji' }, '🎼'),
            h('span', { class: 'grow' }, h('b', {}, it.title), h('small', {}, `${it.parts.length} part${it.parts.length > 1 ? 's' : ''}`)),
          ),
        ),
        h('h3', { class: 'section' }, 'Tunes to read'),
        SONGS.map((s) => {
          const r = p.songs[s.id];
          return h(
            'button',
            { class: 'row-card', type: 'button', onclick: () => go('song', { id: s.id }) },
            h('span', { class: 'num emoji' }, s.emoji),
            h('span', { class: 'grow' }, h('b', {}, s.title), h('small', {}, `${s.measures.length} bars · ${s.hand === 'left' ? 'left hand' : 'right hand'}`)),
            stars(r ? r.stars : 0),
          );
        }),
        h('h3', { class: 'section' }, 'Our library'),
        LIBRARY.map((e) => {
          const ready = e.status === 'ready';
          const got = ready ? e.parts.filter((pt) => p.songs[`${e.id}:${pt.id}`]).length : 0;
          return h(
            'button',
            { class: `row-card ${ready ? '' : 'dim'}`, type: 'button', onclick: () => go('library', { id: e.id }) },
            h('span', { class: 'num emoji' }, ready ? '🎸' : '⏳'),
            h('span', { class: 'grow' }, h('b', {}, e.title), h('small', {}, ready ? `${e.artist} · ${e.parts.length} part${e.parts.length > 1 ? 's' : ''}` : `${e.artist} · waiting for chords`)),
            ready ? h('span', { class: 'muted small' }, `${got}/${e.parts.length}`) : null,
          );
        }),
      ),
    ),
  );
}

export function library(root, { id }) {
  const p = getActive();
  const e = libraryEntry(id);
  root.append(
    h(
      'div',
      { class: 'screen' },
      h('header', { class: 'bar' }, h('button', { class: 'icon-btn', type: 'button', onclick: () => go('songs') }, '←'), h('div', { class: 'title' }, e.title)),
      h(
        'div',
        { class: 'list' },
        h('div', { class: 'muted' }, `${e.artist}${e.key ? ' · ' + e.key : ''}`),
        h('p', { class: 'note' }, e.note),
        e.parts.map((pt) => {
          const r = p.songs[`${e.id}:${pt.id}`];
          return h(
            'button',
            { class: 'row-card', type: 'button', onclick: () => go('song', { id: `${e.id}:${pt.id}` }) },
            h('span', { class: 'num emoji' }, '🎹'),
            h('span', { class: 'grow' }, h('b', {}, pt.title), h('small', {}, `${pt.bars.length} bars · chords, right hand`)),
            stars(r ? r.stars : 0),
          );
        }),
      ),
    ),
  );
}

export function song(root, { id }) {
  const p = getActive();
  const s = songById(id);
  const holder = h('div', { class: 'screen nopad' });
  root.append(holder);

  let current = 0;
  let firstTry = 0;
  let failedThis = false;
  let wrongFlash = false;
  let listening = null;
  let finished = false;
  let perPage = 2;

  const listenBtn = h('button', { class: 'chip wide', type: 'button', 'aria-label': 'Listen to the song' });
  const setListenLabel = (playing) => {
    listenBtn.innerHTML = playing ? '■<span class="long"> Stop</span>' : '▶<span class="long"> Listen</span>';
  };
  setListenLabel(false);
  const restartBtn = h('button', { class: 'chip', type: 'button', title: 'Start again' }, '↺');
  const shell = playShell(holder, {
    title: s.title,
    profile: p,
    onBack: () => go('songs'),
    extras: [listenBtn, restartBtn],
    hint: p.settings.hint,
    persistHint: true,
    onHint: () => setTarget(),
  });

  const skipRests = () => {
    while (current < s.events.length && s.events[current].rest) current++;
  };

  function draw(cur = current, wrong = false) {
    const cw = shell.staff.clientWidth;
    perPage = cw >= 1000 ? 4 : cw >= 560 ? 3 : 2;
    const page = pageOfEvent(s, Math.min(cur, s.events.length - 1), perPage);
    drawSongPage(shell.staff, s, { page, perPage, current: cur, wrong });
  }

  function setTarget() {
    const ev = s.events[current];
    if (!ev) return shell.kb.setTarget([]);
    shell.kb.setTarget(shell.hint() || failedCount >= 2 ? ev.midis : []);
    shell.kb.focus(ev.midis);
  }
  let failedCount = 0;

  function refresh() {
    draw();
    setTarget();
    shell.setProgress(current / s.events.length);
  }

  function advance() {
    if (!failedThis) firstTry++;
    failedThis = false;
    failedCount = 0;
    current++;
    skipRests();
    if (current >= s.events.length) return finish();
    refresh();
  }

  const unsub = subscribe((ev) => {
    if (ev.type !== 'on' || finished || listening) return;
    const target = s.events[current];
    if (!target) return;
    if (target.midis.includes(ev.midi)) {
      shell.kb.flash(ev.midi, 'ok');
      if (target.midis.every((m) => held.has(m))) {
        if (p.settings.sound) blip(true);
        advance();
      }
    } else {
      failedThis = true;
      failedCount++;
      shell.kb.flash(ev.midi, 'bad');
      if (p.settings.sound) blip(false);
      wrongFlash = true;
      draw(current, true);
      if (failedCount >= 2) setTarget();
      setTimeout(() => {
        wrongFlash = false;
        if (!finished && !listening) draw();
      }, 350);
    }
  });

  function finish() {
    finished = true;
    shell.setProgress(1);
    shell.kb.setTarget([]);
    draw(s.events.length);
    const acc = firstTry / s.noteCount;
    const st = starsFor(acc);
    const { improved, streak } = recordResult(p, 'songs', s.id, { stars: st, accuracy: acc });
    const idx = SONGS.indexOf(s);
    const next = idx >= 0 ? SONGS[idx + 1] : null;
    const o = overlay([
      h('h2', {}, st === 3 ? 'Bravo!' : st === 2 ? 'Lovely playing!' : 'You played it!'),
      stars(st),
      h('p', {}, s.chords ? `${firstTry} of ${s.noteCount} chords right first time` : `${firstTry} of ${s.noteCount} notes right first time`),
      improved ? h('p', { class: 'good' }, 'New best!') : null,
      streak > 1 ? h('p', { class: 'muted' }, `🔥 ${streak} days in a row`) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); go('song', { id: s.id }); } }, 'Again'),
        next ? h('button', { class: 'btn primary', type: 'button', onclick: () => { o.close(); go('song', { id: next.id }); } }, 'Next song') : null,
        h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); go('songs'); } }, 'All songs'),
      ),
    ]);
  }

  restartBtn.addEventListener('click', () => {
    stopListen();
    current = 0;
    firstTry = 0;
    failedThis = false;
    failedCount = 0;
    finished = false;
    skipRests();
    refresh();
  });

  function stopListen() {
    if (!listening) return;
    clearTimeout(listening.timer);
    listening.on.forEach((m) => noteOff(m));
    listening = null;
    setListenLabel(false);
    refresh();
  }
  listenBtn.addEventListener('click', () => {
    if (listening) return stopListen();
    const beatMs = 60000 / s.bpm;
    listening = { timer: 0, on: [] };
    setListenLabel(true);
    shell.kb.setTarget([]);
    let i = 0;
    const step = () => {
      listening.on.forEach((m) => noteOff(m));
      listening.on = [];
      if (i >= s.events.length) return stopListen();
      const ev = s.events[i];
      draw(i);
      if (!ev.rest) {
        ev.midis.forEach((m) => noteOn(m, 80));
        listening.on = [...ev.midis];
        shell.kb.focus(ev.midis);
      }
      i++;
      listening.timer = setTimeout(step, ev.beats * beatMs * 0.97);
    };
    step();
  });

  const ro = new ResizeObserver(() => !listening && !finished && draw());
  ro.observe(shell.staff);

  skipRests();
  refresh();
  return () => {
    unsub();
    ro.disconnect();
    stopListen();
    shell.destroy();
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
  };
}
