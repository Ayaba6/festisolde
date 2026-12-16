-- =====================================================================
-- FestiSolde — Avis clients
-- ---------------------------------------------------------------------
-- Un avis par commande LIVRÉE, donné depuis la page de suivi de la commande
-- (le lien de suivi, impossible à deviner, sert de preuve d'achat).
-- Le vendeur peut répondre publiquement ; seul l'admin peut masquer un avis.
-- Le public ne lit les avis que via get_store_reviews (jamais l'order_id).
-- À exécuter dans le SQL Editor, après 20261220000000_livraison_zones.sql.
-- =====================================================================

begin;

create table if not exists public.store_reviews (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null unique references public.orders(id) on delete cascade,
  store_id      uuid not null references public.stores(id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  comment       text check (comment is null or char_length(comment) <= 500),
  customer_name text,
  vendor_reply  text check (vendor_reply is null or char_length(vendor_reply) <= 500),
  replied_at    timestamptz,
  hidden        boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists store_reviews_store_idx on public.store_reviews (store_id, created_at desc);

alter table public.store_reviews enable row level security;

-- Lecture complète : le vendeur (ses avis) et l'admin. Pas d'écriture directe :
-- tout passe par les fonctions ci-dessous, sauf le masquage par l'admin.
drop policy if exists store_reviews_owner_read on public.store_reviews;
create policy store_reviews_owner_read on public.store_reviews for select
  using (public.is_admin() or exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()));

drop policy if exists store_reviews_admin_update on public.store_reviews;
create policy store_reviews_admin_update on public.store_reviews for update
  using (public.is_admin()) with check (public.is_admin());

-- Le client note sa commande livrée (une seule fois, dans les 90 jours).
create or replace function public.submit_review(p_order_id uuid, p_rating int, p_comment text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_comment text := nullif(left(trim(coalesce(p_comment, '')), 500), '');
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Choisissez une note de 1 à 5 étoiles.';
  end if;

  select * into v_order from orders where id = p_order_id;
  if not found then
    raise exception 'Commande introuvable.';
  end if;
  if v_order.status is distinct from 'livré' then
    raise exception 'Vous pourrez donner votre avis une fois la commande livrée.';
  end if;
  if v_order.created_at < now() - interval '90 days' then
    raise exception 'Le délai pour donner un avis sur cette commande est dépassé.';
  end if;
  if exists (select 1 from store_reviews where order_id = p_order_id) then
    raise exception 'Vous avez déjà donné votre avis sur cette commande. Merci !';
  end if;

  insert into store_reviews (order_id, store_id, rating, comment, customer_name)
  values (p_order_id, v_order.store_id, p_rating, v_comment,
          nullif(left(split_part(trim(coalesce(v_order.customer_name, '')), ' ', 1), 30), ''));

  return jsonb_build_object('rating', p_rating, 'comment', v_comment);
end $$;
grant execute on function public.submit_review(uuid, int, text) to anon, authenticated;

-- Le vendeur répond (ou efface sa réponse avec un texte vide).
create or replace function public.reply_review(p_review_id uuid, p_reply text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_reply text := nullif(left(trim(coalesce(p_reply, '')), 500), '');
begin
  update store_reviews r
     set vendor_reply = v_reply,
         replied_at   = case when v_reply is null then null else now() end
   where r.id = p_review_id
     and exists (select 1 from stores s where s.id = r.store_id and s.owner_id = auth.uid());
  if not found then
    raise exception 'Avis introuvable.';
  end if;
end $$;
grant execute on function public.reply_review(uuid, text) to authenticated;

-- Lecture publique : moyenne, nombre, répartition et derniers avis visibles.
create or replace function public.get_store_reviews(p_store_id uuid, p_limit int default 10)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'count',   count(*),
    'average', round(avg(rating)::numeric, 1),
    'stars',   jsonb_build_object(
                 '5', count(*) filter (where rating = 5), '4', count(*) filter (where rating = 4),
                 '3', count(*) filter (where rating = 3), '2', count(*) filter (where rating = 2),
                 '1', count(*) filter (where rating = 1)),
    'reviews', coalesce((
      select jsonb_agg(x order by x.created_at desc)
        from (select r.rating, r.comment, r.customer_name, r.vendor_reply, r.replied_at, r.created_at
                from store_reviews r
               where r.store_id = p_store_id and not r.hidden
               order by r.created_at desc
               limit least(greatest(coalesce(p_limit, 10), 0), 50)) x
    ), '[]'::jsonb)
  )
  from store_reviews
  where store_id = p_store_id and not hidden;
$$;
grant execute on function public.get_store_reviews(uuid, int) to anon, authenticated;

-- Suivi public : on indique si l'avis a déjà été donné.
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
