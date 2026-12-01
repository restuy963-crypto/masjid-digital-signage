# Digital Signage Jam Masjid

Jam masjid untuk layar TV (landscape 16:9): jam digital, jadwal 5 waktu sholat dihitung **di perangkat** (tanpa internet/API), hitung mundur sholat berikutnya dan iqamah, adzan otomatis dari **MP3 lokal (6 suara bawaan)**, teks berjalan pengumuman, tanggal Masehi + Hijriah, dan menu Pengaturan yang bisa dioperasikan dengan **remote TV**.

React + Vite + Tailwind + PWA. Target utama: **LG webOS 22 (Chromium 87)** — TV pengguna: LG 24TQ520S.

> **Status pengujian jujur:** kode diuji otomatis (unit test + uji end-to-end di Chrome headless dengan jam palsu, pada build webOS yang dibuka dari `file://`). **Belum diuji di TV fisik.** Lihat bagian [Uji di TV](#uji-di-tv-wajib-sebelum-dipakai-operasional).

## Fitur
| | |
|---|---|
| Jam & tanggal | Jam real-time, tanggal Masehi, tanggal Hijriah (dihitung sendiri; koreksi ±2 hari; ganti hari saat Maghrib) |
| Jadwal | Subuh, Dzuhur (Jum'at tampil "JUM'AT"), Ashar, Maghrib, Isya + Imsak & Syuruq, dari koordinat masjid |
| Metode | Kemenag RI (default), Singapore, MWL, Egyptian, Karachi, Umm al-Qura, ISNA; mazhab Ashar; koreksi menit per sholat |
| Adzan | MP3 lokal (suara bawaan + unggahan HP), otomatis tepat waktu (toleransi 90 dtk), volume, tes. Gagal → nada pengganti |
| Countdown | Menuju sholat berikutnya; menuju iqamah (menit per sholat); layar "sholat berjamaah" setelah iqamah |
| Running text | Banyak pengumuman; pindah pesan hanya setelah pesan selesai berjalan (tidak terpotong) |
| Pengaturan | Menu di layar (remote), tersimpan di perangkat (localStorage), bisa dipulihkan ke awal |
| Offline | Tidak memakai API luar. PWA (service worker, cache MP3 dengan dukungan Range) atau paket webOS (.ipk) |

## Menjalankan
```bash
npm install
npm run dev        # pengembangan
npm test           # unit test jadwal, Hijriah, waktu, pengaturan
npm run build      # web + PWA  -> dist/
npm run build:webos # paket webOS -> dist-webos/
```
Node.js 18+ (disarankan 20).

## Audio adzan
Sudah termasuk **6 suara bawaan** (`public/audio/voices/`): adzan Mishary Alafasi, Makkah, Nasser Alqatami, Ibrahim Al-Arkani, dan 2 adzan Subuh (Malek Chebae, alternatif). Pilih di Pengaturan TV atau halaman kendali HP (ada tombol ▶ contoh di HP). Unggahan MP3 dari HP selalu diutamakan; hapus unggahan untuk kembali ke suara bawaan.

> Catatan lisensi: rekaman bawaan berasal dari repo GitHub publik tanpa lisensi tertulis (`abodehq/Athan-MP3`, `AalianKhan/adhans`). Pengurus masjid bertanggung jawab atas penggunaannya; ganti dengan rekaman milik/berizin bila perlu (lihat `public/audio/voices/README.txt`).

## Fitur tambahan
Doa setelah adzan saat menunggu iqamah · pengingat sunnah otomatis (Jum'at, puasa Senin–Kamis, Ayyamul Bidh, Ramadhan, Arafah, hari raya; berbasis Hijriah tabular, perkiraan) · jam Imsak/Syuruq/Dhuha · redup layar malam (opsional) · muat ulang otomatis harian 03:07 (hanya jika aman offline).

## Pengaturan lewat remote
Tekan **OK** di remote (atau klik tombol "⚙ Pengaturan"). ▲▼ pindah baris, ◀▶ ubah nilai, **OK** untuk mengaktifkan/mengetik, **BACK** menutup (otomatis tersimpan). Menu menutup sendiri setelah 3 menit tidak disentuh.

Yang bisa diatur: nama & kota, latitude/longitude, zona waktu (WIB/WITA/WIT), metode, mazhab, koreksi menit per sholat, iqamah per sholat, lama layar "sholat berjamaah", adzan on/off, volume, tes audio, koreksi Hijriah, pengumuman, pulihkan pengaturan awal.

Nilai awal (default build) ada di `src/config.js`.

### Mencocokkan dengan jadwal resmi
Preset **Kemenag RI** = sudut Subuh 20°/Isya 18° + ihtiyath 2 menit. Pada pembandingan Jakarta 1–11 Des 2026 dengan tabel jadwal publik (liputan6/detik): 48 dari 55 waktu persis sama, sisanya selisih 1 menit. **Tetap cocokkan dengan jadwal resmi wilayah masjid** dan pakai *Koreksi menit* bila perlu. Koordinat bawaan hanya contoh Jakarta — ganti dengan koordinat masjid.

Hijriah memakai kalender tabular; bisa selisih 1–2 hari dari penetapan resmi → gunakan *Koreksi hari Hijriah*.

## Dua cara menjalankan di TV

### A. Paket aplikasi webOS (.ipk) — disarankan
Berjalan dari file lokal: tidak perlu HTTPS/internet, audio autoplay umumnya diizinkan untuk aplikasi terpasang.

1. Dapatkan `.ipk`: unduh dari GitHub Actions (Artifacts) **atau** `npm run package:webos` → `releases/com.masjid.signage_1.2.0_all.ipk`.
2. Di TV: pasang aplikasi **Developer Mode** (LG Content Store; perlu akun LG Developer), aktifkan *Dev Mode* dan *Key Server*.
3. Di laptop: `npm i -g @webos-tools/cli`, lalu
   ```bash
   ares-setup-device           # tambah TV (nama, IP TV, port 9922, user prisoner)
   ares-novacom --device tv --getkey   # ambil kunci (passphrase tampil di app Developer Mode)
   ares-install --device tv releases/com.masjid.signage_1.2.0_all.ipk
   ares-launch  --device tv com.masjid.signage
   ```
4. Sesi Developer Mode TV kedaluwarsa berkala; perpanjang lewat tombol *Extend* di aplikasi Developer Mode (sesuai dokumentasi LG — cek di TV Anda).

### B. Buka lewat browser TV (PWA)
Deploy `dist/` ke hosting **HTTPS** (mis. Vercel), buka URLnya di browser TV. Service worker butuh HTTPS; lewat `http://` alamat lokal mode offline tidak aktif. Setelah kunjungan online pertama, aplikasi dan MP3 tersimpan di cache. Audio di browser biasanya **terkunci sampai ada penekanan tombol** — tekan tombol apa saja di remote saat banner kuning muncul (diperlukan lagi setiap TV/browser dimulai ulang).

## Uji di TV (wajib sebelum dipakai operasional)
- [ ] Layar tampil penuh, teks terbaca dari jauh, tidak ada yang terpotong
- [ ] OK membuka Pengaturan; ▲▼◀▶ dan BACK berfungsi; ketik teks lewat keyboard layar
- [ ] Tes audio berbunyi; volume TV & volume aplikasi sesuai
- [ ] Adzan berbunyi otomatis pada kelima waktu (uji pertama: setel koreksi menit agar waktu sholat jatuh 2–3 menit lagi)
- [ ] Cabut internet → jam, jadwal, adzan tetap jalan
- [ ] Restart/standby TV → aplikasi kembali berjalan; audio autoplay tetap bisa (atau banner muncul)
- [ ] Nonaktifkan auto-sleep / screen saver / auto power off TV (Pengaturan TV) agar layar tidak mati
- [ ] Cocokkan jadwal dengan jadwal resmi masjid; periksa waktu TV benar (NTP/otomatis)

## Catatan teknis
- Waktu sholat, jam dan tanggal dihitung dari epoch perangkat + **zona waktu masjid** di pengaturan (tidak bergantung zona waktu TV, tetapi bergantung jam TV yang akurat).
- Build memakai target `chrome87`; CSS tanpa `dvh`/`inset`/`aspect-ratio`. Build webOS memakai skrip klasik (IIFE) karena `type="module"` bermasalah di `file://`.
- Penanda adzan sudah diputar disimpan di perangkat (hanya hari ini & kemarin) untuk mencegah putar ganda.
- Uji end-to-end: `npm run build:webos && npm i --no-save puppeteer-core && npm run test:e2e` (butuh Chrome & ffmpeg).
- Ikon: `npm run icons` (Python + Pillow) membuat ulang ikon PWA dan webOS.


## Kendali dari HP (QR + PIN)

Di TV: tekan **OK** → **Hubungkan HP (QR + PIN)**. TV menampilkan QR dan PIN 6 digit (berlaku 10 menit, sekali pakai).
Di HP: scan QR (atau buka alamat aplikasi + `?mode=kendali`, lalu ketik PIN). Dari HP Anda dapat mengubah semua pengaturan,
melihat pratinjau jadwal, dan mengunggah MP3 adzan (maks. 5,5 MB). TV mengecek perubahan tiap 30 detik, menyimpan MP3 di
penyimpanan TV (IndexedDB), dan tetap bekerja **offline** untuk jam, jadwal, dan adzan.

- Relay: Supabase (`supabase/migrations/20261201000000_remote_control.sql`). Tabel ada di skema `app` (tidak terbuka), akses hanya lewat fungsi RPC.
- Konfigurasi: `REMOTE` di `src/config.js`. Isi `controlUrl` dengan alamat HTTPS aplikasi (mis. dari Vercel) agar QR benar pada build webOS (file://).
- Tes: `npm run build:webos && node tests/e2e/remote.mjs` (server Supabase ditiru).
