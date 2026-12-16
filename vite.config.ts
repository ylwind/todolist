import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 使用相对路径 base，同时兼容本地开发与 GitHub Pages 子路径部署（/todolist/）
export default defineConfig({
  base: './',
  plugins: [react()],
});
