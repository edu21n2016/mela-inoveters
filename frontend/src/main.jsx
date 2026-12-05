import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are bundled so they work offline. Atkinson Hyperlegible is made for easy reading;
// Noto Sans Ethiopic covers Amharic and Tigrinya.
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/noto-sans-ethiopic/400.css';
import '@fontsource/noto-sans-ethiopic/700.css';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
