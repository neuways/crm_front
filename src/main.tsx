
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerCrmServiceWorker } from './services/fcm.service.js';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the shared PWA and Firebase service worker independently after initial render/load.
if ('serviceWorker' in navigator) {
  const registerSw = () => {
    void registerCrmServiceWorker().catch((error) => {
      console.warn('CRM service worker registration failed:', error);
    });
  };
  if (document.readyState === 'complete') {
    setTimeout(registerSw, 0);
  } else {
    window.addEventListener('load', registerSw, { once: true });
  }
}
