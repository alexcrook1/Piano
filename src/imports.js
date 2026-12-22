// The family's imported music, kept in this browser (localStorage). Shared by all players.
import { parseSong } from './music.js';

const KEY = 'piano.imports.v1';

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(v)) return v;
  } catch {
    /* nothing saved yet */
  }
  return [];
}
let pieces = load();
const cache = new Map();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(pieces));
    return true;
  } catch {
    return false;
  }
}

export const listPieces = () => pieces;
export const getPiece = (id) => pieces.find((p) => p.id === id) || null;

/** piece: {title, bpm, beatsPerBar, parts:[{title, hand, text, bars, noteCount}]} */
export function addPiece(piece) {
  const id = Math.random().toString(36).slice(2, 8);
  pieces.push({ id, added: Date.now(), ...piece, parts: piece.parts.map((p, i) => ({ id: `p${i + 1}`, ...p })) });
  if (!save()) {
    pieces.pop();
    throw new Error('There is no room left to save this. Try deleting an older import.');
  }
  return id;
}

export function deletePiece(id) {
  pieces = pieces.filter((p) => p.id !== id);
  for (const k of [...cache.keys()]) if (k.startsWith(`imp:${id}:`)) cache.delete(k);
  save();
}

/** id looks like "imp:<piece>:<part>". Returns a song the player can use, or null. */
export function importedPart(id) {
  if (cache.has(id)) return cache.get(id);
  const [tag, pid, partId] = id.split(':');
  if (tag !== 'imp') return null;
  const piece = getPiece(pid);
  const part = piece && piece.parts.find((p) => p.id === partId);
  if (!part) return null;
  const { events, measures } = parseSong(part.text, piece.beatsPerBar || 4);
  const s = {
    id,
    title: piece.parts.length > 1 ? `${piece.title} (${part.title})` : piece.title,
    emoji: '🎼',
    hand: part.hand,
    bpm: piece.bpm || 100,
    beatsPerBar: piece.beatsPerBar || 4,
    events,
    measures,
    noteCount: events.filter((e) => !e.rest).length,
    startBar: part.startBar || 0,
    imported: true,
  };
  cache.set(id, s);
  return s;
}
