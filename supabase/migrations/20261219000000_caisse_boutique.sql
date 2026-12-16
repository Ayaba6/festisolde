-- =====================================================================
-- FestiSolde — Caisse : ventes faites au comptoir de la boutique physique
-- ---------------------------------------------------------------------
-- Le vendeur enregistre ses ventes hors ligne : le stock baisse, les ventes
-- comptent dans ses chiffres. Table séparée des commandes en ligne : ces ventes
-- n'entrent ni dans les statistiques de la plateforme, ni dans le portefeuille
-- (l'argent est déjà dans la poche du vendeur).
-- Écriture uniquement par les fonctions ci-dessous (security definer).
-- À exécuter dans le SQL Editor, après les migrations précédentes.
-- =====================================================================

begin;

create table if not exists public.store_sales (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  items           jsonb not null,
  total_amount    numeric not null check (total_amount >= 0),
  payment_method  text not null default 'especes'
                    check (payment_method in ('especes', 'orange_money', 'moov_money', 'wave', 'autre')),
  customer_name   text,
  customer_phone  text,
  note            text,
  status          text not null default 'valide' check (status in ('valide', 'annule')),
  created_at      timestamptz not null default now(),
  cancelled_at    timestamptz
);
create index if not exists store_sales_store_idx on public.store_sales(store_id, created_at desc);

alter table public.store_sales enable row level security;

drop policy if exists "store_sales: lecture par le vendeur ou l'admin" on public.store_sales;
create policy "store_sales: lecture par le vendeur ou l'admin"
  on public.store_sales for select to authenticated
  using (public.is_admin() or store_id in (select id from public.stores where owner_id = auth.uid()));

-- Enregistrer une vente au comptoir.
-- p_items : [{ "product_id": uuid, "quantity": int, "unit_price": num }]
--        ou [{ "name": text, "quantity": int, "unit_price": num }]  (article hors catalogue)
-- Le prix peut être négocié : unit_price absent = prix actuel du produit.
create or replace function public.record_store_sale(
  p_items jsonb,
  p_payment_method text default 'especes',
  p_customer_name text default null,
  p_customer_phone text default null,
  p_note text default null
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store   stores%rowtype;
  v_item    jsonb;
  v_product products%rowtype;
  v_qty     int;
  v_unit    numeric;
  v_total   numeric := 0;
  v_lines   jsonb := '[]'::jsonb;
  v_id      uuid;
  v_phone   text := nullif(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  select * into v_store from stores where owner_id = auth.uid() limit 1;
  if not found then
    raise exception 'Aucune boutique liée à ce compte.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Ajoutez au moins un article.';
  end if;
  if p_payment_method not in ('especes', 'orange_money', 'moov_money', 'wave', 'autre') then
    raise exception 'Moyen de paiement invalide.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty < 1 or v_qty > 1000 then
      raise exception 'Quantité invalide.';
    end if;

    if v_item ? 'product_id' and nullif(v_item ->> 'product_id', '') is not null then
      select * into v_product
        from products
       where id = (v_item ->> 'product_id')::uuid and store_id = v_store.id
       for update;
      if not found then
        raise exception 'Un article n''appartient pas à votre boutique.';
      end if;
      if v_product.stock_quantity is not null and v_product.stock_quantity < v_qty then
        raise exception 'Stock insuffisant pour "%" (reste %).', v_product.name, v_product.stock_quantity;
      end if;
      v_unit := coalesce((v_item ->> 'unit_price')::numeric, product_unit_price(v_product));
      if v_unit < 0 then
        raise exception 'Prix invalide.';
      end if;
      v_lines := v_lines || jsonb_build_object(
        'id', v_product.id,
        'name', v_product.name,
        'quantity', v_qty,
        'unit_price', v_unit,
        'image', coalesce(v_product.image_url, v_product.images[1])
      );
      update products
         set stock_quantity = case when stock_quantity is null then null else stock_quantity - v_qty end,
             sold_count     = coalesce(sold_count, 0) + v_qty
       where id = v_product.id;
    else
      if length(trim(coalesce(v_item ->> 'name', ''))) < 1 then
        raise exception 'Nom d''article manquant.';
      end if;
      v_unit := coalesce((v_item ->> 'unit_price')::numeric, -1);
      if v_unit < 0 then
        raise exception 'Prix invalide pour "%".', v_item ->> 'name';
      end if;
      v_lines := v_lines || jsonb_build_object(
        'id', null,
        'name', left(trim(v_item ->> 'name'), 120),
        'quantity', v_qty,
        'unit_price', v_unit
      );
    end if;
    v_total := v_total + v_unit * v_qty;
  end loop;

  insert into store_sales (store_id, items, total_amount, payment_method, customer_name, customer_phone, note)
  values (v_store.id, v_lines, v_total, p_payment_method,
          nullif(left(trim(coalesce(p_customer_name, '')), 80), ''), left(v_phone, 20),
          nullif(left(trim(coalesce(p_note, '')), 300), ''))
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'total', v_total, 'items', v_lines, 'created_at', now());
end $$;

-- Annuler une vente au comptoir (erreur de saisie, retour d'article) : le stock revient.
create or replace function public.cancel_store_sale(p_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_sale store_sales%rowtype;
  v_line jsonb;
begin
  select ss.* into v_sale
    from store_sales ss
    join stores s on s.id = ss.store_id
   where ss.id = p_id and s.owner_id = auth.uid()
   for update of ss;
  if not found then
    raise exception 'Vente introuvable.';
  end if;
  if v_sale.status = 'annule' then
    return;
  end if;

  for v_line in select * from jsonb_array_elements(v_sale.items) loop
    if nullif(v_line ->> 'id', '') is not null then
      update products
         set stock_quantity = case when stock_quantity is null then null
                                   else stock_quantity + coalesce((v_line ->> 'quantity')::int, 0) end,
             sold_count = greatest(coalesce(sold_count, 0) - coalesce((v_line ->> 'quantity')::int, 0), 0)
       where id = (v_line ->> 'id')::uuid and store_id = v_sale.store_id;
    end if;
  end loop;

  update store_sales set status = 'annule', cancelled_at = now() where id = p_id;
end $$;

revoke execute on function public.record_store_sale(jsonb, text, text, text, text) from public, anon;
revoke execute on function public.cancel_store_sale(uuid) from public, anon;
grant execute on function public.record_store_sale(jsonb, text, text, text, text) to authenticated;
grant execute on function public.cancel_store_sale(uuid) to authenticated;

-- /caisse est une page du site : aucune boutique ne doit pouvoir prendre cette adresse.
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
    'commande','commandes','mentions-legales','festival','festivals','exposants','caisse'
  ]);
$$;

update public.stores
set slug = public.unique_store_slug(slug || '-boutique')
where slug = 'caisse';

commit;
