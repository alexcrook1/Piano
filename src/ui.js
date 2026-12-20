import { midi, onStatus, connectMidi } from './input.js';

/** tiny element helper: h('div', {class:'x', onclick}, child, 'text') */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function toast(msg, ms = 3200) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: 'toast' }, msg);
  box.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
  return t;
}

/** Tap to connect the piano; shows the connected device name. */
export function midiPill() {
  const btn = h('button', { class: 'pill midi', type: 'button' });
  const paint = () => {
    if (midi.connected) {
      btn.className = 'pill midi on';
      btn.innerHTML = '';
      btn.append('🎹', h('span', { class: 'long' }, ` ${midi.names[0] || 'Piano'}`));
    } else {
      btn.className = 'pill midi';
      btn.innerHTML = '';
      btn.append('🎹', h('span', { class: 'long' }, ' Connect'));
    }
  };
  btn.addEventListener('click', async () => {
    const ok = await connectMidi();
    if (ok) toast(`Connected: ${midi.names.join(', ')}`);
    else toast(midi.error || 'No piano found. Plug in the USB cable and the piano, then tap again.', 5000);
  });
  paint();
  const off = onStatus(paint);
  btn.destroy = off;
  return btn;
}

export function stars(n, max = 3) {
  return h(
    'span',
    { class: 'stars', 'aria-label': `${n} of ${max} stars` },
    Array.from({ length: max }, (_, i) => h('span', { class: i < n ? 'star on' : 'star' }, '★')),
  );
}

/** Full-screen overlay card. Returns {close}. */
export function overlay(content) {
  const el = h('div', { class: 'overlay' }, h('div', { class: 'card pop' }, content));
  document.body.append(el);
  return { el, close: () => el.remove() };
}

export function modal(title, body, actions = []) {
  let o;
  const close = () => o.close();
  const bar = h(
    'div',
    { class: 'actions' },
    actions.map((a) =>
      h('button', { class: `btn ${a.primary ? 'primary' : ''}`, type: 'button', onclick: () => (a.onClick ? a.onClick(close) : close()) }, a.label),
    ),
  );
  o = overlay([h('h2', {}, title), body, bar]);
  return o;
}
