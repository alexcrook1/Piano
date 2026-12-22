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
- Known limits: no key signature drawn (accidentals shown on notes), repeats not expanded, triplets rounded, notes tied across a bar line are cut at it.

## Conventions
- Song notation: `C4/q E4 G4/h | r/q C4+E4+G4/h` (duration sticks until changed; `.` dotted; `+` chord; `r` rest). `npm test` checks that every bar adds up.
- Only add songs that are traditional or public domain. Chords for modern songs are generated or typed by the user, never copied lyrics or full arrangements.
- British English in all user-facing text. Big touch targets: the players include an 8 year old.
- Debug hook in the browser console: `__piano.emit('on', 60)` simulates a MIDI note.

## Songs
- Built-in songs are only traditional or public domain nursery rhymes and children's tunes (`src/songs.js`). Alex's own music comes in through the importer (above). The chord-progression library (Wish You Were Here, Telegraph Road, Another Love, the cure, Bargain Booze, Winter Song, Into My Arms, Kids) was removed on 2026-12-22 at his request; it is in git history (commit 33392b8, `src/library.js`). `voiceChord` and `parseChord` in `src/music.js` stay for the planned chord requests.
- Never copy lyrics or full arrangements of modern songs into the repo.

## One-hand song screen (`src/screens/songs.js`)
- Under each note the stave shows what to count (`countLabel`: 1, 1 2, 1 2 3 4, ½). Chords are named above the stave by `nameChord` in `src/music.js` (also used for the "C major chord" text in the strip under the stave).
- The strip (`playShell` option `info`) shows the note length name and a bar of beats; after a correct press the bar fills over the note's length at the song's tempo (capped 50 to 100 bpm), then says "Lovely length" or "A little short" on release (under 70% of the length). It is advice only and never affects stars.

## Grand stave (`src/screens/grand.js`)
- Reached from the piece screen ("Both hands: grand stave", route `grand`, id `imp:<piece>:both`). `grandModelById` in `src/timeline.js` lays both hands out bar by bar (right = treble, left = bass, lined up by `startBar`) and groups notes that start together. `drawGrandPage` in `src/notation.js` draws treble over bass with a brace; both hands' notes are formatted together so they line up.
- You play each moment (both hands) at your own pace, with Listen. Speed chips (100/75/50%, `speedChips` in `src/playShell.js`, saved as `settings.songSpeed`) set the tempo of Listen and of the hold bar, here and on the one-hand screen. `__piano.grand` = {model, state()} while open.

## Falling notes
- `src/timeline.js` turns a song, or all parts of an imported piece (`imp:<piece>:both`, lined up by each part's `startBar`), into timed notes in beats. `src/screens/fall.js` draws them falling onto the on-screen keyboard (canvas, positions from `kb.geometry`). Modes: In time (graded perfect/good/early/late/missed within 0.09/0.18/0.32 s), Wait (stalls on the next note or chord), Watch (plays it for you); speed 50/75/100%. Reached from the song screen (the Falling button) and the piece screen (Both hands).
- Test hook: `__piano.fall` = {notes, tl, pos(), state(), start()} while that screen is open.

## Testing
`npm test`, then `npm run build && npx vite preview` and drive it with headless Chrome (Playwright) at 390x844, 844x390 and 1280x800.
The real piano cannot be tested from the sandbox: Web MIDI works in Chrome on Android/desktop only, not iOS Safari.

## Planned next
Cloud sync (Firebase) between devices, theory/rhythm/technique lessons, chord requests via AI with an editable chord editor, "make it easier" (key, simpler parts, thinning busy bars), both hands on a grand stave.
