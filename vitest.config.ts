import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/features/motor3d/core/**/*.ts', 'src/lib/**/*.ts'],
      exclude: [
        'src/features/motor3d/core/types.ts',
        'src/features/motor3d/core/index.ts',
        'src/lib/env.ts',
        'src/lib/auth-client.ts',
        'src/lib/db/schema/index.ts',
      ],
      reporter: ['text', 'json-summary'],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 80,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
        },
      },
    ],
  },
});
