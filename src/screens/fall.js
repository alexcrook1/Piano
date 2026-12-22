// Falling-notes practice: notes drop towards the keyboard, both hands at once, in time or at your own pace.
import { h, overlay, stars, toast } from '../ui.js';
import { go } from '../router.js';
import { getActive, recordResult, updateSettings } from '../store.js';
import { timelineById } from '../timeline.js';
import { playShell } from '../playShell.js';
import { subscribe } from '../input.js';
import { blip, noteOn, noteOff } from '../audio.js';
import { starsFor, pitchName } from '../music.js';

const COLOURS = { right: ['#7cb7ff', '#2f6fe0'], left: ['#4fe3a8', '#0f9d6b'] };
const WIN = { perfect: 0.09, good: 0.18, ok: 0.32 }; // seconds either side of the beat
const LOOK = 5; // beats visible above the keyboard
const SPEEDS = [0.5, 0.75, 1];

export function fall(root, { id }) {
  const p = getActive();
  const tl = timelineById(id);
  if (!tl) return go('songs');
  const holder = h('div', { class: 'screen nopad' });
  root.append(holder);

  let mode = p.settings.fallMode === 'wait' ? 'wait' : 'timed';
  let speed = SPEEDS.includes(p.settings.fallSpeed) ? p.settings.fallSpeed : 1;
  let demo = false;

  const notes = tl.notes.map((n) => ({ ...n, hit: false, missed: false }));
  const groups = tl.groups.map((g) => ({ t: g.t, items: g.idx.map((i) => notes[i]), done: false, stumbled: false }));

  const back = () => {
    const m = /^imp:([^:]+):/.exec(id);
    go(m ? 'piece' : 'songs', m ? { id: m[1] } : {});
  };

  let state = 'ready'; // ready | count | play | paused | done
  let resumeTo = 'play';
  let basePos = 0;
  let baseTime = 0;
  let pos = -tl.beatsPerBar;
  let raf = 0;
  let missPtr = 0;
  let soundPtr = 0;
  let lastCount = null;
  let tally;
  let note = null; // feedback text {text, colour, until}
  let lastTargets = '';
  const ringing = new Set();

  const playBtn = h('button', { class: 'chip wide', type: 'button', 'aria-label': 'Start or pause' });
  const restartBtn = h('button', { class: 'chip', type: 'button', title: 'Start again' }, '↺');
  const shell = playShell(holder, {
    title: tl.title,
    profile: p,
    onBack: back,
    extras: [playBtn, restartBtn],
    hint: p.settings.hint,
    persistHint: true,
    onHint: () => updateTargets(true),
  });
  shell.el.classList.add('fall');
  shell.kb.setAnimate(false);
  shell.kb.fit(tl.lo, tl.hi);

  const canvas = h('canvas', { class: 'fall-canvas' });
  const ctx = canvas.getContext('2d');
  const modeBtns = {
    timed: h('button', { class: 'chip', type: 'button' }, 'In time'),
    wait: h('button', { class: 'chip', type: 'button' }, 'Wait'),
  };
  const speedBtns = SPEEDS.map((s) => h('button', { class: 'chip', type: 'button' }, `${Math.round(s * 100)}%`));
  const watchBtn = h('button', { class: 'chip', type: 'button', title: 'Watch it played' }, '👁', h('span', { class: 'long' }, ' Watch'));
  const hands = [...new Set(notes.map((n) => n.hand))];
  const legend = h(
    'span',
    { class: 'fall-legend' },
    hands.map((hd) => h('span', {}, h('i', { style: `background:${COLOURS[hd][0]}` }), hd === 'left' ? 'Left' : 'Right')),
  );
  const controls = h('div', { class: 'fall-controls' }, modeBtns.timed, modeBtns.wait, ...speedBtns, watchBtn, legend);
  shell.staff.append(canvas, controls);

  const sec = () => 60 / (tl.bpm * speed);
  const posAt = (t) => basePos + (t - baseTime) / 1000 / sec();
  const rebase = (to) => {
    basePos = to;
    baseTime = performance.now();
  };

  function paintControls() {
    for (const k of Object.keys(modeBtns)) modeBtns[k].classList.toggle('on', !demo && mode === k);
    speedBtns.forEach((b, i) => b.classList.toggle('on', SPEEDS[i] === speed));
    watchBtn.classList.toggle('on', demo);
    const running = state === 'count' || state === 'play';
    playBtn.innerHTML = running ? '⏸<span class="long"> Pause</span>' : '▶<span class="long"> Play</span>';
  }

  function resetRun() {
    cancelAnimationFrame(raf);
    releaseAll();
    state = 'ready';
    pos = -tl.beatsPerBar;
    rebase(pos);
    missPtr = 0;
    soundPtr = 0;
    lastCount = null;
    note = null;
    tally = { perfect: 0, good: 0, ok: 0, late: 0, early: 0, missed: 0, wrong: 0, firstTry: 0 };
    notes.forEach((n) => {
      n.hit = false;
      n.missed = false;
    });
    groups.forEach((g) => {
      g.done = false;
      g.stumbled = false;
    });
    shell.setProgress(0);
    shell.kb.setTarget([]);
    lastTargets = '';
    paintControls();
    loop();
  }

  function start() {
    if (state === 'done') resetRun();
    if (state === 'ready') {
      state = 'count';
      rebase(pos);
    } else if (state === 'paused') {
      state = resumeTo;
      rebase(pos);
    }
    paintControls();
  }
  function pause() {
    if (state !== 'count' && state !== 'play') return;
    resumeTo = state;
    state = 'paused';
    releaseAll();
    paintControls();
  }
  const toggle = () => (state === 'count' || state === 'play' ? pause() : start());

  function releaseAll() {
    ringing.forEach((n) => {
      noteOff(n.midi);
      shell.kb.press(n.midi, false);
    });
    ringing.clear();
  }

  function say(text, colour) {
    note = { text, colour, until: performance.now() + 700 };
  }

  // ---- what happens when the player presses a key ----
  function pressTimed(midi, at) {
    const beat = posAt(at);
    const spb = sec();
    let best = null;
    let bestDiff = Infinity;
    for (const n of notes) {
      if (n.midi !== midi || n.hit || n.missed) continue;
      const d = (beat - n.t) * spb; // seconds; negative = early
      if (Math.abs(d) <= WIN.ok && Math.abs(d) < Math.abs(bestDiff)) {
        best = n;
        bestDiff = d;
      }
    }
    if (!best) {
      tally.wrong++;
      shell.kb.flash(midi, 'bad');
      say('Wrong note', '#fca5a5');
      return;
    }
    best.hit = true;
    shell.kb.flash(midi, 'ok');
    const a = Math.abs(bestDiff);
    if (a <= WIN.perfect) {
      tally.perfect++;
      say('Perfect!', '#86efac');
    } else if (a <= WIN.good) {
      tally.good++;
      say('Good', '#bfdbfe');
    } else {
      tally.ok++;
      bestDiff < 0 ? tally.early++ : tally.late++;
      say(bestDiff < 0 ? 'Early' : 'Late', '#fde68a');
    }
  }

  const nextGroup = () => groups.find((g) => !g.done);
  function pressWait(midi) {
    const g = nextGroup();
    if (!g || g.t - pos > 0.75) return;
    const n = g.items.find((x) => x.midi === midi && !x.hit);
    if (n) {
      n.hit = true;
      shell.kb.flash(midi, 'ok');
      if (g.items.every((x) => x.hit)) {
        g.done = true;
        if (!g.stumbled) tally.firstTry++;
        if (p.settings.sound) blip(true);
        if (pos >= g.t) rebase(g.t);
      }
    } else if (!g.items.some((x) => x.midi === midi)) {
      g.stumbled = true;
      tally.wrong++;
      shell.kb.flash(midi, 'bad');
      if (p.settings.sound) blip(false);
    }
  }

  const unsub = subscribe((ev) => {
    if (ev.type !== 'on' || demo || state !== 'play') return;
    if (mode === 'timed') pressTimed(ev.midi, ev.t);
    else pressWait(ev.midi);
  });

  // ---- finishing ----
  function result() {
    if (mode === 'wait') {
      const acc = tally.firstTry / groups.length;
      return { acc, line: `${tally.firstTry} of ${groups.length} steps right first time` };
    }
    const score = tally.perfect + tally.good * 0.85 + tally.ok * 0.6 - tally.wrong * 0.25;
    const acc = Math.max(0, Math.min(1, score / notes.length));
    const bits = [`${tally.perfect} perfect`, `${tally.good} good`];
    if (tally.ok) bits.push(`${tally.early} early, ${tally.late} late`);
    bits.push(`${tally.missed} missed`);
    return { acc, line: bits.join(' · ') };
  }
  function finish() {
    state = 'done';
    releaseAll();
    paintControls();
    shell.setProgress(1);
    shell.kb.setTarget([]);
    if (demo) return;
    const { acc, line } = result();
    const st = starsFor(acc);
    const { improved, streak } = recordResult(p, 'songs', id, { stars: st, accuracy: acc });
    const o = overlay([
      h('h2', {}, st === 3 ? 'Bravo!' : st === 2 ? 'Lovely playing!' : 'You played it!'),
      stars(st),
      h('p', {}, line),
      mode === 'timed' && tally.wrong ? h('p', { class: 'muted' }, `${tally.wrong} wrong note${tally.wrong > 1 ? 's' : ''}`) : null,
      improved ? h('p', { class: 'good' }, 'New best!') : null,
      streak > 1 ? h('p', { class: 'muted' }, `🔥 ${streak} days in a row`) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => { o.close(); resetRun(); start(); } }, 'Again'),
        h('button', { class: 'btn', type: 'button', onclick: () => { o.close(); back(); } }, 'Back'),
      ),
    ]);
  }

  // ---- every frame ----
  function updateTargets(force) {
    let mids = [];
    if (shell.hint() && (state === 'play' || state === 'count')) {
      if (mode === 'wait' && !demo) {
        const g = nextGroup();
        if (g && g.t - pos <= 0.75) mids = g.items.filter((x) => !x.hit).map((x) => x.midi);
      } else {
        mids = notes.filter((n) => !n.hit && !n.missed && n.t - pos <= 0.35 && pos < n.t + n.dur).map((n) => n.midi);
      }
    }
    const sig = mids.join(',');
    if (force || sig !== lastTargets) {
      lastTargets = sig;
      shell.kb.setTarget(mids);
    }
  }

  function step(now) {
    if (state !== 'count' && state !== 'play') return;
    let target = posAt(now);
    if (mode === 'wait' && !demo && state === 'play') {
      const g = nextGroup();
      if (g && target >= g.t) {
        target = g.t;
        rebase(g.t);
      }
    }
    if (target < 0) {
      const n = Math.ceil(-target - 1e-6);
      if (n !== lastCount) {
        lastCount = n;
        if (p.settings.sound || demo) blip(true);
      }
    }
    pos = target;
    if (state === 'count' && pos >= 0) state = 'play';
    if (!demo && mode === 'timed') {
      const limit = pos - WIN.ok / sec();
      while (missPtr < notes.length && notes[missPtr].t < limit) {
        const n = notes[missPtr++];
        if (!n.hit) {
          n.missed = true;
          tally.missed++;
        }
      }
    }
    if (demo) {
      while (soundPtr < notes.length && notes[soundPtr].t <= pos) {
        const n = notes[soundPtr++];
        noteOn(n.midi, 85);
        shell.kb.press(n.midi, true);
        ringing.add(n);
      }
      for (const n of [...ringing]) {
        if (n.t + n.dur * 0.95 <= pos) {
          noteOff(n.midi);
          shell.kb.press(n.midi, false);
          ringing.delete(n);
        }
      }
    }
    shell.setProgress(Math.max(0, pos) / tl.total);
    updateTargets();
    const ended = mode === 'wait' && !demo ? groups.every((g) => g.done) && pos >= tl.total - 0.01 : pos > tl.total + 0.8;
    if (ended) finish();
  }

  // ---- drawing ----
  let W = 0;
  let H = 0;
  function size() {
    const dpr = window.devicePixelRatio || 1;
    W = shell.staff.clientWidth;
    H = shell.staff.clientHeight;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const roundRect = (x, y, w, hh, r) => {
    r = Math.min(r, w / 2, hh / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + hh, r);
    ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  function draw() {
    if (!W || !H) return;
    const ppb = H / LOOK;
    const yOf = (beat) => H - (beat - pos) * ppb;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#15103a');
    g.addColorStop(1, '#0d0a26');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // faint lines at the left edge of every white key, so notes line up with the keys below
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let m = 21; m <= 108; m++) {
      const k = shell.kb.geometry(m);
      if (!k.black && k.x > -2 && k.x < W) ctx.fillRect(Math.round(k.x), 0, 1, H);
    }
    // beat and bar lines
    const bpb = tl.beatsPerBar;
    for (let b = Math.max(0, Math.ceil(pos)); b <= pos + LOOK; b++) {
      const y = yOf(b);
      const bar = b % bpb === 0;
      ctx.fillStyle = bar ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
      ctx.fillRect(0, Math.round(y), W, bar ? 2 : 1);
      if (bar) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillText(String(b / bpb + 1), 6, y - 4);
      }
    }
    // notes
    const names = p.settings.names;
    for (const n of notes) {
      const yBottom = yOf(n.t);
      const yTop = yOf(n.t + n.dur * 0.92);
      if (yTop >= H || yBottom <= 0) continue;
      const k = shell.kb.geometry(n.midi);
      if (k.x + k.w < 0 || k.x > W) continue;
      const [light, dark] = COLOURS[n.hand] || COLOURS.right;
      const x = k.x + 1;
      const w = Math.max(3, k.w - 2);
      const top = Math.min(yTop, yBottom - 8);
      const hh = yBottom - top;
      const active = n.t <= pos && pos < n.t + n.dur;
      ctx.save();
      ctx.globalAlpha = n.missed ? 0.5 : n.hit && !active ? 0.45 : 1;
      if (active && n.hit) {
        ctx.shadowColor = light;
        ctx.shadowBlur = 16;
      }
      const fill = ctx.createLinearGradient(0, top, 0, yBottom);
      fill.addColorStop(0, n.missed ? '#ef4444' : light);
      fill.addColorStop(1, n.missed ? '#991b1b' : dark);
      ctx.fillStyle = fill;
      roundRect(x, top, w, hh, 6);
      ctx.fill();
      ctx.strokeStyle = n.hit ? '#ffffff' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = n.hit ? 2 : 1;
      ctx.stroke();
      ctx.restore();
      if (names && w >= 17 && hh >= 18 && yBottom - 6 > 8) {
        ctx.fillStyle = 'rgba(5,10,30,0.85)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pitchName(n.midi), x + w / 2, yBottom - 6);
        ctx.textAlign = 'start';
      }
    }
    // the line where notes meet the keys
    const line = ctx.createLinearGradient(0, H - 12, 0, H);
    line.addColorStop(0, 'rgba(255,215,106,0)');
    line.addColorStop(1, 'rgba(255,215,106,0.9)');
    ctx.fillStyle = line;
    ctx.fillRect(0, H - 12, W, 12);

    // messages
    ctx.textAlign = 'center';
    if (state === 'count' && pos < 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `800 ${Math.min(120, H * 0.35)}px system-ui, sans-serif`;
      ctx.fillText(String(Math.ceil(-pos)), W / 2, H * 0.5);
    } else if (state === 'ready' || state === 'paused') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(state === 'ready' ? (demo ? 'Press play to watch' : 'Press play when you are ready') : 'Paused', W / 2, H * 0.55);
    }
    if (note && performance.now() < note.until) {
      ctx.fillStyle = note.colour;
      ctx.font = '800 26px system-ui, sans-serif';
      ctx.fillText(note.text, W / 2, H * 0.3);
    }
    ctx.textAlign = 'start';
  }

  function loop() {
    cancelAnimationFrame(raf);
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      step(performance.now());
      draw();
    };
    raf = requestAnimationFrame(frame);
  }

  // ---- controls ----
  playBtn.addEventListener('click', toggle);
  canvas.addEventListener('click', toggle);
  restartBtn.addEventListener('click', resetRun);
  Object.entries(modeBtns).forEach(([k, b]) =>
    b.addEventListener('click', () => {
      mode = k;
      demo = false;
      updateSettings(p, { fallMode: k });
      resetRun();
    }),
  );
  speedBtns.forEach((b, i) =>
    b.addEventListener('click', () => {
      if (state === 'play' || state === 'count') rebase((pos = posAt(performance.now())));
      speed = SPEEDS[i];
      updateSettings(p, { fallSpeed: speed });
      rebase(pos);
      paintControls();
    }),
  );
  watchBtn.addEventListener('click', () => {
    demo = !demo;
    resetRun();
  });
  const onHide = () => document.hidden && pause();
  document.addEventListener('visibilitychange', onHide);
  const ro = new ResizeObserver(() => {
    size();
    draw();
  });
  ro.observe(shell.staff);

  size();
  resetRun();
  if (tl.legacy) toast('If the hands look out of step, import the file again to line them up.', 6000);
  window.__piano.fall = { notes, tl, pos: () => pos, state: () => state, start };

  return () => {
    cancelAnimationFrame(raf);
    releaseAll();
    unsub();
    ro.disconnect();
    document.removeEventListener('visibilitychange', onHide);
    delete window.__piano.fall;
    shell.destroy();
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
  };
}
