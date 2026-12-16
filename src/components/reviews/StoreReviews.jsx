// Section publique « Avis clients » d'une boutique.
import { useEffect, useState } from 'react';
import { formatAverage, reviewCountLabel, reviewDate, starShares } from '../../lib/reviews';
import { Stars } from './Stars';

const PAGE = 4;

export function RatingBadge({ summary, href, className = '' }) {
  if (!summary?.count) return null;
  const content = (
    <>
      <Stars value={summary.average} size={14} />
      <span className="font-bold text-ink">{formatAverage(summary.average)}</span>
      <span className="text-ink-muted">({reviewCountLabel(summary.count)})</span>
    </>
  );
  return href ? (
    <a href={href} className={`inline-flex items-center gap-1.5 text-sm hover:underline ${className}`}>{content}</a>
  ) : (
    <span className={`inline-flex items-center gap-1.5 text-sm ${className}`}>{content}</span>
  );
}

export default function StoreReviews({ summary, storeName }) {
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    if (summary?.count && window.location.hash === '#avis') {
      document.getElementById('avis')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [summary?.count]);

  if (!summary?.count) return null;
  const reviews = summary.reviews || [];

  return (
    <section id="avis" className="scroll-mt-32 border-t border-stone-100 py-10" aria-labelledby="avis-titre">
      <h2 id="avis-titre" className="text-2xl font-extrabold tracking-tight text-ink">Avis clients</h2>
      <div className="mt-6 grid gap-8 md:grid-cols-[260px_1fr]">
        <div>
          <p className="text-5xl font-extrabold text-ink">{formatAverage(summary.average)}<span className="text-xl text-ink-muted"> / 5</span></p>
          <Stars value={summary.average} size={20} className="mt-2" />
          <p className="mt-1 text-sm text-ink-muted">{reviewCountLabel(summary.count)} d’acheteurs vérifiés</p>
          <ul className="mt-4 space-y-1.5">
            {starShares(summary.stars, summary.count).map((s) => (
              <li key={s.stars} className="flex items-center gap-2 text-sm">
                <span className="w-3 text-ink-muted">{s.stars}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${s.share * 100}%` }} />
                </span>
                <span className="w-6 text-right text-ink-muted">{s.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <ul className="space-y-4">
          {reviews.slice(0, shown).map((r, i) => (
            <li key={i} className="rounded-2xl border border-stone-100 bg-white p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={r.rating} size={15} />
                <span className="text-sm font-semibold text-ink">{r.customer_name || 'Client'}</span>
                <span className="text-xs text-ink-muted">{reviewDate(r.created_at)}</span>
              </div>
              {r.comment && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{r.comment}</p>}
              {r.vendor_reply && (
                <p className="mt-3 rounded-xl bg-stone-50 p-3 text-sm text-ink-soft">
                  <span className="block font-bold text-ink">Réponse de {storeName}</span>
                  {r.vendor_reply}
                </p>
              )}
            </li>
          ))}
          {reviews.length > shown && (
            <li>
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="shop-btn-ghost w-full">
                Voir plus d’avis
              </button>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
