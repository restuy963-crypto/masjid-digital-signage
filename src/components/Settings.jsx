import { useEffect, useRef, useState } from 'react';
import { METHODS, PRAYERS, PRAYER_NAMES } from '../utils/prayerTimes.js';
import { offsetLabel } from '../utils/time.js';
import { voiceIds, voiceLabel } from '../utils/voices.js';

const BACK_KEYS = ['Escape', 'GoBack', 'BrowserBack'];
const isBack = (e) => BACK_KEYS.includes(e.key) || e.keyCode === 461 || e.keyCode === 10009;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const cycle = (list, current, dir) => list[(list.indexOf(current) + dir + list.length) % list.length];

// Satu baris pengaturan. Panah kiri/kanan mengubah nilai, OK (Enter) mengaktifkan.
function Row({ label, hint, onStep, onEnter, children }) {
  const onKeyDown = (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft' && onStep) { onStep(-1); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && onStep) { onStep(1); e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && onEnter) { onEnter(); e.preventDefault(); }
  };
  return (
    <div
      className="srow flex items-center justify-between gap-6"
      data-row
      tabIndex={0}
      onKeyDown={onKeyDown}
      onClick={(e) => { if (onEnter && e.target.tagName !== 'BUTTON') onEnter(); }}
    >
      <div className="flex-1">
        <div className="slabel">{label}</div>
        {hint ? <div className="shint">{hint}</div> : null}
      </div>
      <div className="scontrol">{children}</div>
    </div>
  );
}

function Stepper({ value, onStep }) {
  return (
    <div className="stepper">
      <button type="button" tabIndex={-1} onClick={() => onStep(-1)} aria-label="Kurangi">◀</button>
      <span>{value}</span>
      <button type="button" tabIndex={-1} onClick={() => onStep(1)} aria-label="Tambah">▶</button>
    </div>
  );
}

function Section({ title }) {
  return <div className="ssection">{title}</div>;
}

// Input teks/angka. Menyimpan teks mentah agar bisa diketik bebas; nilai valid langsung disimpan.
function TextRow({ label, hint, value, onCommit, parse, inputMode, area }) {
  const [raw, setRaw] = useState(String(value));
  const [bad, setBad] = useState(false);
  const change = (e) => {
    const v = e.target.value;
    setRaw(v);
    const parsed = parse ? parse(v) : v;
    if (parsed === null) setBad(true);
    else { setBad(false); onCommit(parsed); }
  };
  const Tag = area ? 'textarea' : 'input';
  return (
    <Row label={label} hint={bad ? 'Nilai tidak valid — belum disimpan' : hint}>
      <Tag
        className={`sinput ${bad ? 'bad' : ''}`}
        value={raw}
        onChange={change}
        inputMode={inputMode}
        rows={area ? 4 : undefined}
        spellCheck={false}
      />
    </Row>
  );
}

