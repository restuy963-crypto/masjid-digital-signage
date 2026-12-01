import {
  Coordinates, CalculationMethod, PrayerTimes, Madhab
} from 'adhan';
import { MASJID } from '../config.js';

const methods = {
  Singapore: () => CalculationMethod.Singapore(),
  MuslimWorldLeague: () => CalculationMethod.MuslimWorldLeague(),
  Egyptian: () => CalculationMethod.Egyptian(),
  Karachi: () => CalculationMethod.Karachi(),
  UmmAlQura: () => CalculationMethod.UmmAlQura(),
  NorthAmerica: () => CalculationMethod.NorthAmerica()
};

export function getPrayerTimes(date = new Date()) {
  const { latitude, longitude, calculationMethod } = MASJID;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error('Koordinat masjid tidak valid. Periksa src/config.js.');
  }

  const coordinates = new Coordinates(latitude, longitude);
  const params = (methods[calculationMethod] || methods.Singapore)();
  params.madhab = Madhab.Shafi;
  const result = new PrayerTimes(coordinates, date, params);

  return {
    imsak: new Date(result.fajr.getTime() - 10 * 60 * 1000),
    subuh: result.fajr,
    syuruq: result.sunrise,
    dzuhur: result.dhuhr,
    ashar: result.asr,
    maghrib: result.maghrib,
    isya: result.isha
  };
}

export function getPrayerSchedule(date = new Date()) {
  const times = getPrayerTimes(date);
  return [
    { key: 'subuh', name: 'SUBUH', time: times.subuh },
    { key: 'dzuhur', name: 'DZUHUR', time: times.dzuhur },
    { key: 'ashar', name: 'ASHAR', time: times.ashar },
    { key: 'maghrib', name: 'MAGHRIB', time: times.maghrib },
    { key: 'isya', name: 'ISYA', time: times.isya }
  ];
}