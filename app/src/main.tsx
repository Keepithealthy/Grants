import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { listenToWindow, queryDefaults } from './data/grants';
import { AuthProvider } from './features/auth/AuthProvider';
import './styles/index.css';

listenToWindow();
const queryClient = new QueryClient({ defaultOptions: queryDefaults });

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
