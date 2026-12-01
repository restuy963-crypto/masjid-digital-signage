// Klien kendali jarak jauh: TV <-> HP lewat fungsi RPC Supabase (tanpa pustaka tambahan).
import { REMOTE } from '../config.js';
import { store } from './settings.js';

const DEVICE_KEY = 'masjid-signage-device-v1';
const TOKEN_KEY = 'masjid-signage-controller-v1';
export const CHUNK_BYTES = 150_000; // -> ~200 rb karakter base64 per potongan (batas server 400 rb)
export const MAX_AUDIO_BYTES = 5_500_000;

export const remoteEnabled = () => Boolean(REMOTE.url && REMOTE.key);

export async function rpc(fn, args, opts = {}) {
  const doFetch = opts.fetch || globalThis.fetch.bind(globalThis);
  const res = await doFetch(`${REMOTE.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: REMOTE.key, Authorization: `Bearer ${REMOTE.key}` },
    body: JSON.stringify(args),
    signal: opts.signal
  });
  if (!res.ok) {
    const err = new Error(`RPC ${fn} gagal (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// ---------- base64 <-> byte ----------
export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(bin);
}
export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function splitChunks(bytes, size = CHUNK_BYTES) {
  const out = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytesToBase64(bytes.subarray(i, i + size)));
  return out;
}
export function joinChunks(chunks) {
  const parts = chunks.map(base64ToBytes);
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

// ---------- identitas TV ----------
function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}
function uuid() {
  const h = randomHex(16).split('');
  h[12] = '4';
  h[16] = '89ab'[parseInt(h[16], 16) % 4];
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
export function getDevice({ create = false } = {}) {
  try {
    const raw = store.get(DEVICE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* rusak -> buat ulang bila diminta */ }
  if (!create) return null;
  const d = { id: uuid(), secret: randomHex(32) };
  store.set(DEVICE_KEY, JSON.stringify(d));
  return d;
}

// ---------- API TV ----------
export const tvHello = (d, o) => rpc('tv_hello', { p_device: d.id, p_secret: d.secret }, o);
export const tvSave = (d, settings, o) => rpc('tv_save', { p_device: d.id, p_secret: d.secret, p_settings: settings }, o);
export const tvNewPin = (d, o) => rpc('tv_new_pin', { p_device: d.id, p_secret: d.secret }, o);
export const tvDisconnect = (d, o) => rpc('tv_disconnect_phones', { p_device: d.id, p_secret: d.secret }, o);

export async function tvDownloadAudio(d, kind, info, o) {
  const chunks = [];
  for (let i = 0; i < info.chunks; i++) {
    const part = await rpc('tv_audio_chunk', { p_device: d.id, p_secret: d.secret, p_kind: kind, p_version: info.version, p_idx: i }, o);
    if (!part) throw new Error('potongan audio hilang');
    chunks.push(part);
  }
  return new Blob([joinChunks(chunks)], { type: 'audio/mpeg' });
}

// ---------- API HP ----------
export const getToken = () => store.get(TOKEN_KEY);
export const setToken = (t) => (t ? store.set(TOKEN_KEY, t) : store.remove(TOKEN_KEY));
export const phoneClaim = (pin, o) => rpc('phone_claim', { p_pin: String(pin).replace(/\D/g, '') }, o);
export const phoneGet = (token, o) => rpc('phone_get', { p_token: token }, o);
export const phoneSave = (token, settings, o) => rpc('phone_save', { p_token: token, p_settings: settings }, o);
export const phoneDeleteAudio = (token, kind, o) => rpc('phone_audio_delete', { p_token: token, p_kind: kind }, o);

export async function phoneUploadAudio(token, kind, file, onProgress, o) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > MAX_AUDIO_BYTES) throw new Error('File terlalu besar (maks. 5,5 MB)');
  const chunks = splitChunks(bytes);
  const version = await rpc('phone_audio_begin', { p_token: token, p_kind: kind, p_chunks: chunks.length, p_size: bytes.length }, o);
  for (let i = 0; i < chunks.length; i++) {
    await rpc('phone_audio_chunk', { p_token: token, p_kind: kind, p_version: version, p_idx: i, p_data: chunks[i] }, o);
    onProgress?.((i + 1) / chunks.length);
  }
  const ok = await rpc('phone_audio_finish', { p_token: token, p_kind: kind, p_version: version }, o);
  if (!ok) throw new Error('Unggahan tidak lengkap, coba lagi');
  return version;
}
