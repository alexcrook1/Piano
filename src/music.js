// Pure music helpers: note parsing, durations, song parsing. No DOM here so it can be unit tested.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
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
