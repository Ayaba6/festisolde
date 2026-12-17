// Stock Pro : marge, valeur du stock, réceptions, pertes, inventaire, historique et export.
// Les actions passent par les fonctions sécurisées (stock_*) ; abonnement expiré = lecture seule.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes, Wallet, TrendingUp, PiggyBank, PackageOpen, Download, MessageCircle, Loader2, Check,
  ClipboardList, History, Truck, Tags, AlertTriangle, Search, Lock,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { PageHeader, Card, PageLoader, StatCard, EmptyState, SectionTitle, formatF } from '../../components/vendor/ui';
import StockProCard, { useStockStatus } from '../../components/vendor/StockProCard';
import {
  MOVEMENT_LABELS, costIndex, inventoryDiffs, margin, reorderList, reorderMessage, salePrice, salesProfit,
  stockCSV, stockValue, thresholdOf, toCSV,
} from '../../lib/stock';

const TABS = [
  ['apercu', 'Vue d’ensemble', Boxes],
  ['produits', 'Prix d’achat & seuils', Tags],
  ['reception', 'Réception & pertes', Truck],
  ['inventaire', 'Inventaire', ClipboardList],
  ['historique', 'Historique', History],
];
const LOSS_REASONS = ['Casse', 'Vol', 'Périmé / abîmé', 'Cadeau / échantillon', 'Autre'];
const TONE = { in: 'text-green-700', out: 'text-ink', loss: 'text-red-600', neutral: 'text-amber-700' };

const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };
const signed = (n) => (n > 0 ? `+${n}` : String(n));
const download = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

