// Pengingat sunnah otomatis untuk teks berjalan. Murni lokal (tanpa internet).
// Tanggal Hijriah berasal dari kalender tabular sehingga dapat berbeda 1 hari dari penetapan resmi.
import { MIN } from './time.js';

const HARI = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
const NOTE = ' (perkiraan; ikuti penetapan resmi setempat)';

/**
 * @param {{weekday:number}} day weekday 0=Ahad..6=Sabtu (hari di masjid)
 * @param {{m:number,d:number}} hijri bulan/tanggal Hijriah hari ini
 * @param {{imsak:Date,maghrib:Date}} times
 * @param {(d:Date)=>string} fmt format jam HH:MM
 */
export function dailyReminders({ weekday }, hijri, times, fmt) {
  const out = [];
  if (weekday === 5) out.push("Hari Jum'at: perbanyak sholawat kepada Nabi ﷺ dan disunnahkan membaca Surat Al-Kahfi.");
  if (weekday === 0 || weekday === 3) out.push(`Besok hari ${HARI[(weekday + 1) % 7]}: disunnahkan berpuasa sunnah Senin–Kamis.`);
  if (weekday === 1 || weekday === 4) out.push(`Hari ini ${HARI[weekday]}: hari puasa sunnah Senin–Kamis.`);

  const { m, d } = hijri;
  if (m === 9) out.push(`Bulan Ramadhan: Imsak ${fmt(times.imsak)} · Berbuka (Maghrib) ${fmt(times.maghrib)}.`);
  if ([13, 14, 15].includes(d) && m !== 9) out.push(`Hari ini puasa sunnah Ayyamul Bidh (13, 14, 15 Hijriah)${NOTE}.`);
  if (d === 12 && m !== 9) out.push(`Besok awal puasa sunnah Ayyamul Bidh (13, 14, 15 Hijriah)${NOTE}.`);
  if (m === 1 && (d === 9 || d === 10)) out.push(`Hari ini disunnahkan puasa ${d === 9 ? "Tasu'a" : 'Asyura'}${NOTE}.`);
  if (m === 10 && d === 1) out.push(`Hari Raya Idul Fitri — Taqabbalallahu minna wa minkum${NOTE}.`);
  if (m === 12 && d === 9) out.push(`Hari ini Arafah: puasa Arafah bagi yang tidak berhaji${NOTE}.`);
  if (m === 12 && d === 10) out.push(`Hari Raya Idul Adha — Taqabbalallahu minna wa minkum${NOTE}.`);
  if (m === 12 && d >= 11 && d <= 13) out.push(`Hari Tasyrik (${d} Dzulhijjah): hari makan, minum, dan berdzikir; tidak berpuasa${NOTE}.`);
  if (m === 12 && d >= 1 && d <= 8) out.push(`Sepuluh hari pertama Dzulhijjah: perbanyak amal shalih, dzikir, dan puasa sunnah${NOTE}.`);
  return out;
}

export const DHUHA_AFTER_SYURUQ_MIN = 20;
export const dhuhaTime = (syuruq) => new Date(syuruq.getTime() + DHUHA_AFTER_SYURUQ_MIN * MIN);

export const DOA_ADZAN = {
  arab: 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ',
  arti: 'Ya Allah, Tuhan pemilik panggilan yang sempurna ini dan sholat yang akan didirikan, berilah Nabi Muhammad ﷺ wasilah dan keutamaan, dan bangkitkanlah beliau pada kedudukan terpuji yang Engkau janjikan.',
  info: 'Waktu antara adzan dan iqamah adalah waktu mustajab untuk berdoa.'
};
