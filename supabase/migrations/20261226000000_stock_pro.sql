-- =====================================================================
-- FestiSolde — Module « Stock Pro » (10 000 F / an, 30 jours d'essai)
-- ---------------------------------------------------------------------
-- La gestion de stock de base reste gratuite (quantité, baisse automatique,
-- alertes). Stock Pro ajoute : prix d'achat et marge, valeur du stock,
-- réceptions de marchandise (coût moyen), pertes, inventaire, seuils
-- d'alerte par produit et l'historique de tous les mouvements.
--
-- - L'historique est tenu pour toutes les boutiques (trigger sur products),
--   pour qu'il soit déjà rempli quand le vendeur s'abonne.
-- - Les prix d'achat sont dans une table à part (product_costs), lisible
--   seulement par le vendeur : la table products est publique.
-- - Abonnement expiré : les données restent visibles, en lecture seule.
-- À exécuter dans le SQL Editor, après 20261225000000_studio_appats.sql.
-- =====================================================================

begin;

create or replace function public.stock_prices()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object('year', 10000, 'trial_days', 30);
$$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.stock_accounts (
  store_id      uuid primary key references public.stores(id) on delete cascade,
  enabled       boolean not null default false,   -- le vendeur affiche ou masque le module
  active_until  timestamptz,                      -- fin de l'essai ou de l'abonnement
  trial_used_at timestamptz,
  updated_at    timestamptz not null default now()
);

create table if not exists public.stock_requests (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  years       integer not null check (years between 1 and 3),
  amount      integer not null check (amount >= 0),
  status      text not null default 'en_attente' check (status in ('en_attente', 'valide', 'rejete')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users(id)
);
create index if not exists stock_requests_status_idx on public.stock_requests(status, created_at desc);
create index if not exists stock_requests_store_idx on public.stock_requests(store_id, created_at desc);

create table if not exists public.product_costs (
  product_id      uuid primary key references public.products(id) on delete cascade,
  store_id        uuid not null references public.stores(id) on delete cascade,
  cost_price      numeric check (cost_price is null or cost_price >= 0),
  alert_threshold integer check (alert_threshold is null or alert_threshold between 0 and 100000),
  updated_at      timestamptz not null default now()
);
create index if not exists product_costs_store_idx on public.product_costs(store_id);

create table if not exists public.stock_movements (
  id           bigint generated always as identity primary key,
  store_id     uuid not null references public.stores(id) on delete cascade,
  product_id   uuid references public.products(id) on delete set null,
  product_name text,
  delta        integer not null,
  stock_after  integer,
  reason       text not null check (reason in ('creation', 'commande', 'annulation', 'caisse', 'annulation_caisse',
                                               'reception', 'perte', 'inventaire', 'ajustement')),
  note         text,
  unit_cost    numeric,
  supplier     text,
  created_by   uuid,
  created_at   timestamptz not null default now()
);
create index if not exists stock_movements_store_idx on public.stock_movements(store_id, created_at desc);
create index if not exists stock_movements_product_idx on public.stock_movements(product_id, created_at desc);

alter table public.stock_accounts  enable row level security;
alter table public.stock_requests  enable row level security;
alter table public.product_costs   enable row level security;
alter table public.stock_movements enable row level security;

do $$
declare t text;
begin
  foreach t in array array['stock_accounts', 'stock_requests', 'product_costs', 'stock_movements'] loop
    execute format('drop policy if exists "%s: lecture par le vendeur ou l''admin" on public.%I', t, t);
    execute format(
      'create policy "%s: lecture par le vendeur ou l''admin" on public.%I for select to authenticated
         using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()))', t, t);
  end loop;
end $$;
-- Aucune écriture directe : uniquement via les fonctions ci-dessous.

-- ---------------------------------------------------------------------
-- Historique automatique des mouvements
-- ---------------------------------------------------------------------
-- Trigger différé (exécuté en fin de transaction) : à ce moment la commande ou
-- la vente au comptoir qui a fait bouger le stock existe, on peut donc en
-- déduire la raison. Les fonctions Stock Pro précisent la leur via
-- set_config('festisolde.stock_reason', …, true).
create or replace function public._stock_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_delta    integer;
  v_reason   text;
  v_note     text;
  v_cost     numeric;
  v_supplier text;
  v_xid      bigint := txid_current() % 4294967296;
begin
  if tg_op = 'INSERT' then
    if coalesce(new.stock_quantity, 0) = 0 then return null; end if;
    v_delta := new.stock_quantity;
    v_reason := 'creation';
  else
    v_delta := coalesce(new.stock_quantity, 0) - coalesce(old.stock_quantity, 0);
    if v_delta = 0 then return null; end if;
    v_reason := nullif(current_setting('festisolde.stock_reason', true), '');
    if v_reason is not null then
      v_note     := nullif(current_setting('festisolde.stock_note', true), '');
      v_cost     := nullif(current_setting('festisolde.stock_cost', true), '')::numeric;
      v_supplier := nullif(current_setting('festisolde.stock_supplier', true), '');
    elsif exists (select 1 from store_sales s where s.store_id = new.store_id and s.xmin::text::bigint = v_xid) then
      v_reason := case when v_delta < 0 then 'caisse' else 'annulation_caisse' end;
    elsif exists (select 1 from orders o where o.store_id = new.store_id and o.xmin::text::bigint = v_xid) then
      v_reason := case when v_delta < 0 then 'commande' else 'annulation' end;
    else
      v_reason := 'ajustement';
    end if;
  end if;

  insert into stock_movements (store_id, product_id, product_name, delta, stock_after, reason, note, unit_cost, supplier, created_by)
  values (new.store_id, new.id, left(new.name, 120), v_delta, new.stock_quantity, v_reason, left(v_note, 200), v_cost, left(v_supplier, 80), auth.uid());
  return null;
end $$;
revoke execute on function public._stock_log() from public, anon, authenticated;

drop trigger if exists products_stock_log on public.products;
create constraint trigger products_stock_log
  after insert or update of stock_quantity on public.products
  deferrable initially deferred
  for each row execute function public._stock_log();

-- ---------------------------------------------------------------------
-- Outils internes
-- ---------------------------------------------------------------------
create or replace function public._stock_active(p_store uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select active_until > now() from stock_accounts where store_id = p_store), false);
$$;
revoke execute on function public._stock_active(uuid) from public, anon, authenticated;

