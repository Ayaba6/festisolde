-- =====================================================================
-- FestiSolde — Nombre d'articles en ligne par boutique
-- ---------------------------------------------------------------------
-- Gratuit : 15 articles en ligne. Boutique+ : 50 articles (5 000 F/an).
-- Boutique illimitée : sans limite (15 000 F/an). L'admin peut ajouter un
-- bonus d'articles à une boutique (partenaire, gagnant du festival…).
--
-- - Un article peut être masqué : il disparaît du site, ne compte pas dans
--   la limite et peut être remis en ligne plus tard.
-- - Les boutiques déjà au-dessus de la limite gardent tout ; elles ne peuvent
--   simplement plus ajouter (ou remettre en ligne) d'article.
-- - Forfait expiré : rien n'est masqué, l'ajout est bloqué au-delà de 15.
-- À exécuter dans le SQL Editor, après 20261227000000_admin_sans_boutique.sql.
-- =====================================================================

begin;

create or replace function public.catalog_prices()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'free',     15,
    'plus',     jsonb_build_object('limit', 50, 'year', 5000),
    'illimite', jsonb_build_object('limit', null, 'year', 15000)
  );
$$;
grant execute on function public.catalog_prices() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Articles masqués
-- ---------------------------------------------------------------------
alter table public.products add column if not exists is_hidden boolean not null default false;
create index if not exists products_store_visible_idx on public.products(store_id) where not is_hidden;

drop policy if exists "products: lecture publique (boutiques actives)" on public.products;
create policy "products: lecture publique (boutiques actives)"
  on public.products for select
  using (
    public.is_admin()
    or store_id in (select id from public.stores where owner_id = auth.uid())
    or (not is_hidden and store_id in (select id from public.stores where coalesce(status, 'active') <> 'hidden'))
  );

-- Un article masqué ne peut pas être commandé en ligne (panier resté ouvert)
create or replace function public.orders_hidden_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare v_name text;
begin
  select p.name into v_name
    from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) it
    join products p on p.id = nullif(it ->> 'id', '')::uuid
   where p.is_hidden
   limit 1;
  if v_name is not null then
    raise exception 'Un article du panier n''est plus disponible ("%").', v_name;
  end if;
  return new;
exception when invalid_text_representation then
  return new;
end $$;
revoke execute on function public.orders_hidden_guard() from public, anon, authenticated;

drop trigger if exists orders_hidden_guard on public.orders;
create trigger orders_hidden_guard
  before insert on public.orders
  for each row execute function public.orders_hidden_guard();

-- ---------------------------------------------------------------------
-- Forfaits
-- ---------------------------------------------------------------------
create table if not exists public.catalog_accounts (
  store_id     uuid primary key references public.stores(id) on delete cascade,
  plan         text check (plan in ('plus', 'illimite')),
  active_until timestamptz,
  bonus        integer not null default 0 check (bonus between 0 and 10000),
  updated_at   timestamptz not null default now()
);

create table if not exists public.catalog_requests (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  plan        text not null check (plan in ('plus', 'illimite')),
  years       integer not null check (years between 1 and 3),
  amount      integer not null check (amount >= 0),
  status      text not null default 'en_attente' check (status in ('en_attente', 'valide', 'rejete')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users(id)
);
create index if not exists catalog_requests_status_idx on public.catalog_requests(status, created_at desc);
create index if not exists catalog_requests_store_idx on public.catalog_requests(store_id, created_at desc);

alter table public.catalog_accounts enable row level security;
alter table public.catalog_requests enable row level security;

drop policy if exists "catalog_accounts: lecture par le vendeur ou l'admin" on public.catalog_accounts;
create policy "catalog_accounts: lecture par le vendeur ou l'admin" on public.catalog_accounts for select to authenticated
  using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()));
drop policy if exists "catalog_requests: lecture par le vendeur ou l'admin" on public.catalog_requests;
create policy "catalog_requests: lecture par le vendeur ou l'admin" on public.catalog_requests for select to authenticated
  using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()));
-- Aucune écriture directe : uniquement via les fonctions ci-dessous.

