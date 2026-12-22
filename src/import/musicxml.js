// MusicXML (score-partwise) reader. Returns notes in quarter-note beats, with exact spelling.
import { parseXml, kids, kid, txt, num } from './xml.js';
import { beatsPerBarFor } from './midifile.js';

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseMusicXml(text) {
  const root = parseXml(text);
  if (root.name === 'score-timewise') throw new Error('This MusicXML file is "timewise", which is not supported. Please export it as "partwise".');
  if (root.name !== 'score-partwise') throw new Error('This file does not look like MusicXML.');
  const out = { title: '', bpm: 100, beatsPerBar: 4, flats: false, tracks: [], warnings: [] };
  out.title = txt(kid(root, 'work'), 'work-title') || txt(root, 'movement-title');

  const names = {};
  for (const sp of kids(kid(root, 'part-list'), 'score-part')) names[sp.attrs.id] = txt(sp, 'part-name');

  let tempoSet = false;
  let sigSet = false;
  let keySet = false;

  kids(root, 'part').forEach((part, pi) => {
    const tracks = new Map(); // staff -> {name, hand, notes}
    const tieOpen = new Map(); // `${staff}:${midi}` -> note
    const clefs = {};
    const trackFor = (staff) => {
      if (!tracks.has(staff)) tracks.set(staff, { name: names[part.attrs.id] || `Part ${pi + 1}`, staff, hand: null, notes: [] });
      return tracks.get(staff);
    };
    let divisions = 1;
    let measureStart = 0;
    for (const meas of kids(part, 'measure')) {
      let cursor = 0;
      let furthest = 0;
      let lastStart = 0;
      for (const el of meas.children) {
        if (el.name === 'attributes') {
          divisions = num(el, 'divisions', divisions) || divisions;
          const time = kid(el, 'time');
          if (time && !sigSet) {
            sigSet = true;
            const b = num(time, 'beats');
            const bt = num(time, 'beat-type');
            const bar = b && bt ? beatsPerBarFor(b, bt) : null;
            if (bar) out.beatsPerBar = bar;
            else out.warnings.push(`The time signature ${b}/${bt} is shown in 4/4 bars, so the bar lines will not match the original.`);
          }
          const key = kid(el, 'key');
          if (key && !keySet) {
            keySet = true;
            out.flats = (num(key, 'fifths', 0) || 0) < 0;
          }
          for (const c of kids(el, 'clef')) clefs[c.attrs.number || '1'] = txt(c, 'sign');
        } else if (el.name === 'sound' || el.name === 'direction') {
          const s = el.name === 'sound' ? el : kid(el, 'sound');
          const tempo = s && parseFloat(s.attrs.tempo);
          if (tempo > 0 && !tempoSet) {
            tempoSet = true;
            out.bpm = Math.round(tempo);
          }
        } else if (el.name === 'backup') {
          cursor -= num(el, 'duration', 0);
        } else if (el.name === 'forward') {
          cursor += num(el, 'duration', 0);
          furthest = Math.max(furthest, cursor);
        } else if (el.name === 'note') {
          if (kid(el, 'grace')) continue;
          const dur = num(el, 'duration', 0);
          const isChord = !!kid(el, 'chord');
          const start = isChord ? lastStart : cursor;
          if (!isChord) lastStart = cursor;
          if (!kid(el, 'rest')) {
            const pitch = kid(el, 'pitch');
            if (pitch) {
              const step = txt(pitch, 'step');
              const alter = Math.round(num(pitch, 'alter', 0));
              const octave = num(pitch, 'octave', 4);
              const midi = 12 * (octave + 1) + STEP[step] + alter;
              const staff = num(el, 'staff', 1);
              const tr = trackFor(staff);
              const startB = measureStart + start / divisions;
              const durB = dur / divisions;
              const ties = kids(el, 'tie').map((t) => t.attrs.type);
              const key = `${staff}:${midi}`;
              const prev = tieOpen.get(key);
              if (ties.includes('stop') && prev && Math.abs(prev.start + prev.dur - startB) < 1e-6) {
                prev.dur += durB;
                if (!ties.includes('start')) tieOpen.delete(key);
              } else {
                const n = { start: startB, dur: durB, midi };
                if (Math.abs(alter) <= 1 && STEP[step] !== undefined) n.name = `${step}${alter === 1 ? '#' : alter === -1 ? 'b' : ''}${octave}`;
                tr.notes.push(n);
                if (ties.includes('start')) tieOpen.set(key, n);
              }
            }
          }
          if (!isChord) {
            cursor += dur;
            furthest = Math.max(furthest, cursor);
          }
        }
      }
      measureStart += Math.max(furthest, cursor) / divisions;
    }
    for (const tr of tracks.values()) {
      const sign = clefs[String(tr.staff)];
      tr.hand = sign === 'F' ? 'left' : sign === 'G' ? 'right' : null;
      if (tracks.size > 1) tr.name += ` (staff ${tr.staff})`;
      tr.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
      if (tr.notes.length) out.tracks.push(tr);
    }
  });
  if (!out.tracks.length) throw new Error('No notes were found in this MusicXML file.');
  return out;
}
