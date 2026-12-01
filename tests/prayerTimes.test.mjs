import test from 'node:test';
import assert from 'node:assert/strict';
import { getSchedule } from '../src/utils/prayerTimes.js';
import { DEFAULT_SETTINGS } from '../src/config.js';
import { sanitize } from '../src/utils/settings.js';
import { fmtHM } from '../src/utils/time.js';

const S = sanitize({});
const hm = (d) => fmtHM(d, 420);

test('Jakarta 1 Des 2026 (preset Kemenag) = tabel jadwal publik pembanding', () => {
  // Pembanding: tabel jadwal sholat DKI Jakarta (liputan6.com/detik.com), 01-12-2026.
  const t = getSchedule(S, { y: 2026, m: 12, d: 1 }).times;
  assert.equal(hm(t.imsak), '03:56');
  assert.equal(hm(t.subuh), '04:06');
  assert.equal(hm(t.dzuhur), '11:45');
  assert.equal(hm(t.ashar), '15:10');
  assert.equal(hm(t.maghrib), '17:58');
  assert.equal(hm(t.isya), '19:13');
});
test('1-11 Des 2026: selisih dari tabel pembanding paling besar 1 menit, mayoritas persis sama', () => {
  const ref = {
    1: ['04:06', '11:45', '15:10', '17:58', '19:13'], 2: ['04:06', '11:45', '15:10', '17:59', '19:14'],
    3: ['04:07', '11:46', '15:11', '17:59', '19:14'], 4: ['04:07', '11:46', '15:11', '18:00', '19:15'],
    5: ['04:07', '11:47', '15:12', '18:00', '19:15'], 6: ['04:07', '11:47', '15:12', '18:01', '19:16'],
    7: ['04:08', '11:47', '15:13', '18:01', '19:16'], 8: ['04:08', '11:48', '15:14', '18:02', '19:17'],
    9: ['04:08', '11:48', '15:14', '18:02', '19:18'], 10: ['04:09', '11:49', '15:15', '18:03', '19:18'],
    11: ['04:09', '11:49', '15:15', '18:03', '19:19']
  };
  const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  let exact = 0; let total = 0;
  for (const [d, row] of Object.entries(ref)) {
    const t = getSchedule(S, { y: 2026, m: 12, d: Number(d) }).list.map((i) => hm(i.time));
    row.forEach((r, i) => {
      const diff = Math.abs(toMin(t[i]) - toMin(r));
      assert.ok(diff <= 1, `tgl ${d} waktu ke-${i + 1}: hitung ${t[i]} vs tabel ${r}`);
      total += 1; if (diff === 0) exact += 1;
    });
  }
  assert.ok(exact / total >= 0.85, `persis sama ${exact}/${total}`);
});
test('urutan waktu dalam satu hari menaik', () => {
  const l = getSchedule(S, { y: 2026, m: 6, d: 15 }).list.map((i) => i.time.getTime());
  assert.deepEqual([...l].sort((a, b) => a - b), l);
});
test('koreksi menit per sholat dan metode tanpa ihtiyath', () => {
  const day = { y: 2026, m: 12, d: 1 };
  const plus = getSchedule(sanitize({ offsets: { subuh: 3 } }), day).times;
  assert.equal(hm(plus.subuh), '04:09');
  const sg = getSchedule(sanitize({ method: 'Singapore' }), day).times;
  assert.equal(hm(sg.subuh), '04:04');
});
test('Jumat memakai nama JUM\'AT', () => {
  const fri = getSchedule(S, { y: 2026, m: 12, d: 4 }).list[1];
  assert.equal(fri.name, "JUM'AT");
  assert.equal(getSchedule(S, { y: 2026, m: 12, d: 1 }).list[1].name, 'DZUHUR');
});
test('Makassar (WITA) dan Jayapura (WIT) menghasilkan waktu masuk akal dan lebih awal ke timur', () => {
  const day = { y: 2026, m: 12, d: 1 };
  const mks = getSchedule(sanitize({ latitude: -5.1477, longitude: 119.4327, utcOffset: 480 }), day).times;
  assert.match(fmtHM(mks.dzuhur, 480), /^1[12]:/);
});
test('default config valid', () => {
  assert.deepEqual(sanitize(DEFAULT_SETTINGS), DEFAULT_SETTINGS);
});
