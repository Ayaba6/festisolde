import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { Link } from 'react-router-dom';
import { Plus, Minus, Trash2, Pencil, Package, Search, ExternalLink, Copy, Share2, Eye, EyeOff } from 'lucide-react';
import { promoActive, promoEndLabel } from '../../lib/promo';
import ShareModal from '../../components/vendor/ShareModal';
import AddProductModal from './AddProductModal';
import { removeProductImages } from '../../lib/storage';
import { PageHeader, Card, EmptyState, PageLoader, formatF } from '../../components/vendor/ui';
import { CatalogMeter, UpgradeModal, useCatalogStatus } from '../../components/vendor/CatalogPlan';
import { catalogUsage, isLimitError } from '../../lib/catalog';

const priceOf = (p: any) => (promoActive(p) ? Number(p.sale_price) : Number(p.price) || 0);

function StockPill({ stock }: { stock: number | null }) {
  if (stock === null || stock === undefined) return <span className="text-sm text-ink-muted">—</span>;
  const cls = stock <= 0 ? 'bg-red-50 text-red-700' : stock <= 2 ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-ink-soft';
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{stock <= 0 ? 'Épuisé' : `${stock} en stock`}</span>;
}

// Stock modifiable sur place : − / + (enregistré automatiquement après une courte pause).
function StockStepper({ product, onSaved }: { product: any; onSaved: (id: string, stock: number) => void }) {
  const [value, setValue] = useState<number>(Number(product.stock_quantity) || 0);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  if (product.stock_quantity === null || product.stock_quantity === undefined) return <StockPill stock={null} />;

  const change = (delta: number) => {
    const next = Math.max(0, value + delta);
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setState('saving');
      const { error } = await supabase.from('products').update({ stock_quantity: next }).eq('id', product.id);
      if (error) {
        setState('error');
        setValue(Number(product.stock_quantity) || 0);
      } else {
        setState('idle');
        onSaved(product.id, next);
      }
    }, 700);
  };

  const tone = value <= 0 ? 'text-red-700' : value <= 2 ? 'text-amber-700' : 'text-ink';
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="inline-flex items-center rounded-full bg-stone-100 p-0.5">
        <button type="button" onClick={() => change(-1)} disabled={value <= 0} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-white disabled:opacity-40" aria-label={`Retirer 1 au stock de ${product.name}`}><Minus size={14} /></button>
        <span className={`min-w-[2.5rem] text-center text-sm font-bold ${tone}`} aria-live="polite">{value <= 0 ? 'Épuisé' : value}</span>
        <button type="button" onClick={() => change(1)} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-white" aria-label={`Ajouter 1 au stock de ${product.name}`}><Plus size={14} /></button>
      </span>
      {state === 'saving' && <span className="text-[11px] text-ink-muted">Enregistrement…</span>}
      {state === 'error' && <span className="text-[11px] font-semibold text-red-600">Non enregistré</span>}
    </span>
  );
}

function PromoEnd({ product }: { product: any }) {
  if (!promoActive(product) || !product.sale_ends_at) return null;
  return <span className="mt-0.5 block text-xs font-semibold text-orange-700">⏳ {promoEndLabel(product.sale_ends_at)}</span>;
}

