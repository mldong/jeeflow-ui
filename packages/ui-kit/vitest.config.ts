import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// 门禁跑在 kit 自己的 vite 5 上（不引第二个 vite，避免扰动 pnpm build:kit 基线）
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    include: ['src/__tests__/**/*.spec.ts'],
  },
})
