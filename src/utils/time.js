// Utilitas waktu. Semua waktu "dinding" masjid dihitung dari epoch + offset UTC
// yang dipilih di pengaturan, sehingga TIDAK bergantung pada zona waktu TV.
export const MIN = 60_000;

const DAYS = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const pad = (n) => String(n).padStart(2, '0');

/** Date palsu yang getter UTC-nya berisi waktu dinding masjid. */
export const wall = (date, offsetMin) => new Date(date.getTime() + offsetMin * MIN);

export function ymdOf(date, offsetMin) {
  const w = wall(date, offsetMin);
  return { y: w.getUTCFullYear(), m: w.getUTCMonth() + 1, d: w.getUTCDate() };
}

export const dayKey = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

export function addDays({ y, m, d }, n) {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export const weekdayOf = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

export function fmtHM(date, offsetMin) {
  const w = wall(date, offsetMin);
  return `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`;
}

export function fmtHMS(date, offsetMin) {
  const w = wall(date, offsetMin);
  return `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}:${pad(w.getUTCSeconds())}`;
}

export function fmtDate(date, offsetMin) {
  const w = wall(date, offsetMin);
  return `${DAYS[w.getUTCDay()]}, ${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]} ${w.getUTCFullYear()}`;
}

export const dayName = (date, offsetMin) => DAYS[wall(date, offsetMin).getUTCDay()];

export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function offsetLabel(offsetMin) {
  const names = { 420: ' (WIB)', 480: ' (WITA)', 540: ' (WIT)' };
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? ':' + pad(m) : ''}${names[offsetMin] || ''}`;
}
