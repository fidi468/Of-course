
import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import MainLayout from './layouts/MainLayout'
import ProtectedRoute from './components/ProtectedRoute'
import PublicRoute from './components/PublicRoute'
import { installLocalizedFormValidation } from './lib/formValidation'

import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Lessons from './pages/Lessons'
import Wallet from './pages/Wallet'
import Skills from './pages/Skills'
import Requests from './pages/Requests'
import Sessions from './pages/Sessions'
import Notifications from './pages/Notifications'
import Profile from './pages/Profile'
import PublicProfile from './pages/PublicProfile'
import NotFound from './pages/NotFound'
import LessonRoom from './pages/LessonRoom'
import Admin from './pages/Admin'
import AdminAnalytics from './pages/AdminAnalytics'
import About from './pages/About'
import Faq from './pages/Faq'
import Contact from './pages/Contact'
import Terms from './pages/Terms'
import Privacy from './pages/Privacy'
import CookiePolicy from './pages/legal/CookiePolicy'
import CommunityGuidelines from './pages/legal/CommunityGuidelines'
import ReportingSafety from './pages/legal/ReportingSafety'
import Copyright from './pages/legal/Copyright'
import CookieSettings from './pages/CookieSettings'
import Reviews from './pages/Reviews'
import RecoveryRedirect from './components/RecoveryRedirect'

function App() {
  // Qlobal: native forma yoxlaması mesajları saytın dilinə uyğunlaşdırılır
  // (boş xana / qısa mətn / yanlış e-poçt — "Please fill out this field"
  // ingiliscə çıxmasın)
  useEffect(() => installLocalizedFormValidation(), [])

  return (
    <BrowserRouter>
      <RecoveryRedirect />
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
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<Admin />} />
            {/* Admin analitikası — yalnız admin (RPC də yoxlanılır) */}
            <Route path="/admin/analytics" element={<AdminAnalytics />} />
          </Route>

          {/* Mövcud olmayan URL-lər üçün 404 */}
          <Route path="*" element={<NotFound />} />

        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
