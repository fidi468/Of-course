import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// SMOKE KONFİGURASİYASI — real supabaseClient.ts-i mock ilə əvəz edir.
//
// İstifadə (Vite 8-də dev server smoke.html-i servis etmir, build+preview):
//   npx vite build --config vite.smoke.config.ts --outDir dist-smoke
//   npx vite preview --config vite.smoke.config.ts --port 5174 --outDir dist-smoke
//   # → http://localhost:5174/smoke.html?path=/lessons

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        // BÜTÜN specifier-i əhatə edən pattern: həm "../lib/supabaseClient",
        // həm eyni qovluqdan "./supabaseClient" (lib/consent.ts, lib/notifications.ts)
        // importunu mock ilə əvəz edir (rolldown alias yalnız uyğun hissəni əvəz edir)
        find: /^(.*\/)?supabaseClient(\.ts)?$/,
        replacement: path.resolve(import.meta.dirname ?? '', 'src/__smoke__/supabaseMock.ts'),
      },
    ],
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname ?? '', 'index.html'),
        smoke: path.resolve(import.meta.dirname ?? '', 'smoke.html'),
      },
    },
  },
})
