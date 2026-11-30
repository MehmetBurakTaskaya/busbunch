import { defineConfig } from 'vitest/config';

// The base path comes from the environment so the same build works under any repo name.
// The Pages workflow sets BASE_PATH; a relative base keeps local previews working anywhere.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  build: { target: 'es2022' },
  worker: { format: 'es' },
  // Several tests average ten seeds over hours of simulated service.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
