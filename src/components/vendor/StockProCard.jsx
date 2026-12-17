// Abonnement Stock Pro : essai gratuit, affichage du module, demande d'abonnement.
// Utilisé dans les Paramètres (section « Modules ») et sur la page Stock Pro.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Check, Loader2, MessageCircle, Clock, Sparkles, ArrowRight } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { ADMIN_WHATSAPP } from '../../lib/config';
import { Modal, formatF } from './ui';

const FEATURES = [
  'Prix d’achat, marge et bénéfice réel',
  'Valeur de votre stock',
  'Réceptions de marchandise et pertes',
  'Inventaire avec correction des écarts',
  'Alertes par produit et liste à racheter',
  'Historique complet et export Excel',
];

const dateFR = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// Prévient le menu (App) que le module a changé
const announce = (status) => window.dispatchEvent(new CustomEvent('fs-stock-changed', { detail: status }));

export function useStockStatus() {
  const [status, setStatus] = useState(undefined); // undefined = chargement, null = indisponible
  const refresh = async () => {
    const { data, error } = await supabase.rpc('stock_status');
    setStatus(error ? null : data);
    return error ? null : data;
  };
  useEffect(() => { refresh(); }, []);
  const update = (s) => { setStatus(s); announce(s); };
  return { status, refresh, update };
}

