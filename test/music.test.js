import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNote, parseSong, midiToName, isBlack, starsFor } from '../src/music.js';
import { SONGS } from '../src/songs.js';
import { LEVELS } from '../src/lessons.js';

test('parseNote basics', () => {
  assert.equal(parseNote('C4').midi, 60);
  assert.equal(parseNote('A4').midi, 69);
  assert.equal(parseNote('F#4').midi, 66);
  assert.equal(parseNote('Bb3').midi, 58);
  assert.equal(parseNote('C4').step, 28);
  assert.equal(midiToName(61), 'C#4');
  assert.ok(isBlack(61));
  assert.ok(!isBlack(60));
});

test('songs: every measure but possibly the last sums to 4 beats', () => {
  for (const s of SONGS) {
    s.measures.forEach((m, i) => {
      const total = m.reduce((a, e) => a + e.beats, 0);
      if (i < s.measures.length - 1) assert.equal(total, 4, `${s.id} bar ${i + 1} has ${total} beats`);
      else assert.equal(total, 4, `${s.id} final bar has ${total} beats`);
    });
  }
});

test('songs have notes in a playable range', () => {
  for (const s of SONGS) for (const e of s.events) for (const n of e.notes) assert.ok(n.midi >= 21 && n.midi <= 108);
});

test('lesson pools are non-empty and in range', () => {
  for (const l of LEVELS) {
    assert.ok(l.pool.length >= 4, l.id);
    for (const n of l.pool) assert.ok(n.midi >= 21 && n.midi <= 108);
  }
});

test('chord tokens and rests parse', () => {
  const { events } = parseSong('C4+E4+G4/h r/h', 4);
  assert.equal(events[0].midis.length, 3);
  assert.ok(events[1].rest);
});

test('stars', () => {
  assert.equal(starsFor(1), 3);
  assert.equal(starsFor(0.75), 2);
  assert.equal(starsFor(0.2), 1);
});

import { voiceChord, parseChord } from '../src/music.js';

test('chord voicing', () => {
  assert.deepEqual(voiceChord('Em7').names.map((n) => n.slice(0, -1)).sort(), ['B', 'D', 'E', 'G']);
  assert.deepEqual(voiceChord('Bb').names.map((n) => n.slice(0, -1)).sort(), ['Bb', 'D', 'F']);
  assert.deepEqual(voiceChord('Gm7').names.map((n) => n.slice(0, -1)).sort(), ['Bb', 'D', 'F', 'G']);
  assert.deepEqual(voiceChord('Cadd9').names.map((n) => n.slice(0, -1)).sort(), ['C', 'D', 'E', 'G']);
  assert.ok(voiceChord('D/F#').names[0].startsWith('F#'), 'slash chord has its bass note lowest');
  assert.ok(voiceChord('Am/E').names[0].startsWith('E'));
  assert.equal(parseChord('A7sus4').tones.length, 4);
});

test('nameChord names common chords and inversions', async () => {
  const { nameChord } = await import('../src/music.js');
  const n = (s) => nameChord(s.split(' ').map((x) => parseNote(x).midi), s.split(' ').map(parseNote));
  assert.equal(n('C4 E4 G4').symbol, 'C');
  assert.equal(n('C4 E4 G4').full, 'C major');
  assert.equal(n('E4 G4 C5').symbol, 'C/E');
  assert.equal(n('A3 C4 E4').symbol, 'Am');
  assert.equal(n('A3 C4 E4').full, 'A minor');
  assert.equal(n('C4 Eb4 G4').symbol, 'Cm');
  assert.equal(n('G3 B3 D4 F4').symbol, 'G7');
  assert.equal(n('Bb3 D4 F4').symbol, 'Bb');
  assert.equal(n('C4 E4 G4 B4').symbol, 'Cmaj7');
  assert.equal(n('C4 G4').symbol, 'C5');
  assert.equal(n('F#3 A3 C#4').symbol, 'F#m');
  assert.equal(n('C4 D4'), null);
  assert.equal(nameChord([60]), null);
});
