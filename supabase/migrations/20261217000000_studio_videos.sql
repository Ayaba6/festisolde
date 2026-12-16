-- =====================================================================
-- Studio pub : journal des vidéos créées (modèle, format, filigrane)
-- À exécuter APRÈS 20261216000000_studio_pub.sql.
-- Permet à l'admin de voir les modèles les plus utilisés et les boutiques
-- les plus actives (carte « Vidéos créées » de l'onglet Studio pub).
-- =====================================================================

begin;

create table if not exists public.studio_videos (
  id         bigint generated always as identity primary key,
  store_id   uuid not null references public.stores(id) on delete cascade,
  template   text not null default 'inconnu',
  format     text,
  clean      boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists studio_videos_created_idx on public.studio_videos(created_at desc);
create index if not exists studio_videos_store_idx on public.studio_videos(store_id, created_at desc);

alter table public.studio_videos enable row level security;
-- Aucune politique : lecture et écriture uniquement via les fonctions ci-dessous.

-- Remplace studio_use_video(boolean) : enregistre aussi le modèle et le format
drop function if exists public.studio_use_video(boolean);

create or replace function public.studio_use_video(p_clean boolean, p_template text default null, p_format text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a studio_accounts;
  v_clean boolean := false;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;

  insert into studio_accounts (store_id) values (v_store) on conflict (store_id) do nothing;
  select * into a from studio_accounts where store_id = v_store for update;

  if p_clean then
    if a.pro_until > now() then
      v_clean := true;
    elsif a.credits > 0 then
      a.credits := a.credits - 1;
      v_clean := true;
    end if;
  end if;

  update studio_accounts
     set credits = a.credits, videos_made = videos_made + 1, updated_at = now()
   where store_id = v_store;

  insert into studio_videos (store_id, template, format, clean)
  values (v_store, coalesce(nullif(left(p_template, 30), ''), 'inconnu'), left(p_format, 20), v_clean);

  return jsonb_build_object('clean', v_clean, 'credits', a.credits, 'pro', coalesce(a.pro_until > now(), false));
end $$;

-- Détail des vidéos pour l'admin
create or replace function public.admin_studio_videos()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  return jsonb_build_object(
    'total',      (select coalesce(sum(videos_made), 0) from studio_accounts),
    'tracked',    (select count(*) from studio_videos),
    'last_30d',   (select count(*) from studio_videos where created_at >= now() - interval '30 days'),
    'clean',      (select count(*) from studio_videos where clean),
    'templates',  coalesce((
      select jsonb_agg(t order by t.count desc)
        from (select template, count(*)::int as count,
                     count(*) filter (where created_at >= now() - interval '30 days')::int as last_30d
                from studio_videos group by template) t), '[]'::jsonb),
    'formats',    coalesce((
      select jsonb_agg(f order by f.count desc)
        from (select coalesce(format, 'inconnu') as format, count(*)::int as count
                from studio_videos group by 1) f), '[]'::jsonb),
    'stores',     coalesce((
      select jsonb_agg(s order by s.count desc)
        from (select v.store_id, st.name, count(*)::int as count, max(v.created_at) as last_at
                from studio_videos v join stores st on st.id = v.store_id
               group by v.store_id, st.name
               order by count(*) desc limit 10) s), '[]'::jsonb),
    'recent',     coalesce((
      select jsonb_agg(r order by r.created_at desc)
        from (select v.created_at, v.template, v.format, v.clean, st.name as store_name, v.store_id
                from studio_videos v join stores st on st.id = v.store_id
               order by v.created_at desc limit 20) r), '[]'::jsonb)
  );
end $$;

revoke execute on function public.studio_use_video(boolean, text, text) from public, anon;
revoke execute on function public.admin_studio_videos() from public, anon;
grant execute on function public.studio_use_video(boolean, text, text) to authenticated;
grant execute on function public.admin_studio_videos() to authenticated;

commit;
