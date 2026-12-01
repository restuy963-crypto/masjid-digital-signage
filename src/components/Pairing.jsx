import { useCallback, useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { REMOTE } from '../config.js';
import { getDevice, tvDisconnect, tvHello, tvNewPin } from '../utils/remote.js';

const isBack = (e) => e.key === 'Escape' || e.key === 'GoBack' || e.keyCode === 461 || e.keyCode === 10009;

function controlLink(pin) {
  const web = /^https?:$/.test(window.location.protocol)
    ? `${window.location.origin}${window.location.pathname}`
    : REMOTE.controlUrl;
  return web ? `${web}?mode=kendali&pin=${pin}` : '';
}

export function QrSvg({ text }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return <div className="qr" dangerouslySetInnerHTML={{ __html: qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }) }} />;
}

// Layar pairing di TV: QR + PIN 6 digit. HP membuka halaman kendali lalu memasukkan PIN.
export default function Pairing({ onClose, onPaired }) {
  const [pin, setPin] = useState(null);
  const [left, setLeft] = useState(0);
  const [phones, setPhones] = useState(0);
  const [baseline, setBaseline] = useState(null);
  const [error, setError] = useState('');
  const root = useRef(null);

  const createPin = useCallback(async () => {
    setError('');
    try {
      const dev = getDevice({ create: true });
      const info = await tvHello(dev);
      setBaseline((b) => (b === null ? info.phones : b));
      setPhones(info.phones);
      const res = await tvNewPin(dev);
      setPin(res.pin);
      setLeft(res.expires_in);
      onPaired();
    } catch {
      setError('Tidak bisa terhubung ke internet. Periksa jaringan TV lalu coba lagi.');
    }
  }, [onPaired]);

  useEffect(() => { createPin(); }, [createPin]);
  useEffect(() => { root.current?.querySelector('button')?.focus(); }, [pin]);

  // hitung mundur masa berlaku PIN + cek apakah HP sudah terhubung
  useEffect(() => {
    const t = window.setInterval(async () => {
      setLeft((v) => Math.max(0, v - 3));
      const dev = getDevice();
      if (!dev) return;
      try { setPhones((await tvHello(dev)).phones); } catch { /* abaikan */ }
    }, 3000);
    return () => window.clearInterval(t);
  }, []);

  const connected = baseline !== null && phones > baseline;
  const link = pin ? controlLink(pin) : '';

  const onKeyDown = (e) => {
    if (isBack(e)) { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const list = Array.from(root.current.querySelectorAll('button'));
      const i = list.indexOf(document.activeElement);
      list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]?.focus();
      e.preventDefault();
    }
  };

  return (
    <div className="settings-overlay pairing" role="dialog" aria-label="Hubungkan HP" ref={root} onKeyDown={onKeyDown}>
      <div className="pairing-box">
        <div className="eyebrow">KONEKSI PERANGKAT</div>
        <h2>Hubungkan HP Anda ke TV</h2>
        {connected ? (
          <p className="pair-ok">✓ HP terhubung. Pengaturan dan audio kini bisa diubah dari HP.</p>
        ) : (
          <p className="pair-help">Pindai QR dengan kamera HP, atau buka halaman kendali lalu masukkan PIN di bawah.</p>
        )}
        {error ? <p className="pair-err">{error}</p> : null}
        <div className="pair-grid">
          <div className="pair-col">
            <div className="pair-step">01 · Pindai QR</div>
            {link ? <QrSvg text={link} /> : <div className="qr-empty">QR tidak tersedia di paket webOS. Buka alamat web Anda di HP: tambahkan <b>?mode=kendali</b></div>}
          </div>
          <div className="pair-col">
            <div className="pair-step">02 · Masukkan PIN</div>
            <div className="pin">{pin ? pin.split('').map((c, i) => <span key={i}>{c}</span>) : '······'}</div>
            <div className="pair-sub">{left > 0 ? `Berlaku ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} lagi` : 'PIN kedaluwarsa — buat PIN baru'}</div>
            <div className="pair-sub">HP terhubung: {phones}</div>
          </div>
        </div>
        <div className="pair-actions">
          <button type="button" className="gear" onClick={createPin}>PIN BARU</button>
          <button type="button" className="gear" onClick={async () => { try { await tvDisconnect(getDevice()); setPhones(0); setBaseline(0); } catch { setError('Gagal memutuskan. Periksa internet.'); } }}>PUTUSKAN SEMUA HP</button>
          <button type="button" className="gear" onClick={onClose}>SELESAI</button>
        </div>
      </div>
    </div>
  );
}
