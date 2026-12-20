// Local storage for profiles and progress. (Cloud sync between devices comes later.)

const KEY = 'piano.v1';
const AVATARS = ['🦊', '🦄', '🐼', '🐯', '🐸', '🐙', '🦉', '🐬'];

const fresh = () => ({ profiles: [], activeId: null, version: 1 });

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return fresh();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: carry on in memory */
  }
}

const uid = () => Math.random().toString(36).slice(2, 9);
const dayStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const getProfiles = () => state.profiles;
export const getActive = () => state.profiles.find((p) => p.id === state.activeId) || null;

export function addProfile(name) {
  const p = {
    id: uid(),
    name: name.trim() || 'Player',
    avatar: AVATARS[state.profiles.length % AVATARS.length],
    settings: { names: true, hint: true, sound: true },
    lessons: {},
    songs: {},
    streak: { days: 0, last: null },
    created: Date.now(),
  };
  state.profiles.push(p);
  save();
  return p;
}

export function setActive(id) {
  state.activeId = id;
  save();
}

export function updateProfile(p, patch) {
  Object.assign(p, patch);
  save();
}

export function updateSettings(p, patch) {
  p.settings = { ...p.settings, ...patch };
  save();
}

export function cycleAvatar(p) {
  const i = AVATARS.indexOf(p.avatar);
  p.avatar = AVATARS[(i + 1) % AVATARS.length];
  save();
}

export function deleteProfile(id) {
  state.profiles = state.profiles.filter((p) => p.id !== id);
  if (state.activeId === id) state.activeId = null;
  save();
}

export const totalStars = (p) =>
  Object.values(p.lessons).reduce((a, r) => a + (r.stars || 0), 0) +
  Object.values(p.songs).reduce((a, r) => a + (r.stars || 0), 0);

/** Record a finished activity. kind: 'lessons' | 'songs'. Returns {improved, streak}. */
export function recordResult(p, kind, id, { stars, accuracy, avgMs }) {
  const prev = p[kind][id] || { stars: 0, best: 0, plays: 0 };
  const improved = stars > prev.stars;
  p[kind][id] = {
    stars: Math.max(prev.stars, stars),
    best: Math.max(prev.best, accuracy),
    plays: prev.plays + 1,
    avgMs: avgMs ?? prev.avgMs,
    last: Date.now(),
  };
  // streak
  const today = dayStr();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = dayStr(y);
  if (p.streak.last !== today) {
    p.streak = { days: p.streak.last === yesterday ? p.streak.days + 1 : 1, last: today };
  }
  save();
  return { improved, streak: p.streak.days };
}

/** Live streak for display: if the last practice was before yesterday, it has lapsed. */
export function currentStreak(p) {
  const today = dayStr();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (p.streak.last === today || p.streak.last === dayStr(y)) return p.streak.days;
  return 0;
}
