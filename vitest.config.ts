// Vitest configuration. Coverage is enforced on src/core only (SPEC section 14):
// the installer and adapters are covered by integration and contract tests instead.
import { defineConfig } from 'vitest/config';

// Timing tests (*.timing.test.ts) run as a second group, after all other tests
// have finished, so other test files can't slow down what they measure.
const TIMING = 'test/**/*.timing.test.ts';

export default defineConfig({
  test: {
    setupFiles: ['test/setup.ts'],
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 30_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'main',
          include: ['test/**/*.test.ts'],
          exclude: [TIMING],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: { name: 'timing', include: [TIMING], sequence: { groupOrder: 1 } },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      thresholds: { lines: 85 },
    },
  },
});
