// Forfaits boutique (nombre d'articles en ligne) : compteur, choix du forfait, demande de paiement.
import { useEffect, useState } from 'react';
import { Store, Check, Loader2, MessageCircle, Clock, Infinity as InfinityIcon, Rocket } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { ADMIN_WHATSAPP } from '../../lib/config';
import { PLANS, catalogUsage, upgradeOptions, limitLabel } from '../../lib/catalog';
import { Modal, formatF } from './ui';

const dateFR = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function useCatalogStatus() {
  const [status, setStatus] = useState(undefined); // undefined = chargement, null = indisponible
  const refresh = async () => {
    const { data, error } = await supabase.rpc('catalog_status');
    setStatus(error ? null : data);
    return error ? null : data;
  };
  useEffect(() => { refresh(); }, []);
  return { status, refresh, setStatus };
}

// Barre « 12 / 15 articles en ligne »
export function CatalogMeter({ status, onUpgrade, className = '' }) {
  const u = catalogUsage(status);
  if (!u) return null;
  const plan = PLANS[status.plan] || PLANS.gratuit;
  if (u.limit === null) {
    return (
      <p className={`flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ${className}`}>
        <InfinityIcon size={17} /> {plan.label} : {u.used} article{u.used > 1 ? 's' : ''} en ligne, sans limite.
      </p>
    );
  }
  const tone = u.full ? 'bg-red-500' : u.near ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className={`rounded-2xl border border-stone-100 bg-white p-4 shadow-card ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <p className="text-sm font-bold text-ink">
            {u.used} / {u.limit} articles en ligne <span className="font-semibold text-ink-muted">· {plan.label}{status.bonus ? ` + ${status.bonus} offerts` : ''}</span>
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={u.used} aria-valuemin={0} aria-valuemax={u.limit} aria-label="Articles en ligne">
            <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${Math.max(3, u.pct)}%` }} />
          </div>
          <p className={`mt-1.5 text-xs ${u.full ? 'font-semibold text-red-700' : u.near ? 'font-semibold text-amber-800' : 'text-ink-muted'}`}>
            {u.full
              ? 'Limite atteinte : masquez un article ou agrandissez votre boutique pour en ajouter.'
              : u.near
                ? `Plus que ${u.left} place${u.left > 1 ? 's' : ''}. Pensez à agrandir votre boutique.`
                : `Encore ${u.left} place${u.left > 1 ? 's' : ''}. Les articles masqués ne comptent pas.`}
          </p>
        </div>
        {onUpgrade && (
          <button type="button" onClick={onUpgrade} className={`${u.full || u.near ? 'shop-btn-primary' : 'shop-btn-ghost'} w-full shrink-0 px-4 sm:w-auto py-2.5 text-sm`}>
            <Rocket size={16} /> Agrandir ma boutique
          </button>
        )}
      </div>
    </div>
  );
}

function waLink(storeName, r) {
  const msg = `Bonjour FestiSolde ! Je souhaite agrandir ma boutique.\n\nBoutique : ${storeName || ''}\nForfait : ${PLANS[r.plan]?.label} · ${r.years} an${r.years > 1 ? 's' : ''}\n` +
    `Montant : ${formatF(r.amount)}CFA\nRéf. demande : ${String(r.id).slice(0, 8).toUpperCase()}`;
  return `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(msg)}`;
}

