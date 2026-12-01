// Nilai AWAL (default). Semua nilai ini dapat diubah langsung di layar TV lewat
// menu Pengaturan (tekan OK pada remote); perubahan tersimpan di perangkat dan
// mengalahkan nilai di file ini. Ubah file ini hanya untuk mengganti default build.
export const DEFAULT_SETTINGS = {
  name: 'MASJID RAYA AL-IKHLAS',
  city: 'Jakarta',
  // Contoh koordinat Jakarta. Ganti dengan latitude/longitude masjid (derajat desimal).
  latitude: -6.2088,
  longitude: 106.8456,
  utcOffset: 420, // menit dari UTC: WIB 420, WITA 480, WIT 540
  method: 'Kemenag', // Kemenag | Singapore | MuslimWorldLeague | Egyptian | Karachi | UmmAlQura | NorthAmerica
  madhab: 'Shafi', // Shafi | Hanafi (hanya memengaruhi Ashar)
  offsets: { subuh: 0, dzuhur: 0, ashar: 0, maghrib: 0, isya: 0 }, // koreksi menit tambahan
  iqamah: { subuh: 10, dzuhur: 10, ashar: 10, maghrib: 10, isya: 10 }, // menit; 0 = tanpa iqamah
  sholatMinutes: 10, // lama layar "sholat berjamaah" setelah iqamah; 0 = nonaktif
  adzanEnabled: true,
  volume: 80, // 0-100
  hijriOffset: 0, // koreksi hari kalender Hijriah (-2..2)
  hijriAtMaghrib: true, // hari Hijriah berganti saat Maghrib
  announcements: [
    'Selamat datang di masjid. Mari makmurkan masjid dengan sholat berjamaah.',
    'Mohon menonaktifkan atau mengheningkan nada dering ponsel selama berada di area masjid.'
  ]
};
