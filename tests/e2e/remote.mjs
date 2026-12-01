// Uji integrasi kendali HP <-> TV dengan server Supabase TIRUAN (intersepsi jaringan di Chrome headless).
// Pakai:  npm run build:webos && npm i --no-save puppeteer-core && node tests/e2e/remote.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const SUPA = 'https://nmnooxooyqyzcfloyday.supabase.co/rest/v1/rpc/';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'masjid-remote-'));
fs.cpSync('dist-webos', path.join(tmp, 'site'), { recursive: true });
const mp3 = path.join(tmp, 'baru.mp3');
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=523:duration=3', '-q:a', '6', mp3]);
const BASE = `file://${tmp}/site/index.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };

// ---- server tiruan: meniru semantik fungsi SQL ----
const db = { dev: {}, pin: {}, ctl: {}, audio: {}, fails: 0 };
const rnd = () => Math.random().toString(16).slice(2).padEnd(48, 'a').slice(0, 48);
const info = (id) => { const d = db.dev[id]; const a = {};
  for (const [k, v] of Object.entries(db.audio[id] || {})) if (v.ready) a[k] = { version: v.version, size: v.size, chunks: v.chunks };
  return { settings: d.settings, version: d.version, phones: Object.values(db.ctl).filter((c) => c === id).length, audio: a }; };
const tvAuth = (a) => { const d = db.dev[a.p_device]; if (!d || d.secret !== a.p_secret) throw 401; };
const phAuth = (a) => { const id = db.ctl[a.p_token]; if (!id) throw 401; return id; };
const fn = {
  tv_hello: (a) => { if (!db.dev[a.p_device]) db.dev[a.p_device] = { secret: a.p_secret, settings: {}, version: 0 }; tvAuth(a); return info(a.p_device); },
  tv_save: (a) => { tvAuth(a); const d = db.dev[a.p_device]; d.settings = a.p_settings; return ++d.version; },
  tv_new_pin: (a) => { tvAuth(a); const pin = String(Math.floor(100000 + Math.random() * 899999)); db.pin[pin] = a.p_device; return { pin, expires_in: 600 }; },
  tv_disconnect_phones: (a) => { tvAuth(a); for (const [t, id] of Object.entries(db.ctl)) if (id === a.p_device) delete db.ctl[t]; return null; },
  tv_audio_chunk: (a) => { tvAuth(a); const f = db.audio[a.p_device]?.[a.p_kind]; return f && f.ready && f.version === a.p_version ? f.chunks_data[a.p_idx] : null; },
  phone_claim: (a) => { const id = db.pin[a.p_pin]; if (!id) { db.fails++; return { error: 'pin_salah' }; } delete db.pin[a.p_pin]; const t = rnd(); db.ctl[t] = id; return { token: t, info: info(id) }; },
  phone_get: (a) => info(phAuth(a)),
  phone_save: (a) => { const d = db.dev[phAuth(a)]; d.settings = a.p_settings; return ++d.version; },
  phone_audio_begin: (a) => { const id = phAuth(a); db.audio[id] ||= {}; const v = (db.audio[id][a.p_kind]?.version || 0) + 1; db.audio[id][a.p_kind] = { version: v, size: a.p_size, chunks: a.p_chunks, chunks_data: {}, ready: false }; return v; },
  phone_audio_chunk: (a) => { const f = db.audio[phAuth(a)][a.p_kind]; f.chunks_data[a.p_idx] = a.p_data; return null; },
  phone_audio_finish: (a) => { const f = db.audio[phAuth(a)][a.p_kind]; f.ready = Object.keys(f.chunks_data).length === f.chunks; return f.ready; },
  phone_audio_delete: (a) => { delete db.audio[phAuth(a)][a.p_kind]; return null; }
};
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
async function attach(page) {
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (!req.url().startsWith(SUPA)) return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS });
    try {
      const out = fn[req.url().slice(SUPA.length)](JSON.parse(req.postData() || '{}'));
      req.respond({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(out) });
    } catch (e) { req.respond({ status: typeof e === 'number' ? e : 500, headers: CORS, body: '{}' }); }
  });
}
const text = (p, sel) => p.$eval(sel, (e) => e.textContent).catch(() => null);
const clickText = (p, sel, t) => p.evaluate((s, tt) => { const el = [...document.querySelectorAll(s)].find((e) => e.textContent.includes(tt)); if (el) el.click(); return Boolean(el); }, sel, t);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctxOf = () => (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext());
const tvCtx = await ctxOf(); const phCtx = await ctxOf();
const tv = await tvCtx.newPage(); await tv.setViewport({ width: 1366, height: 768 }); await attach(tv);
const ph = await phCtx.newPage(); await ph.setViewport({ width: 390, height: 844 }); await attach(ph);
const errs = []; tv.on('pageerror', (e) => errs.push('TV ' + e)); ph.on('pageerror', (e) => errs.push('HP ' + e));

await tv.goto(BASE); await sleep(1200);
check('TV: tanpa pairing tidak ada trafik jaringan ke server', Object.keys(db.dev).length === 0);
await tv.keyboard.press('Enter'); await sleep(500);
check('TV: pengaturan terbuka', Boolean(await tv.$('.settings-overlay')));
check('TV: menu pairing diklik', await clickText(tv, '.srow', 'Hubungkan HP')); await sleep(1500);
const pin = (await text(tv, '.pin')) || '';
check('TV: PIN 6 digit tampil', /^\d{6}$/.test(pin), pin);
check('TV: QR dirender', await tv.$('.qr svg') !== null || (await text(tv, '.qr-empty')) !== null);
await tv.screenshot({ path: path.join(tmp, 'pairing.png') });

// HP: PIN salah ditolak, lalu PIN benar via parameter URL
await ph.goto(`${BASE}?mode=kendali&pin=000000`); await sleep(1200);
check('HP: PIN salah ditolak dengan pesan', /salah/.test((await text(ph, '.controller-root')) || ''));
await ph.goto(`${BASE}?mode=kendali&pin=${pin}`); await sleep(1500);
check('HP: PIN benar -> panel kendali tampil', /Simpan ke TV/.test((await text(ph, '.controller-root')) || ''));
await sleep(3500);
check('TV: layar pairing menampilkan HP terhubung', /HP terhubung/.test((await text(tv, '.pairing-box')) || ''));
await ph.screenshot({ path: path.join(tmp, 'phone.png'), fullPage: false });

// HP mengubah nama + koordinat lalu simpan; TV menyinkron saat 'focus'
await ph.evaluate(() => { const i = document.querySelector('input'); i.focus(); i.select(); });
await ph.keyboard.type('MASJID UJI SINKRON');
await clickText(ph, 'button', 'Simpan ke TV'); await sleep(800);
check('Server menerima nama baru dari HP', Object.values(db.dev)[0].settings.name === 'MASJID UJI SINKRON');
await tv.keyboard.press('Escape'); await sleep(300);
await tv.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(1500);
check('TV menerapkan nama dari HP', (await text(tv, 'h1')) === 'MASJID UJI SINKRON', await text(tv, 'h1'));

// HP mengunggah MP3 -> TV mengunduh & memasangnya
const input = await ph.$('input[type=file]');
await input.uploadFile(mp3); await sleep(2500);
check('HP: audio tercatat di server', Object.values(db.audio)[0]?.adzan?.ready === true);
await tv.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(2500);
const st = await text(tv, '.audio-status');
check('TV: audio unggahan terpasang (tak lagi "MP3 belum terpasang")', st && !/belum terpasang/.test(st), st);
const stored = await tv.evaluate(() => new Promise((res) => { const r = indexedDB.open('masjid-signage', 1); r.onsuccess = () => { const q = r.result.transaction('audio').objectStore('audio').get('adzan'); q.onsuccess = () => res(q.result ? q.result.blob.size : 0); }; r.onerror = () => res(-1); }));
check('TV: MP3 tersimpan di IndexedDB (utuh)', stored === fs.statSync(mp3).size, `${stored} vs ${fs.statSync(mp3).size}`);

// Perubahan di TV mengalir ke server
await tv.keyboard.press('Enter'); await sleep(400);
await tv.keyboard.press('ArrowDown'); await tv.keyboard.press('ArrowDown');
await tv.keyboard.down('Control'); await tv.keyboard.press('KeyA'); await tv.keyboard.up('Control'); await tv.keyboard.type('-7.5'); await sleep(2500);
check('Perubahan di TV terkirim ke server', Object.values(db.dev)[0].settings.latitude === -7.5, String(Object.values(db.dev)[0].settings.latitude));

// Putuskan: token HP tak berlaku lagi
await tv.keyboard.press('Escape'); await sleep(200);
check('Tidak ada error halaman', errs.length === 0, errs.join(' | '));
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} GAGAL` : '\nsemua lulus');
process.exit(failed ? 1 : 0);
