import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { METHODS, PRAYERS, PRAYER_NAMES, getSchedule } from '../utils/prayerTimes.js';
import { fmtHM, offsetLabel, ymdOf } from '../utils/time.js';
import { sanitize } from '../utils/settings.js';
import { VOICES, voiceUrl } from '../utils/voices.js';
import {
  MAX_AUDIO_BYTES, getToken, phoneClaim, phoneDeleteAudio, phoneGet, phoneSave, phoneUploadAudio, setToken
} from '../utils/remote.js';

const ZONES = Array.from({ length: 27 }, (_, i) => -720 + i * 60).filter((v) => v <= 840);
const inputCls = 'w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-base text-slate-100 focus:border-amber-300 focus:outline-none';
const btnCls = 'rounded-lg bg-amber-300 px-4 py-2 font-bold text-slate-900 active:bg-amber-400 disabled:opacity-50';
const ghostCls = 'rounded-lg border border-slate-500 px-4 py-2 font-semibold text-slate-200 active:bg-slate-700';

function Card({ title, children }) {
  return (
    <section className="mb-4 rounded-2xl border border-slate-700 bg-slate-800/70 p-4">
      <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-amber-300">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-300">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}
function NumField({ label, value, onChange, min, max, suffix = 'mnt' }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => { if (Number(txt) !== value && txt !== '-' && txt !== '') setTxt(String(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input className={inputCls} type="text" inputMode="numeric" pattern="-?[0-9]*" value={txt}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d-]/g, '');
            setTxt(t);
            const n = parseInt(t, 10);
            onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0);
          }} />
        <span className="text-sm text-slate-400">{suffix}</span>
      </div>
    </Field>
  );
}

// ---------- Layar masukkan PIN ----------
function PinScreen({ onConnected, initialPin }) {
  const [pin, setPin] = useState(initialPin || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = useCallback(async (value) => {
    if (value.length !== 6) { setMsg('PIN terdiri dari 6 digit'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await phoneClaim(value);
      if (r.error === 'pin_salah') setMsg('PIN salah atau sudah kedaluwarsa. Lihat PIN terbaru di layar TV.');
      else if (r.error === 'terlalu_banyak') setMsg('Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.');
      else { setToken(r.token); onConnected(r.info); }
    } catch { setMsg('Tidak bisa terhubung. Periksa internet HP.'); }
    setBusy(false);
  }, [onConnected]);
  const auto = useRef(false);
  useEffect(() => { if (initialPin?.length === 6 && !auto.current) { auto.current = true; submit(initialPin); } }, [initialPin, submit]);

  return (
    <div className="mx-auto max-w-md p-6 pt-16 text-center">
      <div className="text-xs font-bold uppercase tracking-widest text-amber-300">Kendali Jam Masjid</div>
      <h1 className="mt-2 text-2xl font-extrabold">Hubungkan ke TV</h1>
      <p className="mt-2 text-slate-300">Masukkan PIN 6 digit yang tampil di layar TV (TV: Pengaturan → Hubungkan HP).</p>
      <input className={`${inputCls} mt-6 text-center text-3xl tracking-[0.5em]`} inputMode="numeric" maxLength={6} autoFocus
        placeholder="······" value={pin} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setPin(v); if (v.length === 6) submit(v); }} />
      <button type="button" className={`${btnCls} mt-4 w-full`} disabled={busy} onClick={() => submit(pin)}>{busy ? 'Menghubungkan…' : 'Hubungkan'}</button>
      {msg ? <p className="mt-4 text-sm text-rose-300">{msg}</p> : null}
    </div>
  );
}

