-- =====================================================================
-- FestiSolde — Affiliation
-- ---------------------------------------------------------------------
-- 1. ARTICLES : le vendeur active l'affiliation article par article et fixe
--    son pourcentage (products.affiliate_rate). L'affilié partage son lien,
--    la commission est calculée PAR LE SERVEUR à la commande.
--      - commande payée en ligne : la commission est retirée du solde du
--        vendeur à la livraison, l'affilié est crédité aussitôt ;
--      - paiement à la livraison : le vendeur doit la commission à
--        FestiSolde ; l'affilié est crédité quand l'admin l'a encaissée.
-- 2. BOUTIQUES : 30 % du prix d'un an sur chaque abonnement (forfait, Stock
--    Pro, Studio) payé pendant la première année par une boutique parrainée.
-- Un seul niveau. Personne ne gagne sur sa propre boutique ni ses achats.
-- À exécuter dans le SQL Editor, après 20261228000000_limite_articles.sql.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
alter table public.products add column if not exists affiliate_rate integer;
alter table public.products drop constraint if exists products_affiliate_rate_check;
alter table public.products add constraint products_affiliate_rate_check
  check (affiliate_rate is null or affiliate_rate between 1 and 50);
create index if not exists products_affiliate_idx on public.products(store_id) where affiliate_rate is not null;

create table if not exists public.affiliates (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  name       text not null,
  phone      text not null,
  blocked    boolean not null default false,
  created_at timestamptz not null default now()
);

