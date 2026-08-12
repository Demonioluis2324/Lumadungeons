import path from 'node:path';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'api-client-react',
          root: path.resolve(root, 'lib/api-client-react'),
          environment: 'node',
          include: ['src/**/*.test.ts'],
        },
      },
      {
        resolve: {
          alias: {
            '@': path.resolve(root, 'artifacts/luma-dungeons/src'),
            '@assets': path.resolve(root, 'attached_assets'),
          },
        },
        test: {
          name: 'luma-dungeons',
          root: path.resolve(root, 'artifacts/luma-dungeons'),
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
        },
      },
      {
        test: {
          name: 'api-server',
          root: path.resolve(root, 'artifacts/api-server'),
          environment: 'node',
          include: ['src/**/*.test.ts'],
          // NODE_ENV=production keeps the logger off the pino-pretty
          // transport (a worker thread) during tests.
          env: { NODE_ENV: 'production', LOG_LEVEL: 'silent' },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: [
        'lib/api-client-react/src/custom-fetch.ts',
        'artifacts/api-server/src/**/*.ts',
        'artifacts/luma-dungeons/src/game/*.ts',
        'artifacts/luma-dungeons/src/hooks/**/*.{ts,tsx}',
        'artifacts/luma-dungeons/src/lib/**/*.ts',
      ],
    },
  },
});
