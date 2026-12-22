import { h, modal, stars, toast } from '../ui.js';
import { go } from '../router.js';
import { getActive } from '../store.js';
import { addPiece, getPiece, deletePiece } from '../imports.js';
import { readMusicFile } from '../import/index.js';

export function importScreen(root) {
  const body = h('div', { class: 'list' });
  const input = h('input', { type: 'file', accept: '.mid,.midi,.musicxml,.xml,.mxl', class: 'hidden-file', id: 'musicfile' });
  const pick = h('label', { class: 'btn primary big', for: 'musicfile' }, '📂 Choose a file');

  root.append(
    h(
      'div',
      { class: 'screen' },
      h('header', { class: 'bar' }, h('button', { class: 'icon-btn', type: 'button', onclick: () => go('songs') }, '←'), h('div', { class: 'title' }, 'Import music')),
      body,
    ),
  );

  const intro = () => {
    body.replaceChildren(
      h('p', { class: 'note' }, 'Choose a MIDI file (.mid) or a MusicXML file (.musicxml or .mxl). Piano files from MuseScore or other free music sites work well.'),
      h('p', { class: 'note' }, 'PDF sheet music and files that only open in a shop’s own app cannot be imported.'),
      pick,
      input,
    );
  };
  intro();

  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    body.replaceChildren(h('p', { class: 'note' }, 'Reading the music…'));
    try {
      const { parsed, candidates } = await readMusicFile(await file.arrayBuffer(), file.name);
      if (!candidates.length) throw new Error('No notes were found in this file.');
      preview(parsed, candidates);
    } catch (e) {
      body.replaceChildren(h('p', { class: 'note bad' }, e.message || 'That file could not be read.'), pick, input);
      input.value = '';
    }
  });

  function preview(parsed, candidates) {
    const title = h('input', { class: 'input', type: 'text', value: parsed.title, 'aria-label': 'Title' });
    const tempo = h('input', { class: 'input', type: 'number', min: 30, max: 240, value: parsed.bpm, 'aria-label': 'Tempo' });
    const auto = candidates.length <= 2;
    const rows = candidates.map((c) => {
      const check = h('input', { type: 'checkbox', class: 'big-check', ...(auto ? { checked: true } : {}) });
      const hand = h(
        'select',
        { class: 'input small', 'aria-label': `Hand for ${c.name}` },
        h('option', { value: 'right', ...(c.hand === 'right' ? { selected: true } : {}) }, 'Right hand'),
        h('option', { value: 'left', ...(c.hand === 'left' ? { selected: true } : {}) }, 'Left hand'),
      );
      const row = h(
        'label',
        { class: 'row-card' },
        check,
        h('span', { class: 'grow' }, h('b', {}, c.name), h('small', {}, `${c.built.noteCount} notes · ${c.built.bars} bars`)),
        hand,
      );
      return { c, check, hand, row };
    });
    const save = h('button', { class: 'btn primary big', type: 'button' }, 'Save to My imports');
    const paintSave = () => (save.disabled = !rows.some((r) => r.check.checked));
    rows.forEach((r) => r.check.addEventListener('change', paintSave));
    paintSave();
    save.addEventListener('click', () => {
      const chosen = rows.filter((r) => r.check.checked);
      try {
        const id = addPiece({
          title: title.value.trim() || 'Imported music',
          bpm: Math.max(30, Math.min(240, parseInt(tempo.value, 10) || parsed.bpm)),
          beatsPerBar: parsed.beatsPerBar,
          parts: chosen.map((r) => ({
            title: r.c.name,
            hand: r.hand.value,
            text: r.c.built.text,
            bars: r.c.built.bars,
            noteCount: r.c.built.noteCount,
            startBar: r.c.built.startBar,
          })),
        });
        toast('Saved. Have a go!');
        go('piece', { id });
      } catch (e) {
        toast(e.message, 5000);
      }
    });
    body.replaceChildren(
      h('label', { class: 'field' }, h('span', { class: 'muted small' }, 'Title'), title),
      h('label', { class: 'field' }, h('span', { class: 'muted small' }, 'Tempo (beats per minute)'), tempo),
      h('h3', { class: 'section' }, auto ? 'Parts found' : 'Parts found: tick the ones to practise'),
      ...rows.map((r) => r.row),
      ...parsed.warnings.map((w) => h('p', { class: 'note' }, `Note: ${w}`)),
      h('p', { class: 'note' }, 'Timing is rounded to sixteenth notes, so very fast or swung passages will look simpler than the original.'),
      save,
    );
  }
}

export function piece(root, { id }) {
  const p = getActive();
  const it = getPiece(id);
  if (!it) return go('songs');
  root.append(
    h(
      'div',
      { class: 'screen' },
      h('header', { class: 'bar' }, h('button', { class: 'icon-btn', type: 'button', onclick: () => go('songs') }, '←'), h('div', { class: 'title' }, it.title)),
      h(
        'div',
        { class: 'list' },
        it.parts.length > 1
          ? h(
              'button',
              { class: 'btn primary big', type: 'button', onclick: () => go('fall', { id: `imp:${it.id}:both` }) },
              '⬇ Both hands: falling notes',
            )
          : null,
        it.parts.length > 1
          ? h(
              'button',
              { class: 'btn primary big', type: 'button', onclick: () => go('grand', { id: `imp:${it.id}:both` }) },
              '🎼 Both hands: grand stave',
            )
          : null,
        it.parts.map((pt) => {
          const r = p.songs[`imp:${it.id}:${pt.id}`];
          return h(
            'button',
            { class: 'row-card', type: 'button', onclick: () => go('song', { id: `imp:${it.id}:${pt.id}` }) },
            h('span', { class: 'num emoji' }, '🎼'),
            h('span', { class: 'grow' }, h('b', {}, pt.title), h('small', {}, `${pt.bars} bars · ${pt.hand === 'left' ? 'left hand' : 'right hand'}`)),
            stars(r ? r.stars : 0),
          );
        }),
        h(
          'button',
          {
            class: 'btn danger',
            type: 'button',
            onclick: () =>
              modal('Delete this music?', h('p', {}, `“${it.title}” will be removed from this device.`), [
                { label: 'Keep it' },
                { label: 'Delete', primary: true, onClick: (close) => { deletePiece(it.id); close(); go('songs'); } },
              ]),
          },
          'Delete',
        ),
      ),
    ),
  );
}
