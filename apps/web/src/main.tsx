import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { client } from './lib/api.ts';
import { resumeActiveScript } from './lib/feedback.ts';
import { restorePortrait } from './features/character/portrait.ts';
import { App } from './App.tsx';
import './styles/index.css';

void restorePortrait();
resumeActiveScript();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
