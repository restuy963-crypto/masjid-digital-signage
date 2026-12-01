// Konversi Masehi -> Hijriah (kalender tabular/sipil) murni di perangkat.
// Sengaja TIDAK memakai Intl (kalender islamic) karena dukungan ICU pada browser TV
// tidak dijamin. Hasil tabular dapat berbeda 1-2 hari dari penetapan resmi
// (Kemenag/ormas), karena itu tersedia koreksi hari di pengaturan.
const MONTHS = [
  'Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir',
  'Rajab', "Sya'ban", 'Ramadhan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah'
];

const ISLAMIC_EPOCH = 1948439.5; // JD awal 1 Muharram 1 H (sipil)

const islamicToJd = (y, m, d) =>
  d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + ISLAMIC_EPOCH - 1;

export function gregorianToHijri(y, m, d) {
  // JD tengah malam awal hari (xxx.5) dari tanggal Gregorian proleptik.
  const jd = Date.UTC(y, m - 1, d) / 86_400_000 + 2440587.5;
  const year = Math.floor((30 * (jd - ISLAMIC_EPOCH) + 10646) / 10631);
  const month = Math.min(12, Math.ceil((jd - (29 + islamicToJd(year, 1, 1))) / 29.5) + 1);
  const day = jd - islamicToJd(year, month, 1) + 1;
  return { y: year, m: month, d: day };
}

export function formatHijri({ y, m, d }) {
  return `${d} ${MONTHS[m - 1]} ${y} H`;
}

/** Bagian {y,m,d} Hijriah untuk tanggal Gregorian {y,m,d} dengan koreksi hari. */
export function hijriParts(ymd, dayShift = 0) {
  const t = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + dayShift));
  return gregorianToHijri(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Tanggal Hijriah untuk tanggal Gregorian {y,m,d} dengan koreksi hari. */
export function hijriString(ymd, dayShift = 0) {
  return formatHijri(hijriParts(ymd, dayShift));
}
