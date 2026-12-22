// Drawing music with VexFlow (SVG). Everything is drawn into a viewBox so it scales to its container.
import {
  Renderer, Stave, StaveNote, Voice, Formatter, Accidental, Dot, Beam, StaveConnector, Barline, Annotation,
} from 'vexflow';
import { vexKey, nameChord, countLabel } from './music.js';

const INK = '#1f1b3a';
const OK = '#16a34a';
const BAD = '#dc2626';
const CUR = '#2563eb';

function makeContext(container, w, h) {
  container.innerHTML = '';
  const r = new Renderer(container, Renderer.Backends.SVG);
  r.resize(w, h);
  const ctx = r.getContext();
  const svg = container.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.style.width = '100%';
  svg.style.height = '100%';
  ctx.setFillStyle(INK);
  ctx.setStrokeStyle(INK);
  return ctx;
}

function style(el, colour) {
  el.setStyle({ fillStyle: colour, strokeStyle: colour });
}

function buildNote(n, clef, duration = 'w', colour = INK) {
  const note = new StaveNote({ keys: [vexKey(n)], duration, clef, auto_stem: true });
  if (n.acc) note.addModifier(new Accidental(n.acc), 0);
  style(note, colour);
  return note;
}

/**
 * Show one target note on a treble, bass or grand stave.
 * state: 'idle' | 'ok' | 'bad'
 */
export function drawTarget(container, { note, clef, state = 'idle' }) {
  const grand = clef === 'grand';
  const W = 236;
  const H = grand ? 225 : 125;
  const ctx = makeContext(container, W, H);
  const colour = state === 'ok' ? OK : state === 'bad' ? BAD : INK;
  const noteClef = grand ? (note.midi >= 60 ? 'treble' : 'bass') : clef;

  const mk = (y, c) => {
    const s = new Stave(10, y, W - 20);
    s.addClef(c).setContext(ctx).draw();
    return s;
  };
  const top = grand ? mk(0, 'treble') : noteClef === 'treble' ? mk(0, 'treble') : null;
  const bottom = grand ? mk(100, 'bass') : noteClef === 'bass' ? mk(0, 'bass') : null;
  if (grand) {
    new StaveConnector(top, bottom).setType('brace').setContext(ctx).draw();
    new StaveConnector(top, bottom).setType('singleLeft').setContext(ctx).draw();
  }
  const stave = noteClef === 'treble' ? top : bottom;
  const sn = buildNote(note, noteClef, 'w', colour);
  const voice = new Voice({ num_beats: 4, beat_value: 4 }).setMode(Voice.Mode.SOFT);
  voice.addTickables([sn]);
  new Formatter().joinVoices([voice]).format([voice], 60);
  sn.setXShift(46);
  voice.draw(ctx, stave);
}

/** Split measures into pages */
export function pagesFor(song, perPage) {
  const pages = [];
  for (let i = 0; i < song.measures.length; i += perPage) pages.push(song.measures.slice(i, i + perPage));
  return pages;
}

/**
 * Draw one page of a song.
 * current: index of the event the player must play now (events before it are shown as done)
 * wrong: true if the player just hit a wrong key
 */
