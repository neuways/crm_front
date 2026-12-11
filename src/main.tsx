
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

// Register the shared PWA and Firebase service worker.
if ('serviceWorker' in navigator) {
  void registerCrmServiceWorker().catch((error) => {
    console.warn('CRM service worker registration failed:', error);
  });
}
