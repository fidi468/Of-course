-- ============================================================
-- 53_bilo_ai_usage.sql
-- Bilo çatbot (bilo-chat Edge Function) üçün AI istifadə izləri
-- + rate limit sayğacı cədvəli.
--
-- TƏHLÜKƏSİZLİK:
--   * RLS aktiv, SİYASƏT YOXDUR → anon/authenticated heç bir satır
--     oxuya/yaza bilməz; yalnız service role (Edge Function) yazır/oxuyur
--   * Qonaq IP-ləri yalnız SHA-256 hash-in ilk 32 hex simvolu kimi
--     saxlanılır — xam IP heç vaxt DB-yə düşmür
--   * Rate limitlər funksiya tərəfindən hesablanır:
--       authenticated: 20/saat, 60/gün
--       qonaq (ip_hash): 5/saat, 15/gün
-- ============================================================

-- Köhnə versiyadan qalıqları təmizlə (idempotent)
drop table if exists public.bilo_ai_usage cascade;

create table public.bilo_ai_usage (
  id            bigserial primary key,
  user_id       uuid references auth.users (id) on delete cascade,
  ip_hash       text,
  question_len  integer,
  created_at    timestamptz not null default now(),

  constraint bilo_ai_usage_owner_or_ip check (user_id is not null or ip_hash is not null)
);

comment on table public.bilo_ai_usage is
  'Bilo AI istifadə qeydləri (bilo-chat Edge Function). Yalnız service role giriş edir; rate limit + audit üçün. Qonaq IP-ləri yalnız hash formasında.';

-- RLS: siyasət YOXDUR — anon/authenticated üçün tam blok
alter table public.bilo_ai_usage enable row level security;
alter table public.bilo_ai_usage force row level security;

-- Sürətli sayğac axtarışları üçün indekslər (service role sorğuları)
create index if not exists idx_bilo_ai_usage_user_created
  on public.bilo_ai_usage (user_id, created_at desc);
create index if not exists idx_bilo_ai_usage_ip_created
  on public.bilo_ai_usage (ip_hash, created_at desc);

-- İcazələr: yalnız service role (postgres/service_role) — anon/authenticated
-- üçün ümumiyyətlə grant yoxdur (RLS + grant-ların olmaması ikiqat qorunma)
revoke all on public.bilo_ai_usage from anon, authenticated;
