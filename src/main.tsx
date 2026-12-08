import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({
  immediate: true,
});

if (typeof document !== 'undefined') {
  const blockPageZoom = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('.gta-maplibre-container')) {
      return;
    }
    event.preventDefault();
  };
  document.addEventListener('gesturestart', blockPageZoom, { passive: false });
  document.addEventListener('gesturechange', blockPageZoom, { passive: false });
}

createRoot(document.getElementById('root')!).render(<App />);
