-- =====================================================================
-- FestiSolde — Studio pub (vidéos promo des vendeurs)
-- ---------------------------------------------------------------------
-- À exécuter APRÈS 20261121000000_admin_pilotage.sql.
--
-- Gratuit : vidéos avec filigrane « Créé avec FestiSolde Studio ».
-- Payant (sur demande, paiement Mobile Money vérifié par l'admin) :
--   - à l'unité : 250 F par vidéo sans filigrane (crédits) ;
--   - Pro       : 2 000 F pour 30 jours de vidéos illimitées sans filigrane.
--
-- Sécurité : aucune écriture directe dans les tables. Le vendeur demande
-- (studio_request) et consomme (studio_use_video) ; seul l'admin valide
-- (admin_studio_decide). Les prix sont fixés ici, jamais par le navigateur.
-- =====================================================================

begin;

-- Prix (une seule source de vérité, lue aussi par l'appli)
create or replace function public.studio_prices()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object('unit', 250, 'pro', 2000, 'pro_days', 30);
$$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.studio_accounts (
  store_id    uuid primary key references public.stores(id) on delete cascade,
  credits     integer not null default 0 check (credits >= 0),
  pro_until   timestamptz,
  videos_made integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists public.studio_requests (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  plan        text not null check (plan in ('unite', 'pro')),
  quantity    integer not null check (quantity between 1 and 100),
  amount      integer not null check (amount >= 0),
  status      text not null default 'en_attente' check (status in ('en_attente', 'valide', 'rejete')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users(id)
);
create index if not exists studio_requests_status_idx on public.studio_requests(status, created_at desc);
create index if not exists studio_requests_store_idx on public.studio_requests(store_id, created_at desc);

alter table public.studio_accounts enable row level security;
alter table public.studio_requests enable row level security;

drop policy if exists "studio_accounts: lecture par le vendeur ou l'admin" on public.studio_accounts;
create policy "studio_accounts: lecture par le vendeur ou l'admin"
  on public.studio_accounts for select to authenticated
  using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()));

drop policy if exists "studio_requests: lecture par le vendeur ou l'admin" on public.studio_requests;
create policy "studio_requests: lecture par le vendeur ou l'admin"
  on public.studio_requests for select to authenticated
  using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()));
-- Aucune écriture directe : uniquement via les fonctions ci-dessous.

-- ---------------------------------------------------------------------
-- Côté vendeur
-- ---------------------------------------------------------------------

-- Boutique de l'utilisateur connecté
create or replace function public._studio_store()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select id from stores where owner_id = auth.uid() order by created_at limit 1;
$$;
revoke execute on function public._studio_store() from public, anon, authenticated;

-- État du Studio pour le vendeur connecté
create or replace function public.studio_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a studio_accounts;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  select * into a from studio_accounts where store_id = v_store;
  return jsonb_build_object(
    'credits',     coalesce(a.credits, 0),
    'pro_until',   a.pro_until,
    'pro',         coalesce(a.pro_until > now(), false),
    'videos_made', coalesce(a.videos_made, 0),
    'prices',      studio_prices(),
    'pending',     coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'plan', plan, 'quantity', quantity, 'amount', amount, 'created_at', created_at) order by created_at desc)
        from studio_requests where store_id = v_store and status = 'en_attente'
    ), '[]'::jsonb)
  );
end $$;

-- Demande d'achat (à payer par Mobile Money, puis validée par l'admin)
--   p_plan = 'unite' : p_quantity vidéos ; 'pro' : p_quantity périodes de 30 jours
create or replace function public.studio_request(p_plan text, p_quantity integer)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  v_prices jsonb := studio_prices();
  v_amount integer;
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

  v_amount := case p_plan
    when 'unite' then (v_prices->>'unit')::int * p_quantity
    else (v_prices->>'pro')::int * p_quantity
  end;

  insert into studio_requests (store_id, plan, quantity, amount)
  values (v_store, p_plan, p_quantity, v_amount)
  returning * into r;

  return jsonb_build_object('id', r.id, 'plan', r.plan, 'quantity', r.quantity, 'amount', r.amount, 'created_at', r.created_at);
end $$;

-- Appelée au lancement d'un export vidéo.
--   p_clean = true : sans filigrane (formule Pro active, sinon 1 crédit est consommé).
--   Retourne { clean, credits, pro } ; clean = false si aucun droit.
create or replace function public.studio_use_video(p_clean boolean)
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

  return jsonb_build_object('clean', v_clean, 'credits', a.credits, 'pro', coalesce(a.pro_until > now(), false));
end $$;

-- ---------------------------------------------------------------------
-- Côté admin
-- ---------------------------------------------------------------------

-- Valider (après réception du dépôt) ou refuser une demande
create or replace function public.admin_studio_decide(p_id uuid, p_decision text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r studio_requests;
  v_days integer := (studio_prices()->>'pro_days')::int;
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_decision not in ('valide', 'rejete') then
    raise exception 'Décision invalide.';
  end if;

  select * into r from studio_requests where id = p_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if r.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  if p_decision = 'valide' then
    insert into studio_accounts (store_id) values (r.store_id) on conflict (store_id) do nothing;
    if r.plan = 'unite' then
      update studio_accounts set credits = credits + r.quantity, updated_at = now() where store_id = r.store_id;
    else
      update studio_accounts
         set pro_until = greatest(coalesce(pro_until, now()), now()) + make_interval(days => v_days * r.quantity),
             updated_at = now()
       where store_id = r.store_id;
    end if;
  end if;

  update studio_requests
     set status = p_decision, decided_at = now(), decided_by = auth.uid()
   where id = p_id;
end $$;

-- Chiffres du Studio pour le tableau de bord admin
create or replace function public.admin_studio_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  return jsonb_build_object(
    'revenue_month', (select coalesce(sum(amount), 0) from studio_requests where status = 'valide' and decided_at >= date_trunc('month', now())),
    'revenue_total', (select coalesce(sum(amount), 0) from studio_requests where status = 'valide'),
    'pro_active',    (select count(*) from studio_accounts where pro_until > now()),
    'videos_made',   (select coalesce(sum(videos_made), 0) from studio_accounts),
    'pending',       (select count(*) from studio_requests where status = 'en_attente')
  );
end $$;

revoke execute on function public.studio_status() from public, anon;
revoke execute on function public.studio_request(text, integer) from public, anon;
revoke execute on function public.studio_use_video(boolean) from public, anon;
revoke execute on function public.admin_studio_decide(uuid, text) from public, anon;
revoke execute on function public.admin_studio_stats() from public, anon;
grant execute on function public.studio_prices() to anon, authenticated;
grant execute on function public.studio_status() to authenticated;
grant execute on function public.studio_request(text, integer) to authenticated;
grant execute on function public.studio_use_video(boolean) to authenticated;
grant execute on function public.admin_studio_decide(uuid, text) to authenticated;
grant execute on function public.admin_studio_stats() to authenticated;

-- Mise à jour en direct du compteur de demandes dans l'admin
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'studio_requests') then
    alter publication supabase_realtime add table public.studio_requests;
  end if;
end $$;

commit;