-- Boutique inscrite avec le lien d'un affilié
create table if not exists public.store_referrals (
  store_id     uuid primary key references public.stores(id) on delete cascade,
  affiliate_id uuid not null references public.affiliates(user_id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index if not exists store_referrals_affiliate_idx on public.store_referrals(affiliate_id);

create table if not exists public.affiliate_commissions (
  id           uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates(user_id) on delete cascade,
  kind         text not null check (kind in ('vente', 'abonnement')),
  store_id     uuid references public.stores(id) on delete set null,
  order_id     uuid references public.orders(id) on delete set null,
  request_id   uuid unique,                 -- demande d'abonnement (une seule commission par demande)
  label        text not null,
  base_amount  numeric not null check (base_amount >= 0),
  rate         integer not null,
  amount       integer not null check (amount > 0),
  -- en_attente : commande non livrée ; a_encaisser : le vendeur doit payer ;
  -- disponible : gagné par l'affilié ; annule
  status       text not null default 'en_attente' check (status in ('en_attente', 'a_encaisser', 'disponible', 'annule')),
  from_wallet  boolean not null default false, -- retirée du solde du vendeur
  due_at       timestamptz,                    -- date à laquelle le vendeur l'a due
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists affiliate_commissions_affiliate_idx on public.affiliate_commissions(affiliate_id, created_at desc);
create index if not exists affiliate_commissions_store_idx on public.affiliate_commissions(store_id, status);
create index if not exists affiliate_commissions_order_idx on public.affiliate_commissions(order_id);

create table if not exists public.affiliate_payouts (
  id           uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates(user_id) on delete cascade,
  amount       integer not null check (amount > 0),
  method       text not null,
  phone        text not null,
  status       text not null default 'en_cours' check (status in ('en_cours', 'valide', 'rejete')),
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists affiliate_payouts_status_idx on public.affiliate_payouts(status, created_at desc);
create index if not exists affiliate_payouts_affiliate_idx on public.affiliate_payouts(affiliate_id);

alter table public.affiliates enable row level security;
alter table public.store_referrals enable row level security;
alter table public.affiliate_commissions enable row level security;
alter table public.affiliate_payouts enable row level security;

-- Lecture directe : admin seulement (les autres passent par les fonctions
-- ci-dessous, qui ne montrent jamais l'identité des clients à l'affilié).
drop policy if exists "affiliates: lecture admin" on public.affiliates;
create policy "affiliates: lecture admin" on public.affiliates for select to authenticated using (public.is_admin());
drop policy if exists "store_referrals: lecture admin" on public.store_referrals;
create policy "store_referrals: lecture admin" on public.store_referrals for select to authenticated using (public.is_admin());
drop policy if exists "affiliate_commissions: lecture admin" on public.affiliate_commissions;
create policy "affiliate_commissions: lecture admin" on public.affiliate_commissions for select to authenticated using (public.is_admin());
drop policy if exists "affiliate_payouts: lecture admin" on public.affiliate_payouts;
create policy "affiliate_payouts: lecture admin" on public.affiliate_payouts for select to authenticated using (public.is_admin());

alter table public.wallet_transactions drop constraint if exists wallet_transactions_kind_check;
alter table public.wallet_transactions add constraint wallet_transactions_kind_check
  check (kind in ('vente','retrait','remboursement_retrait','annulation_vente','reprise_migration',
                  'commission_affiliation','remboursement_affiliation'));

-- ---------------------------------------------------------------------
-- Règles communes
-- ---------------------------------------------------------------------
create or replace function public.affiliate_rules()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object('store_rate', 30, 'min_payout', 2000, 'max_product_rate', 50, 'due_days', 15);
$$;

create or replace function public._phone8(p text)
returns text
language sql immutable
as $$ select right(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), 8) $$;

-- Affilié actif correspondant à un code (null si inconnu ou bloqué)
create or replace function public._affiliate_by_code(p_code text)
returns public.affiliates
language sql stable security definer
set search_path = public
as $$
  select * from affiliates where code = upper(trim(coalesce(p_code, ''))) and not blocked;
$$;

-- Gains acquis moins retraits demandés ou payés
create or replace function public._affiliate_balance(p_user uuid)
returns numeric
language sql stable security definer
set search_path = public
as $$
  select coalesce((select sum(amount) from affiliate_commissions where affiliate_id = p_user and status = 'disponible'), 0)
       - coalesce((select sum(amount) from affiliate_payouts where affiliate_id = p_user and status in ('en_cours', 'valide')), 0);
$$;

-- Le vendeur a-t-il laissé une commission impayée trop longtemps ?
create or replace function public._affiliate_overdue(p_store uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from affiliate_commissions
                  where store_id = p_store and status = 'a_encaisser'
                    and due_at < now() - make_interval(days => (affiliate_rules() ->> 'due_days')::int));
$$;

-- ---------------------------------------------------------------------
-- Articles : commande passée avec un lien affilié
-- ---------------------------------------------------------------------
create or replace function public.place_order_ref(
  p_ref text,
  p_store_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_city text default null,
  p_customer_location text default null,
  p_items jsonb default '[]'::jsonb,
  p_delivery_zone text default null,
  p_promo_code text default null
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_order jsonb;
  v_aff   affiliates;
  v_ratio numeric;
begin
  v_order := place_order(p_store_id, p_customer_name, p_customer_phone, p_customer_city,
                         p_customer_location, p_items, p_delivery_zone, p_promo_code);

  v_aff := _affiliate_by_code(p_ref);
  if v_aff.user_id is null
     or _phone8(v_aff.phone) = _phone8(p_customer_phone)
     or exists (select 1 from stores where id = p_store_id
                 and (owner_id = v_aff.user_id or _phone8(whatsapp_number) = _phone8(v_aff.phone))) then
    return v_order;
  end if;

  -- La réduction du code promo est répartie sur les articles ; la livraison ne compte pas.
  v_ratio := 1 - coalesce((v_order ->> 'discount')::numeric, 0) / nullif((v_order ->> 'subtotal')::numeric, 0);

  insert into affiliate_commissions (affiliate_id, kind, store_id, order_id, label, base_amount, rate, amount)
  select v_aff.user_id, 'vente', p_store_id, (v_order ->> 'order_id')::uuid,
         left(c.name, 120) || case when c.qty > 1 then ' × ' || c.qty else '' end,
         c.base, c.rate, floor(c.base * c.rate / 100)::int
    from (
      select p.name, p.affiliate_rate as rate, (l ->> 'quantity')::int as qty,
             (l ->> 'unit_price')::numeric * (l ->> 'quantity')::int * v_ratio as base
        from jsonb_array_elements(v_order -> 'items') l
        join products p on p.id = (l ->> 'id')::uuid
       where p.affiliate_rate is not null
    ) c
   where floor(c.base * c.rate / 100) > 0;

  return v_order;
end $$;

-- Annulation d'une commande payée en ligne : on rend d'abord la commission au
-- vendeur, puis orders_guard reprend la vente (les triggers passent par ordre
-- alphabétique ; dans l'autre sens, le solde deviendrait négatif).
create or replace function public.orders_affiliate_refund()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare c affiliate_commissions;
begin
  if new.status = 'annulé' and old.status is distinct from 'annulé' then
    for c in select * from affiliate_commissions
              where order_id = old.id and status = 'disponible' and from_wallet for update loop
      perform _wallet_apply(old.store_id, c.amount, 'remboursement_affiliation', old.id);
      update affiliate_commissions set status = 'annule', updated_at = now() where id = c.id;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists orders_affiliate_refund on public.orders;
create trigger orders_affiliate_refund before update of status on public.orders
  for each row execute function public.orders_affiliate_refund();

-- Suivi de la commande : livrée, annulée, ou remise en cours
create or replace function public.orders_affiliate_follow()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare c affiliate_commissions;
begin
  if new.status = 'annulé' then
    update affiliate_commissions set status = 'annule', updated_at = now()
     where order_id = new.id and status in ('en_attente', 'a_encaisser');
  elsif new.status = 'livré' and new.credited_at is not null then
    for c in select * from affiliate_commissions
              where order_id = new.id and status in ('en_attente', 'a_encaisser') for update loop
      perform _wallet_apply(new.store_id, -c.amount, 'commission_affiliation', new.id);
      update affiliate_commissions set status = 'disponible', from_wallet = true, updated_at = now() where id = c.id;
    end loop;
  elsif new.status = 'livré' then
    update affiliate_commissions set status = 'a_encaisser', due_at = now(), updated_at = now()
     where order_id = new.id and status = 'en_attente';
  else
    update affiliate_commissions set status = 'en_attente', due_at = null, updated_at = now()
     where order_id = new.id and status = 'a_encaisser';
  end if;
  return null;
end $$;
drop trigger if exists orders_affiliate_follow on public.orders;
create trigger orders_affiliate_follow after update on public.orders
  for each row when (old.status is distinct from new.status or old.credited_at is distinct from new.credited_at)
  execute function public.orders_affiliate_follow();

-- ---------------------------------------------------------------------
-- Boutiques parrainées
-- ---------------------------------------------------------------------
-- Le code arrive dans les métadonnées d'inscription (options.data.ref).
create or replace function public.stores_referral()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into store_referrals (store_id, affiliate_id)
  select new.id, a.user_id
    from auth.users u, lateral _affiliate_by_code(u.raw_user_meta_data ->> 'ref') a
   where u.id = new.owner_id and a.user_id is not null and a.user_id <> new.owner_id
  on conflict do nothing;
  return null;
exception when others then
  raise warning 'Parrainage ignoré : %', sqlerrm;   -- une inscription ne doit jamais échouer pour ça
  return null;
end $$;
drop trigger if exists stores_referral on public.stores;
create trigger stores_referral after insert on public.stores
  for each row execute function public.stores_referral();

-- Abonnement validé (à la main ou payé en ligne) : 30 % du prix d'un an
create or replace function public.affiliate_subscription()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_aff  affiliates;
  v_rate int := (affiliate_rules() ->> 'store_rate')::int;
  v_base numeric := new.amount::numeric / coalesce((to_jsonb(new) ->> 'years')::int, 1);
begin
  select a.* into v_aff
    from store_referrals r
    join affiliates a on a.user_id = r.affiliate_id
    join stores s on s.id = r.store_id
   where r.store_id = new.store_id and not a.blocked
     and r.created_at > now() - interval '1 year'
     and _phone8(a.phone) is distinct from _phone8(s.whatsapp_number);
  if v_aff.user_id is not null and floor(v_base * v_rate / 100) > 0 then
    insert into affiliate_commissions (affiliate_id, kind, store_id, request_id, label, base_amount, rate, amount, status)
    values (v_aff.user_id, 'abonnement', new.store_id, new.id,
            case tg_table_name when 'catalog_requests' then 'Forfait boutique'
                               when 'stock_requests' then 'Stock Pro' else 'Studio pub' end,
            v_base, v_rate, floor(v_base * v_rate / 100)::int, 'disponible')
    on conflict (request_id) do nothing;
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['catalog_requests', 'stock_requests', 'studio_requests'] loop
    execute format('drop trigger if exists affiliate_subscription on public.%I', t);
    execute format('create trigger affiliate_subscription after update of status on public.%I
                    for each row when (new.status = ''valide'' and old.status is distinct from ''valide'')
                    execute function public.affiliate_subscription()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Côté affilié
-- ---------------------------------------------------------------------
create or replace function public.affiliate_join(p_name text, p_phone text)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 60);
  v_code text;
  v_base text;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;
  if is_admin() then
    raise exception 'Le compte administrateur ne peut pas être affilié.';
  end if;
  select code into v_code from affiliates where user_id = auth.uid();
  if v_code is not null then
    return v_code;
  end if;
  if length(v_name) < 2 then
    raise exception 'Indiquez votre nom.';
  end if;
  if length(_phone8(p_phone)) < 8 then
    raise exception 'Numéro de téléphone invalide.';
  end if;
  v_base := left(upper(replace(normalize_slug(v_name), '-', '')), 6);
  if length(v_base) < 2 then v_base := 'FESTI'; end if;
  loop
    v_code := v_base || lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from affiliates where code = v_code);
  end loop;
  insert into affiliates (user_id, code, name, phone)
  values (auth.uid(), v_code, v_name, regexp_replace(p_phone, '[^0-9+]', '', 'g'));
  return v_code;
end $$;

-- Tableau de bord de l'affilié (null s'il n'est pas inscrit)
create or replace function public.affiliate_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare a affiliates;
begin
  select * into a from affiliates where user_id = auth.uid();
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'code', a.code, 'name', a.name, 'phone', a.phone, 'blocked', a.blocked,
    'rules', affiliate_rules(),
    'balance', _affiliate_balance(a.user_id),
    'pending', (select coalesce(sum(amount), 0) from affiliate_commissions where affiliate_id = a.user_id and status in ('en_attente', 'a_encaisser')),
    'earned', (select coalesce(sum(amount), 0) from affiliate_commissions where affiliate_id = a.user_id and status = 'disponible'),
    'stores', (select count(*) from store_referrals where affiliate_id = a.user_id),
    'commissions', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'label', c.label, 'store', s.name,
                                          'rate', c.rate, 'amount', c.amount, 'status', c.status, 'created_at', c.created_at)
                       order by c.created_at desc)
        from (select * from affiliate_commissions where affiliate_id = a.user_id order by created_at desc limit 100) c
        left join stores s on s.id = c.store_id), '[]'::jsonb),
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'amount', p.amount, 'method', p.method, 'phone', p.phone,
                                          'status', p.status, 'created_at', p.created_at) order by p.created_at desc)
        from affiliate_payouts p where p.affiliate_id = a.user_id), '[]'::jsonb)
  );
