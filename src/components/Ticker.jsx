import { useLayoutEffect, useRef, useState } from 'react';

// Running text. Lama gulir dihitung dari panjang teks dan pergantian pengumuman
// terjadi SETELAH animasi selesai, sehingga teks panjang tidak pernah terpotong.
export default function Ticker({ items }) {
  const [n, setN] = useState(0);
  const [seconds, setSeconds] = useState(20);
  const ref = useRef(null);
  const list = items.length ? items : [];
  const text = list.length ? list[n % list.length] : '';

  useLayoutEffect(() => {
    const p = ref.current;
    if (!p) return;
    const speed = Math.max(90, window.innerWidth * 0.08); // px per detik
    setSeconds(Math.max(8, p.offsetWidth / speed));
  }, [n, text]);

  if (!list.length) return null;
  return (
    <div className="ticker">
      <span className="ticker-label">PENGUMUMAN</span>
      <div className="ticker-window">
        <p
          key={n}
          ref={ref}
          style={{ animationDuration: `${seconds}s` }}
          onAnimationEnd={() => setN((v) => v + 1)}
        >
          {text}
        </p>
      </div>
    </div>
  );
}
