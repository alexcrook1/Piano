// Built-in songs. Only traditional / public domain tunes live here.
// hand: 'right' (treble clef) or 'left' (bass clef). bpm is the "listen" tempo.
import { parseSong } from './music.js';
import { libraryPart } from './library.js';
import { importedPart } from './imports.js';

const RAW = [
  {
    id: 'twinkle',
    title: 'Twinkle, Twinkle, Little Star',
    emoji: '⭐',
    level: 1,
    bpm: 100,
    notes: `C4/q C4 G4 G4 | A4 A4 G4/h | F4/q F4 E4 E4 | D4 D4 C4/h |
            G4/q G4 F4 F4 | E4 E4 D4/h | G4/q G4 F4 F4 | E4 E4 D4/h |
            C4/q C4 G4 G4 | A4 A4 G4/h | F4/q F4 E4 E4 | D4 D4 C4/h`,
  },
  {
    id: 'mary',
    title: 'Mary Had a Little Lamb',
    emoji: '🐑',
    level: 1,
    bpm: 110,
    notes: `E4/q D4 C4 D4 | E4 E4 E4/h | D4/q D4 D4/h | E4/q G4 G4/h |
            E4/q D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4/w`,
  },
  {
    id: 'hotcross',
    title: 'Hot Cross Buns',
    emoji: '🥐',
    level: 1,
    bpm: 100,
    notes: `E4/q D4 C4/h | E4/q D4 C4/h | C4/8 C4 C4 C4 D4 D4 D4 D4 | E4/q D4 C4/h`,
  },
  {
    id: 'jingle',
    title: 'Jingle Bells (chorus)',
    emoji: '🔔',
    level: 2,
    bpm: 120,
    notes: `E4/q E4 E4/h | E4/q E4 E4/h | E4/q G4 C4/q. D4/8 | E4/w |
            F4/q F4 F4/q. F4/8 | F4/q E4 E4 E4/8 E4 | E4/q D4 D4 E4 | D4/h G4 |
            E4/q E4 E4/h | E4/q E4 E4/h | E4/q G4 C4/q. D4/8 | E4/w |
            F4/q F4 F4/q. F4/8 | F4/q E4 E4 E4/8 E4 | G4/q G4 F4 D4 | C4/w`,
  },
  {
    id: 'frere',
    title: 'Frère Jacques',
    emoji: '🔔',
    level: 2,
    bpm: 110,
    notes: `C4/q D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4/h | E4/q F4 G4/h |
            G4/8 A4 G4 F4 E4/q C4 | G4/8 A4 G4 F4 E4/q C4 | C4/q G3 C4/h | C4/q G3 C4/h`,
  },
  {
    id: 'ode',
    title: 'Ode to Joy',
    emoji: '🎼',
    level: 3,
    bpm: 108,
    notes: `E4/q E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4/q. D4/8 D4/h |
            E4/q E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/q. C4/8 C4/h |
            D4/q D4 E4 C4 | D4 E4/8 F4 E4/q C4 | D4 E4/8 F4 E4/q D4 | C4 D4 G3/h |
            E4/q E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/q. C4/8 C4/h`,
  },
];

export const SONGS = RAW.map((s) => {
  const { events, measures } = parseSong(s.notes, 4);
  return { hand: 'right', ...s, events, measures, noteCount: events.filter((e) => !e.rest).length };
});

export const songById = (id) => SONGS.find((s) => s.id === id) || libraryPart(id) || importedPart(id);