export default function Settings({ settings, update, reset, onClose, player, audioInfo, remote, onPair }) {
  const root = useRef(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const rows = () => Array.from(root.current.querySelectorAll('[data-row]'));
  const focusRow = (row) => {
    if (!row) return;
    (row.querySelector('input,textarea') || row).focus({ preventScroll: true });
    if (row === rows()[0]) root.current.scrollTop = 0;
    else row.scrollIntoView({ block: 'center' });
  };

  useEffect(() => { focusRow(rows()[0]); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onKeyDown = (e) => {
    if (isBack(e)) { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const t = e.target;
    if (t.tagName === 'TEXTAREA') {
      const atStart = t.selectionStart === 0 && t.selectionEnd === 0;
      const atEnd = t.selectionStart === t.value.length;
      if ((e.key === 'ArrowUp' && !atStart) || (e.key === 'ArrowDown' && !atEnd)) return;
    }
    const list = rows();
    const i = list.indexOf(t.closest('[data-row]'));
    if (i < 0) return;
    e.preventDefault();
    focusRow(list[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1)]);
  };

  const parseCoord = (min, max) => (v) => {
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const stepNum = (key, dir, min, max, step = 1) => update({ [key]: clamp(settings[key] + dir * step, min, max) });
  const stepMap = (key, name, dir, min, max, step = 1) =>
    update({ [key]: { ...settings[key], [name]: clamp(settings[key][name] + dir * step, min, max) } });
  const methodKeys = Object.keys(METHODS);
  const fileText = { ok: 'MP3 terpasang', missing: 'MP3 belum ada — memakai nada pengganti', unknown: 'memeriksa file…' }[audioInfo.fileState];

  return (
    <div className="settings-overlay" role="dialog" aria-label="Pengaturan" ref={root} onKeyDown={onKeyDown}>
      <div className="settings-panel">
        <div className="settings-head">
          <h2>PENGATURAN</h2>
          <p>▲▼ pilih baris · ◀▶ ubah nilai · OK aktifkan/ketik · BACK tutup (otomatis tersimpan)</p>
        </div>

        <Section title="IDENTITAS MASJID" />
        <TextRow label="Nama masjid" value={settings.name} onCommit={(v) => update({ name: v })} parse={(v) => (v.trim() ? v : null)} />
        <TextRow label="Kota" value={settings.city} onCommit={(v) => update({ city: v })} />

        <Section title="LOKASI & PERHITUNGAN" />
        <TextRow label="Latitude" hint="-90 s.d. 90 (Selatan negatif)" value={settings.latitude} inputMode="decimal"
          parse={parseCoord(-90, 90)} onCommit={(v) => update({ latitude: v })} />
        <TextRow label="Longitude" hint="-180 s.d. 180" value={settings.longitude} inputMode="decimal"
          parse={parseCoord(-180, 180)} onCommit={(v) => update({ longitude: v })} />
        <Row label="Zona waktu masjid" hint="Tidak bergantung zona waktu TV" onStep={(d) => stepNum('utcOffset', d, -720, 840, 60)}>
          <Stepper value={offsetLabel(settings.utcOffset)} onStep={(d) => stepNum('utcOffset', d, -720, 840, 60)} />
        </Row>
        <Row label="Metode perhitungan" onStep={(d) => update({ method: cycle(methodKeys, settings.method, d) })}>
          <Stepper value={METHODS[settings.method].label} onStep={(d) => update({ method: cycle(methodKeys, settings.method, d) })} />
        </Row>
        <Row label="Mazhab Ashar" onStep={(d) => update({ madhab: cycle(['Shafi', 'Hanafi'], settings.madhab, d) })}>
          <Stepper value={settings.madhab === 'Hanafi' ? 'Hanafi' : "Syafi'i"} onStep={(d) => update({ madhab: cycle(['Shafi', 'Hanafi'], settings.madhab, d) })} />
        </Row>
        {PRAYERS.map((k) => (
          <Row key={k} label={`Koreksi ${PRAYER_NAMES[k]}`} hint="menit, ditambahkan ke hasil perhitungan"
            onStep={(d) => stepMap('offsets', k, d, -30, 30)}>
            <Stepper value={`${settings.offsets[k] > 0 ? '+' : ''}${settings.offsets[k]} mnt`} onStep={(d) => stepMap('offsets', k, d, -30, 30)} />
          </Row>
        ))}

        <Section title="IQAMAH" />
        {PRAYERS.map((k) => (
          <Row key={k} label={`Iqamah ${PRAYER_NAMES[k]}`} hint="0 = tanpa hitung mundur iqamah"
            onStep={(d) => stepMap('iqamah', k, d, 0, 60)}>
            <Stepper value={`${settings.iqamah[k]} mnt`} onStep={(d) => stepMap('iqamah', k, d, 0, 60)} />
          </Row>
        ))}
        <Row label="Layar “sholat berjamaah”" hint="lama tampil setelah iqamah, 0 = nonaktif" onStep={(d) => stepNum('sholatMinutes', d, 0, 30)}>
          <Stepper value={`${settings.sholatMinutes} mnt`} onStep={(d) => stepNum('sholatMinutes', d, 0, 30)} />
        </Row>

        <Section title="AUDIO ADZAN" />
        <Row label="Adzan otomatis" onStep={() => update({ adzanEnabled: !settings.adzanEnabled })} onEnter={() => update({ adzanEnabled: !settings.adzanEnabled })}>
          <span className="pill">{settings.adzanEnabled ? 'AKTIF' : 'MATI'}</span>
        </Row>
        <Row label="Volume adzan" onStep={(d) => stepNum('volume', d, 0, 100, 5)}>
          <Stepper value={`${settings.volume}%`} onStep={(d) => stepNum('volume', d, 0, 100, 5)} />
        </Row>
        <Row label="Suara adzan" hint="◀▶ ganti · MP3 unggahan dari HP selalu diutamakan"
          onStep={(d) => update({ adzanVoice: cycle(voiceIds('adzan'), settings.adzanVoice, d) })}>
          <Stepper value={voiceLabel('adzan', settings.adzanVoice)} onStep={(d) => update({ adzanVoice: cycle(voiceIds('adzan'), settings.adzanVoice, d) })} />
        </Row>
        <Row label="Suara adzan Subuh" onStep={(d) => update({ subuhVoice: cycle(voiceIds('subuh'), settings.subuhVoice, d) })}>
          <Stepper value={voiceLabel('subuh', settings.subuhVoice)} onStep={(d) => update({ subuhVoice: cycle(voiceIds('subuh'), settings.subuhVoice, d) })} />
        </Row>
        {[['adzan', 'Tes adzan (Dzuhur/Ashar/Maghrib/Isya)'], ['subuh', 'Tes adzan Subuh']].map(([kind, label]) => (
          <Row key={kind} label={label} hint={`${fileText}${audioInfo.unlocked ? '' : ' · tekan OK untuk membuka kunci audio'}`}
            onEnter={async () => {
              if (audioInfo.playing) player.stop();
              else { await player.unlock(); await player.play(kind); }
            }}>
            <span className="pill">{audioInfo.playing ? '■ HENTIKAN' : '▶ PUTAR'}</span>
          </Row>
        ))}

        <Section title="TAMPILAN & PENGINGAT" />
        <Row label="Doa setelah adzan" hint="tampil saat menunggu iqamah" onStep={() => update({ showDoa: !settings.showDoa })} onEnter={() => update({ showDoa: !settings.showDoa })}>
          <span className="pill">{settings.showDoa ? 'TAMPIL' : 'SEMBUNYI'}</span>
        </Row>
        <Row label="Pengingat sunnah otomatis" hint="Jum'at, puasa Senin–Kamis, Ayyamul Bidh, Ramadhan, hari raya"
          onStep={() => update({ autoReminders: !settings.autoReminders })} onEnter={() => update({ autoReminders: !settings.autoReminders })}>
          <span className="pill">{settings.autoReminders ? 'AKTIF' : 'MATI'}</span>
        </Row>
        <Row label="Redupkan layar malam" hint="Isya + 1 jam sampai 30 menit sebelum Subuh · 0 = mati" onStep={(d) => stepNum('nightDim', d, 0, 70, 10)}>
          <Stepper value={`${settings.nightDim}%`} onStep={(d) => stepNum('nightDim', d, 0, 70, 10)} />
        </Row>

        <Section title="KALENDER HIJRIAH" />
        <Row label="Koreksi hari Hijriah" hint="sesuaikan dengan penetapan resmi setempat" onStep={(d) => stepNum('hijriOffset', d, -2, 2)}>
          <Stepper value={`${settings.hijriOffset > 0 ? '+' : ''}${settings.hijriOffset} hari`} onStep={(d) => stepNum('hijriOffset', d, -2, 2)} />
        </Row>
        <Row label="Ganti hari saat Maghrib" onStep={() => update({ hijriAtMaghrib: !settings.hijriAtMaghrib })} onEnter={() => update({ hijriAtMaghrib: !settings.hijriAtMaghrib })}>
          <span className="pill">{settings.hijriAtMaghrib ? 'YA' : 'TIDAK'}</span>
        </Row>

        <Section title="PENGUMUMAN (SATU PESAN PER BARIS)" />
        <TextRow area label="Teks berjalan" hint="Tekan OK pada kotak untuk mengetik. Baris kosong diabaikan."
          value={settings.announcements.join('\n')}
          parse={(v) => v.split('\n').map((s) => s.trim()).filter(Boolean)}
          onCommit={(list) => update({ announcements: list })} />

        <Section title="KONTROL DARI HP" />
        <Row label="Hubungkan HP (QR + PIN)"
          hint={remote.paired ? `Terpasang · HP terhubung: ${remote.phones}${remote.online === false ? ' · TV sedang offline' : ''}` : 'Ubah pengaturan dan unggah MP3 adzan dari HP'}
          onEnter={onPair}>
          <span className="pill">BUKA</span>
        </Row>

        <Section title="LAINNYA" />
        <Row label="Pulihkan pengaturan awal" hint={confirmReset ? 'Tekan OK sekali lagi untuk memastikan' : 'Menghapus semua perubahan di perangkat ini'}
          onEnter={() => {
            if (confirmReset) { reset(); setConfirmReset(false); onClose(); } else setConfirmReset(true);
          }}>
          <span className="pill danger">{confirmReset ? 'YAKIN?' : 'PULIHKAN'}</span>
        </Row>
        <Row label="Tutup pengaturan" onEnter={onClose}>
          <span className="pill">TUTUP</span>
        </Row>
      </div>
    </div>
  );
}
