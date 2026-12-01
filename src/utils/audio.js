// Pemutar adzan. Urutan sumber: MP3 unggahan dari HP (disimpan di TV) -> suara bawaan terpilih
// (audio/voices/*.mp3, lokal) -> nada pengganti sintetis (WebAudio) bila semuanya gagal.
// URL relatif agar berjalan di web maupun paket webOS (file lokal).
import { ALL_VOICE_URLS, DEFAULT_VOICE, voiceUrl } from './voices.js';

export class AdzanPlayer {
  constructor() {
    this.volume = 0.8;
    this.listeners = new Set();
    this.fileState = 'unknown'; // unknown | ok | missing  (untuk adzan.mp3)
    this.playing = false;
    this.mode = null; // mp3 | chime
    this._ctx = null;
    this._elUnlocked = false;
    this._nodes = [];
    this._chimeTimer = null;
    this.custom = { adzan: null, subuh: null }; // blob: URL dari unggahan HP
    this.voice = { ...DEFAULT_VOICE }; // suara bawaan terpilih

    const el = new Audio();
    el.preload = 'auto';
    this.el = el;
    el.addEventListener('error', () => {
      if (this._isMain(el.getAttribute('src'))) this.fileState = 'missing';
      this._emit();
    });
    el.addEventListener('loadeddata', () => {
      if (this._isMain(el.getAttribute('src'))) this.fileState = 'ok';
      this._emit();
    });
    el.addEventListener('playing', () => { this.playing = true; this.mode = 'mp3'; this._emit(); });
    const done = () => { if (this.mode === 'mp3') { this.playing = false; this._emit(); } };
    el.addEventListener('ended', done);
    el.addEventListener('pause', done);
    el.src = this._adzanUrl();
  }

  _adzanUrl() { return this.custom.adzan || voiceUrl(this.voice.adzan); }

  _isMain(src) {
    return Boolean(src) && (src === this.custom.adzan || src.endsWith(voiceUrl(this.voice.adzan)));
  }

  /** Pilih suara bawaan (id dari voices.js). */
  setVoices(adzan, subuh) {
    if (adzan) this.voice.adzan = adzan;
    if (subuh) this.voice.subuh = subuh;
    if (!this.playing) {
      this.fileState = 'unknown';
      this.el.src = this._adzanUrl();
    }
    this._emit();
  }

  /** Pasang/cabut MP3 hasil unggahan dari HP (Blob). null = kembali ke file bawaan. */
  setCustom(kind, blob) {
    if (this.custom[kind]) URL.revokeObjectURL(this.custom[kind]);
    this.custom[kind] = blob ? URL.createObjectURL(blob) : null;
    if (kind === 'adzan' && !this.playing) {
      this.fileState = 'unknown';
      this.el.src = this._adzanUrl();
    }
    this._emit();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { this.listeners.forEach((fn) => fn(this.info())); }

  info() {
    return {
      unlocked: this.isUnlocked(),
      playing: this.playing,
      mode: this.mode,
      fileState: this.fileState
    };
  }

  _audioCtx() {
    if (this._ctx) return this._ctx;
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return null;
    try {
      this._ctx = new Ctx();
      this._ctx.onstatechange = () => this._emit();
    } catch { this._ctx = null; }
    return this._ctx;
  }

  isUnlocked() {
    const ctx = this._audioCtx();
    return Boolean(this._elUnlocked || (ctx && ctx.state === 'running'));
  }

  setVolume(percent) {
    this.volume = Math.min(1, Math.max(0, percent / 100));
    this.el.volume = this.volume;
    if (this._master) this._master.gain.value = this.volume;
  }

  /** Dipanggil dari interaksi pengguna (tombol remote/klik) untuk membuka kunci autoplay. */
  async unlock() {
    try {
      const ctx = this._audioCtx();
      if (ctx && ctx.state !== 'running') await ctx.resume();
    } catch { /* abaikan */ }
    if (!this.playing && this.fileState !== 'missing') {
      try {
        this.el.muted = true;
        await this.el.play();
        this.el.pause();
        this.el.currentTime = 0;
        this._elUnlocked = true;
      } catch { /* diblokir atau file tidak ada */ }
      finally { this.el.muted = false; }
    }
    this._emit();
  }

  /** kind: 'subuh' memakai suara Subuh; lainnya suara adzan. */
  async play(kind = 'adzan') {
    this.stop();
    const urls = (kind === 'subuh'
      ? [this.custom.subuh, voiceUrl(this.voice.subuh), this.custom.adzan, voiceUrl(this.voice.adzan)]
      : [this.custom.adzan, voiceUrl(this.voice.adzan)]).filter(Boolean);
    for (const url of urls) {
      try {
        if (this.el.getAttribute('src') !== url) this.el.src = url;
        this.el.muted = false;
        this.el.volume = this.volume;
        try { this.el.currentTime = 0; } catch { /* belum siap */ }
        await this.el.play();
        this._elUnlocked = true;
        this.mode = 'mp3';
        this.playing = true;
        this._emit();
        return { ok: true, mode: 'mp3' };
      } catch (err) {
        if (err && err.name === 'NotAllowedError') {
          this._emit();
          return { ok: false, reason: 'blocked' };
        }
        // file tidak ada / format tidak didukung -> coba berikutnya, lalu nada pengganti
      }
    }
    if (this.isUnlocked() && this._chime()) return { ok: true, mode: 'chime' };
    this._emit();
    return { ok: false, reason: 'blocked' };
  }

  stop() {
    try { this.el.pause(); } catch { /* abaikan */ }
    this._stopChime();
    this.playing = false;
    this._emit();
  }

  _chime() {
    const ctx = this._audioCtx();
    if (!ctx || ctx.state !== 'running') return false;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    this._master = master;
    const notes = [392, 523.25, 659.25, 784, 659.25, 523.25, 392];
    const step = 0.8;
    const t0 = ctx.currentTime + 0.05;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const s = t0 + i * step;
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.6, s + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, s + step - 0.05);
      osc.connect(g).connect(master);
      osc.start(s);
      osc.stop(s + step);
      this._nodes.push(osc);
    });
    this.mode = 'chime';
    this.playing = true;
    this._chimeTimer = setTimeout(() => {
      this._stopChime();
      this.playing = false;
      this._emit();
    }, notes.length * step * 1000 + 150);
    this._emit();
    return true;
  }

  _stopChime() {
    clearTimeout(this._chimeTimer);
    this._chimeTimer = null;
    this._nodes.forEach((n) => { try { n.stop(); } catch { /* sudah berhenti */ } });
    this._nodes = [];
    if (this._master) { try { this._master.disconnect(); } catch { /* abaikan */ } this._master = null; }
  }
}

/** Unduh MP3 sekali agar masuk cache service worker (hanya saat online di http/https). */
export function warmAudioCache() {
  if (!/^https?:$/.test(globalThis.location?.protocol) || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready
    .then(() => Promise.all(ALL_VOICE_URLS.map((u) => fetch(u).catch(() => null))))
    .catch(() => { /* abaikan */ });
}
