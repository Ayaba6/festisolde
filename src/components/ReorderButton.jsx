// « Commander à nouveau » : remet les articles d'une commande dans le panier.
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { RotateCcw, Loader2, ShoppingBag } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useCart } from '../context/CartContext';
import { buildReorder, reorderNotice } from '../lib/reorder';

export default function ReorderButton({ order }) {
  const { addLinesToCart } = useCart();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { added, notice }

  const ids = [...new Set((order.items || []).map((i) => i.id).filter(Boolean))];
  if (!ids.length) return null;

  const reorder = async () => {
    setBusy(true);
    const { data, error } = await supabase.from('products').select('*, stores(name, slug)').in('id', ids);
    setBusy(false);
    if (error) return setResult({ added: false, notice: 'Impossible de charger les articles. Réessayez.' });
    const plan = buildReorder(order.items, data || []);
    if (!plan.lines.length) return setResult({ added: false, notice: 'Ces articles ne sont plus disponibles. Découvrez les nouveautés de la boutique.' });
    const ok = addLinesToCart(plan.lines);
    if (!ok) return;
    const notice = reorderNotice(plan);
    if (!notice) return navigate('/panier');
    setResult({ added: true, notice: notice.charAt(0).toUpperCase() + notice.slice(1) });
  };

  return (
    <div className="mt-6">
      <button type="button" onClick={reorder} disabled={busy} className="shop-btn-primary w-full py-3.5">
        {busy ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />} Commander à nouveau
      </button>
      {result && (
        <div className={`mt-3 rounded-2xl p-4 text-sm ${result.added ? 'bg-amber-50 text-amber-900' : 'bg-stone-100 text-ink-soft'}`} role="status">
          <p>{result.notice}</p>
          {result.added ? (
            <Link to="/panier" className="mt-2 inline-flex items-center gap-1.5 font-bold text-orange-700 hover:underline">
              <ShoppingBag size={16} /> Voir mon panier
            </Link>
          ) : order.store?.slug && (
            <Link to={`/${order.store.slug}`} className="mt-2 inline-block font-bold text-orange-700 hover:underline">Voir la boutique</Link>
          )}
        </div>
      )}
    </div>
  );
}
