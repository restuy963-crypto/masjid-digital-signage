import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, loadSettings, saveSettings, resetSettings, markPlayed, loadPlayed } from '../src/utils/settings.js';
import { DEFAULT_SETTINGS } from '../src/config.js';

test('nilai di luar batas dipaksa masuk rentang / kembali ke default', () => {
  const s = sanitize({ latitude: 999, longitude: 'abc', volume: 500, iqamah: { subuh: -4, dzuhur: '15' }, method: 'Ngawur', utcOffset: 99999 });
  assert.equal(s.latitude, 90);
  assert.equal(s.longitude, DEFAULT_SETTINGS.longitude);
  assert.equal(s.volume, 100);
  assert.equal(s.iqamah.subuh, 0);
  assert.equal(s.iqamah.dzuhur, 15);
  assert.equal(s.method, DEFAULT_SETTINGS.method);
  assert.equal(s.utcOffset, 840);
});
test('koordinat dengan koma desimal diterima', () => {
  assert.equal(sanitize({ latitude: '-6,2' }).latitude, -6.2);
});
test('pengumuman kosong dibuang dan dibatasi', () => {
  const s = sanitize({ announcements: ['  ', 'Halo', 5, 'x'.repeat(500)] });
  assert.equal(s.announcements.length, 2);
  assert.equal(s.announcements[1].length, 300);
});
test('simpan, muat, dan pulihkan', () => {
  saveSettings(sanitize({ name: 'MASJID BARU', volume: 35 }));
  assert.equal(loadSettings().name, 'MASJID BARU');
  assert.equal(loadSettings().volume, 35);
  assert.deepEqual(resetSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});
test('JSON rusak tidak membuat aplikasi gagal', () => {
  saveSettings({});
  assert.ok(loadSettings());
});
test('penanda adzan hanya menyimpan hari ini dan kemarin', () => {
  let p = {};
  p = markPlayed(p, '2026-11-28-subuh', '2026-11-28');
  p = markPlayed(p, '2026-11-30-subuh', '2026-11-30');
  p = markPlayed(p, '2026-12-01-subuh', '2026-12-01');
  assert.deepEqual(Object.keys(p).sort(), ['2026-11-30-subuh', '2026-12-01-subuh']);
  assert.deepEqual(Object.keys(loadPlayed()).sort(), ['2026-11-30-subuh', '2026-12-01-subuh']);
});
