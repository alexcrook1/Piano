import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { parseMidi } from '../src/import/midifile.js';
import { parseMusicXml } from '../src/import/musicxml.js';
import { mxlToXml } from '../src/import/mxl.js';
import { buildPart, candidatesFrom } from '../src/import/build.js';
import { readMusicFile } from '../src/import/index.js';
import { parseSong } from '../src/music.js';

// ---- helpers to build a small MIDI file by hand ----
const vlq = (n) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function midiFile(events, ppq = 480, extra = []) {
  // events: [{tick, on:bool, note}]
  const body = [...extra];
  let last = 0;
  for (const e of events.sort((a, b) => a.tick - b.tick || (a.on ? 1 : -1))) {
    body.push(...vlq(e.tick - last), e.on ? 0x90 : 0x80, e.note, e.on ? 90 : 0);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (ppq >> 8) & 255, ppq & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body]);
}
const seq = (notes, ppq = 480) => {
  const ev = [];
  let t = 0;
  for (const [note, beats] of notes) {
    ev.push({ tick: t, on: true, note }, { tick: t + beats * ppq, on: false, note });
    t += beats * ppq;
  }
  return ev;
};

test('midi: reads notes, tempo and time signature', () => {
  const tempo = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]; // 500000us = 120 bpm
  const sig = [0, 0xff, 0x58, 4, 3, 2, 24, 8]; // 3/4
  const m = parseMidi(midiFile(seq([[60, 1], [62, 1], [64, 1]]), 480, [...tempo, ...sig]));
  assert.equal(m.bpm, 120);
  assert.equal(m.beatsPerBar, 3);
  assert.equal(m.tracks[0].notes.length, 3);
  assert.deepEqual(m.tracks[0].notes.map((n) => [n.start, n.dur, n.midi]), [[0, 1, 60], [1, 1, 62], [2, 1, 64]]);
});

test('midi: a non-MIDI file is refused', () => {
  assert.throws(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])), /not a MIDI/);
});

test('build: every bar adds up, in 4/4 and 3/4', () => {
  // twinkle opening, with a long note that crosses a bar line and a gap
  const notes = [[60, 1], [60, 1], [67, 1], [67, 1], [69, 1], [69, 1], [67, 3], [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 2]];
  let t = 0;
  const ns = notes.map(([midi, d]) => {
    const n = { start: t, dur: d, midi };
    t += d;
    return n;
  });
  for (const bpb of [4, 3, 2]) {
    const r = buildPart(ns, { beatsPerBar: bpb });
    const { measures } = parseSong(r.text, bpb);
    measures.forEach((m, i) => assert.equal(m.reduce((a, e) => a + e.beats, 0), bpb, `bar ${i + 1} in ${bpb}`));
    assert.equal(r.noteCount, notes.length);
  }
});

test('build: chords, flats, rests and odd timings stay valid', () => {
  const ns = [
    { start: 0.1, dur: 0.9, midi: 58 }, // Bb3, slightly off the beat
    { start: 0.1, dur: 0.9, midi: 62 },
    { start: 0.1, dur: 0.9, midi: 65 },
    { start: 2.03, dur: 0.33, midi: 70 }, // after a gap
    { start: 2.4, dur: 5, midi: 72 }, // runs over several bars
    { start: 9, dur: 1, midi: 200 }, // out of range, dropped
  ];
  const r = buildPart(ns, { flats: true });
  assert.match(r.text, /Bb3\+D4\+F4/);
  assert.equal(r.dropped, 1);
  const { measures } = parseSong(r.text, 4);
  measures.forEach((m) => assert.equal(m.reduce((a, e) => a + e.beats, 0), 4));
});

test('candidates: a one-track piano file is split at middle C', () => {
  const ns = [];
  for (let i = 0; i < 8; i++) {
    ns.push({ start: i, dur: 1, midi: 72 + (i % 3) });
    ns.push({ start: i, dur: 1, midi: 48 });
  }
  const parsed = { title: 't', bpm: 100, beatsPerBar: 4, flats: false, warnings: [], tracks: [{ name: 'Piano', notes: ns }] };
  const c = candidatesFrom(parsed);
  assert.deepEqual(c.map((x) => x.hand), ['right', 'left']);
});

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>Test &amp; Tune</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><key><fifths>-2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
      <direction><sound tempo="90"/></direction>
      <note><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration><staff>1</staff></note>
      <note><chord/><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><staff>1</staff></note>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><tie type="start"/><staff>1</staff></note>
      <backup><duration>8</duration></backup>
      <note><pitch><step>G</step><octave>2</octave></pitch><duration>8</duration><staff>2</staff></note>
    </measure>
    <measure number="2">
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><tie type="stop"/><staff>1</staff></note>
      <note><rest/><duration>4</duration><staff>1</staff></note>
    </measure>
  </part>
</score-partwise>`;

test('musicxml: spelling, chords, ties, staves, tempo', () => {
  const m = parseMusicXml(XML);
  assert.equal(m.title, 'Test & Tune');
  assert.equal(m.bpm, 90);
  assert.equal(m.flats, true);
  assert.equal(m.tracks.length, 2);
  const [rh, lh] = m.tracks;
  assert.equal(rh.hand, 'right');
  assert.equal(lh.hand, 'left');
  assert.deepEqual(rh.notes.map((n) => [n.name, n.start, n.dur]), [['Bb4', 0, 2], ['D5', 0, 2], ['C5', 2, 4]]);
  assert.equal(lh.notes[0].name, 'G2');
  const built = candidatesFrom(m);
  assert.match(built[0].built.text, /Bb4\+D5\/h/);
});

test('mxl: a zipped score is unpacked', async () => {
  const enc = (s) => new TextEncoder().encode(s);
  const files = [
    ['META-INF/container.xml', '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>'],
    ['score.xml', XML],
  ];
  const parts = [];
  const central = [];
  let off = 0;
  const le = (n, b) => (b === 2 ? [n & 255, (n >> 8) & 255] : [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]);
  for (const [name, text] of files) {
    const raw = Buffer.from(enc(text));
    const comp = zlib.deflateRawSync(raw);
    const nb = Buffer.from(name);
    const local = Buffer.from([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(comp.length), ...le(raw.length), ...le(nb.length, 2), 0, 0]);
    parts.push(local, nb, comp);
    central.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(comp.length), ...le(raw.length), ...le(nb.length, 2), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(off)]), nb);
    off += local.length + nb.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(files.length, 2), ...le(files.length, 2), ...le(cd.length), ...le(off), 0, 0]);
  const zip = Buffer.concat([...parts, cd, eocd]);
  const xml = await mxlToXml(zip);
  assert.ok(xml.includes('score-partwise'));
  const r = await readMusicFile(zip, 'song.mxl');
  assert.equal(r.parsed.title, 'Test & Tune');
  assert.equal(r.candidates.length, 2);
});

test('readMusicFile: unknown files are refused, titles come from the file name', async () => {
  await assert.rejects(readMusicFile(new TextEncoder().encode('hello there').buffer, 'x.pdf'), /not supported/);
  const r = await readMusicFile(midiFile(seq([[60, 1], [62, 1]])).buffer, 'my_cool-song.mid');
  assert.equal(r.parsed.title, 'my cool song');
});
