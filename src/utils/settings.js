import { DEFAULT_SETTINGS } from '../config.js';
import { METHODS, PRAYERS } from './prayerTimes.js';
import { voiceIds } from './voices.js';

export const STORAGE_KEY = 'masjid-signage-settings-v2';
const PLAYED_KEY = 'masjid-signage-adzan-played-v2';

// localStorage yang aman: jika diblokir/penuh, jatuh ke memori sehingga aplikasi tetap jalan.
const memory = {};
export const store = {
  get(key) {
    try { const v = globalThis.localStorage?.getItem(key); if (v !== undefined) return v; } catch { /* abaikan */ }
    return memory[key] ?? null;
  },
  set(key, value) {
    memory[key] = value;
    try { globalThis.localStorage?.setItem(key, value); } catch { /* abaikan */ }
  },
  remove(key) {
    delete memory[key];
    try { globalThis.localStorage?.removeItem(key); } catch { /* abaikan */ }
  }
};

const num = (v, min, max, def, int = true) => {
  let n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  if (!Number.isFinite(n)) return def;
  if (int) n = Math.round(n);
  return Math.min(max, Math.max(min, n));
};

const perPrayer = (src, def, min, max) => {
  const out = {};
  for (const k of PRAYERS) out[k] = num(src?.[k], min, max, def[k]);
  return out;
};

const text = (v, def, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);

/** Validasi + isi nilai default. Selalu menghasilkan pengaturan yang aman dipakai. */
export function sanitize(raw = {}) {
  const D = DEFAULT_SETTINGS;
  const announcements = Array.isArray(raw.announcements)
    ? raw.announcements.filter((a) => typeof a === 'string' && a.trim()).map((a) => a.trim().slice(0, 300)).slice(0, 20)
    : D.announcements;
  return {
    name: text(raw.name, D.name, 60),
    city: typeof raw.city === 'string' ? raw.city.trim().slice(0, 60) : D.city,
    latitude: num(raw.latitude, -90, 90, D.latitude, false),
    longitude: num(raw.longitude, -180, 180, D.longitude, false),
    utcOffset: num(raw.utcOffset, -720, 840, D.utcOffset),
    method: METHODS[raw.method] ? raw.method : D.method,
    madhab: raw.madhab === 'Hanafi' ? 'Hanafi' : 'Shafi',
    offsets: perPrayer(raw.offsets, D.offsets, -30, 30),
    iqamah: perPrayer(raw.iqamah, D.iqamah, 0, 60),
    sholatMinutes: num(raw.sholatMinutes, 0, 30, D.sholatMinutes),
    adzanEnabled: typeof raw.adzanEnabled === 'boolean' ? raw.adzanEnabled : D.adzanEnabled,
    volume: num(raw.volume, 0, 100, D.volume),
    hijriOffset: num(raw.hijriOffset, -2, 2, D.hijriOffset),
    hijriAtMaghrib: typeof raw.hijriAtMaghrib === 'boolean' ? raw.hijriAtMaghrib : D.hijriAtMaghrib,
    adzanVoice: voiceIds('adzan').includes(raw.adzanVoice) ? raw.adzanVoice : D.adzanVoice,
    subuhVoice: voiceIds('subuh').includes(raw.subuhVoice) ? raw.subuhVoice : D.subuhVoice,
    showDoa: typeof raw.showDoa === 'boolean' ? raw.showDoa : D.showDoa,
    autoReminders: typeof raw.autoReminders === 'boolean' ? raw.autoReminders : D.autoReminders,
    nightDim: num(raw.nightDim, 0, 70, D.nightDim),
    announcements
  };
}

export function loadSettings() {
  try {
    const raw = store.get(STORAGE_KEY);
    return sanitize(raw ? JSON.parse(raw) : {});
  } catch {
    return sanitize({});
  }
}

export function saveSettings(settings) {
  store.set(STORAGE_KEY, JSON.stringify(settings));
}

export function resetSettings() {
  store.remove(STORAGE_KEY);
  return sanitize({});
}

// Penanda adzan yang sudah diputar (mencegah putar ganda). Entri lama dipangkas.
export function loadPlayed() {
  try { return JSON.parse(store.get(PLAYED_KEY) || '{}'); } catch { return {}; }
}

export function markPlayed(played, key, todayKey) {
  const next = { ...played, [key]: 1 };
  // simpan hari ini dan kemarin saja
  const yesterday = new Date(Date.parse(todayKey.slice(0, 10) + 'T00:00:00Z') - 86_400_000)
    .toISOString().slice(0, 10);
  for (const k of Object.keys(next)) if (k.slice(0, 10) < yesterday) delete next[k];
  store.set(PLAYED_KEY, JSON.stringify(next));
  return next;
}
