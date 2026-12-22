// Both hands of an imported piece on a grand stave. You play each moment (both hands together) at your own pace.
import { h, stars, overlay, toast } from '../ui.js';
import { go } from '../router.js';
import { getActive, recordResult } from '../store.js';
import { grandModelById } from '../timeline.js';
import { drawGrandPage } from '../notation.js';
import { playShell, speedChips, songSpeed } from '../playShell.js';
import { subscribe, held } from '../input.js';
import { blip, noteOn, noteOff } from '../audio.js';
import { starsFor, nameChord, lengthName, beatsWord } from '../music.js';

export function grand(root, { id }) {
  const p = getActive();
  const model = grandModelById(id);
  if (!model) return go('songs');
  const pieceId = id.split(':')[1];
  const holder = h('div', { class: 'screen nopad' });
  root.append(holder);

  const { groups, beatsPerBar: bpb } = model;
  let gi = 0;
  let firstTry = 0;
  let failedThis = false;
  let failedCount = 0;
  let finished = false;
  let listening = null;

  const listenBtn = h('button', { class: 'chip wide', type: 'button', 'aria-label': 'Listen to the piece' });
  const setListenLabel = (on) => (listenBtn.innerHTML = on ? '■<span class="long"> Stop</span>' : '▶<span class="long"> Listen</span>');
  setListenLabel(false);
  const restartBtn = h('button', { class: 'chip', type: 'button', title: 'Start again' }, '↺');
  const fallBtn = h('button', { class: 'chip wide', type: 'button', title: 'Falling notes', onclick: () => go('fall', { id }) }, '⬇', h('span', { class: 'long' }, ' Falling'));
  const shell = playShell(holder, {
    title: model.title,
    profile: p,
    onBack: () => go('piece', { id: pieceId }),
    extras: [listenBtn, restartBtn, fallBtn],
    hint: p.settings.hint,
    persistHint: true,
    info: true,
    onHint: () => setTarget(),
  });
  shell.kb.fit(model.lo, model.hi);

  const handLines = h('div', { class: 'len-col' });
  const chordText = h('div', { class: 'chord-text hide' });
  shell.info.append(handLines, chordText, speedChips(p, () => {}));

  const barOf = (g) => Math.min(model.bars.length - 1, Math.floor((groups[Math.min(g, groups.length - 1)].t + 1e-9) / bpb));

  function draw(g = gi, wrong = false) {
    const cw = shell.staff.clientWidth;
    const perPage = cw >= 1000 ? 3 : cw >= 560 ? 2 : 1;
    const page = Math.floor(barOf(Math.min(g, groups.length - 1)) / perPage);
    drawGrandPage(shell.staff, model, { page, perPage, current: g, wrong });
  }

  function showInfo(g = gi) {
    shell.info.classList.toggle('hide', finished || g >= groups.length);
    if (g >= groups.length) return;
    const bar = model.bars[barOf(g)];
    const lines = [];
    let chord = null;
    for (const [name, label] of [['treble', 'Right hand'], ['bass', 'Left hand']]) {
      const ev = (bar[name] || []).find((e) => !e.rest && e.g === g);
      if (!ev) continue;
      lines.push(h('div', { class: 'len-text' }, h('b', {}, label), ` · ${lengthName(ev)} · hold for ${beatsWord(ev.beats)}`));
      if (name === 'treble' && ev.midis.length > 1) chord = nameChord(ev.midis, ev.notes);
    }
    handLines.replaceChildren(...lines);
    chordText.replaceChildren(...(chord ? [h('b', {}, chord.full), ' chord'] : []));
    chordText.classList.toggle('hide', !chord);
  }

  function setTarget() {
    if (gi >= groups.length) return shell.kb.setTarget([]);
    shell.kb.setTarget(shell.hint() || failedCount >= 2 ? groups[gi].midis : []);
  }
  function refresh() {
    draw();
    setTarget();
    showInfo();
    shell.setProgress(gi / groups.length);
  }

  const unsub = subscribe((ev) => {
    if (ev.type !== 'on' || finished || listening) return;
    const need = groups[gi].midis;
    if (need.includes(ev.midi)) {
      shell.kb.flash(ev.midi, 'ok');
      if (need.every((m) => held.has(m))) {
        if (p.settings.sound) blip(true);
        if (!failedThis) firstTry++;
        failedThis = false;
        failedCount = 0;
        gi++;
        if (gi >= groups.length) return finish();
        refresh();
      }
    } else {
      failedThis = true;
      failedCount++;
      shell.kb.flash(ev.midi, 'bad');
      if (p.settings.sound) blip(false);
      draw(gi, true);
      if (failedCount >= 2) setTarget();
      setTimeout(() => !finished && !listening && draw(), 350);
    }
  });

  function finish() {
    finished = true;
    shell.setProgress(1);
    shell.kb.setTarget([]);
    shell.info.classList.add('hide');
    draw(groups.length);
    const acc = firstTry / groups.length;
    const st = starsFor(acc);
    const { improved, streak } = recordResult(p, 'songs', id, { stars: st, accuracy: acc });
    const o = overlay([
      h('h2', {}, st === 3 ? 'Bravo!' : st === 2 ? 'Lovely playing!' : 'You played it!'),
      stars(st),
      h('p', {}, `${firstTry} of ${groups.length} steps right first time`),
      improved ? h('p', { class: 'good' }, 'New best!') : null,
      streak > 1 ? h('p', { class: 'muted' }, `🔥 ${streak} days in a row`) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); go('grand', { id }); } }, 'Again'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => { o.close(); go('piece', { id: pieceId }); } }, 'Back'),
      ),
    ]);
  }

  restartBtn.addEventListener('click', () => {
    stopListen();
    gi = 0;
    firstTry = 0;
    failedThis = false;
    failedCount = 0;
    finished = false;
    refresh();
  });

  function stopListen() {
    if (!listening) return;
    listening.timers.forEach(clearTimeout);
    listening.on.forEach((m) => noteOff(m));
    listening = null;
    setListenLabel(false);
    if (!finished) refresh();
  }
  listenBtn.addEventListener('click', () => {
    if (listening) return stopListen();
    const beatMs = 60000 / (model.bpm * songSpeed(p));
    listening = { timers: [], on: new Set() };
    setListenLabel(true);
    shell.kb.setTarget([]);
    const L = listening;
    groups.forEach((g, i) => {
      L.timers.push(setTimeout(() => { draw(i); showInfo(i); }, g.t * beatMs));
    });
    let end = 0;
    for (const bar of model.bars) {
      for (const side of [bar.treble, bar.bass]) {
        for (const ev of side || []) {
          if (ev.rest) continue;
          end = Math.max(end, ev.t + ev.beats);
          L.timers.push(setTimeout(() => ev.midis.forEach((m) => { noteOn(m, 80); L.on.add(m); }), ev.t * beatMs));
          L.timers.push(setTimeout(() => ev.midis.forEach((m) => { noteOff(m); L.on.delete(m); }), (ev.t + ev.beats) * beatMs * 0.96));
        }
      }
    }
    L.timers.push(setTimeout(stopListen, end * beatMs + 150));
  });

  const ro = new ResizeObserver(() => !listening && !finished && draw());
  ro.observe(shell.staff);

  window.__piano = window.__piano || {};
  window.__piano.grand = { model, state: () => ({ gi, firstTry, finished }) };

  refresh();
  if (model.legacy) toast('If the hands look out of step, import the file again to line them up.', 6000);
  return () => {
    unsub();
    ro.disconnect();
    stopListen();
    shell.destroy();
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
    if (window.__piano) delete window.__piano.grand;
  };
}
