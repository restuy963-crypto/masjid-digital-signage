// Uji end-to-end di Chrome headless terhadap build webOS (file://), dengan jam palsu.
// Pakai:  npm run build:webos && npm i --no-save puppeteer-core && node tests/e2e/run.mjs
// Env: CHROME_PATH (default /usr/bin/google-chrome). Butuh ffmpeg untuk membuat MP3 uji sementara.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'masjid-e2e-'));
const withMp3 = path.join(tmp, 'site');
const noMp3 = path.join(tmp, 'site-nomp3');
fs.cpSync('dist-webos', withMp3, { recursive: true });
fs.cpSync('dist-webos', noMp3, { recursive: true });
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-q:a', '6', path.join(withMp3, 'audio/adzan.mp3')]);
const URL = `file://${withMp3}/index.html`;
const NOMP3 = `file://${noMp3}/index.html`;

const fake = (iso) => `(() => { const R = Date, off = new R('${iso}').getTime() - R.now();
  class F extends R { constructor(...a){ if(a.length===0) super(R.now()+off); else super(...a);} static now(){ return R.now()+off; } }
  window.Date = F; })();`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra='') => { results.push([ok, name, extra]); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

async function launch(autoplay) {
  return puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox','--disable-gpu','--window-size=1366,768', ...(autoplay ? ['--autoplay-policy=no-user-gesture-required'] : [])] });
}
const text = (page, sel) => page.$eval(sel, (e) => e.textContent).catch(() => null);

// A. Adzan otomatis dgn MP3, waktu palsu 15:09:56 WIB (Ashar 15:10)
{
  const b = await launch(true); const p = await b.newPage(); await p.setViewport({ width: 1366, height: 768 });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.evaluateOnNewDocument(fake('2026-12-01T08:09:56Z'));
  await p.goto(URL); await sleep(1500);
  check('A0 sebelum waktu: panel berikutnya ASHAR', (await text(p, '.next-panel')).includes('ASHAR'));
  await sleep(5500);
  const panel = await text(p, '.next-panel'); const st = await text(p, '.audio-status');
  check('A1 iqamah panel muncul setelah waktu Ashar', panel.includes('MENUJU IQAMAH ASHAR'), panel.slice(0,60));
  check('A2 adzan MP3 diputar otomatis', /Adzan berkumandang/.test(st), st);
  check('A3 tidak ada error halaman', errs.length === 0, errs.join('|'));
  await p.screenshot({ path: path.join(tmp, 'iqamah.png') });
  await b.close();
}
// B. Tanpa MP3 -> nada pengganti
{
  const b = await launch(true); const p = await b.newPage(); await p.setViewport({ width: 1366, height: 768 });
  await p.evaluateOnNewDocument(fake('2026-12-01T08:09:56Z'));
  await p.goto(NOMP3); await sleep(7000);
  const st = await text(p, '.audio-status');
  check('B1 tanpa MP3 memakai nada pengganti', /Nada pengganti/.test(st), st);
  await b.close();
}
// C. Terlambat 40 dtk masih diputar; terlambat 120 dtk tidak
for (const [iso, expect, label] of [['2026-12-01T08:10:40Z', true, 'C1 telat 40 dtk tetap diputar'], ['2026-12-01T08:12:00Z', false, 'C2 telat 120 dtk tidak diputar']]) {
  const b = await launch(true); const p = await b.newPage();
  await p.evaluateOnNewDocument(fake(iso)); await p.goto(URL); await sleep(3000);
  const st = await text(p, '.audio-status'); const played = /Adzan berkumandang/.test(st);
  check(label, played === expect, st); await b.close();
}
// D. Autoplay terkunci: banner muncul, tombol remote membuka kunci, Enter membuka pengaturan
{
  const b = await launch(false); const p = await b.newPage(); await p.setViewport({ width: 1366, height: 768 });
  await p.goto(URL); await sleep(1200);
  check('D1 banner audio terkunci tampil', Boolean(await p.$('.banner')));
  await p.keyboard.press('Enter'); await sleep(600);
  check('D2 tombol pertama membuka kunci & tidak membuka pengaturan', !(await p.$('.settings-overlay')) && !(await p.$('.banner')));
  await p.keyboard.press('Enter'); await sleep(600);
  check('D3 Enter kedua membuka pengaturan', Boolean(await p.$('.settings-overlay')));
  const first = await p.evaluate(() => document.activeElement.tagName + ':' + document.activeElement.value);
  check('D4 fokus awal di kolom nama masjid', first.startsWith('INPUT:MASJID'), first);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await sleep(200);
  await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control');
  await p.keyboard.type('-7.25');
  await sleep(300);
  await p.screenshot({ path: path.join(tmp, 'settings.png') });
  let saved = await p.evaluate(() => JSON.parse(localStorage.getItem('masjid-signage-settings-v2')));
  check('D5 latitude tersimpan', saved.latitude === -7.25, String(saved.latitude));
  // ketik nilai tak valid -> tidak disimpan
  await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control'); await p.keyboard.type('abc');
  saved = await p.evaluate(() => JSON.parse(localStorage.getItem('masjid-signage-settings-v2')));
  check('D6 latitude tak valid ditolak', saved.latitude === -7.25, String(saved.latitude));
  await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control'); await p.keyboard.type('-7.25');
  // turun ke "Zona waktu" (baris ke-5): lon, lalu zona
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await sleep(150);
  await p.keyboard.press('ArrowRight'); await sleep(150);
  saved = await p.evaluate(() => JSON.parse(localStorage.getItem('masjid-signage-settings-v2')));
  check('D7 panah kanan mengubah zona waktu (WIB -> WITA)', saved.utcOffset === 480, String(saved.utcOffset));
  await p.keyboard.press('ArrowLeft'); await sleep(100);
  await p.keyboard.press('Escape'); await sleep(400);
  check('D8 Back/Escape menutup pengaturan', !(await p.$('.settings-overlay')));
  const dzuhur = await p.$$eval('.prayer-card strong', (n) => n.map((x) => x.textContent));
  check('D9 jadwal berubah mengikuti lintang baru', dzuhur[0] !== '04:06', dzuhur.join(','));
  await p.reload(); await sleep(1000);
  const again = await p.$$eval('.prayer-card strong', (n) => n.map((x) => x.textContent));
  check('D10 pengaturan bertahan setelah muat ulang', again.join() === dzuhur.join(), again.join(','));
  await b.close();
}
const failed = results.filter((r) => !r[0]);
console.log(`\n${results.length - failed.length}/${results.length} lulus`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);
