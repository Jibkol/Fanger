import Skeleton from './components/Skeleton.jsx';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
const Preview = import.meta.env.DEV ? React.lazy(() => import('./preview/TwoUserPreview.jsx')) : null;
import './styles.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

const showPreview = import.meta.env.DEV && window.location.pathname === '/two-user-preview';
createRoot(document.getElementById('root')).render(<React.StrictMode><ErrorBoundary>{showPreview ? <React.Suspense fallback={<Skeleton page label="Loading preview…"/>}><Preview /></React.Suspense> : <App />}</ErrorBoundary></React.StrictMode>);
