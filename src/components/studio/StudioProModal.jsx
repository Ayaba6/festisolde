// Achat de vidéos sans filigrane : demande enregistrée en base, puis
// - paiement en ligne LigdiCash (activation automatique), si VITE_ONLINE_PAYMENT=true ;
// - sinon dépôt Mobile Money + WhatsApp, validé par l'admin.
import { useState } from 'react';
import { Crown, Minus, Plus, MessageCircle, Loader2, CheckCircle2, Clock, Smartphone } from 'lucide-react';
import { Modal, formatF } from '../vendor/ui';
import { ADMIN_WHATSAPP, ONLINE_PAYMENT } from '../../lib/config';
import { launchActive } from '../../lib/studio/offers';

export default function StudioProModal({ status, storeName, onClose, onRequest, onPay }) {
  const prices = status.prices || { unit: 250, pro: 2000, pro_days: 30 };
  const [plan, setPlan] = useState('pro');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [paying, setPaying] = useState(null);
  const online = ONLINE_PAYMENT && !!onPay;

  // Offre de lancement : le premier mois Pro à prix réduit (le serveur recalcule le montant)
  const launch = launchActive(status) && prices.pro_launch > 0;
  const proPrice = launch ? prices.pro_launch : prices.pro;
  const amount = plan === 'pro' ? proPrice : prices.unit * qty;
  const describe = (r) => (r.plan === 'pro'
    ? `Formule Pro (${prices.pro_days * r.quantity} jours)`
    : `${r.quantity} vidéo${r.quantity > 1 ? 's' : ''} sans filigrane`);

  const waLink = (r) => {
    const msg = `Bonjour FestiSolde ! Je souhaite activer le Studio pub.\n\n` +
      `Boutique : ${storeName}\nFormule : ${describe(r)}\nMontant : ${formatF(r.amount)}CFA\n` +
      `Réf. demande : ${String(r.id).slice(0, 8).toUpperCase()}`;
    return `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(msg)}`;
  };

  // Redirige vers LigdiCash ; en cas d'échec on reste ici avec le message (WhatsApp reste possible).
  const pay = async (r) => {
    setPaying(r.id);
    setError(null);
    try {
      await onPay(r.id);
    } catch (e) {
      setError(e?.message || 'Le paiement en ligne est indisponible.');
      setPaying(null);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    let r = null;
    try {
      r = await onRequest(plan, plan === 'pro' ? 1 : qty);
      setSent(r);
    } catch (e) {
      setError(e?.message || 'La demande n\'a pas pu être envoyée.');
    }
    setBusy(false);
    if (r && online) await pay(r);
  };

  if (sent) {
    return (
      <Modal title="Demande enregistrée" subtitle="Plus qu'une étape" onClose={onClose} size="max-w-md">
        <div className="space-y-5 p-6 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-50 text-green-600"><CheckCircle2 size={34} /></span>
          {online ? (
            <p className="text-ink-soft">
              Payez <b className="text-ink">{formatF(sent.amount)}</b> par Orange Money ou Moov Money :
              votre <b className="text-ink">{describe(sent).toLowerCase()}</b> s'active automatiquement dès la confirmation.
            </p>
          ) : (
            <p className="text-ink-soft">
              Envoyez-nous votre demande sur WhatsApp et faites le dépôt de <b className="text-ink">{formatF(sent.amount)}</b> par Orange Money ou Moov Money.
              Dès que le paiement est reçu, nous activons votre <b className="text-ink">{describe(sent).toLowerCase()}</b>.
            </p>
          )}
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          {online && (
            <button type="button" onClick={() => pay(sent)} disabled={!!paying} className="shop-btn-primary w-full py-4 text-base">
              {paying ? <Loader2 size={18} className="animate-spin" /> : <Smartphone size={18} />} Payer {formatF(sent.amount)} maintenant
            </button>
          )}
          <a href={waLink(sent)} target="_blank" rel="noopener noreferrer"
            className={online ? 'shop-btn w-full border border-stone-200 py-3 hover:bg-stone-50' : 'shop-btn w-full bg-[#25D366] py-4 text-white hover:opacity-90'}>
            <MessageCircle size={18} /> {online ? 'Payer en direct via WhatsApp' : 'Finaliser sur WhatsApp'}
          </a>
          <button type="button" onClick={onClose} className="text-sm font-bold text-ink-muted hover:text-ink">Fermer</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Studio pub Pro" subtitle="Des pubs pro, sans payer de graphiste" onClose={onClose} size="max-w-lg">
      <div className="space-y-5 p-6">
        <div className="grid grid-cols-2 gap-3">
          <div
            role="button" tabIndex={0}
            onClick={() => setPlan('unite')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlan('unite'); } }}
            className={`cursor-pointer rounded-2xl border-2 p-4 transition ${plan === 'unite' ? 'border-orange-500 ring-4 ring-orange-100' : 'border-stone-100'}`}
          >
            <p className="font-bold">À l'unité</p>
            <p className="mt-1"><span className="text-2xl font-extrabold">{formatF(prices.unit)}</span><span className="text-xs text-ink-muted"> / vidéo</span></p>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <button type="button" onClick={(e) => { e.stopPropagation(); setPlan('unite'); setQty((q) => Math.max(1, q - 1)); }} className="rounded-lg bg-stone-100 p-1.5" aria-label="Moins"><Minus size={14} /></button>
              <b>{qty}</b> vidéo{qty > 1 ? 's' : ''}
              <button type="button" onClick={(e) => { e.stopPropagation(); setPlan('unite'); setQty((q) => Math.min(100, q + 1)); }} className="rounded-lg bg-stone-100 p-1.5" aria-label="Plus"><Plus size={14} /></button>
            </div>
          </div>
          <div
            role="button" tabIndex={0}
            onClick={() => setPlan('pro')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlan('pro'); } }}
            className={`relative cursor-pointer rounded-2xl border-2 bg-orange-50/50 p-4 transition ${plan === 'pro' ? 'border-orange-500 ring-4 ring-orange-100' : 'border-stone-100'}`}
          >
            <span className="absolute -top-2.5 right-3 rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-bold text-white">{launch ? 'Offre de lancement −50 %' : 'Le plus rentable'}</span>
            <p className="flex items-center gap-1.5 font-bold"><Crown size={16} className="text-amber-500" /> Pro</p>
            <p className="mt-1">
              <span className="text-2xl font-extrabold">{formatF(proPrice)}</span>
              {launch && <s className="ml-1.5 text-sm text-ink-muted">{formatF(prices.pro)}</s>}
              <span className="text-xs text-ink-muted"> / {launch ? '1er mois' : `${prices.pro_days} j`}</span>
            </p>
            <p className="mt-3 text-sm text-ink-muted">Vidéos illimitées + toutes les affiches</p>
          </div>
        </div>

        {status.pending?.length > 0 && (
          <div className="rounded-2xl bg-stone-50 p-3 text-sm">
            <p className="mb-1 flex items-center gap-1.5 font-bold"><Clock size={15} /> En attente de paiement</p>
            {status.pending.map((r) => (
              <p key={r.id} className="flex items-center justify-between gap-2 py-1">
                <span>{describe(r)} · {formatF(r.amount)}</span>
                {online ? (
                  <button type="button" onClick={() => pay(r)} disabled={!!paying} className="shrink-0 text-xs font-bold text-orange-700 underline">
                    {paying === r.id ? 'Redirection…' : 'Payer'}
                  </button>
                ) : (
                  <a href={waLink(r)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-green-700 underline">WhatsApp</a>
                )}
              </p>
            ))}
          </div>
        )}

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

        <button type="button" onClick={submit} disabled={busy || !!paying} className="shop-btn-primary w-full py-4 text-base">
          {busy || paying ? <Loader2 size={18} className="animate-spin" /> : <Crown size={18} />} {online ? 'Payer' : 'Demander'} · {formatF(amount)}
        </button>
        <p className="text-center text-xs text-ink-muted">
          {online
            ? 'Paiement sécurisé LigdiCash par Orange Money ou Moov Money. Activation automatique.'
            : 'Paiement par Orange Money ou Moov Money. Activation dès réception du dépôt.'}
        </p>
      </div>
    </Modal>
  );
}
