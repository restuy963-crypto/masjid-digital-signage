import test from 'node:test';
import assert from 'node:assert/strict';
import { wall, ymdOf, dayKey, addDays, fmtHM, fmtHMS, fmtDate, countdown, weekdayOf, offsetLabel } from '../src/utils/time.js';

test('waktu dinding memakai offset masjid, bukan zona waktu perangkat', () => {
  const t = new Date('2026-12-01T17:30:15Z');
  assert.equal(fmtHMS(t, 420), '00:30:15'); // WIB, sudah lewat tengah malam
  assert.equal(fmtHM(t, 480), '01:30');     // WITA
  assert.equal(dayKey(ymdOf(t, 420)), '2026-12-02');
  assert.equal(dayKey(ymdOf(t, 0)), '2026-12-01');
});
test('format tanggal Indonesia', () => {
  assert.equal(fmtDate(new Date('2026-12-01T05:00:00Z'), 420), 'Selasa, 1 Desember 2026');
  assert.equal(fmtDate(new Date('2026-12-04T05:00:00Z'), 420), "Jum'at, 4 Desember 2026");
});
test('addDays dan weekday melewati batas bulan/tahun', () => {
  assert.deepEqual(addDays({ y: 2026, m: 12, d: 31 }, 1), { y: 2027, m: 1, d: 1 });
  assert.equal(weekdayOf({ y: 2026, m: 12, d: 4 }), 5);
});
test('countdown', () => {
  assert.equal(countdown(3_723_000), '01:02:03');
  assert.equal(countdown(-5), '00:00:00');
});
test('label zona waktu', () => {
  assert.equal(offsetLabel(420), 'UTC+7 (WIB)');
  assert.equal(offsetLabel(330), 'UTC+5:30');
  assert.equal(wall(new Date(0), 60).getUTCHours(), 1);
});