-- Boutique du vendeur connecté, avec un abonnement Stock Pro actif
create or replace function public._stock_require()
returns uuid
language plpgsql stable security definer
set search_path = public
as $$
declare v_store uuid := _studio_store();
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  if not _stock_active(v_store) then
    raise exception 'Votre accès Stock Pro a expiré. Renouvelez-le pour continuer : vos données sont conservées.';
  end if;
  return v_store;
end $$;
revoke execute on function public._stock_require() from public, anon, authenticated;

-- Produit de la boutique, verrouillé
create or replace function public._stock_product(p_store uuid, p_product uuid)
returns products
language plpgsql security definer
set search_path = public
as $$
declare p products;
begin
  select * into p from products where id = p_product and store_id = p_store for update;
  if not found then
    raise exception 'Produit introuvable.';
  end if;
  return p;
end $$;
revoke execute on function public._stock_product(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Abonnement (côté vendeur)
-- ---------------------------------------------------------------------
create or replace function public.stock_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a stock_accounts;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  select * into a from stock_accounts where store_id = v_store;
  return jsonb_build_object(
    'enabled',         coalesce(a.enabled, false),
    'active',          coalesce(a.active_until > now(), false),
    'active_until',    a.active_until,
    'trial_available', a.trial_used_at is null,
    'prices',          stock_prices(),
    'pending',         coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'years', years, 'amount', amount, 'created_at', created_at) order by created_at desc)
        from stock_requests where store_id = v_store and status = 'en_attente'
    ), '[]'::jsonb)
  );
end $$;

-- 30 jours d'essai, une seule fois par boutique
create or replace function public.stock_start_trial()
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a stock_accounts;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  insert into stock_accounts (store_id) values (v_store) on conflict (store_id) do nothing;
  select * into a from stock_accounts where store_id = v_store for update;
  if a.trial_used_at is not null then
    raise exception 'L''essai gratuit a déjà été utilisé. Abonnez-vous pour continuer.';
  end if;
  update stock_accounts
     set trial_used_at = now(),
         active_until  = greatest(coalesce(active_until, now()), now())
                         + make_interval(days => (stock_prices()->>'trial_days')::int),
         enabled       = true,
         updated_at    = now()
   where store_id = v_store;
  return stock_status();
end $$;