end $$;

-- Articles à promouvoir (public : donne envie de s'inscrire)
-- shortcut: 60 articles par recherche, ajouter une pagination quand le catalogue affilié grossira.
create or replace function public.affiliate_products(p_search text default null)
returns table (id uuid, name text, image text, price numeric, rate integer, gain integer, store_name text)
language sql stable security definer
set search_path = public
as $$
  select p.id, p.name, coalesce(p.image_url, p.images[1]), product_unit_price(p), p.affiliate_rate,
         floor(product_unit_price(p) * p.affiliate_rate / 100)::int, s.name
    from products p
    join stores s on s.id = p.store_id
   where p.affiliate_rate is not null
     and not p.is_hidden
     and coalesce(s.status, 'active') <> 'hidden'
     and (p.stock_quantity is null or p.stock_quantity > 0)
     and not _affiliate_overdue(s.id)
     and (nullif(trim(p_search), '') is null
          or strpos(lower(p.name || ' ' || s.name), lower(trim(p_search))) > 0)
   order by 6 desc, p.created_at desc
   limit 60;
$$;

create or replace function public.affiliate_request_payout(p_amount integer, p_method text, p_phone text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  a affiliates;
  v_min int := (affiliate_rules() ->> 'min_payout')::int;
begin
  -- Verrou : deux demandes simultanées ne peuvent pas dépasser les gains.
  select * into a from affiliates where user_id = auth.uid() for update;
  if not found then
    raise exception 'Vous n''êtes pas encore affilié.';
  end if;
  if a.blocked then
    raise exception 'Votre compte affilié est suspendu. Contactez FestiSolde.';
  end if;
  if p_amount is null or p_amount < v_min then
    raise exception 'Montant minimum : % F CFA.', v_min;
  end if;
  if p_method is null or p_method not in ('Orange Money', 'Moov Money', 'Wave') then
    raise exception 'Moyen de paiement invalide.';
  end if;
  if length(_phone8(p_phone)) < 8 then
    raise exception 'Numéro de réception invalide.';
  end if;
  if _affiliate_balance(a.user_id) < p_amount then
    raise exception 'Solde insuffisant.';
  end if;
  insert into affiliate_payouts (affiliate_id, amount, method, phone)
  values (a.user_id, p_amount, p_method, regexp_replace(p_phone, '[^0-9+]', '', 'g'));
end $$;

-- ---------------------------------------------------------------------
-- Côté vendeur : ventes affiliées et commissions à régler
-- ---------------------------------------------------------------------
create or replace function public.vendor_affiliation()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare v_store uuid := _studio_store();
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;
  return jsonb_build_object(
    'rules', affiliate_rules(),
    'due', (select coalesce(sum(amount), 0) from affiliate_commissions where store_id = v_store and kind = 'vente' and status = 'a_encaisser'),
    'overdue', _affiliate_overdue(v_store),
    'sales', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'order_id', c.order_id, 'label', c.label, 'affiliate', a.name,
                                          'base', c.base_amount, 'rate', c.rate, 'amount', c.amount,
                                          'status', c.status, 'created_at', c.created_at) order by c.created_at desc)
        from (select * from affiliate_commissions where store_id = v_store and kind = 'vente' order by created_at desc limit 100) c
        join affiliates a on a.user_id = c.affiliate_id), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------
