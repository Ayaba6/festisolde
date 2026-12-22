-- Festival reporté à 2027 : plus aucune réservation ni paiement de stand.
-- Les réservations et paiements existants restent visibles (vendeur et admin).
-- Pour rouvrir en 2027 : remettre les deux « grant » ci-dessous,
--   grant execute on function public.reserve_festival_stand(text) to authenticated;
--   grant execute on function public.festival_prepare_payment(uuid, uuid) to service_role;
-- puis changer l'édition 'noel-2026' et passer FESTIVAL.postponed à false (src/lib/festival.js).

revoke execute on function public.reserve_festival_stand(text) from public, anon, authenticated;
revoke execute on function public.festival_prepare_payment(uuid, uuid) from public, anon, authenticated, service_role;
