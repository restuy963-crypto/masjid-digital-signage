import { useCallback, useEffect, useRef, useState } from 'react';
import { REMOTE } from '../config.js';
import { store } from '../utils/settings.js';
import { getDevice, remoteEnabled, tvDownloadAudio, tvHello, tvSave } from '../utils/remote.js';
import { audioDel, audioGet, audioPut } from '../utils/audioStore.js';

const VERSION_KEY = 'masjid-signage-remote-version-v1';
const KINDS = ['adzan', 'subuh'];

/**
 * Sinkron TV <-> server (hanya jika TV pernah dipasangkan dengan HP; selain itu tidak ada
 * trafik jaringan sama sekali). Gagal jaringan diabaikan: TV tetap jalan dengan data lokal.
 * - pengaturan dari HP diterapkan lewat applyRemote
 * - perubahan di TV didorong ke server (ditunda 1,5 dtk)
 * - MP3 dari HP diunduh sekali, disimpan di IndexedDB, dan dipasang ke pemutar
 */
export function useRemoteSync({ applyRemote, player, getSettings }) {
  const [state, setState] = useState({ paired: Boolean(getDevice()), phones: 0, online: null });
  const busy = useRef(false);
  const pushTimer = useRef(null);
  const audioBusy = useRef(false);

  // Pulihkan MP3 unggahan dari penyimpanan lokal (jalan juga saat offline).
  useEffect(() => {
    KINDS.forEach((k) => audioGet(k).then((v) => { if (v?.blob) player.setCustom(k, v.blob); }));
  }, [player]);

  const syncAudio = useCallback(async (dev, info) => {
    if (audioBusy.current) return;
    audioBusy.current = true;
    try {
      for (const kind of KINDS) {
        const remote = info.audio?.[kind];
        const local = await audioGet(kind);
        if (remote && (!local || local.version !== remote.version)) {
          const blob = await tvDownloadAudio(dev, kind, remote);
          await audioPut(kind, { version: remote.version, blob });
          player.setCustom(kind, blob);
        } else if (!remote && local) {
          await audioDel(kind);
          player.setCustom(kind, null);
        }
      }
    } catch { /* coba lagi pada putaran berikutnya */ } finally { audioBusy.current = false; }
  }, [player]);

  const poll = useCallback(async () => {
    const dev = getDevice();
    if (!remoteEnabled() || !dev || busy.current) return;
    busy.current = true;
    try {
      const info = await tvHello(dev);
      const last = Number(store.get(VERSION_KEY) || 0);
      if (info.version === 0) {
        // pertama kali: kirim pengaturan TV agar HP melihat nilai yang sedang berlaku
        const v = await tvSave(dev, getSettings());
        store.set(VERSION_KEY, String(v));
      } else if (info.version !== last) {
        applyRemote(info.settings);
        store.set(VERSION_KEY, String(info.version));
      }
      setState({ paired: true, phones: info.phones, online: true });
      await syncAudio(dev, info);
    } catch {
      setState((s) => ({ ...s, online: false }));
    } finally { busy.current = false; }
  }, [applyRemote, getSettings, syncAudio]);

  useEffect(() => {
    poll();
    const t = window.setInterval(poll, REMOTE.pollSeconds * 1000);
    const wake = () => poll(); // TV bangun dari standby / jaringan kembali
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
  }, [poll]);

  const pushLocal = useCallback((settings) => {
    const dev = getDevice();
    if (!remoteEnabled() || !dev) return;
    window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => {
      tvSave(dev, settings).then((v) => store.set(VERSION_KEY, String(v))).catch(() => { /* offline */ });
    }, 1500);
  }, []);

  const markPaired = useCallback(() => { setState((s) => ({ ...s, paired: true })); poll(); }, [poll]);

  return { ...state, pushLocal, poll, markPaired };
}
