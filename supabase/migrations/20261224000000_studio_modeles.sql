-- =====================================================================
-- FestiSolde — Studio pub : modèles vidéo réservés aux abonnés
-- ---------------------------------------------------------------------
-- Sans abonnement, un seul modèle vidéo est offert (« flash »). Les autres
-- sont visibles en aperçu mais demandent la formule Pro ou 1 crédit
-- (la vidéo est alors sans filigrane).
-- Les affiches gardent leur règle : 2 modèles offerts, les autres en Pro.
-- À exécuter dans le SQL Editor, après 20261223000000_paiement_studio.sql.
-- =====================================================================

begin;

-- Modèles vidéo offerts à tous (doit correspondre à `free: true` dans src/lib/studio/templates.js)
create or replace function public.studio_free_templates()
returns text[]
language sql immutable
as $$
  select array['flash'];
$$;
grant execute on function public.studio_free_templates() to anon, authenticated;

create or replace function public.studio_use_video(p_clean boolean, p_template text default null, p_format text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_store uuid := _studio_store();
  a studio_accounts;
  v_clean boolean := false;
  v_premium boolean := coalesce(p_template, '') <> all (studio_free_templates());
begin
  if v_store is null then
    raise exception 'Créez d''abord votre boutique.';
  end if;

  insert into studio_accounts (store_id) values (v_store) on conflict (store_id) do nothing;
  select * into a from studio_accounts where store_id = v_store for update;

  -- Modèle réservé : formule Pro, ou 1 crédit (vidéo forcément sans filigrane)
  if v_premium and not coalesce(a.pro_until > now(), false) then
    if a.credits < 1 then
      raise exception 'Ce modèle est réservé à la formule Pro. Choisissez le modèle offert ou passez Pro.';
    end if;
    p_clean := true;
  end if;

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

  insert into studio_videos (store_id, template, format, clean)
  values (v_store, coalesce(nullif(left(p_template, 30), ''), 'inconnu'), left(p_format, 20), v_clean);

  return jsonb_build_object('clean', v_clean, 'credits', a.credits, 'pro', coalesce(a.pro_until > now(), false));
end $$;

revoke execute on function public.studio_use_video(boolean, text, text) from public, anon;
grant execute on function public.studio_use_video(boolean, text, text) to authenticated;

commit;
