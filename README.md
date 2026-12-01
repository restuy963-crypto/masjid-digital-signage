# Digital Signage Jam Masjid (PWA)

Aplikasi React + Vite untuk layar TV landscape: jam digital, jadwal sholat lokal, hitung mundur sholat berikutnya, countdown iqamah, audio adzan, dan running text.

## Persyaratan
- Node.js 18 atau lebih baru (disarankan Node.js 20 LTS)
- npm
- File audio adzan MP3 milik masjid

## Instalasi dan menjalankan
```bash
npm install
npm run dev
```
Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173`.

## Build production
```bash
npm run build
npm run preview
```
Hasil build berada di folder `dist/`. Deploy isi folder tersebut ke hosting yang mendukung HTTPS. Service worker/PWA tidak aktif di mode `npm run dev`; uji PWA melalui build + preview atau hosting HTTPS.

## Mengubah nama dan koordinat masjid
Edit `src/config.js`:
```js
export const MASJID = {
  name: 'NAMA MASJID ANDA',
  city: 'Nama Kota',
  latitude: -6.2088,
  longitude: 106.8456,
  calculationMethod: 'Singapore',
  iqamahMinutes: 10,
  ...
};
```
Ganti `latitude` dan `longitude` dengan koordinat masjid (format derajat desimal). Contoh Jakarta: latitude `-6.2088`, longitude `106.8456`. Pastikan latitude berada pada -90 sampai 90 dan longitude -180 sampai 180.

Metode perhitungan yang tersedia: `Singapore`, `MuslimWorldLeague`, `Egyptian`, `Karachi`, `UmmAlQura`, `NorthAmerica`. Metode `Singapore` adalah default awal, bukan klaim bahwa hasilnya identik dengan jadwal resmi Kemenag. Cocokkan parameter/metode dan hasilnya dengan jadwal resmi wilayah masjid. Pengaturan mazhab Ashar saat ini Syafi'i.

## Memasang audio adzan
1. Siapkan file MP3 adzan yang penggunaannya diizinkan.
2. Simpan dengan nama **`adzan.mp3`** di `public/audio/adzan.mp3`.
3. Jalankan `npm run build` kembali lalu deploy ulang.
4. Setelah aplikasi terbuka di TV, tekan **Aktifkan Audio** satu kali. Tekan **Tes Adzan** untuk memastikan suara dan volume TV berfungsi.

### Catatan penting autoplay
Browser TV dapat memblokir audio otomatis sampai ada interaksi pengguna. Karena itu, lakukan aktivasi audio manual sekali setelah aplikasi dibuka. Kebijakan autoplay dan perilaku saat aplikasi sleep/TV standby berbeda antarversi webOS. Aplikasi tidak dapat menjamin pemutaran jika TV mematikan browser atau menangguhkan halaman. Untuk penggunaan masjid, nonaktifkan auto-sleep/browser timeout pada TV jika tersedia dan uji pada perangkat sebenarnya.

## I q a m a h dan pengumuman
- Ubah `iqamahMinutes` di `src/config.js` (default 10 menit).
- Ubah array `announcements` di `src/config.js`. Setiap pesan bergantian setiap 18 detik.
- Jadwal dihitung di perangkat berdasarkan jam lokal TV dan koordinat; tidak memerlukan internet setelah aset aplikasi tersedia.

## PWA dan penggunaan offline
- `vite-plugin-pwa` menghasilkan manifest dan service worker saat `npm run build`.
- Aset build serta file `public/audio/adzan.mp3` dicache untuk akses offline setelah kunjungan online pertama.
- Jadwal sholat dihitung lokal, sehingga tidak membutuhkan API internet.
- Jika audio belum dimasukkan saat build, tidak ada audio adzan yang bisa dicache atau diputar.
- Untuk pembaruan, deploy build terbaru dan buka aplikasi online agar service worker memperbarui cache.

## Catatan kompatibilitas LG webOS
Ini adalah web app/PWA standar. Dukungan instalasi PWA, service worker, format audio, dan autoplay bergantung pada versi webOS/browser TV. Pada beberapa TV, PWA tidak dapat dipasang seperti Android; gunakan browser TV atau bungkus sebagai webOS TV app jika target perangkat mengharuskannya. Uji pada model dan versi firmware TV yang sebenarnya sebelum dipakai operasional.

## Pemeriksaan sebelum digunakan
- Cocokkan jadwal Subuh, Dzuhur, Ashar, Maghrib, Isya dengan jadwal resmi masjid.
- Pastikan zona waktu TV benar (misalnya WIB untuk Jakarta).
- Uji audio adzan pada kelima waktu sholat.
- Uji TV menyala, standby, restart, dan kondisi jaringan terputus.
- Sediakan file audio MP3 lokal; jangan bergantung pada URL streaming.
