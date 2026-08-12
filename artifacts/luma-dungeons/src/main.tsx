import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

import './index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Cannot mount app: #root element is missing from index.html');
}

createRoot(rootElement).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
