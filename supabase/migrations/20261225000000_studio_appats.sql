-- =====================================================================
-- FestiSolde — Studio pub : donner envie de passer Pro
-- ---------------------------------------------------------------------
-- 1. Cadeau de bienvenue : 1 crédit (une vidéo Pro sans filigrane) offert
--    une seule fois par boutique, à la première ouverture du Studio.
-- 2. Version d'essai : un modèle Pro peut être exporté sans abonnement,
--    avec le filigrane « Version d'essai » (ajouté par l'appli).
-- 3. Offre de lancement : 1er mois Pro à 1 000 F au lieu de 2 000 F,
--    pendant 7 jours après la première ouverture du Studio,
--    tant que la boutique n'a jamais demandé la formule Pro.
-- À exécuter dans le SQL Editor, après 20261224000000_studio_modeles.sql.
-- =====================================================================

begin;

alter table public.studio_accounts add column if not exists welcome_at timestamptz;

create or replace function public.studio_prices()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'unit', 250, 'pro', 2000, 'pro_days', 30,
    'pro_launch', 1000, 'launch_days', 7, 'welcome_credits', 1
  );
$$;

-- Fin de l'offre de lancement pour une boutique (null si elle n'y a pas droit)
create or replace function public._studio_launch_until(p_store uuid)
returns timestamptz
language sql stable security definer
set search_path = public
as $$
  select a.welcome_at + make_interval(days => (studio_prices()->>'launch_days')::int)
    from studio_accounts a
   where a.store_id = p_store
     and a.welcome_at is not null
     and a.welcome_at + make_interval(days => (studio_prices()->>'launch_days')::int) > now()
     and not exists (select 1 from studio_requests r
                      where r.store_id = p_store and r.plan = 'pro' and r.status <> 'rejete');
$$;
revoke execute on function public._studio_launch_until(uuid) from public, anon, authenticated;

-- État du Studio : attribue aussi le cadeau de bienvenue (une seule fois)
drop function if exists public.studio_status();
create function public.studio_status()
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a studio_accounts;
  v_gift boolean := false;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;

  insert into studio_accounts (store_id) values (v_store) on conflict (store_id) do nothing;
  select * into a from studio_accounts where store_id = v_store for update;
  if a.welcome_at is null then
    update studio_accounts
       set welcome_at = now(),
           credits = credits + (studio_prices()->>'welcome_credits')::int,
           updated_at = now()
     where store_id = v_store
     returning * into a;
    v_gift := true;
  end if;

  return jsonb_build_object(
    'credits',      a.credits,
    'pro_until',    a.pro_until,
    'pro',          coalesce(a.pro_until > now(), false),
    'videos_made',  a.videos_made,
    'prices',       studio_prices(),
    'welcome',      v_gift,
    'launch_until', _studio_launch_until(v_store),
    'pending',      coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'plan', plan, 'quantity', quantity, 'amount', amount, 'created_at', created_at) order by created_at desc)
        from studio_requests where store_id = v_store and status = 'en_attente'
    ), '[]'::jsonb)
  );
end $$;

-- Demande d'achat : prix de lancement appliqué au premier mois si la boutique y a droit
create or replace function public.studio_request(p_plan text, p_quantity integer)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  v_prices jsonb := studio_prices();
  v_amount integer;
  v_launch boolean := false;
  r studio_requests;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  if p_plan not in ('unite', 'pro') or p_quantity is null or p_quantity < 1
     or (p_plan = 'unite' and p_quantity > 100) or (p_plan = 'pro' and p_quantity > 12) then
    raise exception 'Demande invalide.';
  end if;
  if (select count(*) from studio_requests where store_id = v_store and status = 'en_attente') >= 5 then
    raise exception 'Vous avez déjà 5 demandes en attente. Patientez qu''elles soient traitées.';
  end if;

  if p_plan = 'unite' then
    v_amount := (v_prices->>'unit')::int * p_quantity;
  else
    v_launch := _studio_launch_until(v_store) is not null;
    v_amount := (v_prices->>'pro')::int * p_quantity
              - case when v_launch then (v_prices->>'pro')::int - (v_prices->>'pro_launch')::int else 0 end;
  end if;

  insert into studio_requests (store_id, plan, quantity, amount)
  values (v_store, p_plan, p_quantity, v_amount)
  returning * into r;

  return jsonb_build_object('id', r.id, 'plan', r.plan, 'quantity', r.quantity, 'amount', r.amount,
                            'created_at', r.created_at, 'launch', v_launch);
end $$;

-- Export vidéo : un modèle Pro sans droits passe en version d'essai (filigrane) au lieu d'être refusé
create or replace function public.studio_use_video(p_clean boolean, p_template text default null, p_format text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a studio_accounts;
  v_clean boolean := false;
  v_trial boolean := false;
  v_premium boolean := coalesce(p_template, '') <> all (studio_free_templates());
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;

  insert into studio_accounts (store_id) values (v_store) on conflict (store_id) do nothing;
  select * into a from studio_accounts where store_id = v_store for update;

  -- Modèle réservé : formule Pro, ou 1 crédit (vidéo sans filigrane), sinon version d'essai
  if v_premium and not coalesce(a.pro_until > now(), false) then
    if a.credits < 1 then
      v_trial := true;
      p_clean := false;
    else
      p_clean := true;
    end if;
  end if;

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

  return jsonb_build_object('clean', v_clean, 'trial', v_trial, 'credits', a.credits,
                            'pro', coalesce(a.pro_until > now(), false));
end $$;

revoke execute on function public.studio_status() from public, anon;
grant execute on function public.studio_status() to authenticated;
revoke execute on function public.studio_request(text, integer) from public, anon;
grant execute on function public.studio_request(text, integer) to authenticated;
revoke execute on function public.studio_use_video(boolean, text, text) from public, anon;
grant execute on function public.studio_use_video(boolean, text, text) to authenticated;

commit;
