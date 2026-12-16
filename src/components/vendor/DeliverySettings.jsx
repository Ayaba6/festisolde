// Réglages de livraison du vendeur : zones, tarifs, livraison offerte.
import { useEffect, useState } from 'react';
import { Truck, Plus, Trash2, Loader2, Save, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { ZONE_SUGGESTIONS, cleanZones } from '../../lib/delivery';
import { formatF } from './ui';

export default function DeliverySettings() {
  const [storeId, setStoreId] = useState(null);
  const [zones, setZones] = useState([]);
  const [freeFrom, setFreeFrom] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [notReady, setNotReady] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      const { data, error } = await supabase.from('stores').select('id, delivery_zones, delivery_free_from').eq('owner_id', user.id).maybeSingle();
      if (error) {
        setNotReady(/delivery_/.test(error.message || '') || error.code === '42703');
        const { data: s } = await supabase.from('stores').select('id').eq('owner_id', user.id).maybeSingle();
        setStoreId(s?.id || null);
      } else if (data) {
        setStoreId(data.id);
        setZones(cleanZones(data.delivery_zones));
        setFreeFrom(data.delivery_free_from ?? '');
      }
      setLoading(false);
    })();
  }, []);

  const update = (i, patch) => setZones((list) => list.map((z, j) => (j === i ? { ...z, ...patch } : z)));
  const remove = (i) => setZones((list) => list.filter((_, j) => j !== i));
  const addSuggestion = (s) => setZones((list) => (list.some((z) => z.name.toLowerCase() === s.name.toLowerCase()) ? list : [...list, { ...s }]));

  const save = async () => {
    setSaving(true);
    setNotice(null);
    const clean = cleanZones(zones);
    const { error } = await supabase
      .from('stores')
      .update({ delivery_zones: clean, delivery_free_from: freeFrom === '' ? null : Math.max(0, Number(freeFrom) || 0) })
      .eq('id', storeId);
    setSaving(false);
    if (error) {
      return setNotice({ ok: false, text: /delivery_/.test(error.message || '') ? 'La livraison par zone n’est pas encore activée sur le serveur.' : error.message });
    }
    setZones(clean);
    setNotice({ ok: true, text: clean.length ? 'Tarifs de livraison enregistrés.' : 'Zones retirées : la livraison sera « à convenir ».' });
    setTimeout(() => setNotice(null), 3500);
  };

  // Arrivée depuis « Indiquer vos tarifs de livraison » : on descend jusqu'ici.
  useEffect(() => {
    if (!loading && window.location.hash === '#livraison') {
      document.getElementById('livraison')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading]);

  if (loading) return null;

  return (
    <section className="space-y-6 rounded-3xl border border-stone-100 bg-white p-6 shadow-sm md:p-10" id="livraison" aria-labelledby="livraison-titre">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Truck size={20} /></span>
        <div>
          <h2 id="livraison-titre" className="text-lg font-extrabold text-ink">Livraison</h2>
          <p className="text-sm text-ink-muted">
            Le client choisit sa zone dans le panier et voit le prix exact avant de commander. Sans zone, la livraison reste « à convenir ».
          </p>
        </div>
      </div>

      {notReady && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          La livraison par zone n’est pas encore activée sur le serveur (migration « livraison zones » à exécuter).
        </p>
      )}

      <div className="space-y-3">
        {zones.map((z, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl bg-stone-50 p-2 sm:flex-nowrap sm:bg-transparent sm:p-0">
            <input
              className="shop-input w-full min-w-0 sm:flex-1"
              value={z.name}
              maxLength={60}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Nom de la zone"
              aria-label={`Nom de la zone ${i + 1}`}
            />
            <label className="relative flex-1 sm:w-32 sm:flex-none">
              <span className="sr-only">Tarif de la zone {z.name}</span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                className="shop-input pr-8 text-right"
                value={z.fee}
                onChange={(e) => update(i, { fee: e.target.value })}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">F</span>
            </label>
            <button type="button" onClick={() => remove(i)} className="rounded-lg p-2.5 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label={`Retirer la zone ${z.name}`}>
              <Trash2 size={17} />
            </button>
          </div>
        ))}
        {zones.length === 0 && <p className="rounded-2xl border border-dashed border-stone-200 p-4 text-center text-sm text-ink-muted">Aucune zone pour l’instant.</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setZones((l) => [...l, { name: '', fee: 0 }])} className="shop-btn-ghost py-2 text-sm">
          <Plus size={16} /> Ajouter une zone
        </button>
        {ZONE_SUGGESTIONS.filter((s) => !zones.some((z) => z.name.toLowerCase() === s.name.toLowerCase())).map((s) => (
          <button key={s.name} type="button" onClick={() => addSuggestion(s)} className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-stone-200">
            + {s.name} · {s.fee ? formatF(s.fee) : 'gratuit'}
          </button>
        ))}
      </div>

      <label className="block max-w-xs">
        <span className="mb-1.5 block text-sm font-semibold text-ink">Livraison offerte à partir de <span className="font-normal text-ink-muted">(facultatif)</span></span>
        <span className="relative block">
          <input type="number" min={0} inputMode="numeric" className="shop-input pr-8" value={freeFrom} onChange={(e) => setFreeFrom(e.target.value)} placeholder="Ex : 25 000" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">F</span>
        </span>
        <span className="mt-1 block text-xs text-ink-muted">Encourage les clients à acheter un article de plus.</span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={saving || !storeId} className="shop-btn-primary">
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Enregistrer la livraison
        </button>
        {notice && (
          <span className={`flex items-center gap-1.5 text-sm font-semibold ${notice.ok ? 'text-green-700' : 'text-red-600'}`} role="status">
            {notice.ok && <CheckCircle2 size={16} />} {notice.text}
          </span>
        )}
      </div>
    </section>
  );
}
