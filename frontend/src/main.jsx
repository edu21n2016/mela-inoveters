import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
// Bundled fonts (work offline): Atkinson Hyperlegible, designed by the Braille Institute for
// low-vision readers, and Noto Sans Ethiopic for Amharic and Tigrinya.
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/noto-sans-ethiopic/400.css';
import '@fontsource/noto-sans-ethiopic/700.css';
import './styles.css';

// The offline service worker is generated and registered by vite-plugin-pwa (see vite.config.js).
// A phone that opened Mela before would show the OLD version once more. When a new version takes
// over in the first seconds after opening (she is still on the calculator), reload once so the
// new one shows at once. Never later: a reload inside Mela or during an SOS recording would stop it.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  const openedAt = Date.now();
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || Date.now() - openedAt > 10_000) return;
    reloaded = true;
    window.location.reload();
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Developer helpers in the console (mela.help / mela.status / mela.reset). Not included in the real app.
if (import.meta.env.DEV) import('./lib/devtools.js');