-- Afficher ou masquer le module (ne change rien à l'abonnement)
create or replace function public.stock_set_enabled(p_enabled boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare v_store uuid := _studio_store();
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  if p_enabled and not _stock_active(v_store) then
    raise exception 'Commencez l''essai gratuit ou abonnez-vous pour activer Stock Pro.';
  end if;
  insert into stock_accounts (store_id, enabled) values (v_store, coalesce(p_enabled, false))
  on conflict (store_id) do update set enabled = excluded.enabled, updated_at = now();
  return stock_status();
end $$;

-- Demande d'abonnement (à payer par Mobile Money, puis validée par l'admin)
create or replace function public.stock_request(p_years integer)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  r stock_requests;
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  if p_years is null or p_years not between 1 and 3 then
    raise exception 'Durée invalide.';
  end if;
  if (select count(*) from stock_requests where store_id = v_store and status = 'en_attente') >= 3 then
    raise exception 'Vous avez déjà des demandes en attente. Patientez qu''elles soient traitées.';
  end if;
  insert into stock_requests (store_id, years, amount)
  values (v_store, p_years, (stock_prices()->>'year')::int * p_years)
  returning * into r;
  return jsonb_build_object('id', r.id, 'years', r.years, 'amount', r.amount, 'created_at', r.created_at);
end $$;

-- ---------------------------------------------------------------------
-- Actions Stock Pro (abonnement actif requis)
-- ---------------------------------------------------------------------

-- Prix d'achat et seuil d'alerte d'un produit (null = non renseigné)
create or replace function public.stock_set_product(p_product uuid, p_cost numeric, p_threshold integer)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _stock_require();
  p products;
begin
  p := _stock_product(v_store, p_product);
  if p_cost is not null and (p_cost < 0 or p_cost > 1000000000) then
    raise exception 'Prix d''achat invalide.';
  end if;
  if p_threshold is not null and (p_threshold < 0 or p_threshold > 100000) then
    raise exception 'Seuil d''alerte invalide.';
  end if;
  insert into product_costs (product_id, store_id, cost_price, alert_threshold)
  values (p.id, v_store, p_cost, p_threshold)
  on conflict (product_id) do update
    set cost_price = excluded.cost_price, alert_threshold = excluded.alert_threshold, updated_at = now();
end $$;

-- Réception de marchandise : le stock augmente, le prix d'achat devient le coût moyen
create or replace function public.stock_receive(
  p_product uuid, p_quantity integer, p_unit_cost numeric default null,
  p_supplier text default null, p_note text default null
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _stock_require();
  p products;
  v_old_qty integer;
  v_old_cost numeric;
  v_cost numeric;
begin
  p := _stock_product(v_store, p_product);
  if p_quantity is null or p_quantity < 1 or p_quantity > 100000 then
    raise exception 'Quantité invalide.';
  end if;
  if p_unit_cost is not null and (p_unit_cost < 0 or p_unit_cost > 1000000000) then
    raise exception 'Prix d''achat invalide.';
  end if;

  v_old_qty := greatest(coalesce(p.stock_quantity, 0), 0);
  select cost_price into v_old_cost from product_costs where product_id = p.id;
  v_cost := case
    when p_unit_cost is null then v_old_cost
    when v_old_cost is null or v_old_qty = 0 then p_unit_cost
    else round((v_old_qty * v_old_cost + p_quantity * p_unit_cost) / (v_old_qty + p_quantity), 2)
  end;
  if v_cost is not null then
    insert into product_costs (product_id, store_id, cost_price)
    values (p.id, v_store, v_cost)
    on conflict (product_id) do update set cost_price = excluded.cost_price, updated_at = now();
  end if;

  perform set_config('festisolde.stock_reason', 'reception', true);
  perform set_config('festisolde.stock_note', coalesce(left(p_note, 200), ''), true);
  perform set_config('festisolde.stock_cost', coalesce(p_unit_cost::text, ''), true);
  perform set_config('festisolde.stock_supplier', coalesce(left(trim(p_supplier), 80), ''), true);
  update products set stock_quantity = v_old_qty + p_quantity where id = p.id;

  return jsonb_build_object('stock', v_old_qty + p_quantity, 'cost_price', v_cost);
end $$;

-- Perte, casse, vol, cadeau… : le stock baisse sans vente
create or replace function public.stock_loss(p_product uuid, p_quantity integer, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _stock_require();
  p products;
begin
  p := _stock_product(v_store, p_product);
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantité invalide.';
  end if;
  if coalesce(p.stock_quantity, 0) < p_quantity then
    raise exception 'Il ne reste que % article(s) de "%".', coalesce(p.stock_quantity, 0), p.name;
  end if;
  perform set_config('festisolde.stock_reason', 'perte', true);
  perform set_config('festisolde.stock_note', coalesce(left(p_note, 200), ''), true);
  perform set_config('festisolde.stock_cost', '', true);
  perform set_config('festisolde.stock_supplier', '', true);
  update products set stock_quantity = stock_quantity - p_quantity where id = p.id;
  return jsonb_build_object('stock', p.stock_quantity - p_quantity);
end $$;

-- Inventaire : p_counts = [{ "product_id": uuid, "counted": int }]
-- Le stock prend la valeur comptée ; renvoie les écarts.
create or replace function public.stock_inventory(p_counts jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _stock_require();
  v_item jsonb;
  v_count integer;
  p products;
  v_diffs jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_counts) <> 'array' or jsonb_array_length(p_counts) = 0 then
    raise exception 'Aucun comptage.';
  end if;
  if jsonb_array_length(p_counts) > 2000 then
    raise exception 'Trop de produits en une fois.';
  end if;
  perform set_config('festisolde.stock_reason', 'inventaire', true);
  perform set_config('festisolde.stock_note', 'Inventaire du ' || to_char(now() at time zone 'Africa/Ouagadougou', 'DD/MM/YYYY'), true);
  perform set_config('festisolde.stock_cost', '', true);
  perform set_config('festisolde.stock_supplier', '', true);

  for v_item in select * from jsonb_array_elements(p_counts) loop
    begin
      v_count := (v_item ->> 'counted')::integer;
    exception when others then
      raise exception 'Quantité comptée invalide.';
    end;
    if v_count is null or v_count < 0 or v_count > 1000000 then
      raise exception 'Quantité comptée invalide.';
    end if;
    p := _stock_product(v_store, (v_item ->> 'product_id')::uuid);
    if p.stock_quantity is distinct from v_count then
      update products set stock_quantity = v_count where id = p.id;
      v_diffs := v_diffs || jsonb_build_object('product_id', p.id, 'name', p.name,
                                               'before', p.stock_quantity, 'after', v_count);
    end if;
  end loop;
  return jsonb_build_object('changed', jsonb_array_length(v_diffs), 'diffs', v_diffs);
end $$;

-- ---------------------------------------------------------------------
-- Côté admin
-- ---------------------------------------------------------------------
create or replace function public.admin_stock_decide(p_id uuid, p_decision text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare r stock_requests;
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_decision not in ('valide', 'rejete') then
    raise exception 'Décision invalide.';
  end if;
  select * into r from stock_requests where id = p_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if r.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;
  if p_decision = 'valide' then
    insert into stock_accounts (store_id) values (r.store_id) on conflict (store_id) do nothing;
    update stock_accounts
       set active_until = greatest(coalesce(active_until, now()), now()) + make_interval(years => r.years),
           enabled = true,
           updated_at = now()
     where store_id = r.store_id;
  end if;
  update stock_requests set status = p_decision, decided_at = now(), decided_by = auth.uid() where id = p_id;
end $$;

create or replace function public.admin_stock_stats()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  return jsonb_build_object(
    'revenue_month', (select coalesce(sum(amount), 0) from stock_requests where status = 'valide' and decided_at >= date_trunc('month', now())),
    'revenue_total', (select coalesce(sum(amount), 0) from stock_requests where status = 'valide'),
    'active',        (select count(*) from stock_accounts where active_until > now()),
    'trials',        (select count(*) from stock_accounts a where a.active_until > now()
                        and not exists (select 1 from stock_requests r where r.store_id = a.store_id and r.status = 'valide')),
    'pending',       (select count(*) from stock_requests where status = 'en_attente')
  );
end $$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke execute on function public.stock_status() from public, anon;
revoke execute on function public.stock_start_trial() from public, anon;
revoke execute on function public.stock_set_enabled(boolean) from public, anon;
revoke execute on function public.stock_request(integer) from public, anon;
revoke execute on function public.stock_set_product(uuid, numeric, integer) from public, anon;
revoke execute on function public.stock_receive(uuid, integer, numeric, text, text) from public, anon;
revoke execute on function public.stock_loss(uuid, integer, text) from public, anon;
revoke execute on function public.stock_inventory(jsonb) from public, anon;
revoke execute on function public.admin_stock_decide(uuid, text) from public, anon;
revoke execute on function public.admin_stock_stats() from public, anon;
grant execute on function public.stock_prices() to anon, authenticated;
grant execute on function public.stock_status() to authenticated;
grant execute on function public.stock_start_trial() to authenticated;
grant execute on function public.stock_set_enabled(boolean) to authenticated;
grant execute on function public.stock_request(integer) to authenticated;
grant execute on function public.stock_set_product(uuid, numeric, integer) to authenticated;
grant execute on function public.stock_receive(uuid, integer, numeric, text, text) to authenticated;
grant execute on function public.stock_loss(uuid, integer, text) to authenticated;
grant execute on function public.stock_inventory(jsonb) to authenticated;
grant execute on function public.admin_stock_decide(uuid, text) to authenticated;
grant execute on function public.admin_stock_stats() to authenticated;

-- Compteur de demandes en direct dans l'admin
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'stock_requests') then
    alter publication supabase_realtime add table public.stock_requests;
  end if;
end $$;

commit;
