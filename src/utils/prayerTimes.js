import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from 'adhan';
import { MIN, dayKey, weekdayOf } from './time.js';

// Waktu sholat dihitung sepenuhnya di perangkat (tanpa API/internet).
// Preset "Kemenag" = sudut Subuh 20° / Isya 18° (kelompok Singapore pada pustaka adhan)
// + ihtiyath 2 menit dan koreksi terbit -2 menit. Pada pembandingan Jakarta 1-11 Des 2026
// dengan tabel jadwal publik, 48 dari 55 waktu persis sama dan sisanya selisih 1 menit
// (lihat tests/prayerTimes.test.mjs). Selalu cocokkan dengan jadwal resmi wilayah masjid
// dan gunakan koreksi menit di Pengaturan bila perlu.
export const METHODS = {
  Kemenag: {
    label: 'Kemenag RI (20°/18°, +2 mnt)',
    make: () => CalculationMethod.Singapore(),
    base: { fajr: 2, sunrise: -2, dhuhr: 2, asr: 2, maghrib: 2, isha: 2 }
  },
  Singapore: { label: 'Singapore (tanpa ihtiyath)', make: () => CalculationMethod.Singapore() },
  MuslimWorldLeague: { label: 'Muslim World League', make: () => CalculationMethod.MuslimWorldLeague() },
  Egyptian: { label: 'Egyptian', make: () => CalculationMethod.Egyptian() },
  Karachi: { label: 'Karachi', make: () => CalculationMethod.Karachi() },
  UmmAlQura: { label: 'Umm al-Qura', make: () => CalculationMethod.UmmAlQura() },
  NorthAmerica: { label: 'North America (ISNA)', make: () => CalculationMethod.NorthAmerica() }
};

export const PRAYERS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
export const PRAYER_NAMES = {
  subuh: 'SUBUH', dzuhur: 'DZUHUR', ashar: 'ASHAR', maghrib: 'MAGHRIB', isya: 'ISYA'
};

/** Hitung semua waktu untuk satu hari kalender masjid {y,m,d}. */
export function getDayTimes(settings, day) {
  const { latitude, longitude, method, madhab, offsets } = settings;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error('Koordinat masjid tidak valid.');
  }
  const def = METHODS[method] || METHODS.Kemenag;
  const params = def.make();
  params.madhab = madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const b = def.base || {};
  params.adjustments = {
    fajr: (b.fajr || 0) + (offsets.subuh || 0),
    sunrise: b.sunrise || 0,
    dhuhr: (b.dhuhr || 0) + (offsets.dzuhur || 0),
    asr: (b.asr || 0) + (offsets.ashar || 0),
    maghrib: (b.maghrib || 0) + (offsets.maghrib || 0),
    isha: (b.isha || 0) + (offsets.isya || 0)
  };
  // adhan hanya membaca komponen tanggal lokal; jam 12 siang menghindari tepi DST/tengah malam.
  const r = new PrayerTimes(new Coordinates(latitude, longitude), new Date(day.y, day.m - 1, day.d, 12), params);
  return {
    imsak: new Date(r.fajr.getTime() - 10 * MIN),
    subuh: r.fajr,
    syuruq: r.sunrise,
    dzuhur: r.dhuhr,
    ashar: r.asr,
    maghrib: r.maghrib,
    isya: r.isha
  };
}

/** Jadwal satu hari: times + daftar 5 sholat (Jum'at menggantikan nama Dzuhur). */
export function getSchedule(settings, day) {
  const times = getDayTimes(settings, day);
  const friday = weekdayOf(day) === 5;
  return {
    key: dayKey(day),
    day,
    times,
    list: PRAYERS.map((key) => ({
      key,
      name: key === 'dzuhur' && friday ? "JUM'AT" : PRAYER_NAMES[key],
      time: times[key]
    }))
  };
}