-- Côté admin
-- ---------------------------------------------------------------------
create or replace function public.admin_affiliates()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  return jsonb_build_object(
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', a.name, 'code', a.code, 'amount', p.amount, 'method', p.method,
                                          'phone', p.phone, 'status', p.status, 'created_at', p.created_at) order by p.created_at desc)
        from affiliate_payouts p join affiliates a on a.user_id = p.affiliate_id), '[]'::jsonb),
    'dues', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.since)
        from (select s.id as store_id, s.name, s.whatsapp_number, sum(c.amount) as amount, count(*) as sales,
                     min(c.due_at) as since, _affiliate_overdue(s.id) as overdue
                from affiliate_commissions c join stores s on s.id = c.store_id
               where c.status = 'a_encaisser' group by s.id) d), '[]'::jsonb),
    'affiliates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', a.user_id, 'name', a.name, 'code', a.code, 'phone', a.phone, 'blocked', a.blocked, 'created_at', a.created_at,
               'stores', (select count(*) from store_referrals r where r.affiliate_id = a.user_id),
               'sales', (select count(*) from affiliate_commissions c where c.affiliate_id = a.user_id and c.kind = 'vente' and c.status <> 'annule'),
               'earned', (select coalesce(sum(c.amount), 0) from affiliate_commissions c where c.affiliate_id = a.user_id and c.status = 'disponible'),
               'balance', _affiliate_balance(a.user_id)) order by a.created_at desc)
        from affiliates a), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_affiliate_payout(p_id uuid, p_decision text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_decision is null or p_decision not in ('valide', 'rejete') then
    raise exception 'Décision invalide.';
  end if;
  update affiliate_payouts set status = p_decision, processed_at = now() where id = p_id and status = 'en_cours';
  if not found then
    raise exception 'Demande introuvable ou déjà traitée.';
  end if;
end $$;

-- Le vendeur a payé ses commissions. Le montant affiché à l'admin est renvoyé :
-- si une nouvelle vente est arrivée entre-temps, on refuse plutôt que de la solder.
create or replace function public.admin_affiliate_collect(p_store uuid, p_amount integer)
returns void
language plpgsql security definer
set search_path = public
as $$
declare v_due int;
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  perform 1 from affiliate_commissions where store_id = p_store and status = 'a_encaisser' for update;
  select coalesce(sum(amount), 0) into v_due from affiliate_commissions where store_id = p_store and status = 'a_encaisser';
  if v_due = 0 or v_due is distinct from p_amount then
    raise exception 'Le montant dû a changé (% F). Actualisez la page.', v_due;
  end if;
  update affiliate_commissions set status = 'disponible', updated_at = now() where store_id = p_store and status = 'a_encaisser';
end $$;

create or replace function public.admin_affiliate_block(p_user uuid, p_blocked boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  update affiliates set blocked = coalesce(p_blocked, false) where user_id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke execute on function public._affiliate_by_code(text) from public, anon, authenticated;
revoke execute on function public._affiliate_balance(uuid) from public, anon, authenticated;
revoke execute on function public._affiliate_overdue(uuid) from public, anon, authenticated;
revoke execute on function public.orders_affiliate_refund() from public, anon, authenticated;
revoke execute on function public.orders_affiliate_follow() from public, anon, authenticated;
revoke execute on function public.stores_referral() from public, anon, authenticated;
revoke execute on function public.affiliate_subscription() from public, anon, authenticated;
revoke execute on function public.affiliate_join(text, text) from public, anon;
revoke execute on function public.affiliate_status() from public, anon;
revoke execute on function public.affiliate_request_payout(integer, text, text) from public, anon;
revoke execute on function public.vendor_affiliation() from public, anon;
revoke execute on function public.admin_affiliates() from public, anon;
revoke execute on function public.admin_affiliate_payout(uuid, text) from public, anon;
revoke execute on function public.admin_affiliate_collect(uuid, integer) from public, anon;
revoke execute on function public.admin_affiliate_block(uuid, boolean) from public, anon;
grant execute on function public.place_order_ref(text, uuid, text, text, text, text, jsonb, text, text) to anon, authenticated;
grant execute on function public.affiliate_products(text) to anon, authenticated;
grant execute on function public.affiliate_rules() to anon, authenticated;
grant execute on function public.affiliate_join(text, text) to authenticated;
grant execute on function public.affiliate_status() to authenticated;
grant execute on function public.affiliate_request_payout(integer, text, text) to authenticated;
grant execute on function public.vendor_affiliation() to authenticated;
grant execute on function public.admin_affiliates() to authenticated;
grant execute on function public.admin_affiliate_payout(uuid, text) to authenticated;
grant execute on function public.admin_affiliate_collect(uuid, integer) to authenticated;
grant execute on function public.admin_affiliate_block(uuid, boolean) to authenticated;

-- Compteur de demandes en direct dans l'admin
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'affiliate_payouts') then
    alter publication supabase_realtime add table public.affiliate_payouts;
  end if;
end $$;

-- /affiliation est une page du site : aucune boutique ne doit pouvoir prendre cette adresse.
create or replace function public.is_reserved_slug(p text)
returns boolean
language sql immutable
as $$
  select p = any (array[
    'admin','api','auth','login','register','dashboard','products','products-manage',
    'produit','panier','cart','checkout','confirmation','order-success','grossistes',
    'liquidation','aide','help','analytics','marketing','revenus','withdrawal-history',
    'ma-boutique','settings','boutique','vendeur','studio','www','about','contact',
    'privacy','cgu','cgv','festisolde','support','assets','static','manifest','paiement',
    'commande','commandes','mentions-legales','festival','festivals','exposants','caisse',
    'affiliation','affilie','affilies'
  ]);
$$;
update public.stores
   set slug = public.unique_store_slug(slug || '-boutique')
 where slug in ('affiliation', 'affilie', 'affilies');

commit;
