// Formulaire d'avis sur la page de suivi d'une commande livrée.
import { useEffect, useRef, useState } from 'react';
import { Loader2, Heart } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { RATING_LABELS } from '../../lib/reviews';
import { Stars, StarPicker } from './Stars';

export default function ReviewForm({ order }) {
  const [review, setReview] = useState(order.review || null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);

  useEffect(() => { if (order.review) setReview(order.review); }, [order.review]);
  // Arrivée par le lien « Donnez votre avis » : on descend jusqu'au formulaire.
  useEffect(() => {
    if (window.location.hash === '#avis') ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const storeName = order.store?.name || 'la boutique';

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return setError('Touchez les étoiles pour choisir une note.');
    setSending(true);
    setError('');
    const { data, error: err } = await supabase.rpc('submit_review', { p_order_id: order.id, p_rating: rating, p_comment: comment || null });
    setSending(false);
    if (err) {
      const msg = err.message || '';
      if (/submit_review|function|schema cache/i.test(msg)) return setError('Les avis ne sont pas encore ouverts. Réessayez bientôt.');
      return setError(msg);
    }
    setReview(data || { rating, comment });
  };

  if (review) {
    return (
      <section id="avis" ref={ref} className="mt-6 rounded-3xl bg-green-50 p-6 text-green-900">
        <p className="flex items-center gap-2 font-extrabold"><Heart size={18} className="fill-green-600 text-green-600" /> Merci pour votre avis !</p>
        <Stars value={review.rating} size={18} className="mt-2" />
        {review.comment && <p className="mt-2 text-[15px] italic text-green-950">« {review.comment} »</p>}
        {review.vendor_reply && (
          <p className="mt-3 rounded-2xl bg-white/70 p-3 text-sm text-ink">
            <span className="block font-bold">Réponse de {storeName}</span>
            {review.vendor_reply}
          </p>
        )}
      </section>
    );
  }

  return (
    <form id="avis" ref={ref} onSubmit={submit} noValidate className="mt-6 rounded-3xl border-2 border-amber-200 bg-amber-50/60 p-6">
      <h2 className="text-xl font-extrabold text-ink">Votre avis sur {storeName}</h2>
      <p className="mt-1 text-sm text-ink-muted">10 secondes suffisent, et cela aide les autres acheteurs.</p>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
        <StarPicker value={rating} onChange={(n) => { setRating(n); setError(''); }} />
        {rating > 0 && <span className="font-bold text-amber-700">{RATING_LABELS[rating]}</span>}
      </div>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-semibold">Un mot ? <span className="font-normal text-ink-muted">(facultatif)</span></span>
        <textarea
          className="shop-input min-h-[88px] resize-y"
          maxLength={500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Qualité, livraison, accueil…"
        />
      </label>

      {error && <p className="mt-3 text-sm font-semibold text-red-600" role="alert">{error}</p>}

      <button type="submit" disabled={sending} className="shop-btn-primary mt-4 w-full sm:w-auto">
        {sending && <Loader2 size={18} className="animate-spin" />} Publier mon avis
      </button>
      <p className="mt-2 text-xs text-ink-muted">Seul votre prénom sera affiché.</p>
    </form>
  );
}
