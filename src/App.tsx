

import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'

import MainLayout from './layouts/MainLayout'
import ProtectedRoute from './components/ProtectedRoute'
import PublicRoute from './components/PublicRoute'
import { installLocalizedFormValidation } from './lib/formValidation'
import { consumeOAuthUrlError } from './lib/oauthErrorCapture'
import Home from './pages/Home'

/**
 * Route code-splitting (Bug #5 — yavaş yüklənmə):
 * ƏVVƏL: bütün səhifələr TƏK bundle-da idi (~1.4MB) — ilk açılışda hamısı
 * yüklənirdi, mobil internetdə ilk render həddindən artıq gecikirdi.
 * İNDİ: hər səhifə öz chunk-ında — istifadəçi yalnız açdığı səhifənin JS-ini
 * yükləyir (React.lazy). Ana səhifə (Home) eager qalır — ilk ekran ani.
 */
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Lessons = lazy(() => import('./pages/Lessons'))
const Wallet = lazy(() => import('./pages/Wallet'))
const Skills = lazy(() => import('./pages/Skills'))
const Requests = lazy(() => import('./pages/Requests'))
const Sessions = lazy(() => import('./pages/Sessions'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Profile = lazy(() => import('./pages/Profile'))
const PublicProfile = lazy(() => import('./pages/PublicProfile'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Groups = lazy(() => import('./pages/Groups'))
const GroupDetail = lazy(() => import('./pages/GroupDetail'))
const LessonRoom = lazy(() => import('./pages/LessonRoom'))
const Admin = lazy(() => import('./pages/Admin'))
const AdminAnalytics = lazy(() => import('./pages/AdminAnalytics'))
const About = lazy(() => import('./pages/About'))
const Faq = lazy(() => import('./pages/Faq'))
const Contact = lazy(() => import('./pages/Contact'))
const Terms = lazy(() => import('./pages/Terms'))
const Privacy = lazy(() => import('./pages/Privacy'))
const CookiePolicy = lazy(() => import('./pages/legal/CookiePolicy'))
const CommunityGuidelines = lazy(() => import('./pages/legal/CommunityGuidelines'))
const ReportingSafety = lazy(() => import('./pages/legal/ReportingSafety'))
const Copyright = lazy(() => import('./pages/legal/Copyright'))
const CookieSettings = lazy(() => import('./pages/CookieSettings'))
const Reviews = lazy(() => import('./pages/Reviews'))
const Messages = lazy(() => import('./pages/Messages'))
const RecoveryRedirect = lazy(() => import('./components/RecoveryRedirect'))

/** Chunk yüklənənədək skeleton — boş ağ səhifə yox (Bug #1 ruhu) */
function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-[var(--bg-page)] px-6">
      <div className="w-full max-w-md space-y-3" aria-busy="true">
        <span className="of-skeleton block h-9 w-56 rounded-lg" />
        <span className="of-skeleton block h-4 w-full rounded-md" />
        <span className="of-skeleton block h-4 w-4/5 rounded-md" />
        <span className="of-skeleton block h-32 w-full rounded-2xl" />
      </div>
    </div>
  )
}

/**
 * OAuth callback xətası istənilən səhifəyə düşərsə (/skills, / və s.) —
 * /login-ə daşıyır ki, lokalizə edilmiş mesaj göstərilsin. Əvvəl: xəta
 * yalnız /login-də oxunurdu — Supabase callback-i redirect_to üzərinə
 * göndərdiyindən xəta səssizcə itirdi və istifadəçi "giriş işləmir" deyirdi.
 */
function OAuthErrorBridge() {
  const navigate = useNavigate()
  useEffect(() => {
    const err = consumeOAuthUrlError()
    if (err) navigate('/login', { state: { oauthError: err }, replace: true })
  }, [navigate])
  return null
}

function App() {
  // Qlobal: native forma yoxlaması mesajları saytın dilinə uyğunlaşdırılır
  // (boş xana / qısa mətn / yanlış e-poçt — "Please fill out this field"
  // ingiliscə çıxmasın)
  useEffect(() => installLocalizedFormValidation(), [])

  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <RecoveryRedirect />
      </Suspense>

      <OAuthErrorBridge />

      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Tam ekran video dərs otağı — MainLayout/Navbar yoxdur */}
          <Route element={<ProtectedRoute />}>
            <Route path="/lessons/:requestId/room" element={<LessonRoom />} />
          </Route>

          <Route element={<MainLayout />}>

            {/* Qonaqlar üçün səhifələr */}
            <Route element={<PublicRoute />}>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>

            {/* Şifrə bərpası */}
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Hüquqi sənədlər — hamı üçün açıq (Feature 4: 6 sənəd) */}
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/cookies" element={<CookiePolicy />} />
            <Route path="/community-guidelines" element={<CommunityGuidelines />} />
            <Route path="/safety" element={<ReportingSafety />} />
            <Route path="/copyright" element={<Copyright />} />
            <Route path="/cookie-settings" element={<CookieSettings />} />

            {/* İstifadəçi rəyləri — hamı üçün açıq (Feature 8) */}
            <Route path="/reviews" element={<Reviews />} />

            {/* AÇIQ BACARIQLAR KATALOQU (Faza 10) — qonaqlar baxa bilər;
                booking/mesaj üçün daxil olmaq lazımdır (Skills.tsx redirect) */}
            <Route path="/skills" element={<Skills />} />
            <Route path="/skills/:slug" element={<Skills />} />

            {/* Açıq profil — hamı üçün (Faza 10: müəllim profilləri indekslənir) */}
            <Route path="/profile/:id" element={<PublicProfile />} />

            {/* QRUP DƏRSLƏRİ (57-59) — kəşf hamı üçün açıq;
                qeydiyyat/idarə RPC-ləri auth.uid() tələb edir */}
            <Route path="/groups" element={<Groups />} />
            <Route path="/groups/:id" element={<GroupDetail />} />

            {/* Yeni ictimai səhifələr (Faza 12): Haqqımızda · FAQ · Əlaqə */}
            <Route path="/about" element={<About />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/contact" element={<Contact />} />

            {/* Yalnız giriş etmiş istifadəçilər */}
            <Route element={<ProtectedRoute />}>
              <Route path="/lessons" element={<Lessons />} />
              {/* Bütün bildirişlər səhifəsi (UX #4) */}
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/wallet" element={<Wallet />} />
              {/* Köhnə /credits ünvanı — uyğunluq üçün Pulqabı səhifəsinə yönləndirilir */}
              <Route path="/credits" element={<Navigate to="/wallet" replace />} />
              <Route path="/requests" element={<Requests />} />
              <Route path="/sessions" element={<Sessions />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/admin" element={<Admin />} />
              {/* Admin analitikası — yalnız admin (RPC də yoxlanılır) */}
              <Route path="/admin/analytics" element={<AdminAnalytics />} />
            </Route>

            {/* Mövcud olmayan URL-lər üçün 404 */}
            <Route path="*" element={<NotFound />} />

          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

export default App
