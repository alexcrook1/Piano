// Turns imported notes into the app's song text ("C4/q E4+G4/h r/8 | ..."), one hand at a time.
import { midiToName, midiToNameFlat, parseSong } from '../music.js';

// Note lengths the notation can draw, in beats, longest first.
const SIZES = [
  [4, 'w'],
  [3, 'h.'],
  [2, 'h'],
  [1.5, 'q.'],
  [1, 'q'],
  [0.75, '8.'],
  [0.5, '8'],
  [0.25, '16'],
];
const grid = (t) => Math.round(t * 4) / 4;

function pieces(len) {
  const out = [];
  let left = len;
  for (const [b, tok] of SIZES) {
    while (left >= b - 1e-9) {
      out.push([b, tok]);
      left -= b;
    }
  }
  return out;
}
const largest = (len) => SIZES.find(([b]) => b <= len + 1e-9);

/**
 * notes: [{start, dur, midi, name?}] in beats. Returns {text, bars, noteCount, dropped, startBar} (startBar = the bar of the original where this part begins).
 * Everything is snapped to sixteenth notes. Long notes are cut at the bar line and chords are thinned to five notes.
 */
export function buildPart(notes, { beatsPerBar = 4, flats = false } = {}) {
  const bpb = beatsPerBar;
  let dropped = 0;
  const byStart = new Map();
  for (const n of notes) {
    if (n.midi < 21 || n.midi > 108) {
      dropped++;
      continue;
    }
    const s = grid(n.start);
    const dur = Math.max(0.25, grid(n.dur));
    let g = byStart.get(s);
    if (!g) byStart.set(s, (g = { start: s, dur: 0, tones: new Map() }));
    g.dur = Math.max(g.dur, dur);
    const name = n.name || (flats ? midiToNameFlat(n.midi) : midiToName(n.midi));
    g.tones.set(n.midi, name);
  }
  const events = [...byStart.values()].sort((a, b) => a.start - b.start);
  if (!events.length) return { text: '', bars: 0, noteCount: 0, dropped, startBar: 0 };

  events.forEach((e, i) => {
    const gap = i + 1 < events.length ? events[i + 1].start - e.start : e.dur;
    let len = Math.min(e.dur, gap);
    if (len >= gap * 0.6) len = gap; // join up notes that are nearly legato
    e.len = Math.max(0.25, len);
    let midis = [...e.tones.keys()].sort((a, b) => a - b);
    if (midis.length > 5) {
      dropped += midis.length - 5;
      midis = [midis[0], midis[1], midis[Math.floor(midis.length / 2)], midis[midis.length - 2], midis[midis.length - 1]];
    }
    e.names = midis.map((m) => e.tones.get(m));
  });

  const firstBar = Math.floor(events[0].start / bpb + 1e-9);
  const lastEv = events[events.length - 1];
  const lastBar = Math.floor((lastEv.start + 1e-9) / bpb);
  const bars = [];
  let k = 0;
  for (let b = firstBar; b <= lastBar; b++) {
    const barStart = b * bpb;
    const barEnd = barStart + bpb;
    const toks = [];
    let cursor = barStart;
    const rest = (len) => pieces(len).forEach(([, tok]) => toks.push(`r/${tok}`));
    while (k < events.length && events[k].start < barEnd - 1e-9) {
      const e = events[k++];
      if (e.start > cursor) rest(e.start - cursor);
      const len = Math.min(e.len, barEnd - e.start);
      const [size, tok] = largest(len);
      toks.push(`${e.names.join('+')}/${tok}`);
      if (len - size > 1e-9) rest(len - size);
      cursor = e.start + len;
    }
    if (cursor < barEnd - 1e-9) rest(barEnd - cursor);
    bars.push(toks);
  }
  const noteCount = events.length;
  const text = bars.map((t) => t.join(' ')).join(' |\n');
  parseSong(text, bpb); // throws if a bar does not add up
  return { text, bars: bars.length, noteCount, dropped, startBar: firstBar };
}

/**
 * Work out which parts a parsed file offers. A track that has both hands in it is split at middle C.
 * Returns [{key, name, hand, notes, bars, noteCount}]
 */
export function candidatesFrom(parsed) {
  const out = [];
  const add = (name, hand, notes, id) => {
    if (!notes.length) return;
    const built = buildPart(notes, parsed);
    if (!built.noteCount) return;
    out.push({ key: id, name, hand, built });
  };
  parsed.tracks.forEach((tr, i) => {
    const name = tr.name || `Track ${i + 1}`;
    if (tr.hand) return add(name, tr.hand, tr.notes, `t${i}`);
    const low = tr.notes.filter((n) => n.midi < 60);
    const high = tr.notes.filter((n) => n.midi >= 60);
    if (Math.min(low.length, high.length) / tr.notes.length >= 0.15) {
      add(`${name}: right hand`, 'right', high, `t${i}r`);
      add(`${name}: left hand`, 'left', low, `t${i}l`);
    } else {
      const mean = tr.notes.reduce((a, n) => a + n.midi, 0) / tr.notes.length;
      add(name, mean >= 60 ? 'right' : 'left', tr.notes, `t${i}`);
    }
  });
  return out;
}
