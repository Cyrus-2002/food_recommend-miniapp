import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Node 26 + tinypool 线程池偶发 Zone Allocation OOM；forks 池稳定可复现
    pool: 'forks',
  },
})
