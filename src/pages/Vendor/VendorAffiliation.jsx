// Affiliation côté vendeur : choisir les articles et leur pourcentage, suivre les ventes, régler les commissions.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Handshake, MessageCircle, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { ADMIN_WHATSAPP } from '../../lib/config';
import { parseRate, affiliateGain, COMMISSION_STATUS } from '../../lib/affiliate';
import { unitPrice } from '../../context/CartContext';
import { PageHeader, Card, SectionTitle, StatCard, PageLoader, EmptyState, formatF } from '../../components/vendor/ui';

export default function VendorAffiliation() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notReady, setNotReady] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: s } = user ? await supabase.from('stores').select('id, name').eq('owner_id', user.id).maybeSingle() : {};
      setStore(s);
      if (s) {
        const [aff, prods] = await Promise.all([
          supabase.rpc('vendor_affiliation'),
          supabase.from('products').select('id, name, image_url, price, sale_price, sale_ends_at, affiliate_rate').eq('store_id', s.id).order('created_at', { ascending: false }),
        ]);
        if (aff.error || prods.error) setNotReady(true);
        else { setData(aff.data); setProducts(prods.data); }
      }
      setLoading(false);
    })();
  }, []);

  const setRate = async (p, rate) => {
    const { error } = await supabase.from('products').update({ affiliate_rate: rate }).eq('id', p.id);
    if (error) return error.message;
    setProducts((list) => list.map((x) => (x.id === p.id ? { ...x, affiliate_rate: rate } : x)));
    return null;
  };

  if (loading) return <PageLoader />;
  if (!store) return <EmptyState icon={Handshake} title="Aucune boutique liée à ce compte" />;
  if (notReady) return <EmptyState icon={Handshake} title="L’affiliation arrive bientôt" text="Cette rubrique n’est pas encore activée." />;

  const active = products.filter((p) => p.affiliate_rate).length;
  const due = Number(data.due);
  const payUrl = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    `Bonjour FestiSolde ! Je règle mes commissions d’affiliation.\n\nBoutique : ${store.name}\nMontant : ${formatF(due)}CFA`
  )}`;

  return (
    <div>
      <PageHeader
        title="Affiliation"
        subtitle="Des affiliés vendent pour vous. Vous ne payez que si la commande est livrée."
        actions={<Link to="/affiliation" className="shop-btn-ghost">Devenir affilié moi-même</Link>}
      />

      {due > 0 && (
        <div className={`mb-6 flex flex-wrap items-center gap-4 rounded-3xl p-5 ${data.overdue ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'}`}>
          <AlertTriangle size={24} className="shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-bold">{formatF(due)} de commissions à régler</p>
            <p className="text-sm">
              {data.overdue
                ? 'Le délai est dépassé : vos articles ne sont plus proposés aux affiliés tant que ce montant n’est pas réglé.'
                : `Ventes livrées et payées en main propre. Faites le dépôt par Orange Money ou Moov Money sous ${data.rules.due_days} jours.`}
            </p>
          </div>
          <a href={payUrl} target="_blank" rel="noopener noreferrer" className="shop-btn-dark"><MessageCircle size={18} /> Régler sur WhatsApp</a>
        </div>
      )}

      <div className="mb-8 grid grid-cols-2 gap-3 md:gap-4">
        <StatCard label="Articles affiliés" value={active} hint={`sur ${products.length}`} />
        <StatCard label="Ventes par affiliés" value={data.sales.filter((s) => s.status !== 'annule').length} hint="hors annulations" />
      </div>

      <SectionTitle>Mes articles</SectionTitle>
      <p className="-mt-2 mb-4 text-sm text-ink-muted">Indiquez un pourcentage de 1 à {data.rules.max_product_rate} pour ouvrir un article aux affiliés. Videz la case pour l’arrêter.</p>
      {products.length === 0 ? (
        <EmptyState icon={Handshake} title="Aucun article" action={<Link to="/products-manage" className="shop-btn-primary">Ajouter un produit</Link>} />
      ) : (
        <Card as="ul" className="divide-y divide-stone-100">
          {products.map((p) => <ProductRow key={p.id} product={p} onSave={setRate} />)}
        </Card>
      )}

      <div className="mt-10">
        <SectionTitle>Ventes apportées par les affiliés</SectionTitle>
        {data.sales.length === 0 ? (
          <p className="rounded-2xl bg-stone-50 p-5 text-ink-muted">Pas encore de vente. Plus votre pourcentage est intéressant, plus les affiliés partagent vos articles.</p>
        ) : (
          <Card as="ul" className="divide-y divide-stone-100">
            {data.sales.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{s.label}</p>
                  <p className="text-sm text-ink-muted">par {s.affiliate} · {new Date(s.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · vente {formatF(s.base)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-bold">{formatF(s.amount)} <span className="font-normal text-ink-muted">({s.rate} %)</span></p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${COMMISSION_STATUS[s.status].cls}`}>{{ a_encaisser: 'À régler', disponible: 'Réglé' }[s.status] || COMMISSION_STATUS[s.status].label}</span>
                </div>
              </li>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

function ProductRow({ product, onSave }) {
  const [value, setValue] = useState(product.affiliate_rate ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const price = unitPrice(product);
  const rate = parseRate(value);
  const changed = rate !== (product.affiliate_rate ?? null);

  const submit = async (e) => {
    e.preventDefault();
    if (rate === undefined) return setError('Un nombre entier de 1 à 50.');
    setBusy(true);
    setError((await onSave(product, rate)) || '');
    setBusy(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-stone-100">
        {product.image_url && <img src={product.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </span>
      <div className="min-w-0 flex-1 basis-28">
        <p className="truncate font-bold">{product.name}</p>
        <p className="text-sm text-ink-muted">
          {formatF(price)}{rate ? <> · l’affilié gagne <b className="text-green-700">{formatF(affiliateGain(price, rate))}</b></> : ''}
        </p>
        {error && <p className="text-sm font-semibold text-red-700" role="alert">{error}</p>}
      </div>
      <form onSubmit={submit} noValidate className="ml-auto flex items-center gap-2">
        <input
          type="number" min={1} max={50} inputMode="numeric" placeholder="0"
          className="shop-input w-20 py-2 text-right" aria-label={`Pourcentage pour ${product.name}`}
          value={value} onChange={(e) => { setValue(e.target.value); setError(''); }}
        />
        <span className="font-bold text-ink-muted">%</span>
        {changed && (
          <button type="submit" disabled={busy} className="shop-btn-primary px-3 py-2 text-sm">
            {busy ? <Loader2 size={16} className="animate-spin" /> : 'OK'}
          </button>
        )}
      </form>
    </li>
  );
}
