import test from 'node:test';
import assert from 'node:assert/strict';
import { gregorianToHijri, hijriString } from '../src/utils/hijri.js';

test('titik acuan kalender sipil', () => {
  // 1 Januari 2000 = 24 Ramadhan 1420 H (kalender Islam sipil/tabular)
  assert.deepEqual(gregorianToHijri(2000, 1, 1), { y: 1420, m: 9, d: 24 });
});
test('1 Des 2026 jatuh pada Jumadil Akhir 1448 H (±1 hari dari Umm al-Qura)', () => {
  const h = gregorianToHijri(2026, 12, 1);
  assert.equal(h.y, 1448);
  assert.equal(h.m, 6);
  assert.ok(h.d >= 20 && h.d <= 22, `hari ${h.d}`);
});
test('hari berurutan: bertambah 1 atau berganti bulan, panjang bulan 29/30', () => {
  let prev = gregorianToHijri(2026, 1, 1);
  for (let i = 1; i < 800; i++) {
    const t = new Date(Date.UTC(2026, 0, 1 + i));
    const cur = gregorianToHijri(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    if (cur.m === prev.m && cur.y === prev.y) assert.equal(cur.d, prev.d + 1);
    else { assert.equal(cur.d, 1); assert.ok(prev.d === 29 || prev.d === 30, `bulan ${prev.m} panjang ${prev.d}`); }
    prev = cur;
  }
});
test('koreksi hari', () => {
  assert.equal(hijriString({ y: 2026, m: 12, d: 1 }, 1), hijriString({ y: 2026, m: 12, d: 2 }, 0));
});
