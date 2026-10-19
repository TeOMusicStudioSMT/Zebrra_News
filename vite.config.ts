import { defineConfig } from 'vite';
// base './' — apka działa pod /apki/studio-zebrra/ na moście Katedry. Trzy strony: Studio Zebrra Sports (index.html),
// 🦎 Mame Leon Show (mame-leon.html) i 📰 Zebrra News (news.html) — wspólne moduły (głos, usta, postacie z brył).
export default defineConfig({
  base: './',
  server: { proxy: { '/api': 'http://127.0.0.1:3001', '/music': 'http://127.0.0.1:3001' } },
  build: { rollupOptions: { input: { main: 'index.html', mameLeon: 'mame-leon.html', news: 'news.html' } } },
});
