import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

// 默认按发布形态解析 @mldong/jeeflow-ui（workspace 包 exports → dist），线上演示站产物 == npm 包。
// 仅 JEEFLOW_LINK_SRC=1 时把裸标识符指回 ui-kit 源码以保 HMR；样式子路径同步映射，
// 使 src 那一路与 dist/style.css 解析到同一个模块（否则会重复注入一份 css）。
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
    port: 5173,
    proxy: {
      // 开发环境：相对路径代理到本地后端，rewrite 去掉前缀
      '/java-api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/java-api/, ''),
      },
      '/go-api': {
        target: 'http://localhost:8081',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/go-api/, ''),
      },
      '/python-api': {
        target: 'http://localhost:8100',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/python-api/, ''),
      },
      '/node-api': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/node-api/, ''),
      },
      '/php-api': {
        target: 'http://localhost:8090',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/php-api/, ''),
      },
      '/rust-api': {
        target: 'http://localhost:8091',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/rust-api/, ''),
      },
      '/moon-api': {
        target: 'http://localhost:8092',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/moon-api/, ''),
      },
      '/csharp-api': {
        target: 'http://localhost:8093',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/csharp-api/, ''),
      },
    },
  },
})
