-- =====================================================================
-- FestiSolde — Codes promo des vendeurs
-- ---------------------------------------------------------------------
-- Le vendeur crée ses codes (ex. TABASKI10 : -10 % ou -1 000 F), avec
-- montant minimum, nombre d'utilisations et date de fin facultatifs.
-- Le client saisit le code dans le panier ; la réduction est recalculée
-- PAR LE SERVEUR dans place_order. Une commande annulée rend l'utilisation.
-- À exécuter dans le SQL Editor, après 20261221000000_avis_clients.sql.
-- =====================================================================

begin;

create table if not exists public.promo_codes (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  code        text not null check (code ~ '^[A-Z0-9_-]{3,20}$'),
  kind        text not null check (kind in ('percent', 'amount')),
  value       numeric not null check (value > 0),
  min_amount  numeric check (min_amount is null or min_amount >= 0),
  max_uses    int check (max_uses is null or max_uses > 0),
  used_count  int not null default 0 check (used_count >= 0),
  ends_at     timestamptz,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint promo_codes_percent_max check (kind <> 'percent' or value <= 90),
  constraint promo_codes_store_code unique (store_id, code)
);

alter table public.promo_codes enable row level security;

-- Le vendeur gère ses codes ; l'admin voit tout. Le public n'y a pas accès
-- (il passe par check_promo_code, qui ne révèle qu'un code déjà connu).
drop policy if exists promo_codes_owner_all on public.promo_codes;
create policy promo_codes_owner_all on public.promo_codes for all
  using (public.is_admin() or exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (public.is_admin() or exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()));

-- Le compteur d'utilisations n'est modifiable que par le serveur.
create or replace function public.promo_codes_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_trusted_context() then
    if tg_op = 'INSERT' then
      new.used_count := 0;
    else
      new.used_count := old.used_count;
      new.store_id   := old.store_id;
    end if;
  end if;
  new.code := upper(trim(new.code));
  return new;
end $$;
drop trigger if exists promo_codes_guard on public.promo_codes;
create trigger promo_codes_guard before insert or update on public.promo_codes
  for each row execute function public.promo_codes_guard();

-- Commandes : réduction retenue
alter table public.orders add column if not exists discount_amount numeric not null default 0;
alter table public.orders add column if not exists promo_code text;

-- Calcul commun (utilisé par la vérification et par place_order).
create or replace function public._promo_discount(p_promo public.promo_codes, p_subtotal numeric)
returns numeric
language sql immutable
as $$
  select least(
    greatest(p_subtotal, 0),
    case when p_promo.kind = 'percent' then round(p_subtotal * p_promo.value / 100)
         else p_promo.value end
  );
$$;

-- Raison du refus d'un code, ou null s'il est valable.
create or replace function public._promo_refusal(p_promo public.promo_codes, p_subtotal numeric)
returns text
language sql stable
as $$
  select case
    when p_promo.id is null or not p_promo.active then 'Ce code promo n''existe pas pour cette boutique.'
    when p_promo.ends_at is not null and p_promo.ends_at < now() then 'Ce code promo a expiré.'
    when p_promo.max_uses is not null and p_promo.used_count >= p_promo.max_uses then 'Ce code promo a déjà été utilisé le nombre de fois prévu.'
    when p_promo.min_amount is not null and p_subtotal < p_promo.min_amount
      then format('Ce code est valable à partir de %s F d''achat.', round(p_promo.min_amount)::bigint)
    else null
  end;
$$;

-- Vérification depuis le panier (aperçu ; place_order revérifie).
create or replace function public.check_promo_code(p_store_id uuid, p_code text, p_subtotal numeric)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_promo promo_codes%rowtype;
  v_refusal text;
begin
  select * into v_promo from promo_codes where store_id = p_store_id and code = upper(trim(coalesce(p_code, '')));
  v_refusal := _promo_refusal(v_promo, coalesce(p_subtotal, 0));
  if v_refusal is not null then
    return jsonb_build_object('ok', false, 'error', v_refusal);
  end if;
  return jsonb_build_object(
    'ok', true, 'code', v_promo.code, 'kind', v_promo.kind, 'value', v_promo.value,
    'min_amount', v_promo.min_amount, 'ends_at', v_promo.ends_at,
    'discount', _promo_discount(v_promo, coalesce(p_subtotal, 0))
  );
end $$;
grant execute on function public.check_promo_code(uuid, text, numeric) to anon, authenticated;

-- place_order : + code promo (facultatif).
drop function if exists public.place_order(uuid, text, text, text, text, jsonb, text);

create or replace function public.place_order(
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
  v_store    stores%rowtype;
  v_item     jsonb;
  v_product  products%rowtype;
  v_qty      int;
  v_unit     numeric;
  v_total    numeric := 0;
  v_lines    jsonb := '[]'::jsonb;
  v_order    uuid;
  v_phone    text := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9+]', '', 'g');
  v_zone     jsonb;
  v_zone_name text;
  v_fee      numeric := 0;
  v_promo    promo_codes%rowtype;
  v_refusal  text;
  v_discount numeric := 0;
  v_code     text := nullif(upper(trim(coalesce(p_promo_code, ''))), '');
begin
  if length(trim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Nom du client requis.';
  end if;
  if length(v_phone) < 8 then
    raise exception 'Numéro de téléphone invalide.';
  end if;
  if p_customer_location is not null and p_customer_location !~ '^https://www\.google\.com/maps\?q=-?[0-9.]+,-?[0-9.]+$' then
    p_customer_location := null;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Panier invalide.';
  end if;

  select * into v_store from stores where id = p_store_id and coalesce(status, 'active') <> 'hidden';
  if not found then
    raise exception 'Boutique introuvable ou indisponible.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty < 1 or v_qty > 100 then
      raise exception 'Quantité invalide.';
    end if;

    select * into v_product
      from products
     where id = (v_item ->> 'product_id')::uuid and store_id = p_store_id
     for update;
    if not found then
      raise exception 'Un article du panier n''est plus disponible.';
    end if;
    if v_product.stock_quantity is not null and v_product.stock_quantity < v_qty then
      raise exception 'Stock insuffisant pour "%" (reste %).', v_product.name, v_product.stock_quantity;
    end if;

    v_unit  := product_unit_price(v_product);
    v_total := v_total + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'id', v_product.id,
      'name', v_product.name,
      'quantity', v_qty,
      'unit_price', v_unit,
      'size', left(v_item ->> 'size', 40),
      'color', left(v_item ->> 'color', 40),
      'image', coalesce(v_product.image_url, v_product.images[1])
    );

    update products
       set stock_quantity = case when stock_quantity is null then null else stock_quantity - v_qty end,
           sold_count     = coalesce(sold_count, 0) + v_qty
     where id = v_product.id;
  end loop;

  -- Code promo : vérifié et compté ici, sous verrou (pas de dépassement du quota).
  if v_code is not null then
    select * into v_promo from promo_codes where store_id = p_store_id and code = v_code for update;
    v_refusal := _promo_refusal(v_promo, v_total);
    if v_refusal is not null then
      raise exception '%', v_refusal;
    end if;
    v_discount := _promo_discount(v_promo, v_total);
    update promo_codes set used_count = used_count + 1 where id = v_promo.id;
  end if;

  -- Livraison : le tarif vient des réglages de la boutique ; le seuil « offerte »
  -- se calcule sur le montant des articles avant réduction.
  if jsonb_array_length(coalesce(v_store.delivery_zones, '[]'::jsonb)) > 0 then
    select z into v_zone
      from jsonb_array_elements(v_store.delivery_zones) z
     where z ->> 'name' = p_delivery_zone
     limit 1;
    if v_zone is null then
      raise exception 'Choisissez votre zone de livraison.';
    end if;
    v_zone_name := left(v_zone ->> 'name', 60);
    v_fee := greatest(coalesce((v_zone ->> 'fee')::numeric, 0), 0);
    if v_store.delivery_free_from is not null and v_total >= v_store.delivery_free_from then
      v_fee := 0;
    end if;
  end if;

  insert into orders (store_id, customer_name, customer_phone, customer_city, customer_location,
                      items, total_amount, status, payment_status, delivery_fee, delivery_zone,
                      discount_amount, promo_code)
  values (p_store_id, left(trim(p_customer_name), 80), v_phone, left(p_customer_city, 120),
          p_customer_location, v_lines, v_total - v_discount + v_fee, 'nouveau', 'non_paye', v_fee, v_zone_name,
          v_discount, case when v_discount > 0 or v_code is not null then v_promo.code end)
  returning id into v_order;

  return jsonb_build_object(
    'order_id', v_order,
    'total', v_total - v_discount + v_fee,
    'subtotal', v_total,
    'discount', v_discount,
    'promo_code', v_promo.code,
    'delivery_fee', v_fee,
    'delivery_zone', v_zone_name,
    'items', v_lines,
    'store_slug', v_store.slug,
    'whatsapp_number', v_store.whatsapp_number
  );
end $$;
grant execute on function public.place_order(uuid, text, text, text, text, jsonb, text, text) to anon, authenticated;

-- Commandes : le vendeur ne touche pas aux frais ni à la réduction ;
-- une commande annulée rend son utilisation au code promo.
create or replace function public.orders_extras_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not (public.is_trusted_context() or public.is_admin()) then
    new.delivery_fee    := old.delivery_fee;
    new.delivery_zone   := old.delivery_zone;
    new.discount_amount := old.discount_amount;
    new.promo_code      := old.promo_code;
  end if;
  if new.status = 'annulé' and old.status is distinct from 'annulé' and old.promo_code is not null then
    update promo_codes set used_count = greatest(used_count - 1, 0)
     where store_id = old.store_id and code = old.promo_code;
  end if;
  return new;
end $$;
drop trigger if exists orders_extras_guard on public.orders;
create trigger orders_extras_guard before update on public.orders
  for each row execute function public.orders_extras_guard();

-- Suivi public : + réduction.
create or replace function public.get_order_tracking(p_order_id uuid)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id,
    'reference', upper(left(o.id::text, 8)),
    'status', o.status,
    'payment_status', o.payment_status,
    'payment_method', o.payment_method,
    'total', o.total_amount,
    'delivery_fee', o.delivery_fee,
    'delivery_zone', o.delivery_zone,
    'discount_amount', o.discount_amount,
    'promo_code', o.promo_code,
    'items', coalesce(o.items, '[]'::jsonb),
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'store', jsonb_build_object('name', s.name, 'slug', s.slug, 'whatsapp_number', s.whatsapp_number),
    'review', (select jsonb_build_object('rating', r.rating, 'comment', r.comment, 'vendor_reply', r.vendor_reply)
                 from store_reviews r where r.order_id = o.id)
  )
  from orders o
  join stores s on s.id = o.store_id
  where o.id = p_order_id;
$$;
grant execute on function public.get_order_tracking(uuid) to anon, authenticated;

commit;
