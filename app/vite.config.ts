/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Only the publishable key may ever reach the browser. The build fails when the key looks like a secret one,
 * and the key's value is never printed.
 */
export function secretKeyProblem(key: string | undefined): string | null {
  const k = (key ?? '').trim();
  if (k.startsWith('sb_secret_')) return 'is a secret key (sb_secret_...)';
  const parts = k.split('.');
  if (parts.length === 3) {
    try {
      const raw = (parts[1] as string).replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as { role?: unknown };
      if (payload.role === 'service_role') return 'is a service_role JWT';
    } catch { /* not a JWT */ }
  }
  return null;
}

export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const problem = secretKeyProblem(key);
  if (problem) throw new Error(`VITE_SUPABASE_PUBLISHABLE_KEY ${problem}: only the publishable key may be built into the app.`);
  return {
    plugins: [react()],
    build: { target: 'es2022', sourcemap: false },
    server: { host: '127.0.0.1', port: 5174, strictPort: true },
    preview: { host: '127.0.0.1', port: 4174, strictPort: true },
    test: { environment: 'happy-dom', include: ['src/**/*.test.{ts,tsx}'], restoreMocks: true },
  };
});
