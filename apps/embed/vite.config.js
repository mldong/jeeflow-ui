import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

// 与 demo 同款：默认走 workspace 包 exports → dist（发布形态），仅 JEEFLOW_LINK_SRC=1 指回源码保 HMR
const linkSrc = process.env.JEEFLOW_LINK_SRC === '1'
const kitSrc = (p) => fileURLToPath(new URL(`../../packages/ui-kit/${p}`, import.meta.url))

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: linkSrc
      ? [
          { find: /^@mldong\/jeeflow-ui$/, replacement: kitSrc('src/index.ts') },
          { find: '@mldong/jeeflow-ui/dist/style.css', replacement: kitSrc('src/style.css') },
        ]
      : [],
  },
  server: {
    port: 5176,
  },
})
