import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
    base: process.env.GITHUB_PAGES ? '/portfolio/' : './',
    plugins: [react()],
    build: {
        rollupOptions: {
            input: {
                portfolio: fileURLToPath(new URL('./index.html', import.meta.url)),
                typegunner: fileURLToPath(new URL('./games/typegunner/index.html', import.meta.url))
            }
        }
    },
    resolve: {
        alias: {
            '@': '/src',
        },
        extensions: ['.js', '.jsx'],
    },
    server: {
        open: true // ブラウザを自動的に開く
    },
    define: {
        'process.env': {}
    }
});
