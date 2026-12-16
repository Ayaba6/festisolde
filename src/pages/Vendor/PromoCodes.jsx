// Codes promo du vendeur : créer, partager sur WhatsApp, suivre, désactiver.
import { useEffect, useState } from 'react';
import { Ticket, Plus, MessageCircle, Copy, Check, Loader2, Power, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { PageHeader, Card, PageLoader, EmptyState, Modal } from '../../components/vendor/ui';
import { normalizeCode, validatePromo, promoValueLabel, promoConditions, promoStatus, promoShareText } from '../../lib/promoCodes';
import { whatsappShareUrl } from '../../lib/share';
import { fromDateInput } from '../../lib/promo';

const STATUS_TONE = {
  on: 'bg-green-50 text-green-700',
  off: 'bg-stone-100 text-ink-muted',
  expired: 'bg-stone-100 text-ink-muted',
  used: 'bg-amber-50 text-amber-800',
};

const IDEAS = [
  { code: 'BIENVENUE', kind: 'amount', value: 500, hint: 'Premiers clients' },
  { code: 'FETES10', kind: 'percent', value: 10, hint: 'Fêtes de fin d’année' },
  { code: 'FIDELE', kind: 'percent', value: 5, hint: 'Clients fidèles' },
];

export default function PromoCodes() {
  const [store, setStore] = useState(null);
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notReady, setNotReady] = useState(false);
  const [creating, setCreating] = useState(null); // valeurs initiales du formulaire
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      const { data: s } = await supabase.from('stores').select('id, name, slug').eq('owner_id', user.id).maybeSingle();
      setStore(s);
      if (s) {
        const { data, error } = await supabase.from('promo_codes').select('*').eq('store_id', s.id).order('created_at', { ascending: false });
        if (error) setNotReady(true);
        else setCodes(data || []);
      }
      setLoading(false);
    })();
  }, []);

  const toggle = async (promo) => {
    const { error } = await supabase.from('promo_codes').update({ active: !promo.active }).eq('id', promo.id);
    if (error) return alert(error.message);
    setCodes((list) => list.map((c) => (c.id === promo.id ? { ...c, active: !c.active } : c)));
  };

  const remove = async (promo) => {
    if (!window.confirm(`Supprimer le code ${promo.code} ? Les commandes déjà passées gardent leur réduction.`)) return;
    const { error } = await supabase.from('promo_codes').delete().eq('id', promo.id);
    if (error) return alert(error.message);
    setCodes((list) => list.filter((c) => c.id !== promo.id));
  };

  const copy = async (promo) => {
    try {
      await navigator.clipboard.writeText(promoShareText(promo, store));
      setCopied(promo.id);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* indisponible */ }
  };

  if (loading) return <PageLoader label="Chargement de vos codes…" />;
  if (!store) return <EmptyState icon={Ticket} title="Aucune boutique liée à ce compte" />;

  return (
    <div>
      {creating && (
        <PromoForm
          store={store}
          initial={creating}
          existing={codes.map((c) => c.code)}
          onClose={() => setCreating(null)}
          onCreated={(promo) => { setCodes((list) => [promo, ...list]); setCreating(null); }}
        />
      )}

      <PageHeader
        eyebrow="Ventes"
        title="Codes promo"
        subtitle="Offrez une réduction à partager sur WhatsApp. Le client saisit le code dans son panier."
        actions={!notReady && (
          <button onClick={() => setCreating({})} className="shop-btn-primary"><Plus size={18} /> Nouveau code</button>
        )}
      />

      {notReady ? (
        <p className="rounded-2xl bg-amber-50 px-5 py-4 text-sm font-semibold text-amber-900">
          Les codes promo ne sont pas encore activés sur le serveur (migration « codes promo » à exécuter).
        </p>
      ) : codes.length === 0 ? (
        <Card className="p-6">
          <p className="font-bold text-ink">Quelques idées pour commencer</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {IDEAS.map((idea) => (
              <button
                key={idea.code}
                type="button"
                onClick={() => setCreating(idea)}
                className="rounded-2xl border-2 border-dashed border-orange-200 p-4 text-left transition hover:border-orange-400 hover:bg-orange-50/50"
              >
                <span className="block font-mono text-lg font-extrabold tracking-wide text-ink">{idea.code}</span>
                <span className="block font-bold text-orange-600">{promoValueLabel(idea)}</span>
                <span className="block text-sm text-ink-muted">{idea.hint}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {codes.map((promo) => {
            const status = promoStatus(promo);
            const cond = promoConditions(promo);
            return (
              <li key={promo.id}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xl font-extrabold tracking-wide text-ink">{promo.code}</p>
                      <p className="font-bold text-orange-600">{promoValueLabel(promo)}</p>
                      {cond && <p className="mt-0.5 text-sm text-ink-muted">{cond}</p>}
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_TONE[status.key]}`}>{status.label}</span>
                  </div>
                  <p className="mt-3 text-sm text-ink-soft">
                    Utilisé <span className="font-bold text-ink">{promo.used_count}</span> fois{promo.max_uses ? ` sur ${promo.max_uses}` : ''}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {status.key === 'on' && (
                      <>
                        <a href={whatsappShareUrl(promoShareText(promo, store))} target="_blank" rel="noopener noreferrer" className="shop-btn bg-[#25D366] px-4 py-2 text-sm text-white hover:bg-[#1fb857]">
                          <MessageCircle size={16} /> Partager
                        </a>
                        <button type="button" onClick={() => copy(promo)} className="shop-btn-ghost px-4 py-2 text-sm">
                          {copied === promo.id ? <Check size={16} /> : <Copy size={16} />} {copied === promo.id ? 'Copié' : 'Copier'}
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => toggle(promo)} className="ml-auto rounded-lg p-2 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={promo.active ? `Désactiver ${promo.code}` : `Réactiver ${promo.code}`} title={promo.active ? 'Désactiver' : 'Réactiver'}>
                      <Power size={17} />
                    </button>
                    {promo.used_count === 0 && (
                      <button type="button" onClick={() => remove(promo)} className="rounded-lg p-2 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer ${promo.code}`} title="Supprimer">
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PromoForm({ store, initial, existing, onClose, onCreated }) {
  const [code, setCode] = useState(initial.code || '');
  const [kind, setKind] = useState(initial.kind || 'percent');
  const [value, setValue] = useState(initial.value ?? '');
  const [minAmount, setMinAmount] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const clean = normalizeCode(code);
    const problem = validatePromo({ code: clean, kind, value }) || (existing.includes(clean) ? 'Vous avez déjà un code avec ce nom.' : null);
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    const { data, error: err } = await supabase
      .from('promo_codes')
      .insert({
        store_id: store.id,
        code: clean,
        kind,
        value: Number(value),
        min_amount: minAmount === '' ? null : Number(minAmount),
        max_uses: maxUses === '' ? null : Math.max(1, Math.round(Number(maxUses))),
        ends_at: fromDateInput(endDate),
      })
      .select()
      .single();
    setSaving(false);
    if (err) return setError(/promo_codes_store_code|duplicate/.test(err.message) ? 'Vous avez déjà un code avec ce nom.' : err.message);
    onCreated(data);
  };

  return (
    <Modal title="Nouveau code promo" onClose={onClose} size="max-w-lg">
      <form onSubmit={submit} noValidate className="space-y-5 p-6">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Code</span>
          <input
            className="shop-input font-mono text-lg font-bold uppercase tracking-wide"
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            placeholder="TABASKI10"
            autoFocus
          />
        </label>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Réduction</legend>
          <div className="flex gap-2">
            <div className="flex shrink-0 rounded-xl bg-stone-100 p-1">
              {[['percent', '%'], ['amount', 'F']].map(([k, label]) => (
                <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
                  className={`rounded-lg px-4 py-2 text-sm font-bold ${kind === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted'}`}>
                  {label}
                </button>
              ))}
            </div>
            <input type="number" min={1} inputMode="numeric" className="shop-input" value={value}
              onChange={(e) => setValue(e.target.value)} placeholder={kind === 'percent' ? '10' : '1000'}
              aria-label={kind === 'percent' ? 'Pourcentage de réduction' : 'Montant de la réduction en francs'} />
          </div>
        </fieldset>

        <details className="rounded-2xl bg-stone-50 p-4">
          <summary className="cursor-pointer text-sm font-bold text-ink">Conditions (facultatif)</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Achat minimum (F)</span>
              <input type="number" min={0} inputMode="numeric" className="shop-input" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="10 000" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Utilisations max.</span>
              <input type="number" min={1} inputMode="numeric" className="shop-input" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="Illimité" />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-sm font-semibold">Valable jusqu’au</span>
              <input type="date" className="shop-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          </div>
        </details>

        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}

        <button type="submit" disabled={saving} className="shop-btn-primary w-full">
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Ticket size={18} />} Créer le code
        </button>
      </form>
    </Modal>
  );
}
