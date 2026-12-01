import { useEffect, useState } from 'react';

/** Waktu sekarang, diperbarui tepat di batas detik. Selalu dibaca ulang dari Date.now()
 *  sehingga tidak "melayang" bila timer TV tertunda. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    tick();
    const sync = () => setNow(new Date());
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);
  return now;
}
