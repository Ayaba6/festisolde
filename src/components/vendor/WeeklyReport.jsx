// Carte « Bilan de la semaine » du tableau de bord vendeur.
import { Link } from 'react-router-dom';
import { TrendingUp, TrendingDown, Minus, Trophy, Lightbulb, ChevronRight } from 'lucide-react';
import { formatF } from './ui';

function Delta({ value }) {
  if (value === null || value === undefined) return <span className="text-xs font-bold text-green-700">nouveau</span>;
  const Icon = value > 0 ? TrendingUp : value < 0 ? TrendingDown : Minus;
  const cls = value > 0 ? 'text-green-700' : value < 0 ? 'text-red-600' : 'text-ink-muted';
  return <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${cls}`}><Icon size={13} />{value > 0 ? '+' : ''}{value} %</span>;
}

const TONES = {
  urgent: 'bg-red-50 text-red-900',
  stock: 'bg-amber-50 text-amber-900',
  promo: 'bg-orange-50 text-orange-900',
  price: 'bg-sky-50 text-sky-900',
  clients: 'bg-violet-50 text-violet-900',
  new: 'bg-stone-100 text-ink',
  share: 'bg-green-50 text-green-900',
};

export default function WeeklyReport({ report }) {
  if (!report) return null;
  const { revenue, revDelta, counter, orders, ordersDelta, counterCount, views, viewsDelta, best, headline, tips } = report;

  return (
    <section className="mb-8 overflow-hidden rounded-3xl border border-stone-100 bg-white shadow-card" aria-labelledby="bilan-titre">
      <div className="border-b border-stone-100 bg-gradient-to-r from-orange-50 to-white px-5 py-4">
        <p className="shop-eyebrow">Bilan des 7 derniers jours</p>
        <h2 id="bilan-titre" className="mt-0.5 text-lg font-extrabold text-ink">{headline}</h2>
      </div>

      <div className="grid grid-cols-3 divide-x divide-stone-100 border-b border-stone-100">
        <div className="p-4">
          <p className="text-xs font-semibold text-ink-muted">Ventes</p>
          <p className="mt-0.5 text-lg font-extrabold text-ink md:text-xl">{formatF(revenue)}</p>
          <Delta value={revDelta} />
          {counter > 0 && <p className="mt-1 text-[11px] text-ink-muted">dont comptoir {formatF(counter)}</p>}
        </div>
        <div className="p-4">
          <p className="text-xs font-semibold text-ink-muted">Commandes</p>
          <p className="mt-0.5 text-lg font-extrabold text-ink md:text-xl">{orders}</p>
          <Delta value={ordersDelta} />
          {counterCount > 0 && <p className="mt-1 text-[11px] text-ink-muted">+ {counterCount} vente{counterCount > 1 ? 's' : ''} au comptoir</p>}
        </div>
        <div className="p-4">
          <p className="text-xs font-semibold text-ink-muted">Visites</p>
          <p className="mt-0.5 text-lg font-extrabold text-ink md:text-xl">{views.toLocaleString('fr-FR')}</p>
          <Delta value={viewsDelta} />
        </div>
      </div>

      <div className="space-y-2.5 p-4">
        {best && (
          <p className="flex items-center gap-2 text-sm text-ink">
            <Trophy size={16} className="shrink-0 text-amber-500" />
            <span>Meilleure vente : <strong>{best.name}</strong> ({best.quantity} vendu{best.quantity > 1 ? 's' : ''})</span>
          </p>
        )}
        {tips.length > 0 && (
          <>
            <p className="flex items-center gap-2 pt-1 text-sm font-bold text-ink"><Lightbulb size={16} className="text-orange-600" /> Nos conseils</p>
            <ul className="space-y-2">
              {tips.map((t, i) => (
                <li key={i}>
                  <Link to={t.to} className={`flex items-center gap-3 rounded-2xl p-3 text-sm transition hover:brightness-95 ${TONES[t.tone] || TONES.new}`}>
                    <span className="flex-1">{t.text}</span>
                    <span className="flex shrink-0 items-center gap-0.5 font-bold">{t.cta} <ChevronRight size={15} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
