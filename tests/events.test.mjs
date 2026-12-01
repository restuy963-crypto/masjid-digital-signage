import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyReminders, dhuhaTime } from '../src/utils/events.js';
import { sanitize } from '../src/utils/settings.js';
import { voiceIds } from '../src/utils/voices.js';

const times = { imsak: new Date('2026-03-01T04:30:00+07:00'), maghrib: new Date('2026-03-01T18:00:00+07:00') };
const fmt = (d) => `${d.toISOString().slice(11, 16)}`;
const has = (list, re) => list.some((x) => re.test(x));

test('Jumat mengingatkan sholawat dan Al-Kahfi', () => {
  assert.ok(has(dailyReminders({ weekday: 5 }, { m: 3, d: 1 }, times, fmt), /Al-Kahfi/));
});
test('Ahad/Rabu mengingatkan puasa besok; Senin/Kamis hari ini', () => {
  assert.ok(has(dailyReminders({ weekday: 0 }, { m: 3, d: 1 }, times, fmt), /Besok hari Senin/));
  assert.ok(has(dailyReminders({ weekday: 3 }, { m: 3, d: 1 }, times, fmt), /Besok hari Kamis/));
  assert.ok(has(dailyReminders({ weekday: 4 }, { m: 3, d: 1 }, times, fmt), /Hari ini Kamis/));
  assert.equal(dailyReminders({ weekday: 2 }, { m: 3, d: 1 }, times, fmt).length, 0);
});
test('Ayyamul Bidh, Ramadhan, Arafah, hari raya', () => {
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 3, d: 13 }, times, fmt), /Ayyamul Bidh/));
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 3, d: 12 }, times, fmt), /Besok awal puasa sunnah Ayyamul Bidh/));
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 9, d: 5 }, times, fmt), /Imsak 04:30/ ) || has(dailyReminders({ weekday: 2 }, { m: 9, d: 5 }, times, fmt), /Ramadhan/));
  assert.equal(has(dailyReminders({ weekday: 2 }, { m: 9, d: 13 }, times, fmt), /Ayyamul Bidh/), false); // Ramadhan puasa wajib
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 12, d: 9 }, times, fmt), /Arafah/));
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 10, d: 1 }, times, fmt), /Idul Fitri/));
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 12, d: 10 }, times, fmt), /Idul Adha/));
  assert.ok(has(dailyReminders({ weekday: 2 }, { m: 1, d: 10 }, times, fmt), /Asyura/));
});
test('Dhuha = 20 menit setelah syuruq', () => {
  const s = new Date('2026-03-01T06:00:00+07:00');
  assert.equal(dhuhaTime(s).getTime() - s.getTime(), 20 * 60_000);
});
test('Pengaturan baru divalidasi', () => {
  const d = sanitize({});
  assert.equal(d.adzanVoice, 'alafasi'); assert.equal(d.subuhVoice, 'subuh-chebae');
  assert.equal(d.showDoa, true); assert.equal(d.autoReminders, true); assert.equal(d.nightDim, 0);
  const x = sanitize({ adzanVoice: 'tidak-ada', subuhVoice: 'makkah', nightDim: 999, showDoa: 'ya' });
  assert.equal(x.adzanVoice, 'alafasi'); assert.equal(x.subuhVoice, 'subuh-chebae'); assert.equal(x.nightDim, 70); assert.equal(x.showDoa, true);
  assert.equal(sanitize({ adzanVoice: 'makkah' }).adzanVoice, 'makkah');
  assert.deepEqual(voiceIds('subuh'), ['subuh-chebae', 'subuh-fajr2']);
});
