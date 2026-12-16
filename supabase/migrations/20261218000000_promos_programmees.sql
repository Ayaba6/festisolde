-- =====================================================================
-- FestiSolde — Promos programmées
-- ---------------------------------------------------------------------
-- Le vendeur peut fixer une date de fin à son prix promo.
-- * À la commande, le prix promo n'est plus appliqué dès que la date est passée
--   (product_unit_price, utilisée par place_order).
-- * Toutes les 5 minutes, une tâche remet le prix normal (sale_price = null)
--   pour que la boutique affiche partout le bon prix.
-- À exécuter dans le SQL Editor, APRÈS les migrations précédentes (pg_cron requis).
-- =====================================================================

begin;

alter table public.products add column if not exists sale_ends_at timestamptz;

-- Prix appliqué à la commande : la promo ne compte que si elle n'est pas terminée.
create or replace function public.product_unit_price(p public.products)
returns numeric
language sql stable
as $$
  select case
    when p.sale_price is not null and p.sale_price > 0
         and (p.sale_ends_at is null or p.sale_ends_at > now())
      then p.sale_price
    else p.price
  end;
$$;

-- Fin des promos arrivées à échéance : le prix normal revient.
create or replace function public.end_expired_promos()
returns integer
language plpgsql security definer
set search_path = public
as $$
declare n integer;
begin
  update products
     set sale_price = null,
         sale_ends_at = null
   where sale_ends_at is not null
     and sale_ends_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.end_expired_promos() from public, anon, authenticated;

commit;

-- (Re)programmation de la tâche — hors transaction.
-- pg_cron peut aussi s'activer dans Supabase > Database > Extensions > pg_cron.
create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'festisolde-end-promos';
end $$;

select cron.schedule('festisolde-end-promos', '*/5 * * * *', $$select public.end_expired_promos();$$);

-- Vérification : select jobname, schedule, active from cron.job;
