// Boutons de traitement d'une commande : étape suivante en un geste
// + message WhatsApp prêt à envoyer au client.
import { useState } from 'react';
import { Check, Truck, MessageCircle, Loader2, X } from 'lucide-react';
import { nextOrderStep, customerWhatsappUrl } from '../../lib/orders';

export default function OrderActions({ order, store, onStatus, showCancel = false, className = '' }) {
  const [busy, setBusy] = useState(false);
  // Après un changement d'étape, on invite le vendeur à prévenir le client.
  const [nudge, setNudge] = useState(false);
  const step = nextOrderStep(order.status);
  const waUrl = customerWhatsappUrl(order, store);
  const canCancel = showCancel && !['livré', 'annulé'].includes(order.status);

  const change = async (to) => {
    setBusy(true);
    const ok = await onStatus(order, to);
    setBusy(false);
    if (ok) setNudge(true);
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {step && (
        <button
          type="button"
          disabled={busy}
          onClick={() => change(step.to)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold text-white transition disabled:opacity-60 ${step.to === 'livré' ? 'bg-green-600 hover:bg-green-700' : 'bg-ink hover:bg-stone-800'}`}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : step.to === 'livré' ? <Truck size={16} /> : <Check size={16} />}
          {step.label}
        </button>
      )}
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setNudge(false)}
          aria-label={`Prévenir ${order.customer_name || 'le client'} sur WhatsApp`}
          title="Message prêt à envoyer au client"
          className={`inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-white transition hover:bg-[#1fb857] ${nudge ? 'ring-4 ring-[#25D366]/30 animate-pulse' : ''}`}
        >
          <MessageCircle size={16} />
          <span className={nudge ? '' : 'hidden sm:inline'}>{nudge ? 'Prévenir le client' : 'WhatsApp'}</span>
        </a>
      )}
      {canCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={() => change('annulé')}
          className="rounded-xl p-2 text-ink-muted transition hover:bg-red-50 hover:text-red-600"
          aria-label="Annuler la commande"
          title="Annuler la commande"
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}
