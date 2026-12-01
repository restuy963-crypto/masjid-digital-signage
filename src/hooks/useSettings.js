import { useCallback, useRef, useState } from 'react';
import { loadSettings, resetSettings, sanitize, saveSettings } from '../utils/settings.js';

/** onLocalChange(settings) dipanggil hanya untuk perubahan dari TV (bukan dari HP). */
export function useSettings(onLocalChange) {
  const [settings, setSettings] = useState(loadSettings);
  const ref = useRef(settings);
  const cb = useRef(onLocalChange);
  cb.current = onLocalChange;

  const commit = useCallback((next, local) => {
    ref.current = next;
    saveSettings(next);
    setSettings(next);
    if (local) cb.current?.(next);
  }, []);

  const update = useCallback((patch) => commit(sanitize({ ...ref.current, ...patch }), true), [commit]);
  const applyRemote = useCallback((raw) => commit(sanitize(raw), false), [commit]);
  const reset = useCallback(() => commit(resetSettings(), true), [commit]);

  return { settings, update, reset, applyRemote };
}
