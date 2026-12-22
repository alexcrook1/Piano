# Piano

A home-built piano learning web app (PWA) for one family: reading lessons and songs, played on a digital piano over USB MIDI (or on-screen keys). Vite + vanilla JS + VexFlow. Deployed on Vercel from `main`; every push redeploys.

## Layout
- `src/music.js` pure note and song parsing (unit tested). `src/songs.js` built-in songs as text, `src/lessons.js` reading levels.
- `src/input.js` one event bus for Web MIDI and on-screen keys. `src/keyboard.js` 88-key keyboard (window slides on phones).
- `src/notation.js` VexFlow drawing (target note, song pages). `src/playShell.js` shared play layout.
- `src/screens/*` screens, `src/store.js` localStorage profiles and progress, `src/router.js` tiny router.

## Importing music
- `src/import/` reads MIDI (`midifile.js`), MusicXML (`musicxml.js`) and zipped .mxl (`mxl.js`, uses DecompressionStream) into notes in beats. `build.js` snaps them to sixteenths, fits bars (4/4, 3/4, 2/4) and writes the app's song text, one hand per part; `index.js` sniffs the file type from its contents.
- `src/imports.js` keeps imported pieces in localStorage (`piano.imports.v1`); ids look like `imp:<piece>:<part>` and `songById` falls back to them. Screens: `src/screens/import.js` (import, piece).
- Known limits: no key signature drawn (accidentals shown on notes), repeats not expanded, triplets rounded, notes tied across a bar line are cut at it. Next: "make it easier" transforms on imported parts.

## Conventions
- Song notation: `C4/q E4 G4/h | r/q C4+E4+G4/h` (duration sticks until changed; `.` dotted; `+` chord; `r` rest). `npm test` checks that every bar adds up.
- Only add songs that are traditional or public domain. Chords for modern songs are generated or typed by the user, never copied lyrics or full arrangements.
- British English in all user-facing text. Big touch targets: the players include an 8 year old.
- Debug hook in the browser console: `__piano.emit('on', 60)` simulates a MIDI note.

## Library (songs the family asks for)
- `src/library.js` holds the family's requested songs as chord progressions (no lyrics, no copied arrangements). Each part is a list of bars; a bar has 1, 2 or 4 chords. `voiceChord` in `src/music.js` turns chord symbols into right-hand voicings with smooth voice leading; slash chords put the bass note lowest.
- `status: 'wishlist'` entries are shown as "waiting for chords". When Alex names a new song: search for chord charts, add an entry with a `note` saying where the chords came from and to check by ear, never invent chords that were not found.
- Wishlist so far: Wish You Were Here, Telegraph Road, Another Love, the cure (all added), The Girl from Bargain Booze (only automatic chord detection found: A E C#m / A E D C#m, marked as unverified), Winter Song (Sam Fender's cover of an Alan Hull song; one guitar chart, bar lengths guessed), Into My Arms (Nick Cave; chart-based, bar lengths guessed), Kids (MGMT; four-chord loop in an easy key, record is F# minor).

## Testing
`npm test`, then `npm run build && npx vite preview` and drive it with headless Chrome (Playwright) at 390x844, 844x390 and 1280x800.
The real piano cannot be tested from the sandbox: Web MIDI works in Chrome on Android/desktop only, not iOS Safari.

## Planned next
Cloud sync (Firebase) between devices, theory/rhythm/technique lessons, chord requests via AI with an editable chord editor, "make it easier" (key, simpler chords, one hand), timed playing mode.
