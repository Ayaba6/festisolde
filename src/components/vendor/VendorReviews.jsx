// Tableau de bord : note de la boutique, derniers avis et réponse du vendeur.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, MessageSquareReply, Loader2, ChevronRight } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { formatAverage, reviewDate } from '../../lib/reviews';
import { Stars } from '../reviews/Stars';
import { Card, SectionTitle } from './ui';

export default function VendorReviews({ store }) {
  const [reviews, setReviews] = useState(null);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!store?.id) return;
    supabase
      .from('store_reviews')
      .select('id, rating, comment, customer_name, vendor_reply, created_at, hidden')
      .eq('store_id', store.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => setReviews(error ? [] : data || []));
  }, [store?.id]);

  if (!reviews || reviews.length === 0) return null; // rien à montrer tant qu'aucun avis

  const visible = reviews.filter((r) => !r.hidden);
  const average = visible.length ? visible.reduce((a, r) => a + r.rating, 0) / visible.length : 0;
  const toAnswer = visible.filter((r) => !r.vendor_reply && r.rating <= 3).length;

  const save = async (id) => {
    setSaving(true);
    const { error } = await supabase.rpc('reply_review', { p_review_id: id, p_reply: draft });
    setSaving(false);
    if (error) return alert(error.message);
    setReviews((list) => list.map((r) => (r.id === id ? { ...r, vendor_reply: draft.trim() || null } : r)));
    setEditing(null);
  };

  return (
    <section className="mt-8">
      <SectionTitle
        action={store.slug && (
          <Link to={`/${store.slug}#avis`} className="flex items-center gap-1 text-sm font-bold text-orange-600 hover:underline">
            Voir sur ma boutique <ChevronRight size={16} />
          </Link>
        )}
      >
        Avis clients
      </SectionTitle>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-4 border-b border-stone-100 p-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-2xl font-extrabold text-amber-700">
            {formatAverage(average) || '–'}
          </span>
          <div className="min-w-0 flex-1">
            <Stars value={average} size={18} />
            <p className="mt-1 text-sm text-ink-muted">
              {visible.length} avis
              {toAnswer > 0 && <> · <span className="font-semibold text-red-600">{toAnswer} à répondre</span></>}
            </p>
          </div>
        </div>
        <ul className="divide-y divide-stone-100">
          {visible.slice(0, 5).map((r) => (
            <li key={r.id} className="p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={r.rating} size={14} />
                <span className="text-sm font-semibold text-ink">{r.customer_name || 'Client'}</span>
                <span className="text-xs text-ink-muted">{reviewDate(r.created_at)}</span>
              </div>
              {r.comment && <p className="mt-1.5 text-[15px] text-ink-soft">{r.comment}</p>}

              {editing === r.id ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    className="shop-input min-h-[72px]"
                    maxLength={500}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Merci pour votre confiance…"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button type="button" disabled={saving} onClick={() => save(r.id)} className="shop-btn-primary px-4 py-2 text-sm">
                      {saving && <Loader2 size={15} className="animate-spin" />} Publier la réponse
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="shop-btn-ghost px-4 py-2 text-sm">Annuler</button>
                  </div>
                </div>
              ) : r.vendor_reply ? (
                <button
                  type="button"
                  onClick={() => { setEditing(r.id); setDraft(r.vendor_reply); }}
                  className="mt-3 block w-full rounded-2xl bg-stone-50 p-3 text-left text-sm text-ink-soft hover:bg-stone-100"
                >
                  <span className="block font-bold text-ink">Votre réponse</span>
                  {r.vendor_reply}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setEditing(r.id); setDraft(''); }}
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-orange-600 hover:underline"
                >
                  <MessageSquareReply size={15} /> Répondre
                </button>
              )}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 border-t border-stone-100 bg-stone-50/60 px-5 py-3 text-xs text-ink-muted">
          <Star size={13} className="shrink-0" />
          Après chaque livraison, le bouton « Prévenir le client » envoie le lien pour donner son avis.
        </p>
      </Card>
    </section>
  );
}