export default function StockProCard({ status, onUpdate, storeName, showLink = false }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [subscribe, setSubscribe] = useState(false);

  if (status === undefined) return null;
  if (status === null) {
    return (
      <div className="rounded-3xl border border-stone-100 bg-white p-6 text-sm text-ink-muted shadow-card">
        Stock Pro sera disponible très bientôt.
      </div>
    );
  }

  const price = status.prices?.year ?? 10000;
  const run = async (key, fn) => {
    setBusy(key);
    setError(null);
    const { data, error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    onUpdate?.(data);
  };
  const startTrial = () => run('trial', () => supabase.rpc('stock_start_trial'));
  const setEnabled = (v) => run('toggle', () => supabase.rpc('stock_set_enabled', { p_enabled: v }));

  return (
    <div className="overflow-hidden rounded-3xl border border-stone-100 bg-white shadow-card">
      <div className="flex flex-wrap items-start gap-4 bg-gradient-to-br from-ink to-stone-800 p-6 text-white">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10"><Boxes size={24} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold">Stock Pro</p>
          <p className="text-sm text-white/70">Gérez votre marchandise comme un pro : sachez ce que vous gagnez vraiment.</p>
        </div>
        <p className="text-right"><span className="text-2xl font-extrabold">{formatF(price)}</span><span className="block text-xs text-white/60">par an</span></p>
      </div>

      <div className="space-y-5 p-6">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" /> {f}</li>
          ))}
        </ul>

        {status.active ? (
          <div className="space-y-3 rounded-2xl bg-green-50 p-4">
            <p className="text-sm font-semibold text-green-800">Accès actif jusqu’au {dateFR(status.active_until)}.</p>
            <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
              <span>Afficher Stock Pro dans mon menu</span>
              <button
                type="button" role="switch" aria-checked={!!status.enabled} disabled={busy === 'toggle'}
                onClick={() => setEnabled(!status.enabled)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${status.enabled ? 'bg-green-600' : 'bg-stone-300'}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${status.enabled ? 'left-6' : 'left-1'}`} />
              </button>
            </label>
          </div>
        ) : !status.trial_available && status.active_until ? (
          <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            Votre accès a pris fin le {dateFR(status.active_until)}. Vos données sont conservées : abonnez-vous pour les retrouver et continuer.
          </p>
        ) : null}

        {status.pending?.length > 0 && (
          <div className="rounded-2xl bg-stone-50 p-3 text-sm">
            <p className="mb-1 flex items-center gap-1.5 font-bold"><Clock size={15} /> En attente de paiement</p>
            {status.pending.map((r) => (
              <p key={r.id} className="flex items-center justify-between gap-2 py-1">
                <span>{r.years} an{r.years > 1 ? 's' : ''} · {formatF(r.amount)}</span>
                <a href={waLink(storeName, r)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-green-700 underline">WhatsApp</a>
              </p>
            ))}
          </div>
        )}

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

        <div className="flex flex-col gap-2 sm:flex-row">
          {status.trial_available && !status.active && (
            <button type="button" onClick={startTrial} disabled={!!busy} className="shop-btn-primary flex-1 py-3.5">
              {busy === 'trial' ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />} Essayer 30 jours gratuits
            </button>
          )}
          <button type="button" onClick={() => setSubscribe(true)}
            className={`${status.trial_available && !status.active ? 'shop-btn-ghost' : 'shop-btn-primary'} flex-1 py-3.5`}>
            {status.active ? 'Prolonger mon accès' : 'M’abonner'} · {formatF(price)}/an
          </button>
          {showLink && status.active && (
            <Link to="/products-manage/stock" className="shop-btn-ghost flex-1 py-3.5">Ouvrir Stock Pro <ArrowRight size={16} /></Link>
          )}
        </div>
        {status.trial_available && !status.active && (
          <p className="text-center text-xs text-ink-muted">Sans engagement : rien à payer pendant l’essai.</p>
        )}
      </div>

      {subscribe && (
        <SubscribeModal price={price} storeName={storeName} onClose={() => setSubscribe(false)} onDone={onUpdate} />
      )}
    </div>
  );
}

function waLink(storeName, r) {
  const msg = `Bonjour FestiSolde ! Je souhaite activer Stock Pro.\n\nBoutique : ${storeName || ''}\nDurée : ${r.years} an${r.years > 1 ? 's' : ''}\n` +
    `Montant : ${formatF(r.amount)}CFA\nRéf. demande : ${String(r.id).slice(0, 8).toUpperCase()}`;
  return `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(msg)}`;
}

function SubscribeModal({ price, storeName, onClose, onDone }) {
  const [years, setYears] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('stock_request', { p_years: years });
    setBusy(false);
    if (e) return setError(e.message);
    setSent(data);
    const { data: s } = await supabase.rpc('stock_status');
    if (s) onDone?.(s);
  };

  return (
    <Modal title={sent ? 'Demande enregistrée' : 'Abonnement Stock Pro'} subtitle={sent ? 'Plus qu’une étape' : 'Choisissez la durée'} onClose={onClose} size="max-w-md">
      {sent ? (
        <div className="space-y-5 p-6 text-center">
          <p className="text-ink-soft">
            Envoyez votre demande sur WhatsApp et faites le dépôt de <b className="text-ink">{formatF(sent.amount)}</b> par Orange Money ou Moov Money.
            Stock Pro est activé dès réception du paiement.
          </p>
          <a href={waLink(storeName, sent)} target="_blank" rel="noopener noreferrer" className="shop-btn w-full bg-[#25D366] py-4 text-white hover:opacity-90">
            <MessageCircle size={18} /> Finaliser sur WhatsApp
          </a>
          <button type="button" onClick={onClose} className="text-sm font-bold text-ink-muted hover:text-ink">Fermer</button>
        </div>
      ) : (
        <div className="space-y-4 p-6">
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((y) => (
              <button key={y} type="button" onClick={() => setYears(y)} aria-pressed={years === y}
                className={`rounded-2xl border-2 p-3 text-center transition ${years === y ? 'border-orange-500 ring-4 ring-orange-100' : 'border-stone-100'}`}>
                <span className="block font-bold">{y} an{y > 1 ? 's' : ''}</span>
                <span className="text-sm text-ink-muted">{formatF(price * y)}</span>
              </button>
            ))}
          </div>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          <button type="button" onClick={submit} disabled={busy} className="shop-btn-primary w-full py-4 text-base">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Boxes size={18} />} Demander · {formatF(price * years)}
          </button>
          <p className="text-center text-xs text-ink-muted">Paiement par Orange Money ou Moov Money. Activation dès réception du dépôt.</p>
        </div>
      )}
    </Modal>
  );
}