// Choix du forfait et demande (paiement Mobile Money, validé par l'admin)
export function UpgradeModal({ status, storeName, reason, onClose, onDone }) {
  const options = upgradeOptions(status);
  const [plan, setPlan] = useState(options[0]?.plan || 'plus');
  const [years, setYears] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const chosen = options.find((o) => o.plan === plan) || options[0];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('catalog_request', { p_plan: plan, p_years: years });
    setBusy(false);
    if (e) return setError(e.message);
    setSent(data);
    onDone?.();
  };

  return (
    <Modal
      title={sent ? 'Demande enregistrée' : 'Agrandir ma boutique'}
      subtitle={sent ? 'Plus qu’une étape' : reason || 'Publiez plus d’articles et vendez davantage'}
      onClose={onClose}
      size="max-w-lg"
    >
      {sent ? (
        <div className="space-y-5 p-6 text-center">
          <p className="text-ink-soft">
            Envoyez votre demande sur WhatsApp et faites le dépôt de <b className="text-ink">{formatF(sent.amount)}</b> par Orange Money ou Moov Money.
            Votre forfait est activé dès réception du paiement.
          </p>
          <a href={waLink(storeName, sent)} target="_blank" rel="noopener noreferrer" className="shop-btn w-full bg-[#25D366] py-4 text-white hover:opacity-90">
            <MessageCircle size={18} /> Finaliser sur WhatsApp
          </a>
          <button type="button" onClick={onClose} className="text-sm font-bold text-ink-muted hover:text-ink">Fermer</button>
        </div>
      ) : (
        <div className="space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map((o) => (
              <button
                key={o.plan} type="button" onClick={() => setPlan(o.plan)} aria-pressed={plan === o.plan}
                className={`relative rounded-2xl border-2 p-4 text-left transition ${plan === o.plan ? 'border-orange-500 ring-4 ring-orange-100' : 'border-stone-100 hover:border-stone-200'}`}
              >
                {o.plan === 'illimite' && <span className="absolute -top-2.5 right-3 rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">Le plus libre</span>}
                <span className="flex items-center gap-2 font-extrabold text-ink">
                  {o.plan === 'illimite' ? <InfinityIcon size={18} /> : <Store size={18} />} {o.label}
                </span>
                <span className="mt-1 block text-sm text-ink-muted">{limitLabel(o.limit)}</span>
                <span className="mt-3 block text-xl font-extrabold text-ink">{formatF(o.year)}<span className="text-sm font-semibold text-ink-muted"> / an</span></span>
              </button>
            ))}
          </div>

          <div>
            <p className="mb-2 text-sm font-bold">Durée</p>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((y) => (
                <button key={y} type="button" onClick={() => setYears(y)} aria-pressed={years === y}
                  className={`rounded-xl border-2 py-2.5 text-sm font-bold ${years === y ? 'border-ink bg-ink text-white' : 'border-stone-100'}`}>
                  {y} an{y > 1 ? 's' : ''}
                </button>
              ))}
            </div>
          </div>

          <ul className="space-y-1.5 text-sm text-ink-soft">
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" /> Vos articles actuels restent en ligne</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" /> Activation dès réception du dépôt Mobile Money</li>
            {status?.plan === 'plus' && plan === 'illimite' && (
              <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" /> Le temps restant de Boutique+ est converti, rien n’est perdu</li>
            )}
          </ul>

          {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          <button type="button" onClick={submit} disabled={busy || !chosen} className="shop-btn-primary w-full py-4 text-base">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Rocket size={18} />} Demander · {formatF((chosen?.year || 0) * years)}
          </button>
        </div>
      )}
    </Modal>
  );
}

// Carte complète (Paramètres > Modules)
export default function CatalogPlanCard({ status, storeName, onChanged }) {
  const [open, setOpen] = useState(false);
  if (status === undefined || status === null) return null;
  const plan = PLANS[status.plan] || PLANS.gratuit;
  const prices = status.prices;

  return (
    <div className="overflow-hidden rounded-3xl border border-stone-100 bg-white shadow-card">
      <div className="flex flex-wrap items-start gap-4 bg-gradient-to-br from-orange-500 to-orange-600 p-6 text-white">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Store size={24} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold">Taille de ma boutique</p>
          <p className="text-sm text-white/80">Forfait actuel : <b>{plan.label}</b>{status.active_until && status.plan !== 'gratuit' ? ` jusqu’au ${dateFR(status.active_until)}` : ''}</p>
        </div>
      </div>
      <div className="space-y-4 p-6">
        <CatalogMeter status={status} />
        <div className="grid gap-2 text-sm sm:grid-cols-3">
          <PlanLine name="Gratuit" detail={`${prices.free} articles`} price="0 F" active={status.plan === 'gratuit'} />
          <PlanLine name="Boutique+" detail={`${prices.plus.limit} articles`} price={`${formatF(prices.plus.year)}/an`} active={status.plan === 'plus'} />
          <PlanLine name="Illimitée" detail="Sans limite" price={`${formatF(prices.illimite.year)}/an`} active={status.plan === 'illimite'} />
        </div>
        {status.last_plan && status.plan === 'gratuit' && status.active_until && (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
            Votre forfait {PLANS[status.last_plan]?.label} a pris fin le {dateFR(status.active_until)}. Vos articles restent en ligne, mais vous ne pouvez plus en ajouter au-delà de {status.limit}.
          </p>
        )}
        {status.pending?.length > 0 && (
          <div className="rounded-2xl bg-stone-50 p-3 text-sm">
            <p className="mb-1 flex items-center gap-1.5 font-bold"><Clock size={15} /> En attente de paiement</p>
            {status.pending.map((r) => (
              <p key={r.id} className="flex items-center justify-between gap-2 py-1">
                <span>{PLANS[r.plan]?.label} · {r.years} an{r.years > 1 ? 's' : ''} · {formatF(r.amount)}</span>
                <a href={waLink(storeName, r)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-green-700 underline">WhatsApp</a>
              </p>
            ))}
          </div>
        )}
        <button type="button" onClick={() => setOpen(true)} className="shop-btn-primary w-full py-3.5">
          <Rocket size={18} /> {status.plan === 'gratuit' ? 'Agrandir ma boutique' : 'Prolonger ou changer de forfait'}
        </button>
      </div>
      {open && <UpgradeModal status={status} storeName={storeName} onClose={() => setOpen(false)} onDone={onChanged} />}
    </div>
  );
}

function PlanLine({ name, detail, price, active }) {
  return (
    <div className={`rounded-2xl p-3 ${active ? 'bg-orange-50 ring-2 ring-orange-400' : 'bg-stone-50'}`}>
      <p className="flex items-center justify-between font-bold">{name} {active && <span className="text-[11px] font-bold text-orange-700">Actuel</span>}</p>
      <p className="text-ink-muted">{detail}</p>
      <p className="font-semibold">{price}</p>
    </div>
  );
}
