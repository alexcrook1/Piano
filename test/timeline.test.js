import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
const { addPiece } = await import('../src/imports.js');
const { timelineById } = await import('../src/timeline.js');

test('timeline: a built-in song becomes timed notes', () => {
  const tl = timelineById('twinkle');
  assert.equal(tl.notes.length, 42);
  assert.deepEqual(tl.notes.slice(0, 3).map((n) => [n.t, n.midi, n.hand]), [[0, 60, 'right'], [1, 60, 'right'], [2, 67, 'right']]);
  assert.equal(tl.total, 48);
  assert.equal(tl.groups.length, 42);
  assert.equal(tl.lo, 60);
});

test('timeline: both hands share one clock, lined up by start bar', () => {
  const id = addPiece({
    title: 'Two hands',
    bpm: 90,
    beatsPerBar: 4,
    parts: [
      { title: 'Right', hand: 'right', text: 'C5/q D5 E5 F5 | G5/w', bars: 2, noteCount: 5, startBar: 1 },
      { title: 'Left', hand: 'left', text: 'C3/w | G2/h C3/h | C3/w', bars: 3, noteCount: 4, startBar: 0 },
    ],
  });
  const tl = timelineById(`imp:${id}:both`);
  assert.equal(tl.legacy, false);
  const right = tl.notes.filter((n) => n.hand === 'right');
  const left = tl.notes.filter((n) => n.hand === 'left');
  assert.equal(right[0].t, 4); // starts in bar 2, so four beats in
  assert.equal(left[0].t, 0);
  // the first right-hand note and the second left-hand note arrive together, so they form one group
  const g = tl.groups.find((x) => x.t === 4);
  assert.deepEqual(g.idx.map((i) => tl.notes[i].hand).sort(), ['left', 'right']);
  assert.equal(tl.lo, 43);
  assert.equal(tl.hi, 79);
});

test('timeline: pieces saved before start bars existed are flagged', () => {
  const id = addPiece({
    title: 'Old',
    bpm: 100,
    beatsPerBar: 4,
    parts: [
      { title: 'R', hand: 'right', text: 'C4/w', bars: 1, noteCount: 1 },
      { title: 'L', hand: 'left', text: 'C3/w', bars: 1, noteCount: 1 },
    ],
  });
  assert.equal(timelineById(`imp:${id}:both`).legacy, true);
});

test('timeline: unknown ids give nothing', () => {
  assert.equal(timelineById('nope'), null);
  assert.equal(timelineById('imp:zzz:both'), null);
});

test('grand model: bars line up by start bar and notes group by moment', async () => {
  const { grandModelById } = await import('../src/timeline.js');
  const id = addPiece({
    title: 'Grand',
    bpm: 90,
    beatsPerBar: 4,
    parts: [
      { title: 'Right', hand: 'right', text: 'C5/q D5 E5 F5 | G5/w', bars: 2, noteCount: 5, startBar: 1 },
      { title: 'Left', hand: 'left', text: 'C3/w | G2/h C3/h | C3/w', bars: 3, noteCount: 4, startBar: 0 },
    ],
  });
  const g = grandModelById(`imp:${id}:both`);
  assert.equal(g.bars.length, 3);
  assert.equal(g.bars[0].treble, null);
  assert.equal(g.bars[1].treble[0].t, 4);
  assert.equal(g.bars[1].bass[0].t, 4);
  assert.equal(g.bars[1].treble[0].g, g.bars[1].bass[0].g); // played together
  assert.deepEqual(g.groups[0], { t: 0, midis: [48] });
  assert.equal(g.lo, 43);
  assert.equal(g.hi, 79);
  assert.equal(g.legacy, false);
  assert.equal(grandModelById('twinkle'), null);
});
