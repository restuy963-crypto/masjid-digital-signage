import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSchedule } from './utils/prayerTimes.js';
import { MIN, addDays, countdown, dayKey, fmtDate, fmtHM, fmtHMS, weekdayOf, ymdOf } from './utils/time.js';
import { hijriParts, formatHijri } from './utils/hijri.js';
import { DOA_ADZAN, dailyReminders, dhuhaTime } from './utils/events.js';
import { store } from './utils/settings.js';
import { AdzanPlayer, warmAudioCache } from './utils/audio.js';
import { loadPlayed, markPlayed } from './utils/settings.js';
import { useNow } from './hooks/useNow.js';
import { useSettings } from './hooks/useSettings.js';
import { useRemoteSync } from './hooks/useRemoteSync.js';
import Pairing from './components/Pairing.jsx';
import Settings from './components/Settings.jsx';
import Ticker from './components/Ticker.jsx';

// Adzan masih diputar bila TV/browser terlambat memicu hingga sekian detik dari waktu sholat.
const GRACE_MS = 90_000;

const OPEN_KEYS = ['Enter', 's', 'S'];
const isOpenKey = (e) => OPEN_KEYS.includes(e.key) || e.keyCode === 13 || e.keyCode === 405; // 405 = tombol kuning LG

export default function App() {
  const pushRef = useRef(null);
  const { settings, update, reset, applyRemote } = useSettings((s) => pushRef.current?.(s));
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const getSettings = useCallback(() => settingsRef.current, []);
  const now = useNow();
  const off = settings.utcOffset;

  const playerRef = useRef(null);
  if (!playerRef.current) playerRef.current = new AdzanPlayer();
  const player = playerRef.current;
  const remote = useRemoteSync({ applyRemote, player, getSettings });
  pushRef.current = remote.pushLocal;
  const [showPairing, setShowPairing] = useState(false);
  const [audioInfo, setAudioInfo] = useState(() => player.info());
  const [showSettings, setShowSettings] = useState(false);
  const playedRef = useRef(loadPlayed());
  const attemptRef = useRef({ busy: false, at: 0 });

  // Jadwal dihitung ulang hanya saat hari/lokasi/metode berubah (bukan tiap detik).
  const today = ymdOf(now, off);
  const todayKey = dayKey(today);
  const calcKey = JSON.stringify([settings.latitude, settings.longitude, settings.method, settings.madhab, settings.offsets]);
  const todaySchedule = useMemo(() => getSchedule(settings, today), [calcKey, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const tomorrowSchedule = useMemo(() => getSchedule(settings, addDays(today, 1)), [calcKey, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => player.on(setAudioInfo), [player]);
  useEffect(() => { player.setVolume(settings.volume); }, [player, settings.volume]);
  useEffect(() => { player.setVoices(settings.adzanVoice, settings.subuhVoice); }, [player, settings.adzanVoice, settings.subuhVoice]);
  useEffect(() => { warmAudioCache(); }, []);

  // Tombol remote / klik pertama membuka kunci audio; Enter membuka pengaturan.
  const unlockAndMaybeOpen = useCallback((e) => {
    const wasUnlocked = player.isUnlocked();
    if (!wasUnlocked) player.unlock();
    if (e.type === 'keydown' && isOpenKey(e) && wasUnlocked) setShowSettings(true);
  }, [player]);
  useEffect(() => {
    const onKey = (e) => { if (!showSettings && !showPairing) unlockAndMaybeOpen(e); else if (!player.isUnlocked()) player.unlock(); };
    const onPointer = () => { if (!player.isUnlocked()) player.unlock(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('touchstart', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('touchstart', onPointer);
    };
  }, [player, showSettings, showPairing, unlockAndMaybeOpen]);

  // Pemicu adzan otomatis.
  useEffect(() => {
    if (!settings.adzanEnabled) return;
    const t = now.getTime();
    for (const item of todaySchedule.list) {
      const age = t - item.time.getTime();
      if (age < 0 || age >= GRACE_MS) continue;
      const key = `${todayKey}-${item.key}`;
      if (playedRef.current[key]) continue;
      const a = attemptRef.current;
      if (a.busy || Date.now() - a.at < 3000) return;
      a.busy = true;
      a.at = Date.now();
      player.play(item.key === 'subuh' ? 'subuh' : 'adzan').then((res) => {
        if (res.ok) playedRef.current = markPlayed(playedRef.current, key, todayKey);
      }).finally(() => { a.busy = false; });
      return;
    }
  }, [now, settings.adzanEnabled, todaySchedule, todayKey, player]);

  // Pengaturan menutup sendiri bila tidak disentuh 3 menit, agar layar kembali ke jam.
  useEffect(() => {
    if (!showSettings) return undefined;
    let timer;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { player.stop(); setShowSettings(false); }, 3 * 60_000);
    };
    arm();
    window.addEventListener('keydown', arm);
    window.addEventListener('pointerdown', arm);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', arm);
      window.removeEventListener('pointerdown', arm);
    };
  }, [showSettings, player]);

  const nextPrayer = useMemo(() => {
    const t = now.getTime();
    return todaySchedule.list.find((i) => i.time.getTime() > t) || tomorrowSchedule.list[0];
  }, [now, todaySchedule, tomorrowSchedule]);

  // Fase: iqamah (adzan -> iqamah) lalu sholat berjamaah (iqamah -> selesai).
  const active = useMemo(() => {
    const t = now.getTime();
    for (const item of todaySchedule.list) {
      const start = item.time.getTime();
      const iqamahAt = start + settings.iqamah[item.key] * MIN;
      const end = iqamahAt + settings.sholatMinutes * MIN;
      if (t >= start && t < end) return { item, iqamahAt, phase: t < iqamahAt ? 'iqamah' : 'sholat' };
    }
    return null;
  }, [now, todaySchedule, settings.iqamah, settings.sholatMinutes]);

  const times = todaySchedule.times;
  let hijriShift = settings.hijriOffset;
  if (settings.hijriAtMaghrib && now >= times.maghrib) hijriShift += 1;
  const hijriP = hijriParts(today, hijriShift);
  const hijri = formatHijri(hijriP);

  // Teks berjalan = pengumuman + pengingat sunnah otomatis (berubah per hari).
  const tickerItems = useMemo(() => {
    if (!settings.autoReminders) return settings.announcements;
    const extra = dailyReminders({ weekday: weekdayOf(today) }, hijriP, times, (d) => fmtHM(d, off));
    return [...settings.announcements, ...extra];
  }, [settings.announcements, settings.autoReminders, todayKey, hijriP.m, hijriP.d, calcKey, off]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redupkan layar malam hari: dari 60 menit setelah Isya sampai 30 menit sebelum Subuh.
  const dimmed = settings.nightDim > 0
    && (now.getTime() >= times.isya.getTime() + 60 * MIN || now.getTime() < times.subuh.getTime() - 30 * MIN);

  // Mulai ulang halaman sekali sehari (03:07 waktu masjid) agar tetap segar berhari-hari.
  // Hanya bila aman: paket lokal (file://) atau service worker aktif (bisa dimuat offline).
  const idle = !showSettings && !showPairing && !audioInfo.playing && !active;
  useEffect(() => {
    if (!idle || fmtHM(now, off) !== '03:07') return;
    const safe = window.location.protocol === 'file:' || Boolean(navigator.serviceWorker?.controller);
    if (!safe || store.get('masjid-signage-reload-day') === todayKey) return;
    store.set('masjid-signage-reload-day', todayKey);
    window.location.reload();
  }, [now, idle, off, todayKey]);

  const showDoaNow = Boolean(settings.showDoa && active && active.phase === 'iqamah' && !audioInfo.playing);

  const audioMessage = (() => {
    if (!settings.adzanEnabled) return 'Adzan otomatis dimatikan';
    if (audioInfo.playing) return audioInfo.mode === 'chime' ? 'Nada pengganti diputar' : 'Adzan berkumandang';
    if (!audioInfo.unlocked) return '';
    return audioInfo.fileState === 'missing' ? 'Audio siap · MP3 belum terpasang (nada pengganti)' : 'Audio siap';
  })();
  const locked = settings.adzanEnabled && !audioInfo.unlocked;

  return (
    <main className="screen">
      <header className="topbar">
        <div>
          <div className="eyebrow">DIGITAL SIGNAGE MASJID</div>
          <h1>{settings.name}</h1>
          {settings.city ? <div className="city">{settings.city}</div> : null}
        </div>
        <div className="date-block">
          <div>{fmtDate(now, off)}</div>
          <small>{hijri}</small>
        </div>
      </header>

      <section className={`main-content${showDoaNow ? ' has-doa' : ''}`}>
        <div className="clock" aria-label="Jam saat ini">{fmtHMS(now, off)}</div>

        {active && active.phase === 'iqamah' ? (
          <div className="next-panel iqamah-panel">
            <div className="panel-label">MENUJU IQAMAH {active.item.name}</div>
            <div className="countdown">{countdown(active.iqamahAt - now.getTime())}</div>
            <div className="panel-sub">{audioInfo.playing ? 'Adzan sedang berkumandang' : 'Mohon merapat dan luruskan shaf'}</div>
            {showDoaNow ? (
              <div className="doa">
                <div className="doa-arab" lang="ar" dir="rtl">{DOA_ADZAN.arab}</div>
                <div className="doa-arti">{DOA_ADZAN.arti}</div>
                <div className="doa-info">{DOA_ADZAN.info}</div>
              </div>
            ) : null}
          </div>
        ) : active ? (
          <div className="next-panel iqamah-panel">
            <div className="panel-label">SHOLAT {active.item.name} BERJAMAAH</div>
            <div className="next-name">Mohon Hening</div>
            <div className="panel-sub">Matikan ponsel · luruskan dan rapatkan shaf</div>
          </div>
        ) : (
          <div className="next-panel">
            <div className="panel-label">SHOLAT BERIKUTNYA</div>
            <div className="next-row">
              <span className="next-name">{nextPrayer.name}</span>
              <span className="next-time">{fmtHM(nextPrayer.time, off)}</span>
            </div>
            <div className="panel-sub">Dalam {countdown(nextPrayer.time.getTime() - now.getTime())}</div>
          </div>
        )}
      </section>

      <section className="prayer-grid" aria-label="Jadwal sholat hari ini">
        {todaySchedule.list.map((item) => {
          const cls = active?.item.key === item.key ? 'active'
            : !active && nextPrayer.key === item.key && nextPrayer.time === item.time ? 'next' : '';
          return (
            <div className={`prayer-card ${cls}`} key={item.key}>
              <span>{item.name}</span>
              <strong>{fmtHM(item.time, off)}</strong>
            </div>
          );
        })}
      </section>

      <footer className="bottom-area">
        {locked ? (
          <div className="banner" role="status">
            🔇 Suara adzan terkunci oleh TV — tekan tombol APA SAJA pada remote untuk mengaktifkan
          </div>
        ) : null}
        <div className="utility-row">
          <span>IMSAK {fmtHM(times.imsak, off)}</span>
          <span>SYURUQ {fmtHM(times.syuruq, off)}</span>
          <span>DHUHA {fmtHM(dhuhaTime(times.syuruq), off)}</span>
          <span className="audio-status">{audioMessage}</span>
          <button type="button" className="gear" onClick={() => setShowSettings(true)}>⚙ Pengaturan (OK)</button>
        </div>
        <Ticker items={tickerItems} />
      </footer>

      {showSettings ? (
        <Settings
          settings={settings}
          update={update}
          reset={reset}
          player={player}
          audioInfo={audioInfo}
          remote={remote}
          onPair={() => { setShowSettings(false); setShowPairing(true); }}
          onClose={() => { player.stop(); setShowSettings(false); }}
        />
      ) : null}
      {dimmed ? <div className="night-dim" style={{ opacity: settings.nightDim / 100 }} aria-hidden="true" /> : null}
      {showPairing ? <Pairing onPaired={remote.markPaired} onClose={() => setShowPairing(false)} /> : null}
    </main>
  );
}
