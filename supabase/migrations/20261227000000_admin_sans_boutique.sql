-- =====================================================================
-- FestiSolde — Le compte administrateur n'a pas de boutique
-- ---------------------------------------------------------------------
-- 1. Un compte présent dans la table admins ne peut plus créer de boutique.
-- 2. Une boutique déjà créée par un compte admin (inscription par le
--    formulaire vendeur) est masquée du site. Rien n'est supprimé : vous
--    pouvez la supprimer ensuite depuis Admin > Boutiques > sa fiche.
-- À exécuter dans le SQL Editor, après 20261226000000_stock_pro.sql.
-- =====================================================================

begin;

create or replace function public.stores_no_admin_owner()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from admins where user_id = new.owner_id) then
    raise exception 'Un compte administrateur ne peut pas avoir de boutique. Utilisez un autre compte pour vendre.';
  end if;
  return new;
end $$;
revoke execute on function public.stores_no_admin_owner() from public, anon, authenticated;

drop trigger if exists stores_no_admin_owner on public.stores;
create trigger stores_no_admin_owner
  before insert or update of owner_id on public.stores
  for each row execute function public.stores_no_admin_owner();

-- Boutiques existantes des comptes admin : masquées du site
update public.stores
   set status = 'hidden'
 where owner_id in (select user_id from public.admins)
   and coalesce(status, 'active') <> 'hidden';

commit;
