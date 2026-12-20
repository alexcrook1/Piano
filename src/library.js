// The family's own song library: songs added on request, stored as chord progressions.
// No lyrics and no copied arrangements, just the chord order, voiced for the right hand.
// status 'ready' = has parts to practise; 'wishlist' = noted, still waiting for chords.
//
// Each part is a list of bars; a bar is one or more chords separated by spaces
// (1 chord = whole note, 2 = halves, 4 = quarters).
import { parseSong, voiceChord } from './music.js';

export const LIBRARY = [
  {
    id: 'wywh',
    title: 'Wish You Were Here',
    artist: 'Pink Floyd',
    key: 'G major',
    bpm: 62,
    status: 'ready',
    note: 'Chord order from published guitar charts, one chord per bar for practice. Check by ear.',
    parts: [
      { id: 'intro', title: 'Intro', bars: ['Em7', 'G', 'Em7', 'G', 'Em7', 'A7sus4', 'Em7', 'A7sus4', 'G'] },
      { id: 'verse', title: 'Verse', bars: ['C D/F#', 'Am G', 'C D/F#', 'Am G'] },
      { id: 'chorus', title: 'Chorus', bars: ['C D/F#', 'Am/E G'] },
    ],
  },
  {
    id: 'telegraph',
    title: 'Telegraph Road',
    artist: 'Dire Straits',
    key: 'D minor / F major',
    bpm: 120,
    status: 'ready',
    note: 'Opening chords and the verse pattern only, from published charts. The full song is very long. Check by ear.',
    parts: [
      { id: 'intro', title: 'Intro', bars: ['Dm7', 'Bb', 'Gm7', 'Gm7', 'Dm', 'Cadd9', 'Am', 'Dm'] },
      { id: 'verse', title: 'Verse pattern', bars: ['F', 'Dm', 'C', 'Bb F'] },
    ],
  },
  {
    id: 'another',
    title: 'Another Love',
    artist: 'Tom Odell',
    key: 'E minor',
    bpm: 122,
    status: 'ready',
    note: 'Chord order from published charts, one chord per bar for practice. Check by ear.',
    parts: [
      { id: 'main', title: 'Main chords', bars: ['Em', 'G', 'C', 'Em', 'Bm', 'C', 'D', 'Em', 'Am', 'Em', 'Bm'] },
    ],
  },
  {
    id: 'cure',
    title: 'the cure',
    artist: 'Olivia Rodrigo',
    key: 'C major (easy key)',
    bpm: 148,
    status: 'ready',
    note: 'Opening pattern in an easy key. The record is a semitone higher, in D flat. Check by ear.',
    parts: [{ id: 'intro', title: 'Opening pattern', bars: ['Am', 'C', 'Am', 'C'] }],
  },
  {
    id: 'bargain',
    title: 'The Girl from Bargain Booze',
    artist: 'Lancashire Hotpots',
    key: 'A major (probably)',
    bpm: 120,
    status: 'ready',
    note: 'Chords found by automatic chord detection on recordings, not from a written chart, so they may be wrong. Two versions were detected. Check by ear, then tell Claude what to fix.',
    parts: [
      { id: 'a', title: 'Chords, version 1', bars: ['A', 'E', 'C#m', 'A'] },
      { id: 'b', title: 'Chords, version 2', bars: ['A', 'E', 'D', 'C#m'] },
    ],
  },
];

const DUR = { 1: 'w', 2: 'h', 4: 'q' };

function buildPart(entry, part) {
  const tokens = [];
  const labels = [];
  let near = 66;
  for (const bar of part.bars) {
    const chords = bar.split(/\s+/);
    const dur = DUR[chords.length];
    if (!dur) throw new Error(`Bar "${bar}" must have 1, 2 or 4 chords`);
    chords.forEach((sym, i) => {
      const v = voiceChord(sym, near);
      near = v.mean;
      tokens.push(`${v.names.join('+')}/${i === 0 ? dur : dur}`);
      labels.push(sym);
    });
  }
  const { events, measures } = parseSong(tokens.join(' '), 4);
  events.forEach((e, i) => (e.label = labels[i]));
  return {
    id: `${entry.id}:${part.id}`,
    title: `${entry.title}: ${part.title}`,
    emoji: '🎸',
    hand: 'right',
    bpm: entry.bpm || 80,
    events,
    measures,
    noteCount: events.length,
    chords: true,
  };
}

const cache = new Map();
export function libraryPart(id) {
  if (cache.has(id)) return cache.get(id);
  const [eid, pid] = id.split(':');
  const entry = LIBRARY.find((e) => e.id === eid);
  const part = entry && entry.parts.find((p) => p.id === pid);
  if (!part) return null;
  const s = buildPart(entry, part);
  cache.set(id, s);
  return s;
}

export const libraryEntry = (id) => LIBRARY.find((e) => e.id === id);
