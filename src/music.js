// Pure music helpers: note parsing, durations, song parsing. No DOM here so it can be unit tested.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

export const LOWEST = 21; // A0
export const HIGHEST = 108; // C8

/** "F#4" / "Bb3" -> {letter, acc, octave, midi, step} ; step = diatonic index (C0 = 0) */
export function parseNote(str) {
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(str.trim());
  if (!m) throw new Error(`Bad note "${str}"`);
  const letter = m[1].toUpperCase();
  const acc = m[2];
  const octave = parseInt(m[3], 10);
  const midi = 12 * (octave + 1) + PITCH_CLASS[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  return { letter, acc, octave, midi, step: octave * 7 + LETTERS.indexOf(letter), name: `${letter}${acc}${octave}` };
}

export const isBlack = (midi) => BLACK_PCS.has(((midi % 12) + 12) % 12);

/** midi -> "C4" (sharps) */
export function midiToName(midi) {
  return SHARP_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

/** midi -> "Bb3" (flats) */
export function midiToNameFlat(midi) {
  return FLAT_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

/** midi -> "C" / "F#" for key labels */
export function pitchName(midi) {
  return SHARP_NAMES[((midi % 12) + 12) % 12];
}

/** VexFlow key string: "f#/4" */
export function vexKey(n) {
  return `${n.letter.toLowerCase()}${n.acc}/${n.octave}`;
}

/** Friendly spoken name, e.g. "F sharp" */
export function spokenName(n) {
  return n.letter + (n.acc === '#' ? ' sharp' : n.acc === 'b' ? ' flat' : '');
}

export const BEATS = { w: 4, h: 2, q: 1, '8': 0.5, '16': 0.25 };

/**
 * Parse a song string into measures.
 * Tokens separated by spaces; "|" is optional (bars are computed from the time signature).
 * Token: NOTE[+NOTE...][/DUR[.]]   or  r[/DUR[.]]   - duration is inherited if omitted.
 * Example: "C4/q C4 G4 G4 | A4 A4 G4/h"
 */
export function parseSong(text, beatsPerMeasure = 4) {
  const tokens = text.replace(/\|/g, ' ').split(/\s+/).filter(Boolean);
  let dur = 'q';
  let dotted = false;
  const events = [];
  for (const tok of tokens) {
    const [pitchPart, durPart] = tok.split('/');
    if (durPart) {
      const m = /^(w|h|q|8|16)(\.?)$/.exec(durPart);
      if (!m) throw new Error(`Bad duration in "${tok}"`);
      dur = m[1];
      dotted = m[2] === '.';
    }
    const beats = BEATS[dur] * (dotted ? 1.5 : 1);
    if (pitchPart === 'r') {
      events.push({ rest: true, notes: [], dur, dotted, beats });
    } else {
      const notes = pitchPart.split('+').map(parseNote);
      events.push({ rest: false, notes, midis: notes.map((n) => n.midi), dur, dotted, beats });
    }
  }
  // group into measures
  const measures = [];
  let cur = [];
  let filled = 0;
  let idx = 0;
  for (const ev of events) {
    ev.index = idx++;
    cur.push(ev);
    filled += ev.beats;
    if (Math.abs(filled - beatsPerMeasure) < 1e-9) {
      measures.push(cur);
      cur = [];
      filled = 0;
    } else if (filled > beatsPerMeasure) {
      throw new Error(`Measure ${measures.length + 1} overflows`);
    }
  }
  if (cur.length) {
    // allow a short final bar
    measures.push(cur);
  }
  return { events, measures };
}

/** Stars from accuracy 0..1 (completing always earns at least 1). */
export function starsFor(accuracy) {
  if (accuracy >= 0.9) return 3;
  if (accuracy >= 0.7) return 2;
  return 1;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---------- chords ----------
const QUALITIES = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7sus4': [0, 5, 7, 10],
  add9: [0, 4, 7, 14],
  '5': [0, 7],
  dim: [0, 3, 6],
};
const LETTER_STEPS = { 0: 0, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 10: 6, 11: 6, 14: 1 };

/** "Em7", "D/F#", "Cadd9" -> {root, quality, bass, tones:[{letter, acc, semis}]} */
export function parseChord(sym) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(sym.trim());
  if (!m) throw new Error(`Bad chord "${sym}"`);
  const [, letter, acc, quality, bl, bacc] = m;
  const intervals = QUALITIES[quality];
  if (!intervals) throw new Error(`Unknown chord type "${quality}" in ${sym}`);
  const rootPc = (PITCH_CLASS[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;
  const li = LETTERS.indexOf(letter);
  const tones = intervals.map((iv) => {
    const tl = LETTERS[(li + LETTER_STEPS[iv]) % 7];
    const target = (rootPc + iv) % 12;
    const diff = (target - PITCH_CLASS[tl] + 12) % 12;
    const tacc = diff === 0 ? '' : diff === 1 ? '#' : diff === 11 ? 'b' : null;
    return { letter: tl, acc: tacc ?? '', semis: iv, pc: target, odd: tacc === null };
  });
  const bassPc = bl ? (PITCH_CLASS[bl] + (bacc === '#' ? 1 : bacc === 'b' ? -1 : 0) + 12) % 12 : null;
  return { symbol: sym, rootPc, tones, bassPc };
}

/**
 * Pick a right-hand voicing near `near` (a midi number), keeping close to the previous chord.
 * Slash chords whose bass is a chord tone are voiced with that note at the bottom.
 * Returns {midis, names, label}
 */
export function voiceChord(sym, near = 66) {
  const c = parseChord(sym);
  const base = 60 + c.rootPc;
  let best = null;
  for (let r = 0; r < c.tones.length; r++) {
    const order = c.tones.map((t, i) => ({ ...t, abs: base + t.semis + (i < r ? 12 : 0) }));
    order.sort((a, b) => a.abs - b.abs);
    if (c.bassPc != null && c.tones.some((t) => t.pc === c.bassPc) && order[0].pc !== c.bassPc) continue;
    for (const shift of [-24, -12, 0, 12]) {
      const notes = order.map((t) => ({ ...t, abs: t.abs + shift }));
      const lo = notes[0].abs;
      const hi = notes[notes.length - 1].abs;
      if (lo < 52 || hi > 81) continue;
      const mean = notes.reduce((a, t) => a + t.abs, 0) / notes.length;
      const dist = Math.abs(mean - near);
      if (!best || dist < best.dist) best = { dist, notes, mean };
    }
  }
  if (!best) throw new Error(`Cannot voice ${sym}`);
  const names = best.notes.map((t) => {
    const off = t.acc === '#' ? 1 : t.acc === 'b' ? -1 : 0;
    const octave = Math.floor((t.abs - off) / 12) - 1;
    return `${t.letter}${t.acc}${octave}`;
  });
  return { midis: best.notes.map((t) => t.abs), names, label: sym, mean: best.mean };
}

// ---------- naming chords ----------
const CHORD_SHAPES = [
  ['', 'major', [0, 4, 7]],
  ['m', 'minor', [0, 3, 7]],
  ['dim', 'diminished', [0, 3, 6]],
  ['aug', 'augmented', [0, 4, 8]],
  ['sus4', 'suspended 4th', [0, 5, 7]],
  ['sus2', 'suspended 2nd', [0, 2, 7]],
  ['7', 'dominant 7th', [0, 4, 7, 10]],
  ['maj7', 'major 7th', [0, 4, 7, 11]],
  ['m7', 'minor 7th', [0, 3, 7, 10]],
  ['m7b5', 'half-diminished 7th', [0, 3, 6, 10]],
  ['dim7', 'diminished 7th', [0, 3, 6, 9]],
  ['6', 'major 6th', [0, 4, 7, 9]],
  ['m6', 'minor 6th', [0, 3, 7, 9]],
  ['add9', 'add 9', [0, 2, 4, 7]],
  ['madd9', 'minor add 9', [0, 2, 3, 7]],
  ['5', 'power chord', [0, 7]],
];

/**
 * Name the chord made by some notes played together, or null if it is not a chord we know.
 * midis: the notes. spelled: optional [{letter, acc, midi}] so a Bb is called Bb and not A#.
 * Returns {symbol:'Am', full:'A minor', root:'A', bass:'A', inversion:false}.
 */
export function nameChord(midis, spelled = []) {
  if (!midis || midis.length < 2) return null;
  const sorted = [...midis].sort((a, b) => a - b);
  const pcs = [...new Set(sorted.map((m) => ((m % 12) + 12) % 12))];
  if (pcs.length < 2) return null;
  const nameOf = (pc) => {
    const s = spelled.find((n) => ((n.midi % 12) + 12) % 12 === pc);
    return s ? `${s.letter}${s.acc || ''}` : FLAT_NAMES[pc].replace('Gb', 'F#');
  };
  const bassPc = pcs.length && ((sorted[0] % 12) + 12) % 12;
  const roots = [bassPc, ...pcs.filter((p) => p !== bassPc)];
  for (const root of roots) {
    const set = new Set(pcs.map((p) => (p - root + 12) % 12));
    for (const [suffix, full, shape] of CHORD_SHAPES) {
      if (shape.length !== set.size || !shape.every((i) => set.has(i))) continue;
      const rootName = nameOf(root);
      const bassName = nameOf(bassPc);
      const inversion = root !== bassPc;
      const symbol = suffix === '5' ? `${rootName}5` : `${rootName}${suffix}`;
      return {
        symbol: inversion ? `${symbol}/${bassName}` : symbol,
        full: suffix === '5' ? `${rootName} power chord` : `${rootName} ${full}`,
        root: rootName,
        bass: bassName,
        inversion,
      };
    }
  }
  return null;
}

// ---------- how long notes last ----------
const LENGTH_NAMES = { w: 'whole', h: 'half', q: 'quarter', '8': 'eighth', '16': 'sixteenth' };

/** "Half note", "Dotted quarter rest" ... */
export function lengthName(ev) {
  const base = `${ev.dotted ? 'Dotted ' : ''}${LENGTH_NAMES[ev.dur]} ${ev.rest ? 'rest' : 'note'}`;
  return base[0].toUpperCase() + base.slice(1);
}

/** 2 -> "2 beats", 1 -> "1 beat", 0.5 -> "half a beat", 1.5 -> "1½ beats" */
export function beatsWord(b) {
  if (b === 1) return '1 beat';
  if (b === 0.5) return 'half a beat';
  if (b === 0.25) return 'a quarter of a beat';
  const whole = Math.floor(b);
  const frac = b - whole;
  const f = frac === 0.5 ? '½' : frac === 0.25 ? '¼' : frac === 0.75 ? '¾' : '';
  return `${whole}${f} beats`;
}

/** What to count while holding a note: 1 -> "1", 2 -> "1 2", 1.5 -> "1 &", 0.5 -> "½" */
export function countLabel(b) {
  if (b < 1) return b === 0.5 ? '½' : '¼';
  const n = Math.floor(b + 1e-9);
  const parts = Array.from({ length: n }, (_, i) => String(i + 1));
  if (b - n >= 0.5 - 1e-9) parts.push('&');
  return parts.join(' ');
}
