import 'dotenv/config'
import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'node',
    globals: true,
    maxWorkers: 4,
    include: [
      'src/test/**/*.test.ts',
      'src/test/**/*.spec.ts',
      'src/tests/**/*.test.ts',
      'src/tests/**/*.test.tsx',
    ],
  },
})

