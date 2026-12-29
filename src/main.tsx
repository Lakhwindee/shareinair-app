import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installApiAuthInterceptor } from './services/sessionSecurity';
import './index.css';

installApiAuthInterceptor();

// Per environment constraints: HMR is disabled in AI Studio iframe; ignore spurious WebSocket errors.
if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (e) => {
      if (
        e.message?.includes('WebSocket') ||
        e.filename?.includes('@vite/client') ||
        e.message?.includes('vite') ||
        e.error?.message?.includes('WebSocket')
      ) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );

  window.addEventListener(
    'unhandledrejection',
    (e) => {
      if (
        e.reason?.message?.includes('WebSocket') ||
        e.reason?.stack?.includes('@vite/client') ||
        String(e.reason).includes('WebSocket')
      ) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
