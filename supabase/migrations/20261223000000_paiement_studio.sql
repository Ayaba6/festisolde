-- =====================================================================
-- FestiSolde — Paiement automatique du Studio pub par LigdiCash
-- ---------------------------------------------------------------------
-- Le vendeur crée sa demande (studio_request, inchangée), puis la paie en
-- ligne (Edge Function studio-pay). Dès que LigdiCash confirme le paiement,
-- les droits sont activés automatiquement (confirm_payment), sans l'admin.
-- Le paiement par dépôt + validation manuelle reste possible.
-- À exécuter dans le SQL Editor, après 20261222000000_codes_promo.sql.
-- =====================================================================

begin;

-- 1. La table payments sert aussi au Studio
alter table public.payments add column if not exists studio_request_id uuid
  references public.studio_requests(id) on delete cascade;
alter table public.payments drop constraint if exists payments_target_check;
alter table public.payments add constraint payments_target_check
  check (num_nonnulls(order_id, stand_id, studio_request_id) = 1);
create index if not exists payments_studio_idx on public.payments(studio_request_id);

drop policy if exists "payments: lecture de ses paiements studio" on public.payments;
create policy "payments: lecture de ses paiements studio"
  on public.payments for select to authenticated
  using (
    studio_request_id in (select r.id from public.studio_requests r
                          join public.stores s on s.id = r.store_id
                          where s.owner_id = auth.uid())
  );

-- Mode de règlement d'une demande (affiché dans l'admin)
alter table public.studio_requests add column if not exists paid_online boolean not null default false;

-- 2. Attribution des droits (commune à l'admin et au paiement en ligne)
create or replace function public._studio_grant(p_request_id uuid, p_by uuid default null, p_online boolean default false)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r studio_requests;
  v_days integer := (studio_prices()->>'pro_days')::int;
begin
  select * into r from studio_requests where id = p_request_id for update;
  if not found or r.status <> 'en_attente' then
    return;  -- déjà traitée : rien à faire (idempotent)
  end if;

  insert into studio_accounts (store_id) values (r.store_id) on conflict (store_id) do nothing;
  if r.plan = 'unite' then
    update studio_accounts set credits = credits + r.quantity, updated_at = now() where store_id = r.store_id;
  else
    update studio_accounts
       set pro_until = greatest(coalesce(pro_until, now()), now()) + make_interval(days => v_days * r.quantity),
           updated_at = now()
     where store_id = r.store_id;
  end if;

  update studio_requests
     set status = 'valide', decided_at = now(), decided_by = p_by, paid_online = p_online
   where id = p_request_id;
end $$;
revoke execute on function public._studio_grant(uuid, uuid, boolean) from public, anon, authenticated;

-- L'admin passe désormais par la même fonction.
create or replace function public.admin_studio_decide(p_id uuid, p_decision text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r studio_requests;
begin
  if not is_admin() then
    raise exception 'Réservé à l''administrateur.';
  end if;
  if p_decision not in ('valide', 'rejete') then
    raise exception 'Décision invalide.';
  end if;
  select * into r from studio_requests where id = p_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if r.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  if p_decision = 'valide' then
    perform _studio_grant(p_id, auth.uid(), false);
  else
    update studio_requests set status = 'rejete', decided_at = now(), decided_by = auth.uid() where id = p_id;
  end if;
end $$;

-- 3. Montant à payer (appelée par l'Edge Function, jamais par le navigateur)
create or replace function public.studio_prepare_payment(p_request_id uuid, p_user uuid)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  r studio_requests;
begin
  select q.* into r
    from studio_requests q
    join stores s on s.id = q.store_id
   where q.id = p_request_id and s.owner_id = p_user;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if r.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;
  if exists (select 1 from payments where studio_request_id = r.id and status = 'completed') then
    raise exception 'Cette demande est déjà payée.';
  end if;
  return r.amount;
end $$;
revoke execute on function public.studio_prepare_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.studio_prepare_payment(uuid, uuid) to service_role;

-- 4. confirm_payment : commandes, stands, et maintenant Studio
create or replace function public.confirm_payment(
  p_payment_id uuid,
  p_status text,
  p_paid_amount numeric default null,
  p_operator_name text default null,
  p_operator_reference text default null,
  p_from_callback boolean default false
)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_pay   payments%rowtype;
  v_order orders%rowtype;
begin
  if p_status not in ('pending', 'completed', 'notcompleted') then
    raise exception 'Statut de paiement invalide.';
  end if;

  select * into v_pay from payments where id = p_payment_id for update;
  if not found then
    raise exception 'Paiement introuvable.';
  end if;

  if p_from_callback then
    update payments set callback_received_at = coalesce(callback_received_at, now()) where id = p_payment_id;
  end if;

  -- Idempotence : un paiement déjà finalisé ne change plus.
  if v_pay.status <> 'pending' or p_status = 'pending' then
    return v_pay.status;
  end if;

  -- Montant payé inférieur au montant attendu : on refuse.
  if p_status = 'completed' and coalesce(p_paid_amount, 0) < v_pay.amount then
    p_status := 'notcompleted';
  end if;

  update payments
     set status = p_status,
         paid_amount = p_paid_amount,
         operator_name = left(p_operator_name, 60),
         operator_reference = left(p_operator_reference, 120),
         updated_at = now()
   where id = p_payment_id;

  -- Paiement du Studio pub : activation immédiate des droits
  if v_pay.studio_request_id is not null then
    if p_status = 'completed' then
      perform _studio_grant(v_pay.studio_request_id, null, true);
    end if;
    return p_status;
  end if;

  -- Paiement d'un stand du festival
  if v_pay.stand_id is not null then
    if p_status = 'completed' then
      update festival_stands
         set amount_paid = least(45000, amount_paid + v_pay.amount::int),
             status = festival_status_for(least(45000, amount_paid + v_pay.amount::int)),
             updated_at = now()
       where id = v_pay.stand_id;
    end if;
    return p_status;
  end if;

  -- Paiement d'une commande
  select * into v_order from orders where id = v_pay.order_id for update;

  if p_status = 'completed' then
    update orders set payment_status = 'paye' where id = v_order.id;
  elsif v_order.payment_status <> 'paye' and v_order.status <> 'annulé'
        and not exists (select 1 from payments where order_id = v_order.id and status = 'pending' and id <> p_payment_id) then
    -- Paiement échoué ou abandonné : la commande est annulée et le stock remis.
    update orders set status = 'annulé' where id = v_order.id;
  end if;

  return p_status;
end $$;

revoke execute on function public.confirm_payment(uuid, text, numeric, text, text, boolean) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid, text, numeric, text, text, boolean) to service_role;

commit;
