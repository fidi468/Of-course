// SPA deep-link fallback (Render statik hosting → 404.html handoff).
// KRİTİK: bu modul İLK import olunmalıdır — ES modul sırası zəmanət verir
// ki, URL restore-u supabaseClient (App.tsx zənciri) dəyərləndirilmədən
// ƏVVƏL baş versin, yoxsa auth-js OAuth ?code= parametrini görə bilmir.
// Ətraflı bax: src/lib/spaHandoff.ts
import './lib/spaHandoff'
import './i18n'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
