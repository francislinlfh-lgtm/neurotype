import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { loadProgress } from './storage/progress';
import { applyTheme } from './ui/theme';

// Before the first render, so the saved theme is in place even if index.html had no cached copy.
applyTheme(loadProgress().settings);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
