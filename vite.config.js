import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import rennesDocs from './scripts/vite-rennes-docs.js'
// rennesDocs chỉ chạy khi `vite dev` (local) – không đưa file hồ sơ cá nhân lên bản deploy
export default defineConfig({
  plugins: [react(), rennesDocs()],
  build: {
    rollupOptions: {
      output: { manualChunks: (id) => (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id) ? 'react' : undefined) }, // ít đổi → trình duyệt giữ lại được
    },
  },
  test: { include: ['tests/**/*.test.js'], testTimeout: 30000, hookTimeout: 60000 },
})