// ---------- Panel kendali ----------
function Panel({ info, onDisconnect, onReload }) {
  const token = getToken();
  const [raw, setDraft] = useState(() => sanitize(info.settings || {}));
  const draft = useMemo(() => sanitize(raw), [raw]); // nilai bersih untuk pratinjau & simpan
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);
  const [audio, setAudio] = useState(info.audio || {});
  const [progress, setProgress] = useState({});
  const [playing, setPlaying] = useState('');
  const audioRef = useRef(null);
  const preview = (id) => {
    const a = audioRef.current || (audioRef.current = new Audio());
    if (playing === id) { a.pause(); setPlaying(''); return; }
    a.src = voiceUrl(id); a.onended = () => setPlaying('');
    a.play().then(() => setPlaying(id)).catch(() => say('Tidak bisa memutar contoh'));
  };
  useEffect(() => () => { audioRef.current?.pause(); }, []);
  const set = (patch) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); };
  const setIn = (key, name, v) => set({ [key]: { ...raw[key], [name]: v } });
  const say = (m) => { setToast(m); window.setTimeout(() => setToast(''), 3500); };

  // Teks mentah lintang/bujur & pengumuman agar bebas diketik
  const [lat, setLat] = useState(String(draft.latitude));
  const [lon, setLon] = useState(String(draft.longitude));
  const [ann, setAnn] = useState(draft.announcements.join('\n'));

  const times = useMemo(() => {
    try { return getSchedule(draft, ymdOf(new Date(), draft.utcOffset)); } catch { return null; }
  }, [draft]);

  const save = async () => {
    setSaving(true);
    try {
      await phoneSave(token, draft);
      setDirty(false);
      say('Tersimpan ✓ TV akan memperbarui dalam ≤ 30 detik');
    } catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 400) { say('Sesi kendali berakhir. Hubungkan ulang dengan PIN.'); setToken(null); onDisconnect(); }
      else say('Gagal menyimpan. Periksa internet HP.');
    }
    setSaving(false);
  };

  const locate = () => {
    if (!navigator.geolocation) { say('Peramban tidak mendukung lokasi'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const la = +p.coords.latitude.toFixed(4); const lo = +p.coords.longitude.toFixed(4);
        setLat(String(la)); setLon(String(lo)); set({ latitude: la, longitude: lo });
        say('Lokasi HP dipakai. Pastikan HP berada di masjid.');
      },
      () => say('Izin lokasi ditolak'), { enableHighAccuracy: true, timeout: 15000 });
  };

  const upload = async (kind, file) => {
    if (!file) return;
    if (!/\.mp3$/i.test(file.name) && file.type !== 'audio/mpeg') { say('Pilih file berformat MP3'); return; }
    if (file.size > MAX_AUDIO_BYTES) { say('File terlalu besar (maks. 5,5 MB). Kompres MP3 lebih dulu.'); return; }
    setProgress((p) => ({ ...p, [kind]: 0 }));
    try {
      await phoneUploadAudio(token, kind, file, (f) => setProgress((p) => ({ ...p, [kind]: f })));
      const fresh = await phoneGet(token);
      setAudio(fresh.audio || {});
      say('Audio terunggah ✓ TV akan mengunduhnya dalam ≤ 30 detik');
    } catch (e) { say(e.message || 'Unggah gagal'); }
    setProgress((p) => ({ ...p, [kind]: undefined }));
  };
  const removeAudio = async (kind) => {
    try { await phoneDeleteAudio(token, kind); setAudio((a) => { const n = { ...a }; delete n[kind]; return n; }); say('Audio dihapus'); }
    catch { say('Gagal menghapus'); }
  };

  const renderAudio = (kind, label) => (
    <div className="rounded-xl border border-slate-700 p-3" key={kind}>
      <div className="flex items-center justify-between">
        <div className="font-semibold">{label}</div>
        <div className={`text-sm ${audio[kind] ? 'text-emerald-300' : 'text-slate-400'}`}>
          {audio[kind] ? `✓ ${(audio[kind].size / 1e6).toFixed(1)} MB` : 'belum ada'}
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        <label className={`${btnCls} cursor-pointer text-sm`}>
          {progress[kind] !== undefined ? `Mengunggah ${Math.round(progress[kind] * 100)}%` : 'Pilih MP3'}
          <input type="file" accept=".mp3,audio/mpeg" className="hidden" disabled={progress[kind] !== undefined}
            onChange={(e) => { upload(kind, e.target.files[0]); e.target.value = ''; }} />
        </label>
        {audio[kind] ? <button type="button" className={`${ghostCls} text-sm`} onClick={() => removeAudio(kind)}>Hapus</button> : null}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-xl p-4 pb-28">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300">Kendali Jam Masjid</div>
          <h1 className="text-xl font-extrabold">{draft.name}</h1>
        </div>
        <button type="button" className={`${ghostCls} text-sm`} onClick={onReload}>Muat ulang</button>
      </header>

      {times ? (
        <Card title="Jadwal hari ini (pratinjau)">
          <div className="grid grid-cols-5 gap-2 text-center">
            {times.list.map((i) => (
              <div key={i.key} className="rounded-lg bg-slate-900 py-2">
                <div className="text-[10px] font-bold tracking-wider text-slate-400">{i.name}</div>
                <div className="text-base font-extrabold tabular-nums">{fmtHM(i.time, draft.utcOffset)}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400">Cocokkan dengan jadwal resmi wilayah Anda; gunakan koreksi menit bila perlu.</p>
        </Card>
      ) : null}

      <Card title="Identitas masjid">
        <Field label="Nama masjid"><input className={inputCls} value={raw.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Kota"><input className={inputCls} value={raw.city} onChange={(e) => set({ city: e.target.value })} /></Field>
      </Card>

      <Card title="Lokasi & perhitungan">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude"><input className={inputCls} inputMode="decimal" value={lat}
            onChange={(e) => { setLat(e.target.value); const n = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(n) && n >= -90 && n <= 90) set({ latitude: n }); }} /></Field>
          <Field label="Longitude"><input className={inputCls} inputMode="decimal" value={lon}
            onChange={(e) => { setLon(e.target.value); const n = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(n) && n >= -180 && n <= 180) set({ longitude: n }); }} /></Field>
        </div>
        <button type="button" className={`${ghostCls} w-full`} onClick={locate}>📍 Pakai lokasi HP ini</button>
        <Field label="Zona waktu masjid">
          <select className={inputCls} value={draft.utcOffset} onChange={(e) => set({ utcOffset: Number(e.target.value) })}>
            {ZONES.map((z) => <option key={z} value={z}>{offsetLabel(z)}</option>)}
          </select>
        </Field>
        <Field label="Metode perhitungan">
          <select className={inputCls} value={draft.method} onChange={(e) => set({ method: e.target.value })}>
            {Object.entries(METHODS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </Field>
        <Field label="Mazhab Ashar">
          <select className={inputCls} value={draft.madhab} onChange={(e) => set({ madhab: e.target.value })}>
            <option value="Shafi">Syafi'i</option><option value="Hanafi">Hanafi</option>
          </select>
        </Field>
      </Card>

      <Card title="Koreksi menit per sholat">
        <div className="grid grid-cols-2 gap-3">
          {PRAYERS.map((k) => <NumField key={k} label={PRAYER_NAMES[k]} min={-30} max={30} value={draft.offsets[k]} onChange={(v) => setIn('offsets', k, v)} />)}
        </div>
      </Card>

      <Card title="Iqamah">
        <div className="grid grid-cols-2 gap-3">
          {PRAYERS.map((k) => <NumField key={k} label={PRAYER_NAMES[k]} min={0} max={60} value={draft.iqamah[k]} onChange={(v) => setIn('iqamah', k, v)} />)}
          <NumField label="Layar sholat berjamaah" min={0} max={30} value={draft.sholatMinutes} onChange={(v) => set({ sholatMinutes: v })} />
        </div>
        <p className="text-xs text-slate-400">0 = tanpa hitung mundur iqamah.</p>
      </Card>

      <Card title="Audio adzan">
        <label className="flex items-center justify-between">
          <span className="font-semibold">Adzan otomatis</span>
          <input type="checkbox" className="h-6 w-6" checked={draft.adzanEnabled} onChange={(e) => set({ adzanEnabled: e.target.checked })} />
        </label>
        <Field label={`Volume ${draft.volume}%`}>
          <input type="range" className="w-full" min="0" max="100" step="5" value={draft.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
        </Field>
        {['adzan', 'subuh'].map((kind) => (
          <Field key={kind} label={kind === 'adzan' ? 'Suara adzan bawaan' : 'Suara adzan Subuh bawaan'}>
            <div className="flex gap-2">
              <select className={inputCls} value={kind === 'adzan' ? draft.adzanVoice : draft.subuhVoice}
                onChange={(e) => set(kind === 'adzan' ? { adzanVoice: e.target.value } : { subuhVoice: e.target.value })}>
                {VOICES[kind].map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
              <button type="button" className={ghostCls} onClick={() => preview(kind === 'adzan' ? draft.adzanVoice : draft.subuhVoice)}>
                {playing === (kind === 'adzan' ? draft.adzanVoice : draft.subuhVoice) ? '■' : '▶'}
              </button>
            </div>
          </Field>
        ))}
        <p className="text-xs text-slate-400">▶ memutar contoh di HP. Unggahan MP3 Anda di bawah selalu diutamakan di TV.</p>
        {renderAudio('adzan', 'Adzan (semua waktu)')}
        {renderAudio('subuh', 'Adzan Subuh (opsional)')}
        <p className="text-xs text-slate-400">MP3 maks. 5,5 MB. Pastikan rekaman boleh Anda gunakan. TV mengunduhnya sekali lalu memutarnya dari penyimpanan TV (tanpa internet).</p>
      </Card>

      <Card title="Tampilan & pengingat">
        <label className="flex items-center justify-between">
          <span className="font-semibold">Doa setelah adzan (saat iqamah)</span>
          <input type="checkbox" className="h-6 w-6" checked={draft.showDoa} onChange={(e) => set({ showDoa: e.target.checked })} />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold">Pengingat sunnah otomatis</span>
          <input type="checkbox" className="h-6 w-6" checked={draft.autoReminders} onChange={(e) => set({ autoReminders: e.target.checked })} />
        </label>
        <Field label={`Redupkan layar malam ${draft.nightDim}%`} hint="Isya + 1 jam sampai 30 menit sebelum Subuh. 0 = mati.">
          <input type="range" className="w-full" min="0" max="70" step="10" value={draft.nightDim} onChange={(e) => set({ nightDim: Number(e.target.value) })} />
        </Field>
      </Card>

      <Card title="Kalender Hijriah">
        <NumField label="Koreksi hari" suffix="hari" min={-2} max={2} value={draft.hijriOffset} onChange={(v) => set({ hijriOffset: v })} />
        <label className="flex items-center justify-between">
          <span className="font-semibold">Ganti hari saat Maghrib</span>
          <input type="checkbox" className="h-6 w-6" checked={draft.hijriAtMaghrib} onChange={(e) => set({ hijriAtMaghrib: e.target.checked })} />
        </label>
      </Card>

      <Card title="Pengumuman (satu pesan per baris)">
        <textarea className={inputCls} rows={5} value={ann}
          onChange={(e) => { setAnn(e.target.value); set({ announcements: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) }); }} />
      </Card>

      <button type="button" className={`${ghostCls} w-full`} onClick={() => { setToken(null); onDisconnect(); }}>Putuskan HP ini dari TV</button>

      <div className="fixed bottom-0 left-0 right-0 border-t border-slate-700 bg-slate-900/95 p-3">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="flex-1 text-sm text-slate-300">{toast || (dirty ? 'Ada perubahan belum disimpan' : 'Semua tersimpan')}</div>
          <button type="button" className={btnCls} disabled={saving || !dirty} onClick={save}>{saving ? 'Menyimpan…' : 'Simpan ke TV'}</button>
        </div>
      </div>
    </div>
  );
}

export default function Controller() {
  const params = new URLSearchParams(window.location.search);
  const [info, setInfo] = useState(null);
  const [state, setState] = useState(getToken() ? 'loading' : 'pin');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) { setState('pin'); return; }
    setState('loading'); setErr('');
    try { setInfo(await phoneGet(token)); setState('ready'); }
    catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 400) { setToken(null); setState('pin'); }
      else { setErr('Tidak bisa terhubung ke internet.'); setState('error'); }
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="controller-root h-full overflow-y-auto bg-slate-950 text-slate-100">
      {state === 'pin' ? <PinScreen initialPin={params.get('pin') || ''} onConnected={(i) => { setInfo(i); setState('ready'); }} /> : null}
      {state === 'loading' ? <p className="p-10 text-center text-slate-300">Memuat…</p> : null}
      {state === 'error' ? (
        <div className="p-10 text-center"><p className="text-rose-300">{err}</p><button type="button" className={`${btnCls} mt-4`} onClick={load}>Coba lagi</button></div>
      ) : null}
      {state === 'ready' && info ? <Panel key={JSON.stringify(info.version)} info={info} onDisconnect={() => setState('pin')} onReload={load} /> : null}
    </div>
  );
}
