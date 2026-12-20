import { h } from '../ui.js';
import { go } from '../router.js';
import { getProfiles, addProfile, setActive, getActive } from '../store.js';

/** First run: who plays? Later: pick a player. */
export function start(root) {
  const profiles = getProfiles();
  if (profiles.length === 0) return setup(root);
  if (profiles.length === 1 && getActive()) return go('home');
  return picker(root);
}

function setup(root) {
  const a = h('input', { class: 'input', placeholder: 'Your name', autocomplete: 'off', maxlength: '20' });
  const b = h('input', { class: 'input', placeholder: 'Second player (optional)', autocomplete: 'off', maxlength: '20' });
  const go1 = () => {
    if (!a.value.trim()) {
      a.focus();
      return;
    }
    const p1 = addProfile(a.value);
    if (b.value.trim()) addProfile(b.value);
    setActive(p1.id);
    go('start');
  };
  root.append(
    h(
      'div',
      { class: 'screen center' },
      h('div', { class: 'logo' }, '🎹'),
      h('h1', {}, 'Piano'),
      h('p', { class: 'muted' }, 'Learn to read music and play songs on your own piano. Who is playing?'),
      h('div', { class: 'stack' }, a, b, h('button', { class: 'btn primary big', type: 'button', onclick: go1 }, "Let's play")),
    ),
  );
}

export function pickerScreen(root) {
  return picker(root);
}

function picker(root) {
  const profiles = getProfiles();
  const cards = profiles.map((p) =>
    h(
      'button',
      {
        class: 'tile profile',
        type: 'button',
        onclick: () => {
          setActive(p.id);
          go('home');
        },
      },
      h('span', { class: 'avatar' }, p.avatar),
      h('span', { class: 'tile-title' }, p.name),
    ),
  );
  const add = h(
    'button',
    {
      class: 'tile profile ghost',
      type: 'button',
      onclick: () => {
        const name = prompt('Name of the new player?');
        if (name && name.trim()) {
          addProfile(name);
          go('start');
        }
      },
    },
    h('span', { class: 'avatar' }, '＋'),
    h('span', { class: 'tile-title' }, 'Add player'),
  );
  root.append(
    h('div', { class: 'screen center' }, h('h1', {}, "Who's playing?"), h('div', { class: 'tiles' }, cards, add)),
  );
}
