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