-- Forfait en cours : 'plus', 'illimite' ou 'gratuit'
create or replace function public._catalog_plan(p_store uuid)
returns text
language sql stable security definer
set search_path = public
as $$
  select coalesce((select plan from catalog_accounts where store_id = p_store and active_until > now()), 'gratuit');
$$;

-- Nombre d'articles en ligne autorisés (null = illimité)
create or replace function public._catalog_limit(p_store uuid)
returns integer
language sql stable security definer
set search_path = public
as $$
  select case _catalog_plan(p_store)
           when 'illimite' then null
           when 'plus' then (catalog_prices() -> 'plus' ->> 'limit')::int
           else (catalog_prices() ->> 'free')::int
         end
         + coalesce((select bonus from catalog_accounts where store_id = p_store), 0);
$$;
revoke execute on function public._catalog_plan(uuid) from public, anon, authenticated;
revoke execute on function public._catalog_limit(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- La limite, vérifiée en base (ajout ou remise en ligne d'un article)
-- ---------------------------------------------------------------------
create or replace function public.products_limit_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_used  integer;
begin
  if is_trusted_context() or is_admin() or new.is_hidden then
    return new;
  end if;
  if tg_op = 'UPDATE' and not old.is_hidden and old.store_id = new.store_id then
    return new;   -- déjà en ligne : simple modification
  end if;
  v_limit := _catalog_limit(new.store_id);
  if v_limit is null then
    return new;
  end if;
  perform 1 from stores where id = new.store_id for update;   -- deux ajouts en même temps
  select count(*) into v_used from products where store_id = new.store_id and not is_hidden and id <> new.id;
  if v_used >= v_limit then
    raise exception 'Limite atteinte : votre boutique peut avoir % articles en ligne. Masquez un article ou passez à un forfait supérieur.', v_limit;
  end if;
  return new;
end $$;
revoke execute on function public.products_limit_guard() from public, anon, authenticated;

drop trigger if exists products_limit_guard on public.products;
create trigger products_limit_guard
  before insert or update of is_hidden, store_id on public.products
  for each row execute function public.products_limit_guard();

-- ---------------------------------------------------------------------
-- Côté vendeur
-- ---------------------------------------------------------------------
create or replace function public.catalog_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a catalog_accounts;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  select * into a from catalog_accounts where store_id = v_store;
  return jsonb_build_object(
    'plan',         _catalog_plan(v_store),
    'limit',        _catalog_limit(v_store),
    'bonus',        coalesce(a.bonus, 0),
    'used',         (select count(*) from products where store_id = v_store and not is_hidden),
    'hidden',       (select count(*) from products where store_id = v_store and is_hidden),
    'last_plan',    a.plan,
    'active_until', a.active_until,
    'prices',       catalog_prices(),
    'pending',      coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'plan', plan, 'years', years, 'amount', amount, 'created_at', created_at) order by created_at desc)
        from catalog_requests where store_id = v_store and status = 'en_attente'
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.catalog_request(p_plan text, p_years integer)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  r catalog_requests;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  if p_plan not in ('plus', 'illimite') then
    raise exception 'Forfait invalide.';
  end if;
  if p_years is null or p_years not between 1 and 3 then
    raise exception 'Durée invalide.';
  end if;
  if p_plan = 'plus' and _catalog_plan(v_store) = 'illimite' then
    raise exception 'Vous avez déjà la Boutique illimitée.';
  end if;
  if (select count(*) from catalog_requests where store_id = v_store and status = 'en_attente') >= 3 then
    raise exception 'Vous avez déjà des demandes en attente. Patientez qu''elles soient traitées.';
  end if;
  insert into catalog_requests (store_id, plan, years, amount)
  values (v_store, p_plan, p_years, (catalog_prices() -> p_plan ->> 'year')::int * p_years)
  returning * into r;
  return jsonb_build_object('id', r.id, 'plan', r.plan, 'years', r.years, 'amount', r.amount, 'created_at', r.created_at);
end $$;

-- ---------------------------------------------------------------------
-- Côté admin
-- ---------------------------------------------------------------------
-- Valider : même forfait = prolongation ; Boutique+ -> illimitée = le temps
-- restant de Boutique+ est converti au prorata (5 000 / 15 000).
create or replace function public.admin_catalog_decide(p_id uuid, p_decision text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r catalog_requests;
  a catalog_accounts;
  v_left interval := interval '0';
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_decision not in ('valide', 'rejete') then
    raise exception 'Décision invalide.';
  end if;
  select * into r from catalog_requests where id = p_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if r.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;
  if p_decision = 'valide' then
    insert into catalog_accounts (store_id) values (r.store_id) on conflict (store_id) do nothing;
    select * into a from catalog_accounts where store_id = r.store_id for update;
    if a.active_until > now() then
      if a.plan = r.plan then
        v_left := a.active_until - now();
      elsif a.plan = 'plus' and r.plan = 'illimite' then
        v_left := (a.active_until - now())
                  * ((catalog_prices() -> 'plus' ->> 'year')::numeric / (catalog_prices() -> 'illimite' ->> 'year')::numeric);
      elsif a.plan = 'illimite' and r.plan = 'plus' then
        raise exception 'Cette boutique a déjà la Boutique illimitée : refusez cette demande.';
      end if;
    end if;
    update catalog_accounts
       set plan = r.plan,
           active_until = now() + v_left + make_interval(years => r.years),
           updated_at = now()
     where store_id = r.store_id;
  end if;
  update catalog_requests set status = p_decision, decided_at = now(), decided_by = auth.uid() where id = p_id;
end $$;

create or replace function public.admin_catalog_set_bonus(p_store uuid, p_bonus integer)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_bonus is null or p_bonus not between 0 and 10000 then
    raise exception 'Bonus invalide (0 à 10 000).';
  end if;
  insert into catalog_accounts (store_id, bonus) values (p_store, p_bonus)
  on conflict (store_id) do update set bonus = excluded.bonus, updated_at = now();
end $$;

create or replace function public.admin_catalog_store(p_store uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare a catalog_accounts;
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  select * into a from catalog_accounts where store_id = p_store;
  return jsonb_build_object(
    'plan',         _catalog_plan(p_store),
    'limit',        _catalog_limit(p_store),
    'bonus',        coalesce(a.bonus, 0),
    'active_until', a.active_until,
    'used',         (select count(*) from products where store_id = p_store and not is_hidden),
    'hidden',       (select count(*) from products where store_id = p_store and is_hidden)
  );
end $$;

create or replace function public.admin_catalog_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  return jsonb_build_object(
    'revenue_month', (select coalesce(sum(amount), 0) from catalog_requests where status = 'valide' and decided_at >= date_trunc('month', now())),
    'revenue_total', (select coalesce(sum(amount), 0) from catalog_requests where status = 'valide'),
    'plus',          (select count(*) from catalog_accounts where plan = 'plus' and active_until > now()),
    'illimite',      (select count(*) from catalog_accounts where plan = 'illimite' and active_until > now()),
    'at_limit',      (select count(*) from stores s
                       where _catalog_limit(s.id) is not null
                         and (select count(*) from products p where p.store_id = s.id and not p.is_hidden) >= _catalog_limit(s.id)),
    'pending',       (select count(*) from catalog_requests where status = 'en_attente')
  );
end $$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke execute on function public.catalog_status() from public, anon;
revoke execute on function public.catalog_request(text, integer) from public, anon;
revoke execute on function public.admin_catalog_decide(uuid, text) from public, anon;
revoke execute on function public.admin_catalog_set_bonus(uuid, integer) from public, anon;
revoke execute on function public.admin_catalog_store(uuid) from public, anon;
revoke execute on function public.admin_catalog_stats() from public, anon;
grant execute on function public.catalog_status() to authenticated;
grant execute on function public.catalog_request(text, integer) to authenticated;
grant execute on function public.admin_catalog_decide(uuid, text) to authenticated;
grant execute on function public.admin_catalog_set_bonus(uuid, integer) to authenticated;
grant execute on function public.admin_catalog_store(uuid) to authenticated;
grant execute on function public.admin_catalog_stats() to authenticated;

-- Compteur de demandes en direct dans l'admin
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'catalog_requests') then
    alter publication supabase_realtime add table public.catalog_requests;
  end if;
end $$;

commit;
