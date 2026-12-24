/**
 * SPA deep-link fallback (Render statik hosting → 404.html handoff) —
 * VAXT YARIŞI DÜZƏLİŞİ.
 *
 * Render-də SPA rewrite aktiv deyil (render.yaml rewrites "Sync with
 * render.yaml" etmədikcə tətbiq olunmur): birbaşa açılan dərin keçidlər
 * (/skills?code=..., /reset-password?code=..., /login ...) public/404.html
 * səhifəsinə düşür. 404.html ünvanı sessionStorage-a yazıb "/"-ə
 * yönləndirir.
 *
 * KRİTİK (sosial giriş kök-səbəbi): bu restore əvvəl main.tsx gövdəsində
 * idi — amma ES modul importları gövdədən ƏVVƏL dəyərləndirilir:
 * App.tsx → useAuth → supabaseClient zənciri o vaxt artıq createClient()
 * çağırır və auth-js _initialize() URL-i SİNXRON olaraq "/" kimi oxuyur
 * (replaceState hələ işləməyib) → URL-də ?code= yox kimi görünür → OAuth
 * PKCE dəyişməsi (token?grant_type=pkce) heç vaxt başlamır → Google/Facebook
 * girişi və şifrə bərpası sessiya yaratmadan qayıdırdı.
 *
 * Həll: bu modul main.tsx-də İLK import kimi daxil edilir — ES modul
 * dəyərləndirmə sırası zəmanət verir ki, replaceState supabaseClient
 * modulundan ƏVVƏL icra olunur və auth-js URL-də ?code= parametrini görür.
 *
 * Nəticə: OAuth callback (Google/Facebook) və şifrə bərpası linki
 * dərin keçidə düşərsə belə, sessiya düzgün qurulur.
 */
try {
  const dest = sessionStorage.getItem('ofcourse-spa-dest')
  if (dest && dest.startsWith('/') && !dest.startsWith('//')) {
    sessionStorage.removeItem('ofcourse-spa-dest')
    window.history.replaceState(null, '', dest)
  }
} catch {
  // sessionStorage yoxdursa (məs., bəzi in-app brauzerlər) adi yüklənmə ilə davam et
}
