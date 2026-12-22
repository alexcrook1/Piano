// Turns a song (or both hands of an imported piece) into one list of timed notes, for falling-notes practice.
import { songById } from './songs.js';
import { getPiece, importedPart } from './imports.js';

function notesOf(song, hand, offset = 0) {
  const out = [];
  let pos = offset;
  for (const ev of song.events) {
    if (!ev.rest) for (const midi of ev.midis) out.push({ t: pos, dur: ev.beats, midi, hand });
    pos += ev.beats;
  }
  return out;
}

function finish(info, notes) {
  notes.sort((a, b) => a.t - b.t || a.midi - b.midi);
  const groups = [];
  notes.forEach((n, i) => {
    const last = groups[groups.length - 1];
    if (last && last.t === n.t) last.idx.push(i);
    else groups.push({ t: n.t, idx: [i] });
  });
  return {
    ...info,
    notes,
    groups,
    lo: Math.min(...notes.map((n) => n.midi)),
    hi: Math.max(...notes.map((n) => n.midi)),
    total: Math.max(...notes.map((n) => n.t + n.dur)),
  };
}

/**
 * id is a song id, or "imp:<piece>:both" for every part of an imported piece together.
 * Returns {id, title, bpm, beatsPerBar, notes, groups, lo, hi, total, legacy} or null.
 */
export function timelineById(id) {
  const m = /^imp:([^:]+):both$/.exec(id);
  if (m) {
    const piece = getPiece(m[1]);
    if (!piece) return null;
    const bpb = piece.beatsPerBar || 4;
    const notes = [];
    for (const pt of piece.parts) {
      const song = importedPart(`imp:${piece.id}:${pt.id}`);
      if (song) notes.push(...notesOf(song, pt.hand, (pt.startBar || 0) * bpb));
    }
    if (!notes.length) return null;
    // pieces saved before the start bar was recorded cannot always be lined up exactly
    const legacy = piece.parts.some((pt) => pt.startBar == null);
    return finish({ id, title: `${piece.title} (both hands)`, bpm: piece.bpm || 100, beatsPerBar: bpb, legacy }, notes);
  }
  const s = songById(id);
  if (!s) return null;
  const notes = notesOf(s, s.hand || 'right');
  if (!notes.length) return null;
  return finish({ id, title: s.title, bpm: s.bpm || 100, beatsPerBar: s.beatsPerBar || 4, legacy: false }, notes);
}

/**
 * Both hands of an imported piece laid out bar by bar, for the grand stave.
 * Returns {id, title, bpm, beatsPerBar, bars:[{treble, bass}], groups, lo, hi, legacy} or null.
 * Each bar side is a list of events (with t = beats from the start, and g = index of its group) or null if that hand is silent.
 * A group is everything that starts at the same moment: {t, midis}.
 */
export function grandModelById(id) {
  const m = /^imp:([^:]+):both$/.exec(id);
  const piece = m && getPiece(m[1]);
  if (!piece) return null;
  const bpb = piece.beatsPerBar || 4;
  const side = (hand) => {
    const pt = piece.parts.find((x) => x.hand === hand);
    const song = pt && importedPart(`imp:${piece.id}:${pt.id}`);
    return song ? { song, start: pt.startBar || 0, legacy: pt.startBar == null } : null;
  };
  const sides = { treble: side('right'), bass: side('left') };
  if (!sides.treble && !sides.bass) return null;
  const count = Math.max(...Object.values(sides).filter(Boolean).map((s) => s.start + s.song.measures.length));
  const bars = [];
  const byT = new Map();
  for (let b = 0; b < count; b++) {
    const bar = {};
    for (const [name, s] of Object.entries(sides)) {
      const measure = s && s.song.measures[b - s.start];
      if (!measure) {
        bar[name] = null;
        continue;
      }
      let t = b * bpb;
      bar[name] = measure.map((ev) => {
        const out = { ...ev, t };
        t += ev.beats;
        if (!ev.rest) {
          if (!byT.has(out.t)) byT.set(out.t, { t: out.t, midis: [] });
          byT.get(out.t).midis.push(...ev.midis);
        }
        return out;
      });
    }
    bars.push(bar);
  }
  const groups = [...byT.values()].sort((a, b) => a.t - b.t);
  const gi = new Map(groups.map((g, i) => [g.t, i]));
  for (const bar of bars) for (const list of Object.values(bar)) if (list) for (const ev of list) if (!ev.rest) ev.g = gi.get(ev.t);
  const all = groups.flatMap((g) => g.midis);
  if (!all.length) return null;
  return {
    id,
    title: piece.title,
    bpm: piece.bpm || 100,
    beatsPerBar: bpb,
    bars,
    groups,
    lo: Math.min(...all),
    hi: Math.max(...all),
    legacy: Object.values(sides).some((s) => s && s.legacy),
  };
}