export function drawSongPage(container, song, { page, perPage, current, wrong = false, counts = true }) {
  const clef = song.hand === 'left' ? 'bass' : 'treble';
  const bpb = song.beatsPerBar || 4;
  const W = perPage >= 4 ? 700 : perPage === 3 ? 580 : 420;
  const nameOfEvent = (ev) => ev.label || (!ev.rest && ev.notes.length > 1 ? (nameChord(ev.midis, ev.notes) || {}).symbol : null);
  const lift = song.events.some((e) => nameOfEvent(e)) ? 26 : 0; // headroom for chord names
  const H = 150 + lift + 16; // and for the beat counts under the notes
  const ctx = makeContext(container, W, H);
  const pages = pagesFor(song, perPage);
  const measures = pages[page] || [];
  const firstPage = page === 0;
  const clefW = 46 + (firstPage ? 26 : 0);
  const mw = (W - 12 - clefW) / perPage;
  const totalMeasures = song.measures.length;
  let x = 6;
  let currentNote = null;
  let currentStave = null;

  measures.forEach((m, i) => {
    const absMeasure = page * perPage + i;
    const width = mw + (i === 0 ? clefW : 0);
    const stave = new Stave(x, lift, width);
    if (i === 0) {
      stave.addClef(clef);
      if (firstPage) stave.addTimeSignature(`${bpb}/4`);
    }
    if (absMeasure === totalMeasures - 1) stave.setEndBarType(Barline.type.END);
    stave.setContext(ctx).draw();

    const seen = {}; // accidentals already shown in this bar, so a later natural can be marked
    const notes = m.map((ev) => {
      const dur = ev.dur + (ev.dotted ? 'd' : '');
      const done = ev.index < current;
      const isCur = ev.index === current;
      const colour = done ? OK : isCur ? (wrong ? BAD : CUR) : INK;
      let sn;
      if (ev.rest) {
        sn = new StaveNote({ keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: dur + 'r', clef });
      } else {
        sn = new StaveNote({ keys: ev.notes.map(vexKey), duration: dur, clef, auto_stem: true });
        ev.notes.forEach((n, k) => {
          const pos = `${n.letter}${n.octave}`;
          if (n.acc) sn.addModifier(new Accidental(n.acc), k);
          else if (seen[pos]) sn.addModifier(new Accidental('n'), k);
          seen[pos] = n.acc;
        });
      }
      const chordName = nameOfEvent(ev);
      if (chordName) {
        const ann = new Annotation(chordName).setFont('Arial', 15, 'bold').setVerticalJustification(Annotation.VerticalJustify.TOP);
        sn.addModifier(ann, 0);
      }
      if (!ev.rest && counts) {
        const cnt = new Annotation(countLabel(ev.beats)).setFont('Arial', 12, 'normal').setVerticalJustification(Annotation.VerticalJustify.BOTTOM);
        sn.addModifier(cnt, 0);
      }
      if (ev.dotted) Dot.buildAndAttach([sn], { all: true });
      style(sn, colour);
      if (isCur) currentNote = sn;
      return sn;
    });
    const voice = new Voice({ num_beats: bpb, beat_value: 4 }).setMode(Voice.Mode.SOFT);
    voice.addTickables(notes);
    const avail = Math.max(50, stave.getNoteEndX() - stave.getNoteStartX() - 14);
    new Formatter().joinVoices([voice]).format([voice], avail);
    const beams = Beam.generateBeams(notes);
    voice.draw(ctx, stave);
    beams.forEach((b) => b.setContext(ctx).draw());
    if (currentNote && !currentStave) currentStave = stave;
    x += width;
  });

  // soft highlight behind the current note
  if (currentNote && currentStave) {
    const nx = currentNote.getAbsoluteX();
    const y0 = currentStave.getYForLine(0);
    ctx.save();
    ctx.setFillStyle(wrong ? 'rgba(220,38,38,0.12)' : 'rgba(37,99,235,0.13)');
    ctx.fillRect(nx - 13, y0 - 26, 34, 40 + 52);
    ctx.restore();
  }
  return { pages: pages.length };
}

/** page number a given event index lives on */
export function pageOfEvent(song, index, perPage) {
  for (let m = 0; m < song.measures.length; m++) {
    if (song.measures[m].some((e) => e.index === index)) return Math.floor(m / perPage);
  }
  return Math.floor((song.measures.length - 1) / perPage);
}

/**
 * Draw one page of a two-handed piece on a grand stave (treble above bass, joined by a brace).
 * model comes from grandModelById. current: index of the group to play now (groups before it are shown as done).
 */
