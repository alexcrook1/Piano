// One place for note input: a real MIDI keyboard (Web MIDI) and the on-screen keys both end up here.

const subs = new Set();
export const held = new Set();

export const midi = {
  supported: typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess,
  connected: false,
  names: [],
  error: null,
  asked: false,
  log: [], // last raw messages, for the debug screen
};
const statusSubs = new Set();

export function onStatus(fn) {
  statusSubs.add(fn);
  return () => statusSubs.delete(fn);
}
const notifyStatus = () => statusSubs.forEach((fn) => fn(midi));

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function emit(type, note, velocity = 90, source = 'screen') {
  if (type === 'on') held.add(note);
  else held.delete(note);
  const ev = { type, midi: note, velocity, source, t: performance.now() };
  subs.forEach((fn) => fn(ev));
}

function handleMessage(e) {
  const [status, d1, d2] = e.data;
  const cmd = status & 0xf0;
  if (status >= 0xf8) return; // clock / active sensing
  midi.log.push(`${status.toString(16)} ${d1 ?? ''} ${d2 ?? ''}`);
  if (midi.log.length > 12) midi.log.shift();
  if (cmd === 0x90 && d2 > 0) emit('on', d1, d2, 'midi');
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) emit('off', d1, 0, 'midi');
}

let access = null;
function bind() {
  const inputs = [...access.inputs.values()];
  midi.names = inputs.map((i) => i.name || 'MIDI device');
  midi.connected = inputs.length > 0;
  inputs.forEach((i) => (i.onmidimessage = handleMessage));
  notifyStatus();
}

export async function connectMidi() {
  midi.asked = true;
  if (!midi.supported) {
    midi.error = 'This browser cannot talk to a piano. Use Chrome on Android, or the on-screen keys.';
    notifyStatus();
    return false;
  }
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
    access.onstatechange = bind;
    midi.error = null;
    bind();
    return midi.connected;
  } catch (err) {
    midi.error = 'Permission was refused. Allow MIDI access for this site and try again.';
    notifyStatus();
    return false;
  }
}

/** Reconnect silently if the user has already granted permission before. */
export async function autoConnect() {
  if (!midi.supported) return;
  try {
    const p = await navigator.permissions.query({ name: 'midi' });
    if (p.state === 'granted') await connectMidi();
  } catch {
    /* permissions API for midi not available: wait for a tap */
  }
}
