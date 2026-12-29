import { defineConfig } from 'vite';
// base относительный: сборку можно положить в любую папку сайта
export default defineConfig({ base: './', server: { port: Number(process.env.PORT) || 5180, host: '127.0.0.1' }, preview: { port: Number(process.env.PORT) || 5181, host: '127.0.0.1' }, build: { target: 'es2022', assetsInlineLimit: 2048, chunkSizeWarningLimit: 900 }, test: { include: ['tests/**/*.test.js'] } });