export default function StockPro() {
  const { status, refresh: refreshStatus, update } = useStockStatus();
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState(null);
  const [costs, setCosts] = useState({});
  const [moves, setMoves] = useState([]);
  const [orders, setOrders] = useState([]);
  const [sales, setSales] = useState([]);
  const [tab, setTab] = useState('apercu');
  const [flash, setFlash] = useState(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: s } = await supabase.from('stores').select('id, name').eq('owner_id', user.id).maybeSingle();
    setStore(s);
    if (!s) { setProducts([]); return; }
    const since = monthStart();
    const [p, c, m, o, v] = await Promise.all([
      supabase.from('products').select('id, name, price, sale_price, stock_quantity, image_url').eq('store_id', s.id).order('name'),
      supabase.from('product_costs').select('product_id, cost_price, alert_threshold').eq('store_id', s.id),
      supabase.from('stock_movements').select('*').eq('store_id', s.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('orders').select('status, items, created_at').eq('store_id', s.id).gte('created_at', since),
      supabase.from('store_sales').select('status, items, created_at').eq('store_id', s.id).gte('created_at', since),
    ]);
    setProducts(p.data || []);
    setCosts(costIndex(c.data));
    setMoves(m.data || []);
    setOrders(o.data || []);
    setSales(v.data || []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const done = async (text) => {
    setFlash(text);
    setTimeout(() => setFlash(null), 4000);
    await load();
  };

  if (status === undefined || products === null) return <PageLoader label="Ouverture de Stock Pro…" />;

  const active = !!status?.active;
  const hasData = moves.length > 0 || Object.keys(costs).length > 0;

  // Jamais activé (ou module indisponible) : présentation de l'offre seulement
  if (!active && (status?.trial_available || !hasData)) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader eyebrow="Mes produits" title="Stock Pro" subtitle="Votre marchandise sous contrôle : marge, valeur du stock, arrivages, inventaire." />
        <StockProCard status={status} storeName={store?.name} onUpdate={update} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Mes produits"
        title="Stock Pro"
        subtitle="Marge, valeur du stock, arrivages, pertes et inventaire."
        actions={
          <button type="button" onClick={() => download(`stock-${new Date().toISOString().slice(0, 10)}.csv`, stockCSV(products, costs))} className="shop-btn-ghost">
            <Download size={16} /> Exporter (Excel)
          </button>
        }
      />

      {!active && (
        <div className="mb-6">
          <p className="mb-3 flex items-center gap-2 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-900">
            <Lock size={16} /> Accès terminé : vos données restent consultables. Abonnez-vous pour enregistrer de nouveaux mouvements.
          </p>
          <StockProCard status={status} storeName={store?.name} onUpdate={(s) => { update(s); refreshStatus(); }} />
        </div>
      )}
      {flash && <p role="status" className="mb-4 flex items-center gap-2 rounded-2xl bg-green-50 p-3 text-sm font-semibold text-green-800"><Check size={16} /> {flash}</p>}

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {TABS.map(([k, l, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold ${tab === k ? 'bg-ink text-white' : 'bg-white text-ink-muted ring-1 ring-stone-200'}`}>
            <Icon size={16} /> {l}
          </button>
        ))}
      </div>

      {tab === 'apercu' && <Overview products={products} costs={costs} orders={orders} sales={sales} store={store} goTo={setTab} />}
      {tab === 'produits' && <Prices products={products} costs={costs} active={active} onSaved={done} />}
      {tab === 'reception' && <Reception products={products} costs={costs} active={active} onSaved={done} />}
      {tab === 'inventaire' && <Inventory products={products} active={active} onSaved={done} />}
      {tab === 'historique' && <Movements moves={moves} />}
    </div>
  );
}

// ---------------------------------------------------------------------
function Overview({ products, costs, orders, sales, store, goTo }) {
  const value = useMemo(() => stockValue(products, costs), [products, costs]);
  const profit = useMemo(() => salesProfit(orders, sales, costs, monthStart()), [orders, sales, costs]);
  const toBuy = useMemo(() => reorderList(products, costs), [products, costs]);
  const [qty, setQty] = useState({});
  const month = new Date().toLocaleDateString('fr-FR', { month: 'long' });
  const text = reorderMessage(store?.name, toBuy, qty);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Valeur du stock (achat)" value={formatF(value.costValue)} icon={Wallet} tone="blue"
          hint={`${value.units} article${value.units > 1 ? 's' : ''} en boutique`} />
        <StatCard label="Valeur à la vente" value={formatF(value.saleValue)} icon={PackageOpen} tone="orange"
          hint={`Bénéfice possible : ${formatF(value.potentialProfit)}`} />
        <StatCard label={`Bénéfice de ${month}`} value={formatF(profit.profit)} icon={PiggyBank} tone="green"
          hint={profit.revenue ? `Marge ${profit.pct} % sur ${formatF(profit.revenue)} de ventes` : 'Aucune vente avec prix d’achat'} />
        <StatCard label="Produits à racheter" value={toBuy.length} icon={AlertTriangle}
          hint={toBuy.length ? 'Au seuil d’alerte ou en dessous' : 'Tout est bien approvisionné'} />
      </div>

      {(value.missingCost > 0 || profit.coverage < 100) && (
        <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-sky-50 p-4 text-sm text-sky-900">
          <TrendingUp size={16} />
          {value.missingCost > 0 && `${value.missingCost} produit${value.missingCost > 1 ? 's' : ''} sans prix d’achat. `}
          {profit.coverage < 100 && `Le bénéfice couvre ${profit.coverage} % de vos ventes du mois. `}
          <button type="button" onClick={() => goTo('produits')} className="font-bold underline">Renseigner les prix d’achat</button>
        </p>
      )}

      <Card className="p-5 sm:p-6">
        <SectionTitle action={toBuy.length > 0 && (
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="shop-btn bg-[#25D366] px-4 py-2 text-sm text-white hover:opacity-90">
            <MessageCircle size={16} /> Envoyer au fournisseur
          </a>
        )}>À racheter</SectionTitle>
        {toBuy.length === 0 ? (
          <p className="text-sm text-ink-muted">Aucun produit sous son seuil d’alerte.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {toBuy.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.name}</p>
                  <p className={`text-sm ${p.stock_quantity <= 0 ? 'font-semibold text-red-600' : 'text-ink-muted'}`}>
                    {p.stock_quantity <= 0 ? 'Épuisé' : `Reste ${p.stock_quantity}`} · seuil {p.threshold}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold">À commander
                  <input type="number" min="1" inputMode="numeric" value={qty[p.id] ?? p.suggested}
                    onChange={(e) => setQty((q) => ({ ...q, [p.id]: e.target.value }))} className="shop-input w-20 py-2" />
                </label>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
function Prices({ products, costs, active, onSaved }) {
  const [q, setQ] = useState('');
  const list = products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle>Prix d’achat et seuils d’alerte</SectionTitle>
      <p className="-mt-2 mb-4 text-sm text-ink-muted">Le prix d’achat reste privé : vos clients ne le voient jamais. Le seuil déclenche l’alerte « à racheter ».</p>
      <SearchBox value={q} onChange={setQ} />
      {list.length === 0 ? <p className="text-sm text-ink-muted">Aucun produit.</p> : (
        <ul className="divide-y divide-stone-100">
          {list.map((p) => <PriceRow key={`${p.id}-${costs[p.id]?.cost_price}-${costs[p.id]?.alert_threshold}`} p={p} cost={costs[p.id]} costs={costs} active={active} onSaved={onSaved} />)}
        </ul>
      )}
    </Card>
  );
}

function PriceRow({ p, cost, costs, active, onSaved }) {
  const [c, setC] = useState(cost?.cost_price ?? '');
  const [t, setT] = useState(cost?.alert_threshold ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const dirty = String(c) !== String(cost?.cost_price ?? '') || String(t) !== String(cost?.alert_threshold ?? '');
  const m = margin(salePrice(p), c === '' ? null : c);

  const save = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc('stock_set_product', {
      p_product: p.id, p_cost: c === '' ? null : Number(c), p_threshold: t === '' ? null : Number(t),
    });
    setBusy(false);
    if (e) return setError(e.message);
    onSaved(`« ${p.name} » enregistré.`);
  };

  return (
    <li className="flex flex-wrap items-end gap-3 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate font-bold">{p.name}</p>
        <p className="text-sm text-ink-muted">
          Vendu {formatF(salePrice(p))} · stock {p.stock_quantity ?? '—'}
          {m && <span className={m.amount < 0 ? 'font-semibold text-red-600' : 'font-semibold text-green-700'}> · marge {formatF(m.amount)} ({m.pct} %)</span>}
        </p>
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
      </div>
      <label className="text-xs font-semibold text-ink-muted">Prix d’achat (F)
        <input type="number" min="0" inputMode="numeric" value={c} disabled={!active} onChange={(e) => setC(e.target.value)} className="shop-input mt-1 w-32 py-2" />
      </label>
      <label className="text-xs font-semibold text-ink-muted">Alerte à
        <input type="number" min="0" inputMode="numeric" value={t} disabled={!active} placeholder={String(thresholdOf(p, costs))} onChange={(e) => setT(e.target.value)} className="shop-input mt-1 w-24 py-2" />
      </label>
      <button type="button" onClick={save} disabled={!active || !dirty || busy} className="shop-btn-primary px-4 py-2.5 disabled:opacity-40">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Enregistrer
      </button>
    </li>
  );
}

// ---------------------------------------------------------------------
function Reception({ products, costs, active, onSaved }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ReceiveForm products={products} costs={costs} active={active} onSaved={onSaved} />
      <LossForm products={products} active={active} onSaved={onSaved} />
    </div>
  );
}

function ProductSelect({ products, value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="shop-input mt-1.5" required>
      <option value="">Choisir un produit…</option>
      {products.map((p) => <option key={p.id} value={p.id}>{p.name} (stock {p.stock_quantity ?? '—'})</option>)}
    </select>
  );
}

function ReceiveForm({ products, costs, active, onSaved }) {
  const [f, setF] = useState({ product: '', qty: '', cost: '', supplier: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => setF((v) => ({ ...v, ...patch }));
  const current = costs[f.product]?.cost_price;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: er } = await supabase.rpc('stock_receive', {
      p_product: f.product, p_quantity: Number(f.qty), p_unit_cost: f.cost === '' ? null : Number(f.cost),
      p_supplier: f.supplier.trim() || null, p_note: f.note.trim() || null,
    });
    setBusy(false);
    if (er) return setError(er.message);
    const name = products.find((p) => p.id === f.product)?.name;
    setF({ product: '', qty: '', cost: '', supplier: f.supplier, note: '' });
    onSaved(`Arrivage enregistré : « ${name} » passe à ${data.stock} en stock${data.cost_price != null ? `, coût moyen ${formatF(data.cost_price)}` : ''}.`);
  };

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle><span className="flex items-center gap-2"><Truck size={20} className="text-green-600" /> Réception de marchandise</span></SectionTitle>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-semibold">Produit<ProductSelect products={products} value={f.product} onChange={(v) => set({ product: v })} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Quantité reçue
            <input type="number" min="1" required inputMode="numeric" value={f.qty} onChange={(e) => set({ qty: e.target.value })} className="shop-input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold">Prix d’achat unitaire
            <input type="number" min="0" inputMode="numeric" value={f.cost} placeholder={current != null ? String(current) : 'Facultatif'} onChange={(e) => set({ cost: e.target.value })} className="shop-input mt-1.5" />
          </label>
        </div>
        <label className="block text-sm font-semibold">Fournisseur
          <input value={f.supplier} maxLength={80} placeholder="Ex. Grossiste Rood Woko" onChange={(e) => set({ supplier: e.target.value })} className="shop-input mt-1.5" />
        </label>
        <label className="block text-sm font-semibold">Note
          <input value={f.note} maxLength={200} placeholder="Ex. N° de facture" onChange={(e) => set({ note: e.target.value })} className="shop-input mt-1.5" />
        </label>
        <p className="text-xs text-ink-muted">Le prix d’achat devient la moyenne entre votre stock actuel et cet arrivage.</p>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={!active || busy || !f.product} className="shop-btn-primary w-full py-3.5 disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Truck size={18} />} Enregistrer l’arrivage
        </button>
      </form>
    </Card>
  );
}

function LossForm({ products, active, onSaved }) {
  const [f, setF] = useState({ product: '', qty: '', reason: LOSS_REASONS[0], note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => setF((v) => ({ ...v, ...patch }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const note = [f.reason, f.note.trim()].filter(Boolean).join(' · ');
    const { data, error: er } = await supabase.rpc('stock_loss', { p_product: f.product, p_quantity: Number(f.qty), p_note: note });
    setBusy(false);
    if (er) return setError(er.message);
    const name = products.find((p) => p.id === f.product)?.name;
    setF({ product: '', qty: '', reason: LOSS_REASONS[0], note: '' });
    onSaved(`Perte enregistrée : il reste ${data.stock} « ${name} ».`);
  };

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle><span className="flex items-center gap-2"><AlertTriangle size={20} className="text-red-500" /> Perte, casse ou vol</span></SectionTitle>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-semibold">Produit<ProductSelect products={products.filter((p) => p.stock_quantity > 0)} value={f.product} onChange={(v) => set({ product: v })} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Quantité
            <input type="number" min="1" required inputMode="numeric" value={f.qty} onChange={(e) => set({ qty: e.target.value })} className="shop-input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold">Motif
            <select value={f.reason} onChange={(e) => set({ reason: e.target.value })} className="shop-input mt-1.5">
              {LOSS_REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-semibold">Détail
          <input value={f.note} maxLength={150} placeholder="Facultatif" onChange={(e) => set({ note: e.target.value })} className="shop-input mt-1.5" />
        </label>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={!active || busy || !f.product} className="shop-btn w-full border border-red-200 py-3.5 text-red-700 hover:bg-red-50 disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <AlertTriangle size={18} />} Retirer du stock
        </button>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------------
function Inventory({ products, active, onSaved }) {
  const [counts, setCounts] = useState({});
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const diffs = useMemo(() => inventoryDiffs(products, counts), [products, counts]);
  const list = products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));

  const submit = async () => {
    if (!window.confirm(`Corriger le stock de ${diffs.length} produit${diffs.length > 1 ? 's' : ''} selon votre comptage ?`)) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('stock_inventory', { p_counts: diffs.map((d) => ({ product_id: d.product_id, counted: d.counted })) });
    setBusy(false);
    if (e) return setError(e.message);
    setCounts({});
    onSaved(`Inventaire validé : ${data.changed} produit${data.changed > 1 ? 's' : ''} corrigé${data.changed > 1 ? 's' : ''}.`);
  };

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle>Inventaire</SectionTitle>
      <p className="-mt-2 mb-4 text-sm text-ink-muted">Comptez vos articles en boutique et notez le nombre réel. Laissez vide ce que vous n’avez pas compté.</p>
      <SearchBox value={q} onChange={setQ} />
      <ul className="divide-y divide-stone-100">
        {list.map((p) => {
          const d = diffs.find((x) => x.product_id === p.id);
          return (
            <li key={p.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="text-xs text-ink-muted">Stock enregistré : {p.stock_quantity ?? 'non suivi'}</p>
              </div>
              {d && <span className={`text-sm font-bold ${d.diff < 0 ? 'text-red-600' : 'text-green-700'}`}>{signed(d.diff)}</span>}
              <input type="number" min="0" inputMode="numeric" aria-label={`Compté pour ${p.name}`} disabled={!active}
                value={counts[p.id] ?? ''} placeholder={p.stock_quantity != null ? String(p.stock_quantity) : '—'}
                onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))} className="shop-input w-24 py-2" />
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-3 mt-4 rounded-2xl bg-white/95 p-3 shadow-card ring-1 ring-stone-100 backdrop-blur">
        {error && <p className="mb-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="button" onClick={submit} disabled={!active || busy || diffs.length === 0} className="shop-btn-primary w-full py-3.5 disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <ClipboardList size={18} />}
          {diffs.length ? `Valider l’inventaire (${diffs.length} écart${diffs.length > 1 ? 's' : ''})` : 'Aucun écart pour l’instant'}
        </button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
function Movements({ moves }) {
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  const list = moves.filter((m) => (!reason || m.reason === reason) && (m.product_name || '').toLowerCase().includes(q.trim().toLowerCase()));

  const exportCSV = () => download('mouvements-stock.csv', toCSV(
    ['Date', 'Produit', 'Mouvement', 'Quantité', 'Stock après', 'Prix achat', 'Fournisseur', 'Note'],
    list.map((m) => [new Date(m.created_at).toLocaleString('fr-FR'), m.product_name, MOVEMENT_LABELS[m.reason]?.label || m.reason,
      m.delta, m.stock_after, m.unit_cost == null ? null : Number(m.unit_cost), m.supplier, m.note]),
  ));

  if (!moves.length) {
    return <EmptyState icon={History} title="Aucun mouvement pour l’instant" text="Chaque vente, arrivage, perte ou correction de stock apparaîtra ici." />;
  }
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle action={<button type="button" onClick={exportCSV} className="shop-btn-ghost px-3 py-2 text-sm"><Download size={15} /> Exporter</button>}>Historique des mouvements</SectionTitle>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="flex-1"><SearchBox value={q} onChange={setQ} /></div>
        <select value={reason} onChange={(e) => setReason(e.target.value)} className="shop-input sm:w-60" aria-label="Type de mouvement">
          <option value="">Tous les mouvements</option>
          {Object.entries(MOVEMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      <ul className="divide-y divide-stone-100">
        {list.map((m) => {
          const lab = MOVEMENT_LABELS[m.reason] || { label: m.reason, tone: 'neutral' };
          const extra = [m.supplier, m.unit_cost != null && `${formatF(m.unit_cost)} / pièce`, m.note].filter(Boolean).join(' · ');
          return (
            <li key={m.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{m.product_name || 'Produit supprimé'}</p>
                <p className="text-sm text-ink-muted">
                  {lab.label} · {new Date(m.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </p>
                {extra && <p className="text-xs text-ink-muted">{extra}</p>}
              </div>
              <div className="text-right">
                <p className={`font-extrabold ${TONE[lab.tone]}`}>{signed(m.delta)}</p>
                {m.stock_after != null && <p className="text-xs text-ink-muted">reste {m.stock_after}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="text-sm text-ink-muted">Aucun mouvement ne correspond.</p>}
    </Card>
  );
}

function SearchBox({ value, onChange }) {
  return (
    <label className="relative mb-3 block">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Rechercher un produit" className="shop-input pl-9" />
    </label>
  );
}
