import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles/index.css';
import App from './App';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { Overlay } from './overlay/Overlay';

const params = new URLSearchParams(window.location.search);
const overlayMode = params.has('overlay');
const overlayBackdrop = overlayMode && params.has('backdrop');

if (overlayMode) {
  document.documentElement.classList.add('is-overlay');
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    {overlayMode ? (
      <>
        {overlayBackdrop && <DesktopBackdrop />}
        <Overlay />
      </>
    ) : (
      <App />
    )}
  </StrictMode>,
);
