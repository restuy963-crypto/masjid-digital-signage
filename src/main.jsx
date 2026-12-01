import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import Controller from './components/Controller.jsx';
import './index.css';

// ?mode=kendali -> halaman kendali di HP (QR dari TV membuka alamat ini); selain itu layar TV.
const isController = new URLSearchParams(window.location.search).get('mode') === 'kendali';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>{isController ? <Controller /> : <App />}</React.StrictMode>
);
