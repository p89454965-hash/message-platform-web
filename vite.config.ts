import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const isProd = mode === 'production';

    return {
      // 生产环境使用相对路径，开发环境使用根路径
      base: isProd ? './' : '/',

      build: {
        outDir: 'dist',
        sourcemap: !isProd,
        // 生产构建优化
        minify: 'terser',
        terserOptions: {
          compress: {
            drop_console: isProd,
            drop_debugger: isProd,
          },
        },
        rollupOptions: {
          output: {
            // 分离 vendor 包
            manualChunks: {
              vendor: ['react', 'react-dom'],
              ui: ['lucide-react', 'recharts'],
            },
          },
        },
      },

      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          '/api': {
            target: env.VITE_API_TARGET || 'http://localhost:8080',
            changeOrigin: true,
            secure: false,
          },
          '/test': {
            target: env.VITE_API_TARGET || 'http://localhost:8080',
            changeOrigin: true,
            secure: false,
          },
        }
      },

      plugins: [react()],

      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
