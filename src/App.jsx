import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import { getPrayerSchedule, getPrayerTimes } from './utils/prayerTimes.js';
import { MASJID } from './config.js';

const pad = (value) => String(value).padStart(2, '0');
const clock = (date) => format(date, 'HH:mm');
const dateKey = (date) => format(date, 'yyyy-MM-dd');

function countdown(target, now) {
  const seconds = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function getHijriDate(date) {
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).format(date);
  } catch {
    return 'Kalender Hijriah tidak tersedia';
  }
}

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [schedule, setSchedule] = useState(() => getPrayerSchedule(new Date()));
  const [enabled, setEnabled] = useState(() => localStorage.getItem('adhan-enabled') === 'true');
  const [iqamahPrayer, setIqamahPrayer] = useState(null);
  const [announcementIndex, setAnnouncementIndex] = useState(0);
  const [audioStatus, setAudioStatus] = useState('Audio belum diaktifkan');
  const audioRef = useRef(null);
  const firedRef = useRef(new Set());

  const refresh = useCallback(() => {
    const current = new Date();
    setNow(current);
    setSchedule(getPrayerSchedule(current));
  }, []);

  useEffect(() => {
    const interval = window.setInterval(refresh, 1000);
    const visibility = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [refresh]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setAnnouncementIndex((index) => (index + 1) % Math.max(1, MASJID.announcements.length));
    }, 18000);
    return () => window.clearInterval(id);
  }, []);

  const nextPrayer = useMemo(() => {
    const nextToday = schedule.find((item) => item.time.getTime() > now.getTime());
    if (nextToday) return nextToday;
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowSchedule = getPrayerSchedule(tomorrow);
    return tomorrowSchedule[0];
  }, [now, schedule]);

  const activePrayer = useMemo(
    () => schedule.find((item) => item.time.getTime() <= now.getTime() &&
      now.getTime() < item.time.getTime() + MASJID.iqamahMinutes * 60_000),
    [now, schedule]
  );

  useEffect(() => {
    if (!enabled) return;
    const duePrayer = schedule.find((item) => {
      const diff = now.getTime() - item.time.getTime();
      return diff >= 0 && diff < 2500;
    });
    if (!duePrayer) return;

    const key = `${dateKey(now)}-${duePrayer.key}`;
    if (firedRef.current.has(key) || localStorage.getItem(`adhan-played-${key}`)) return;

    firedRef.current.add(key);
    localStorage.setItem(`adhan-played-${key}`, 'true');
    setIqamahPrayer({ ...duePrayer, startedAt: duePrayer.time });
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      audio.play()
        .then(() => setAudioStatus(`Adzan ${duePrayer.name} diputar`))
        .catch(() => {
          setAudioStatus('Pemutaran otomatis diblokir TV/browser. Tekan Aktifkan Audio.');
          localStorage.removeItem(`adhan-played-${key}`);
          firedRef.current.delete(key);
        });
    }
  }, [enabled, now, schedule]);

  useEffect(() => {
    if (!activePrayer) setIqamahPrayer(null);
    else setIqamahPrayer((current) => current?.key === activePrayer.key ? current : activePrayer);
  }, [activePrayer]);

  const enableAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      // Memulai playback senyap singkat dari interaksi pengguna untuk memenuhi kebijakan autoplay.
      audio.muted = true;
      await audio.play();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      setEnabled(true);
      localStorage.setItem('adhan-enabled', 'true');
      setAudioStatus('Audio aktif — adzan otomatis siap');
    } catch {
      audio.muted = false;
      setAudioStatus('Tidak dapat mengaktifkan audio. Periksa file MP3 dan pengaturan TV.');
    }
  };

  const testAudio = async () => {
    try {
      const audio = audioRef.current;
      audio.muted = false;
      audio.currentTime = 0;
      await audio.play();
      setAudioStatus('Tes audio sedang diputar');
    } catch {
      setAudioStatus('Audio gagal diputar. Pastikan public/audio/adzan.mp3 tersedia.');
    }
  };

  const prayerTimes = getPrayerTimes(now);
  const iqamahTarget = iqamahPrayer
    ? new Date(iqamahPrayer.time.getTime() + MASJID.iqamahMinutes * 60_000)
    : null;
  const isIqamahCountdown = Boolean(iqamahTarget && now < iqamahTarget);
  const announcement = MASJID.announcements[announcementIndex] || '';

  return (
    <main className="screen">
      <header className="topbar">
        <div>
          <div className="eyebrow">DIGITAL SIGNAGE MASJID</div>
          <h1>{MASJID.name}</h1>
          <div className="city">{MASJID.city}</div>
        </div>
        <div className="date-block">
          <div>{format(now, 'EEEE, d MMMM yyyy', { locale: id })}</div>
          <small>{getHijriDate(now)}</small>
        </div>
      </header>

      <section className="main-content">
        <div className="clock" aria-label="Jam saat ini">{format(now, 'HH:mm:ss')}</div>
        <div className="date-line">{format(now, 'EEEE', { locale: id })}</div>

        {isIqamahCountdown ? (
          <div className="next-panel iqamah-panel">
            <div className="panel-label">MENUJU IQAMAH {iqamahPrayer.name}</div>
            <div className="countdown">{countdown(iqamahTarget, now)}</div>
            <div className="panel-sub">Mohon merapat dan luruskan shaf</div>
          </div>
        ) : (
          <div className="next-panel">
            <div className="panel-label">SHOLAT BERIKUTNYA</div>
            <div className="next-name">{nextPrayer.name}</div>
            <div className="next-time">{clock(nextPrayer.time)}</div>
            <div className="panel-sub">Dalam {countdown(nextPrayer.time, now)}</div>
          </div>
        )}
      </section>

      <section className="prayer-grid" aria-label="Jadwal sholat hari ini">
        {[
          ['SUBUH', prayerTimes.subuh], ['DZUHUR', prayerTimes.dzuhur],
          ['ASHAR', prayerTimes.ashar], ['MAGHRIB', prayerTimes.maghrib],
          ['ISYA', prayerTimes.isya]
        ].map(([name, time]) => (
          <div className={`prayer-card ${activePrayer?.name === name ? 'active' : ''}`} key={name}>
            <span>{name}</span>
            <strong>{clock(time)}</strong>
          </div>
        ))}
      </section>

      <footer className="bottom-area">
        <div className="utility-row">
          <span>IMSAK {clock(prayerTimes.imsak)}</span>
          <span>SYURUQ {clock(prayerTimes.syuruq)}</span>
          <span>{audioStatus}</span>
          <div className="audio-controls">
            {!enabled
              ? <button onClick={enableAudio}>Aktifkan Audio</button>
              : <button onClick={testAudio}>Tes Adzan</button>}
          </div>
        </div>
        <div className="ticker">
          <span className="ticker-label">PENGUMUMAN</span>
          <div className="ticker-window"><p key={announcementIndex}>{announcement}</p></div>
        </div>
      </footer>

      <audio ref={audioRef} src="/audio/adzan.mp3" preload="auto" />
    </main>
  );
}