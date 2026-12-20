// A tiny synth, used only for the on-screen keys and "Listen". A real piano makes its own sound.
import { midiToFreq } from './music.js';

let ctx = null;
let master = null;
const voices = new Map();

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.25;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function noteOn(midi, velocity = 90) {
  const c = ensure();
  if (!c) return;
  noteOff(midi, true);
  const t = c.currentTime;
  const g = c.createGain();
  const v = 0.25 + (velocity / 127) * 0.75;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.01);
  g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.6);
  const o1 = c.createOscillator();
  o1.type = 'triangle';
  o1.frequency.value = midiToFreq(midi);
  const o2 = c.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = midiToFreq(midi) * 2;
  const g2 = c.createGain();
  g2.gain.value = 0.25;
  o1.connect(g);
  o2.connect(g2).connect(g);
  g.connect(master);
  o1.start(t);
  o2.start(t);
  voices.set(midi, { g, o1, o2 });
}

export function noteOff(midi, immediate = false) {
  const v = voices.get(midi);
  if (!v || !ctx) return;
  voices.delete(midi);
  const t = ctx.currentTime;
  const rel = immediate ? 0.03 : 0.18;
  v.g.gain.cancelScheduledValues(t);
  v.g.gain.setValueAtTime(v.g.gain.value, t);
  v.g.gain.linearRampToValueAtTime(0, t + rel);
  v.o1.stop(t + rel + 0.02);
  v.o2.stop(t + rel + 0.02);
}

export function blip(ok = true) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(ok ? 660 : 180, t);
  if (ok) o.frequency.linearRampToValueAtTime(880, t + 0.1);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.2);
}
