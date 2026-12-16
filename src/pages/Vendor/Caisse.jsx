// Caisse : enregistrer les ventes faites au comptoir de la boutique physique.
// Le stock baisse comme pour une commande en ligne ; les chiffres restent justes partout.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search, Plus, Minus, Trash2, Loader2, CheckCircle2, MessageCircle, ShoppingBasket, Receipt, ImageOff, PackagePlus, X, Undo2,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { unitPrice } from '../../context/CartContext';
import { PageHeader, Card, PageLoader, EmptyState, Modal, Field, formatF } from '../../components/vendor/ui';
import {
  PAYMENT_METHODS, paymentLabel, addProduct, cartTotal, cartCount, lineTotal, toRpcItems, summarize, saleReference, receiptWhatsappUrl,
} from '../../lib/caisse';

const imageOf = (p) => p.image_url || (Array.isArray(p.images) ? p.images[0] : null);
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const isMissingTable = (e) => ['42P01', 'PGRST205', 'PGRST202'].includes(e?.code) || /store_sales|record_store_sale/.test(e?.message || '');

export default function Caisse() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notReady, setNotReady] = useState(false);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [checkout, setCheckout] = useState(false);
  const [freeItem, setFreeItem] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return setLoading(false);
    const { data: s } = await supabase.from('stores').select('id, name, slug').eq('owner_id', user.id).maybeSingle();
    setStore(s);
    if (s) {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const [{ data: prods }, salesRes] = await Promise.all([
        supabase.from('products').select('*').eq('store_id', s.id).order('created_at', { ascending: false }),
        supabase.from('store_sales').select('*').eq('store_id', s.id).gte('created_at', since).order('created_at', { ascending: false }).limit(200),
      ]);
      setProducts(prods || []);
      if (salesRes.error) setNotReady(isMissingTable(salesRes.error));
      setSales(salesRes.data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? products.filter((p) => p.name?.toLowerCase().includes(q)) : products;
    // En stock d'abord
    return [...list].sort((a, b) => (Number(a.stock_quantity === 0) - Number(b.stock_quantity === 0)));
  }, [products, query]);

  const today = useMemo(() => summarize(sales.filter((s) => new Date(s.created_at) >= startOfToday())), [sales]);
  const month = useMemo(() => summarize(sales), [sales]);
  const inCart = (id) => cart.find((l) => l.product_id === id)?.quantity || 0;

  const cancelSale = async (sale) => {
    if (!window.confirm(`Annuler la vente #${saleReference(sale)} (${formatF(sale.total_amount)}) ? Le stock des articles sera remis.`)) return;
    const { error } = await supabase.rpc('cancel_store_sale', { p_id: sale.id });
    if (error) return alert(error.message);
    load();
  };

  if (loading) return <PageLoader label="Ouverture de la caisse…" />;
  if (!store) return <EmptyState icon={ShoppingBasket} title="Aucune boutique liée à ce compte" text="Contactez le support FestiSolde." />;

  const total = cartTotal(cart);
  const count = cartCount(cart);

  return (
    <div>
      <PageHeader
        title="Caisse"
        subtitle="Enregistrez vos ventes au comptoir : le stock et vos chiffres restent justes."
        actions={<button onClick={() => setFreeItem(true)} className="shop-btn-ghost"><PackagePlus size={18} /> Article hors catalogue</button>}
      />

      {notReady && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900" role="alert">
          La caisse n’est pas encore activée sur le serveur (migration « caisse boutique » à exécuter dans Supabase).
        </p>
      )}

      {/* Résumé du jour */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm font-semibold text-ink-muted">Aujourd’hui</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{formatF(today.total)}</p>
          <p className="text-sm text-ink-muted">{today.count} vente{today.count > 1 ? 's' : ''}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm font-semibold text-ink-muted">30 derniers jours</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{formatF(month.total)}</p>
          <p className="text-sm text-ink-muted">{month.count} vente{month.count > 1 ? 's' : ''}</p>
        </Card>
        <Card className="col-span-2 p-4">
          <p className="text-sm font-semibold text-ink-muted">Encaissé aujourd’hui par</p>
          {Object.keys(today.byMethod).length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Aucune vente pour l’instant.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {Object.entries(today.byMethod).map(([m, v]) => (
                <li key={m} className="rounded-full bg-stone-100 px-3 py-1 text-sm"><strong>{paymentLabel(m)}</strong> {formatF(v)}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Choix des articles */}
      <div className="relative mb-4">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un article" aria-label="Rechercher un article" className="shop-input py-2.5 pl-10" />
      </div>

      {products.length === 0 ? (
        <EmptyState icon={ShoppingBasket} title="Aucun produit" text="Ajoutez vos produits, ou utilisez « Article hors catalogue »." />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((p) => {
            const qty = inCart(p.id);
            const stock = p.stock_quantity;
            const out = stock !== null && stock !== undefined && stock <= 0;
            const full = stock !== null && stock !== undefined && qty >= stock;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={out || full}
                  onClick={() => setCart((c) => addProduct(c, p, unitPrice(p)))}
                  className={`relative flex w-full flex-col overflow-hidden rounded-2xl bg-white text-left ring-1 transition disabled:opacity-50 ${qty ? 'ring-2 ring-orange-500' : 'ring-stone-200 hover:ring-orange-300'}`}
                >
                  <span className="aspect-square w-full bg-stone-100">
                    {imageOf(p) ? <img src={imageOf(p)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <ImageOff size={22} className="m-auto mt-10 text-stone-300" />}
                  </span>
                  {qty > 0 && <span className="absolute right-2 top-2 flex h-7 min-w-[1.75rem] items-center justify-center rounded-full bg-orange-600 px-2 text-sm font-bold text-white">{qty}</span>}
                  <span className="p-2.5">
                    <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-extrabold text-ink">{formatF(unitPrice(p))}</span>
                      <span className={`text-xs ${out ? 'font-bold text-red-600' : 'text-ink-muted'}`}>
                        {out ? 'Épuisé' : stock === null || stock === undefined ? '' : `Stock ${stock}`}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Barre d'encaissement */}
      {count > 0 && (
        <div className="sticky bottom-[76px] z-30 mt-6 lg:bottom-4">
          <div className="flex items-center gap-3 rounded-2xl bg-ink p-3 pl-5 text-white shadow-2xl">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-stone-300">{count} article{count > 1 ? 's' : ''}</p>
              <p className="text-xl font-extrabold">{formatF(total)}</p>
            </div>
            <button onClick={() => setCart([])} className="rounded-xl p-2.5 text-stone-300 hover:bg-white/10" aria-label="Vider le panier"><X size={20} /></button>
            <button onClick={() => setCheckout(true)} className="shop-btn-primary px-6 py-3">Encaisser</button>
          </div>
        </div>
      )}

      {/* Historique */}
      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-ink">Ventes récentes</h2>
        {sales.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-200 p-6 text-center text-sm text-ink-muted">Vos ventes au comptoir apparaîtront ici.</p>
        ) : (
          <Card as="ul" className="divide-y divide-stone-100">
            {sales.slice(0, 50).map((s) => (
              <li key={s.id} className={`flex items-center gap-3 p-4 ${s.status === 'annule' ? 'opacity-60' : ''}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-100 text-ink-soft"><Receipt size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {(s.items || []).map((i) => `${i.quantity} × ${i.name}`).join(', ')}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {new Date(s.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {paymentLabel(s.payment_method)}
                    {s.customer_name ? ` · ${s.customer_name}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${s.status === 'annule' ? 'text-ink-muted line-through' : 'text-ink'}`}>{formatF(s.total_amount)}</p>
                  {s.status === 'annule' ? (
                    <p className="text-xs font-bold text-red-600">Annulée</p>
                  ) : (
                    <div className="flex justify-end gap-1">
                      <a href={receiptWhatsappUrl(s, store)} target="_blank" rel="noopener noreferrer" className="rounded-lg p-1.5 text-[#1fb857] hover:bg-green-50" aria-label="Envoyer le reçu sur WhatsApp" title="Reçu WhatsApp"><MessageCircle size={16} /></a>
                      <button onClick={() => cancelSale(s)} className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label="Annuler la vente" title="Annuler la vente"><Undo2 size={16} /></button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </Card>
        )}
      </section>

      {freeItem && (
        <FreeItemModal
          onClose={() => setFreeItem(false)}
          onAdd={(line) => { setCart((c) => [...c, line]); setFreeItem(false); }}
        />
      )}
      {checkout && (
        <CheckoutModal
          cart={cart}
          setCart={setCart}
          store={store}
          onClose={() => setCheckout(false)}
          onDone={() => { setCart([]); load(); }}
        />
      )}
    </div>
  );
}

function FreeItemModal({ onClose, onAdd }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState(1);
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim() || !(Number(price) >= 0) || price === '') return;
    onAdd({ key: `libre-${Date.now()}`, name: name.trim(), quantity: Math.max(1, Number(qty) || 1), unit_price: Number(price), max: null });
  };
  return (
    <Modal title="Article hors catalogue" subtitle="Pour un article que vous n’avez pas mis en ligne." onClose={onClose} size="max-w-md">
      <form onSubmit={submit} className="space-y-4 p-6">
        <Field label="Nom de l’article"><input required autoFocus className="shop-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Sachet de bonbons" /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Prix (F CFA)"><input required type="number" min={0} inputMode="numeric" className="shop-input" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="Quantité"><input type="number" min={1} inputMode="numeric" className="shop-input" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        </div>
        <button type="submit" className="shop-btn-primary w-full py-3"><Plus size={18} /> Ajouter au panier</button>
      </form>
    </Modal>
  );
}

function CheckoutModal({ cart, setCart, store, onClose, onDone }) {
  const [method, setMethod] = useState('especes');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [received, setReceived] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const total = cartTotal(cart);
  const change = method === 'especes' && Number(received) > total ? Number(received) - total : 0;

  const update = (key, patch) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key) => setCart((c) => c.filter((l) => l.key !== key));

  const confirm = async () => {
    setError('');
    if (!cart.length) return setError('Le panier est vide.');
    if (cart.some((l) => !(Number(l.unit_price) >= 0) || l.unit_price === '')) return setError('Vérifiez les prix.');
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc('record_store_sale', {
      p_items: toRpcItems(cart),
      p_payment_method: method,
      p_customer_name: customerName.trim() || null,
      p_customer_phone: customerPhone.trim() || null,
    });
    setBusy(false);
    if (rpcError) {
      return setError(isMissingTable(rpcError) ? 'La caisse n’est pas encore activée sur le serveur (migration à exécuter).' : rpcError.message);
    }
    setDone({ ...data, payment_method: method, customer_phone: customerPhone.trim() || null, change });
    onDone();
  };

  if (done) {
    return (
      <Modal title="Vente enregistrée" onClose={onClose} size="max-w-md">
        <div className="space-y-5 p-6 text-center">
          <CheckCircle2 size={56} className="mx-auto text-green-600" />
          <div>
            <p className="text-3xl font-extrabold text-ink">{formatF(done.total)}</p>
            <p className="text-ink-muted">{paymentLabel(done.payment_method)} · vente #{saleReference(done)}</p>
            {done.change > 0 && <p className="mt-2 rounded-xl bg-amber-50 py-2 font-bold text-amber-900">Monnaie à rendre : {formatF(done.change)}</p>}
          </div>
          <a href={receiptWhatsappUrl(done, store)} target="_blank" rel="noopener noreferrer" className="shop-btn w-full bg-[#25D366] py-3 text-white hover:bg-[#1fb857]">
            <MessageCircle size={18} /> Envoyer le reçu sur WhatsApp
          </a>
          <button onClick={onClose} className="shop-btn-primary w-full py-3">Nouvelle vente</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Encaisser" subtitle="Vérifiez les articles et le prix, puis validez." onClose={onClose} size="max-w-lg">
      <div className="space-y-5 p-6">
        <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-100">
          {cart.map((l) => (
            <li key={l.key} className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate font-semibold text-ink">{l.name}</p>
                <button onClick={() => remove(l.key)} className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label={`Retirer ${l.name}`}><Trash2 size={16} /></button>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex shrink-0 items-center rounded-full bg-stone-100 p-0.5">
                  <button type="button" onClick={() => (l.quantity <= 1 ? remove(l.key) : update(l.key, { quantity: l.quantity - 1 }))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white" aria-label="Moins"><Minus size={14} /></button>
                  <span className="min-w-[2rem] text-center font-bold">{l.quantity}</span>
                  <button type="button" disabled={l.max !== null && l.max !== undefined && l.quantity >= l.max} onClick={() => update(l.key, { quantity: l.quantity + 1 })} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white disabled:opacity-40" aria-label="Plus"><Plus size={14} /></button>
                </span>
                <span className="text-sm text-ink-muted">×</span>
                <label className="w-24 shrink-0">
                  <span className="sr-only">Prix unitaire de {l.name}</span>
                  <input type="number" min={0} inputMode="numeric" value={l.unit_price} onChange={(e) => update(l.key, { unit_price: e.target.value })} className="shop-input px-3 py-2 text-right font-semibold" />
                </label>
                <span className="min-w-0 flex-1 whitespace-nowrap text-right text-sm font-bold text-ink">{formatF(lineTotal(l))}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="-mt-2 text-xs text-ink-muted">Le prix est modifiable si vous avez accordé une remise.</p>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Paiement</p>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={method === k} onClick={() => setMethod(k)} className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${method === k ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {method === 'especes' && (
          <Field label="Montant reçu" hint="(facultatif, pour calculer la monnaie)">
            <input type="number" min={0} inputMode="numeric" className="shop-input" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={String(total)} />
            {change > 0 && <span className="mt-1 block text-sm font-bold text-amber-800">Monnaie à rendre : {formatF(change)}</span>}
          </Field>
        )}

        <details className="rounded-2xl border border-stone-100 p-4">
          <summary className="cursor-pointer text-sm font-bold text-ink">Client (facultatif) <span className="font-normal text-ink-muted">· pour lui envoyer le reçu</span></summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input className="shop-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom" aria-label="Nom du client" />
            <input type="tel" inputMode="tel" className="shop-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="WhatsApp : 70 00 00 00" aria-label="Téléphone du client" />
          </div>
        </details>

        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}

        <button onClick={confirm} disabled={busy || !cart.length} className="shop-btn-primary w-full py-3.5 text-base">
          {busy && <Loader2 size={18} className="animate-spin" />} Valider la vente · {formatF(total)}
        </button>
      </div>
    </Modal>
  );
}
