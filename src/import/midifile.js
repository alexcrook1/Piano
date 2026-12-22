// Standard MIDI file reader. Returns notes in quarter-note beats, ready for the importer.

export function beatsPerBarFor(num, den) {
  const b = (num * 4) / den;
  return b === 2 || b === 3 || b === 4 ? b : null;
}

export function parseMidi(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 0;
  const str = (n) => String.fromCharCode(...u8.subarray(p, p + n));
  if (u8.length < 14 || str(4) !== 'MThd') throw new Error('This is not a MIDI file.');
  p = 8;
  const format = d.getUint16(p);
  const ntrks = d.getUint16(p + 2);
  const division = d.getUint16(p + 4);
  p += 6;
  if (division & 0x8000) throw new Error('This MIDI file uses timecode timing, which is not supported.');
  const ppq = division;
  if (format === 2) throw new Error('This kind of MIDI file (format 2) is not supported.');

  const out = { title: '', bpm: 120, beatsPerBar: 4, flats: false, tracks: [], warnings: [] };
  let tempoSet = false;
  let sigSet = false;
  let keySet = false;

  for (let t = 0; t < ntrks && p + 8 <= u8.length; t++) {
    if (str(4) !== 'MTrk') break;
    const len = d.getUint32(p + 4);
    p += 8;
    const end = Math.min(u8.length, p + len);
    const track = { name: '', notes: [] };
    const open = new Map();
    let tick = 0;
    let running = 0;
    const vlq = () => {
      let v = 0;
      for (let i = 0; i < 4 && p < end; i++) {
        const b = u8[p++];
        v = (v << 7) | (b & 0x7f);
        if (!(b & 0x80)) break;
      }
      return v;
    };
    const close = (key, at) => {
      const o = open.get(key);
      if (!o) return;
      open.delete(key);
      track.notes.push({ start: o.tick / ppq, dur: Math.max(0.05, (at - o.tick) / ppq), midi: o.midi });
    };
    while (p < end) {
      tick += vlq();
      let status = u8[p];
      if (status < 0x80) status = running;
      else p++;
      if (status === 0xff) {
        const type = u8[p++];
        const n = vlq();
        const data = u8.subarray(p, p + n);
        p += n;
        if (type === 0x03 && !track.name) track.name = String.fromCharCode(...data).trim();
        else if (type === 0x51 && n === 3 && !tempoSet) {
          out.bpm = Math.round(60000000 / ((data[0] << 16) | (data[1] << 8) | data[2]));
          tempoSet = true;
        } else if (type === 0x58 && n >= 2 && !sigSet) {
          sigSet = true;
          const bar = beatsPerBarFor(data[0], 2 ** data[1]);
          if (bar) out.beatsPerBar = bar;
          else out.warnings.push(`The time signature ${data[0]}/${2 ** data[1]} is shown in 4/4 bars, so the bar lines will not match the original.`);
        } else if (type === 0x59 && n >= 1 && !keySet) {
          keySet = true;
          out.flats = ((data[0] << 24) >> 24) < 0;
        }
        if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) {
        const n = vlq();
        p += n;
      } else {
        running = status;
        const kind = status & 0xf0;
        const ch = status & 0x0f;
        const a = u8[p++];
        const b = kind === 0xc0 || kind === 0xd0 ? 0 : u8[p++];
        if (ch === 9) continue; // drums
        if (kind === 0x90 && b > 0) {
          close(`${ch}:${a}`, tick); // retriggered note
          open.set(`${ch}:${a}`, { tick, midi: a });
        } else if (kind === 0x80 || (kind === 0x90 && b === 0)) close(`${ch}:${a}`, tick);
      }
    }
    for (const key of [...open.keys()]) close(key, tick);
    p = end;
    track.notes.sort((x, y) => x.start - y.start || x.midi - y.midi);
    out.tracks.push(track);
  }
  // a track with a name but no notes is usually the song title
  const titled = out.tracks.find((t) => !t.notes.length && t.name);
  if (titled) out.title = titled.name;
  out.tracks = out.tracks.filter((t) => t.notes.length);
  if (!out.tracks.length) throw new Error('No piano notes were found in this MIDI file.');
  return out;
}
