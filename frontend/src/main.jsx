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
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Developer helpers in the console (mela.help / mela.status / mela.reset). Not included in the real app.
if (import.meta.env.DEV) import('./lib/devtools.js');
