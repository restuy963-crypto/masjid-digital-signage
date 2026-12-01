// Melengkapi dist-webos/ dengan appinfo.json + ikon sebelum dibungkus ares-package.
import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

// index.html hasil Vite memakai <script type="module" crossorigin>; ubah ke skrip klasik tanpa
// crossorigin agar bisa dimuat dari file:// pada paket webOS.
let html = readFileSync('dist-webos/index.html', 'utf8');
html = html
  .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
  .replace(/ crossorigin/g, '');
if (/type="module"/.test(html)) throw new Error('index.html webOS masih memuat skrip module');
writeFileSync('dist-webos/index.html', html);

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const info = JSON.parse(readFileSync('webos/appinfo.json', 'utf8'));
info.version = pkg.version;
writeFileSync('dist-webos/appinfo.json', JSON.stringify(info, null, 2) + '\n');
for (const f of ['icon.png', 'largeIcon.png']) copyFileSync(`webos/${f}`, `dist-webos/${f}`);

const hasAudio = existsSync('dist-webos/audio/voices/alafasi.mp3');
console.log(`webOS siap: dist-webos/ (versi ${info.version}). suara adzan bawaan: ${hasAudio ? 'ADA' : 'TIDAK ADA (akan memakai nada pengganti)'}`);
