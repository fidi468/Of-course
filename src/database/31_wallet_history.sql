-- =====================================================================
-- Of Course — 31_wallet_history.sql
-- Kredit tarixçəsi RPC — server-side filtrlər, tarix aralığı (inclusive),
-- balance before/after (cari balansdan geriyyə window sum), pagination,
-- əlaqəli dərsin adı.
--
-- Təhlükəsizlik:
--   - yalnız öz əməliyyatları (user_id = auth.uid())
--   - balans WRITE yoluna toxunmur — bütün kredit hərəkətləri
--     credit_transactions-da qeyd olunduğundan geriyə hesab tutarlıdır
-- =====================================================================

begin;

create or replace function public.get_wallet_history(
  p_filter text default 'all',          -- 'all' | 'earned' | 'spent'
  p_from   timestamptz default null,
  p_to     timestamptz default null,   -- inclusive (günün sonuna qədər)
  p_limit  integer default 10,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user    uuid := auth.uid();
  v_balance integer;
begin
  if v_user is null then
    raise exception 'Giriş tələb olunur';
  end if;

  if p_filter not in ('all','earned','spent') then
    p_filter := 'all';
  end if;

  p_limit  := greatest(least(coalesce(p_limit, 10), 50), 1);
  p_offset := greatest(coalesce(p_offset, 0), 0);

  select credit_balance into v_balance
    from public.profiles where id = v_user;

  -- Səhifə sətirləri (yeni → köhnə) + hər sətir üçün "sonrakı cəm":
  -- balance_after = cari_balans + bu əməliyyatdan SONRA olanların cəmi
  create temp table _page on commit drop as
  select ct.id, ct.amount, ct.type, ct.note, ct.created_at,
         coalesce((
           select sum(ct2.amount)
             from public.credit_transactions ct2
            where ct2.user_id = v_user
              and (ct2.created_at > ct.created_at
                   or (ct2.created_at = ct.created_at and ct2.id > ct.id))
         ), 0) + coalesce(v_balance, 0) as balance_after,
         (
           select sk.name
             from public.lesson_requests lr
             join public.skills sk on sk.id = lr.skill_id
            where lr.id = ct.lesson_request_id
         ) as skill_name
    from public.credit_transactions ct
   where ct.user_id = v_user
     and (p_from is null or ct.created_at >= p_from)
     and (p_to   is null or ct.created_at <= p_to)
     and (p_filter = 'all'
          or (p_filter = 'earned' and ct.amount > 0)
          or (p_filter = 'spent'  and ct.amount < 0))
   order by ct.created_at desc, ct.id desc
   limit p_limit offset p_offset;

  return (
    select jsonb_build_object(
      'total', count(*)::integer,
      'balance', v_balance,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id,
                 'amount', p.amount,
                 'type', p.type,
                 'note', p.note,
                 'createdAt', p.created_at,
                 'skillName', p.skill_name,
                 'balanceBefore', p.balance_after - p.amount,
                 'balanceAfter', p.balance_after
               ) order by p.created_at desc, p.id desc)
          from _page p
      ), '[]'::jsonb)
    )
      from public.credit_transactions ct
     where ct.user_id = v_user
       and (p_from is null or ct.created_at >= p_from)
       and (p_to   is null or ct.created_at <= p_to)
       and (p_filter = 'all'
            or (p_filter = 'earned' and ct.amount > 0)
            or (p_filter = 'spent'  and ct.amount < 0))
  );
end;
$function$;

revoke execute on function public.get_wallet_history(text, timestamptz, timestamptz, integer, integer)
  from public, anon;
grant execute on function public.get_wallet_history(text, timestamptz, timestamptz, integer, integer)
  to authenticated;

commit;

-- =====================================================================
-- TEST SSENARİLƏRİ:
-- 1. get_wallet_history('all', null, null, 10, 0) → ilk 10 + total + balance
-- 2. get_wallet_history('spent', '2026-01-01', '2026-01-31T23:59:59Z', 50, 0)
--    → yanvar xərcləri (end-date inclusive)
-- 3. İkinci səhifə: p_offset=10 → növbəti sətirlər
-- 4. Ən YENİ əməliyyatın balanceAfter = cari balans (tutarlılıq yoxlaması)
-- 5. Başqa istifadəçinin məlumatı → gəlməz (user_id = auth.uid())
-- 6. p_filter='earned' → yalnız amount > 0
-- =====================================================================
