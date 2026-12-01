import { useCallback, useState } from 'react';
import { loadSettings, resetSettings, sanitize, saveSettings } from '../utils/settings.js';

export function useSettings() {
  const [settings, setSettings] = useState(loadSettings);

  const update = useCallback((patch) => {
    setSettings((prev) => {
      const next = sanitize({ ...prev, ...patch });
      saveSettings(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => setSettings(resetSettings()), []);

  return { settings, update, reset };
}
