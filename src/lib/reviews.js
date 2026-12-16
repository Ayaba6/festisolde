// Avis clients : libellés et mise en forme (le serveur fait les vérifications).

export const RATING_LABELS = {
  1: 'Très déçu',
  2: 'Déçu',
  3: 'Correct',
  4: 'Satisfait',
  5: 'Excellent !',
};

// 4.75 -> « 4,8 » ; rien si aucun avis.
export function formatAverage(average) {
  const n = Number(average);
  if (!Number.isFinite(n) || n <= 0) return '';
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const reviewCountLabel = (count) => `${count || 0} avis`;

// Part de chaque note (5 → 1) pour les barres de répartition.
export function starShares(stars = {}, count = 0) {
  return [5, 4, 3, 2, 1].map((n) => ({
    stars: n,
    count: Number(stars?.[n] || 0),
    share: count ? Number(stars?.[n] || 0) / count : 0,
  }));
}

export function reviewDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Lien direct vers le formulaire d'avis d'une commande.
export const reviewUrl = (site, orderId) => `${site}/commande/${orderId}#avis`;