export default function ManageProducts() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [duplicating, setDuplicating] = useState<any>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [store, setStore] = useState<any>(null);
  const [sharing, setSharing] = useState<any>(null); // produit, ou 'catalogue'
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out' | 'hidden'>('all');
  const catalog = useCatalogStatus();
  const [upgrade, setUpgrade] = useState<string | false>(false); // fenêtre « Agrandir » : false = fermée, sinon la raison
  const [toggling, setToggling] = useState<string | null>(null);

  useEffect(() => { fetchInitialData(); }, []);

  async function fetchInitialData() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: store } = await supabase.from('stores').select('id, name, slug').eq('owner_id', user.id).maybeSingle();
        if (store) {
          setStoreId(store.id);
          setStore(store);
          await fetchProducts(store.id);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function fetchProducts(sId = storeId) {
    if (!sId) return;
    const { data } = await supabase.from('products').select('*').eq('store_id', sId).order('created_at', { ascending: false });
    setProducts(data || []);
  }

  const handleDelete = async (p: any) => {
    if (!window.confirm(`Supprimer « ${p.name} » ? Cette action est définitive.`)) return;
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (error) return alert('Suppression impossible : ' + error.message);
    setProducts((list) => list.filter((x) => x.id !== p.id));
    removeProductImages([p.image_url, ...(Array.isArray(p.images) ? p.images : [])]);
  };

  const onStockSaved = (id: string, stock: number) =>
    setProducts((list) => list.map((x) => (x.id === id ? { ...x, stock_quantity: stock } : x)));

  const usage = catalogUsage(catalog.status);
  const full = !!usage?.full;
  const fullReason = usage?.limit != null ? `Vous avez atteint ${usage.limit} articles en ligne` : undefined;
  const refreshAll = () => { fetchProducts(); catalog.refresh(); };

  // Masquer / remettre en ligne (un article masqué ne compte pas dans la limite)
  const toggleHidden = async (p: any) => {
    if (!p.is_hidden && !window.confirm(`Masquer « ${p.name} » ? Il disparaît du site mais reste ici : vous pourrez le remettre en ligne.`)) return;
    setToggling(p.id);
    const { error } = await supabase.from('products').update({ is_hidden: !p.is_hidden }).eq('id', p.id);
    setToggling(null);
    if (error) {
      if (isLimitError(error.message)) return setUpgrade(fullReason || 'Limite atteinte');
      return alert(error.message.includes('is_hidden') ? 'Cette option arrive bientôt.' : error.message);
    }
    setProducts((list) => list.map((x) => (x.id === p.id ? { ...x, is_hidden: !p.is_hidden } : x)));
    catalog.refresh();
  };

  const guardNew = (open: () => void) => () => (full ? setUpgrade(fullReason || 'Limite atteinte') : open());
  const openNew = guardNew(() => { setEditingProduct(null); setDuplicating(null); setIsModalOpen(true); });
  const openEdit = (p: any) => { setEditingProduct(p); setDuplicating(null); setIsModalOpen(true); };
  const openDuplicate = (p: any) => guardNew(() => { setEditingProduct(null); setDuplicating(p); setIsModalOpen(true); })();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.name?.toLowerCase().includes(q)) return false;
      const s = p.stock_quantity;
      if (filter === 'hidden') return !!p.is_hidden;
      if (filter === 'low') return s !== null && s > 0 && s <= 2;
      if (filter === 'out') return s !== null && s <= 0;
      return true;
    });
  }, [products, query, filter]);

  if (loading) return <PageLoader label="Chargement de vos produits…" />;

  const counts = {
    all: products.length,
    low: products.filter((p) => p.stock_quantity !== null && p.stock_quantity > 0 && p.stock_quantity <= 2).length,
    out: products.filter((p) => p.stock_quantity !== null && p.stock_quantity <= 0).length,
    hidden: products.filter((p) => p.is_hidden).length,
  };
  const online = products.length - counts.hidden;

  return (
    <div>
      <PageHeader
        title="Mes produits"
        subtitle={`${online} article${online > 1 ? 's' : ''} en ligne${counts.hidden ? ` · ${counts.hidden} masqué${counts.hidden > 1 ? 's' : ''}` : ''}`}
        actions={
          <>
            {products.length > 0 && (
              <button onClick={() => setSharing('catalogue')} className="shop-btn-ghost"><Share2 size={18} /> Partager mes promos</button>
            )}
            <button onClick={openNew} className="shop-btn-primary"><Plus size={18} /> Ajouter un produit</button>
          </>
        }
      />

      {catalog.status && products.length > 0 && (
        <CatalogMeter status={catalog.status} onUpgrade={() => setUpgrade('')} className="mb-5" />
      )}

      {products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Votre boutique est vide"
          text="Ajoutez votre premier produit avec quelques photos : il sera visible tout de suite sur FestiSolde."
          action={<button onClick={openNew} className="shop-btn-primary"><Plus size={18} /> Ajouter un produit</button>}
        />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {([
                ['all', 'Tous'],
                ['low', 'Stock faible'],
                ['out', 'Épuisés'],
                ...(counts.hidden ? [['hidden', 'Masqués']] : []),
              ] as [typeof filter, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${filter === key ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}
                >
                  {label} <span className="opacity-60">{counts[key]}</span>
                </button>
              ))}
            </div>
            <div className="relative sm:w-72">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un produit" className="shop-input py-2.5 pl-10" aria-label="Rechercher un produit" />
            </div>
          </div>

          {/* Mobile : cartes */}
          <ul className="space-y-3 md:hidden">
            {visible.map((p) => (
              <Card as="li" key={p.id} className={`flex items-center gap-3 p-3 ${p.is_hidden ? 'bg-stone-50' : ''}`}>
                <span className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-stone-100 ${p.is_hidden ? 'opacity-40 grayscale' : ''}`}>
                  {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{p.name}</p>
                  {p.is_hidden && <HiddenTag />}
                  <p className="text-sm font-bold text-ink">{formatF(priceOf(p))}</p>
                  <PromoEnd product={p} />
                  <div className="mt-1"><StockStepper key={`${p.id}-${p.stock_quantity}`} product={p} onSaved={onStockSaved} /></div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button onClick={() => toggleHidden(p)} disabled={toggling === p.id} className="rounded-lg p-2.5 text-ink-soft hover:bg-stone-100" aria-label={p.is_hidden ? `Remettre ${p.name} en ligne` : `Masquer ${p.name}`} title={p.is_hidden ? 'Remettre en ligne' : 'Masquer'}>{p.is_hidden ? <Eye size={17} /> : <EyeOff size={17} />}</button>
                  <button onClick={() => setSharing(p)} className="rounded-lg p-2.5 text-orange-600 hover:bg-orange-50" aria-label={`Partager ${p.name}`} title="Partager"><Share2 size={17} /></button>
                  <button onClick={() => openDuplicate(p)} className="rounded-lg p-2.5 text-ink-soft hover:bg-stone-100" aria-label={`Dupliquer ${p.name}`} title="Dupliquer (variante)"><Copy size={17} /></button>
                  <button onClick={() => openEdit(p)} className="rounded-lg p-2.5 text-ink-soft hover:bg-stone-100" aria-label={`Modifier ${p.name}`}><Pencil size={17} /></button>
                  <button onClick={() => handleDelete(p)} className="rounded-lg p-2.5 text-ink-soft hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer ${p.name}`}><Trash2 size={17} /></button>
                </div>
              </Card>
            ))}
          </ul>

          {/* Bureau : tableau */}
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-left">
              <thead className="border-b border-stone-100 bg-stone-50/60 text-sm text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Produit</th>
                  <th className="px-5 py-3 font-semibold">Prix</th>
                  <th className="px-5 py-3 font-semibold">Stock</th>
                  <th className="px-5 py-3 font-semibold">Ventes</th>
                  <th className="px-5 py-3 font-semibold">Vues</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visible.map((p) => {
                  const promo = promoActive(p);
                  return (
                    <tr key={p.id} className={`transition hover:bg-stone-50/50 ${p.is_hidden ? 'bg-stone-50/70' : ''}`}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-stone-100 ${p.is_hidden ? 'opacity-40 grayscale' : ''}`}>
                            {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-xs truncate font-semibold text-ink">{p.name}</p>
                            <p className="text-sm text-ink-muted">{p.is_hidden ? <HiddenTag /> : p.category || 'Sans catégorie'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-bold text-ink">{formatF(priceOf(p))}</p>
                        {promo && <p className="text-sm text-stone-400 line-through">{formatF(p.price)}</p>}
                        <PromoEnd product={p} />
                      </td>
                      <td className="px-5 py-3"><StockStepper key={`${p.id}-${p.stock_quantity}`} product={p} onSaved={onStockSaved} /></td>
                      <td className="px-5 py-3 text-ink-soft">{p.sold_count || 0}</td>
                      <td className="px-5 py-3 text-ink-soft">{p.views || 0}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <Link to={`/produit/${p.id}`} target="_blank" className="rounded-lg p-2 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={`Voir ${p.name}`}><ExternalLink size={17} /></Link>
                          <button onClick={() => toggleHidden(p)} disabled={toggling === p.id} className="rounded-lg p-2 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={p.is_hidden ? `Remettre ${p.name} en ligne` : `Masquer ${p.name}`} title={p.is_hidden ? 'Remettre en ligne' : 'Masquer'}>{p.is_hidden ? <Eye size={17} /> : <EyeOff size={17} />}</button>
                          <button onClick={() => setSharing(p)} className="rounded-lg p-2 text-orange-600 hover:bg-orange-50" aria-label={`Partager ${p.name}`} title="Partager"><Share2 size={17} /></button>
                          <button onClick={() => openDuplicate(p)} className="rounded-lg p-2 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={`Dupliquer ${p.name}`} title="Dupliquer (variante)"><Copy size={17} /></button>
                          <button onClick={() => openEdit(p)} className="rounded-lg p-2 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={`Modifier ${p.name}`}><Pencil size={17} /></button>
                          <button onClick={() => handleDelete(p)} className="rounded-lg p-2 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer ${p.name}`}><Trash2 size={17} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {visible.length === 0 && <p className="py-10 text-center text-ink-muted">Aucun produit ne correspond.</p>}
        </>
      )}

      {sharing && (
        <ShareModal
          product={sharing === 'catalogue' ? null : sharing}
          products={products.filter((p) => !p.is_hidden)}
          store={store}
          onClose={() => setSharing(null)}
        />
      )}
      {isModalOpen && (
        <AddProductModal
          storeId={storeId}
          productToEdit={editingProduct}
          duplicateFrom={duplicating}
          onClose={() => { setIsModalOpen(false); setEditingProduct(null); setDuplicating(null); }}
          onRefresh={refreshAll}
          onLimit={() => { setIsModalOpen(false); setEditingProduct(null); setDuplicating(null); refreshAll(); setUpgrade(fullReason || 'Limite atteinte'); }}
        />
      )}
      {upgrade !== false && (
        <UpgradeModal
          status={catalog.status}
          storeName={store?.name}
          reason={upgrade ? `${upgrade}. Choisissez un forfait pour en publier plus.` : undefined}
          onClose={() => setUpgrade(false)}
          onDone={() => catalog.refresh()}
        />
      )}
    </div>
  );
}

function HiddenTag() {
  return <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-bold text-ink-soft"><EyeOff size={11} /> Masqué · hors ligne</span>;
}
