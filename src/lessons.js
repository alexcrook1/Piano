// Reading lessons: each level is a pool of notes, a clef layout and a short bit of theory.
import { parseNote } from './music.js';

const n = (list) => list.split(/\s+/).map((s) => parseNote(s));

export const LEVELS = [
  {
    id: 'r1',
    title: 'Middle C and friends',
    clef: 'treble',
    hint: true,
    pool: n('C4 D4 E4 F4 G4'),
    intro: [
      'The treble clef (the curly one) is for your right hand.',
      'Middle C is the C nearest the middle of the keyboard. On the stave it sits on a little line of its own, just below the five lines.',
      'From there, the notes climb one step at a time: C D E F G.',
    ],
  },
  {
    id: 'r2',
    title: 'Climbing the treble stave',
    clef: 'treble',
    hint: true,
    pool: n('E4 F4 G4 A4 B4 C5 D5'),
    intro: [
      'Notes live on lines and in the spaces between them. Going up one step moves from a line to the next space, then the next line.',
      'Keep going past G and the names start again: A B C. After G comes A, always.',
    ],
  },
  {
    id: 'r3',
    title: 'Treble lines',
    clef: 'treble',
    hint: false,
    pool: n('E4 G4 B4 D5 F5'),
    intro: [
      'The five lines of the treble stave, from the bottom, are E G B D F.',
      'A handy sentence: Every Good Boy Deserves Football.',
      'The key highlight is off now, so read the stave and find the key yourself. It reappears if you miss twice.',
    ],
  },
  {
    id: 'r4',
    title: 'Treble spaces',
    clef: 'treble',
    hint: false,
    pool: n('F4 A4 C5 E5'),
    intro: [
      'The four spaces, from the bottom, spell a word: F A C E.',
      'Lines are E G B D F, spaces are F A C E. Between them you can find any note.',
    ],
  },
  {
    id: 'r5',
    title: 'The whole treble stave',
    clef: 'treble',
    hint: false,
    pool: n('C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5'),
    intro: [
      'Now all together, including the notes that sit above the stave on short extra lines called ledger lines.',
      'Take your time. Speed comes by itself with practice.',
    ],
  },
  {
    id: 'r6',
    title: 'Bass clef: left hand',
    clef: 'bass',
    hint: true,
    pool: n('C3 D3 E3 F3 G3'),
    intro: [
      'The bass clef is for your left hand and it holds the lower notes.',
      'Its two dots wrap around the F line, which is why it is also called the F clef.',
      'Your left little finger rests on C3, an octave below the C beneath middle C.',
    ],
  },
  {
    id: 'r7',
    title: 'Bass lines and spaces',
    clef: 'bass',
    hint: false,
    pool: n('G2 B2 D3 F3 A3 A2 C3 E3 G3'),
    intro: [
      'The bass lines, from the bottom, are G B D F A: Good Boys Do Fine Always.',
      'The bass spaces are A C E G: All Cows Eat Grass.',
      'Notice that the bass notes sit one step lower than their treble twins. Same pattern, different names.',
    ],
  },
  {
    id: 'r8',
    title: 'The whole bass stave',
    clef: 'bass',
    hint: false,
    pool: n('C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4'),
    intro: [
      'Down to the deep notes below the stave, and up to middle C, which now sits above the bass stave on its own ledger line.',
      'The same middle C appears under the treble stave and over the bass stave. That is the link between your two hands.',
    ],
  },
  {
    id: 'r9',
    title: 'Both hands: the grand stave',
    clef: 'grand',
    hint: false,
    pool: n('C2 E2 G2 B2 D3 F3 A3 C4 D4 E4 G4 B4 D5 F5 A5 C6'),
    intro: [
      'Piano music uses two staves joined by a brace: treble on top, bass below.',
      'Look at which stave the note sits on first, then read it with that clef.',
    ],
  },
  {
    id: 'r10',
    title: 'Sharps and flats',
    clef: 'treble',
    hint: true,
    pool: n('F#4 C#5 G#4 Bb4 Eb5 D#4 A#4 Ab4'),
    intro: [
      'The black keys are named from their white neighbours.',
      'A sharp (♯) raises a note to the very next key on the right. A flat (♭) lowers it to the next key on the left.',
      'So the black key between F and G is F sharp, or G flat: one key, two names.',
    ],
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id);