export function drawGrandPage(container, model, { page, perPage, current, wrong = false }) {
  const bpb = model.beatsPerBar;
  const W = perPage >= 3 ? 700 : perPage === 2 ? 580 : 380;
  const nameOf = (ev) => (!ev.rest && ev.notes.length > 2 ? (nameChord(ev.midis, ev.notes) || {}).symbol : null);
  const hasNames = model.bars.some((b) => b.treble && b.treble.some(nameOf));
  const lift = hasNames ? 24 : 0;
  const gap = 90;
  const H = lift + gap + 120;
  const ctx = makeContext(container, W, H);
  const first = page * perPage;
  const bars = model.bars.slice(first, first + perPage);
  const clefW = 46 + (page === 0 ? 26 : 0);
  const mw = (W - 26 - clefW) / perPage;
  let x = 18;
  let cur = null;

  bars.forEach((bar, i) => {
    const absBar = first + i;
    const width = mw + (i === 0 ? clefW : 0);
    const top = new Stave(x, lift, width);
    const bottom = new Stave(x, lift + gap, width);
    if (i === 0) {
      top.addClef('treble');
      bottom.addClef('bass');
      if (page === 0) {
        top.addTimeSignature(`${bpb}/4`);
        bottom.addTimeSignature(`${bpb}/4`);
      }
    }
    const last = absBar === model.bars.length - 1;
    if (last) {
      top.setEndBarType(Barline.type.END);
      bottom.setEndBarType(Barline.type.END);
    }
    top.setContext(ctx).draw();
    bottom.setContext(ctx).draw();
    if (i === 0) {
      new StaveConnector(top, bottom).setType('brace').setContext(ctx).draw();
      new StaveConnector(top, bottom).setType('singleLeft').setContext(ctx).draw();
    }
    new StaveConnector(top, bottom).setType(last ? 'boldDoubleRight' : 'singleRight').setContext(ctx).draw();

    const make = (events, clef, stave) => {
      if (!events) {
        const rest = new StaveNote({ keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: bpb === 2 ? 'hr' : bpb === 3 ? 'hr' : 'wr', clef, align_center: true });
        if (bpb === 3) Dot.buildAndAttach([rest], { all: true });
        return { notes: [rest] };
      }
      const seen = {};
      const notes = events.map((ev) => {
        const dur = ev.dur + (ev.dotted ? 'd' : '');
        let sn;
        if (ev.rest) {
          sn = new StaveNote({ keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: dur + 'r', clef });
        } else {
          sn = new StaveNote({ keys: ev.notes.map(vexKey), duration: dur, clef, auto_stem: true });
          ev.notes.forEach((n, k) => {
            const pos = `${n.letter}${n.octave}`;
            if (n.acc) sn.addModifier(new Accidental(n.acc), k);
            else if (seen[pos]) sn.addModifier(new Accidental('n'), k);
            seen[pos] = n.acc;
          });
          const done = ev.g < current;
          const isCur = ev.g === current;
          style(sn, done ? OK : isCur ? (wrong ? BAD : CUR) : INK);
          if (isCur && !cur) cur = { note: sn, top, bottom };
          const nm = clef === 'treble' ? nameOf(ev) : null;
          if (nm) sn.addModifier(new Annotation(nm).setFont('Arial', 14, 'bold').setVerticalJustification(Annotation.VerticalJustify.TOP), 0);
        }
        if (ev.dotted) Dot.buildAndAttach([sn], { all: true });
        return sn;
      });
      return { notes };
    };
    const t = make(bar.treble, 'treble', top);
    const b = make(bar.bass, 'bass', bottom);
    const vt = new Voice({ num_beats: bpb, beat_value: 4 }).setMode(Voice.Mode.SOFT).addTickables(t.notes);
    const vb = new Voice({ num_beats: bpb, beat_value: 4 }).setMode(Voice.Mode.SOFT).addTickables(b.notes);
    const avail = Math.max(50, top.getNoteEndX() - top.getNoteStartX() - 14);
    const fmt = new Formatter();
    fmt.joinVoices([vt]);
    fmt.joinVoices([vb]);
    fmt.format([vt, vb], avail);
    const beams = [...(bar.treble ? Beam.generateBeams(t.notes) : []), ...(bar.bass ? Beam.generateBeams(b.notes) : [])];
    vt.draw(ctx, top);
    vb.draw(ctx, bottom);
    beams.forEach((bm) => bm.setContext(ctx).draw());
    x += width;
  });

  if (cur) {
    const nx = cur.note.getAbsoluteX();
    const y0 = cur.top.getYForLine(0) - 18;
    const y1 = cur.bottom.getYForLine(4) + 18;
    ctx.save();
    ctx.setFillStyle(wrong ? 'rgba(220,38,38,0.12)' : 'rgba(37,99,235,0.13)');
    ctx.fillRect(nx - 14, y0, 36, y1 - y0);
    ctx.restore();
  }
  return { pages: Math.ceil(model.bars.length / perPage) };
}
