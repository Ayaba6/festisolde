-- =====================================================================
-- FestiSolde — Livraison par zone
-- ---------------------------------------------------------------------
-- Le vendeur définit ses zones et tarifs (ex. « Ouaga centre » 1 000 F,
-- « Retrait en boutique » 0 F) et, s'il le veut, la livraison offerte
-- à partir d'un montant. Le client choisit sa zone dans le panier.
-- Les frais sont recalculés PAR LE SERVEUR (place_order) et ajoutés au total.
-- À exécuter dans le SQL Editor, après les migrations précédentes.
-- =====================================================================

begin;

-- Réglages de la boutique
alter table public.stores add column if not exists delivery_zones jsonb not null default '[]'::jsonb;
alter table public.stores add column if not exists delivery_free_from numeric;
alter table public.stores drop constraint if exists stores_delivery_zones_array;
alter table public.stores add constraint stores_delivery_zones_array
  check (jsonb_typeof(delivery_zones) = 'array' and jsonb_array_length(delivery_zones) <= 20) not valid;
alter table public.stores drop constraint if exists stores_delivery_free_from_positive;
alter table public.stores add constraint stores_delivery_free_from_positive
  check (delivery_free_from is null or delivery_free_from >= 0) not valid;

-- Frais retenus sur la commande
alter table public.orders add column if not exists delivery_fee  numeric not null default 0;
alter table public.orders add column if not exists delivery_zone text;

-- Nouvelle version de place_order : même contrat + zone de livraison (facultative).
drop function if exists public.place_order(uuid, text, text, text, text, jsonb);

create or replace function public.place_order(
  p_store_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_city text default null,
  p_customer_location text default null,
  p_items jsonb default '[]'::jsonb,
  p_delivery_zone text default null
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

  -- Livraison : le tarif vient des réglages de la boutique, jamais du navigateur.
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
                      items, total_amount, status, payment_status, delivery_fee, delivery_zone)
  values (p_store_id, left(trim(p_customer_name), 80), v_phone, left(p_customer_city, 120),
          p_customer_location, v_lines, v_total + v_fee, 'nouveau', 'non_paye', v_fee, v_zone_name)
  returning id into v_order;

  return jsonb_build_object(
    'order_id', v_order,
    'total', v_total + v_fee,
    'subtotal', v_total,
    'delivery_fee', v_fee,
    'delivery_zone', v_zone_name,
    'items', v_lines,
    'store_slug', v_store.slug,
    'whatsapp_number', v_store.whatsapp_number
  );
end $$;
grant execute on function public.place_order(uuid, text, text, text, text, jsonb, text) to anon, authenticated;

-- Suivi public : on ajoute les frais de livraison.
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
    'items', coalesce(o.items, '[]'::jsonb),
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'store', jsonb_build_object('name', s.name, 'slug', s.slug, 'whatsapp_number', s.whatsapp_number)
  )
  from orders o
  join stores s on s.id = o.store_id
  where o.id = p_order_id;
$$;
grant execute on function public.get_order_tracking(uuid) to anon, authenticated;

commit;
