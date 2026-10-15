import { defineConfig } from 'vite';
// base './' — apka działa pod /apki/studio-zebrra/ na moście Katedry.
export default defineConfig({ base: './', server: { proxy: { '/api': 'http://127.0.0.1:3001', '/music': 'http://127.0.0.1:3001' } } });
