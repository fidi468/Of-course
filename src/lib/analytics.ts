/**
 * analytics — plan IX-a uyğun hadisə izləmə (İnkişaf Planı → Analitika).
 *
 * Hadisələr `app_events` cədvəlinə yazılır (23_analytics.sql).
 * Cədvəl mövcud deyilsə və ya RLS blok edirsə — SƏSSİCƏLƏ keçilir:
 * analitika heç vaxt istifadəçi axınını pozmur, UI xətası yaratmur.
 *
 * Məxfilik (plan IX): burada yalnız hadisə adı və ümumi metadata yazılır —
 * telefon, e-poçt və digər şəxsi məlumatlar ÖTÜRÜLMÜR.
 */

import { supabase } from './supabaseClient'
import { hasConsent } from './consent'

export type AnalyticsEvent =
  | 'sign_up'
  | 'skill_search'
  | 'lesson_request'
  | 'lesson_complete'
  | 'subscription_purchase'
  | 'calendar_add'

export async function logEvent(event: AnalyticsEvent, metadata?: Record<string, unknown>) {
  // ANALİTİK KATEQORİYA QAPISI (Feature 4): razılıq verilməyibsə heç bir
  // hadisə yazılmır — qeyri-zəruri kukilər/analitika razılıqdan əvvəl
  // aktivləşmir.
  if (!hasConsent('analytics')) return

  try {
    await supabase.rpc('log_app_event', {
      p_event_name: event,
      p_metadata: metadata ?? null,
    })
  } catch {
    // analitika xətaları istifadəçiyə göstərilmir
  }
}
