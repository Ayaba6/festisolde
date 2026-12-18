// Forfaits boutique : nombre d'articles en ligne (gratuit 15, Boutique+ 50, illimité).

export const PLANS = {
  gratuit: { label: 'Gratuit', short: 'Gratuit' },
  plus: { label: 'Boutique+', short: 'Boutique+' },
  illimite: { label: 'Boutique illimitée', short: 'Illimitée' },
};

export const DEFAULT_PRICES = { free: 15, plus: { limit: 50, year: 5000 }, illimite: { limit: null, year: 15000 } };

// Utilisation de la limite : { used, limit, left, pct, full, near }
export function catalogUsage(status) {
  if (!status) return null;
  const used = Number(status.used) || 0;
  const limit = status.limit === null || status.limit === undefined ? null : Number(status.limit);
  if (limit === null) return { used, limit: null, left: null, pct: 0, full: false, near: false };
  const left = Math.max(0, limit - used);
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return { used, limit, left, pct, full: used >= limit, near: used < limit && pct >= 80 };
}

// Forfaits proposés à la boutique (pas de retour à Boutique+ depuis l'illimité)
export function upgradeOptions(status) {
  const prices = status?.prices || DEFAULT_PRICES;
  const all = [
    { plan: 'plus', label: PLANS.plus.label, limit: prices.plus.limit, year: prices.plus.year },
    { plan: 'illimite', label: PLANS.illimite.label, limit: null, year: prices.illimite.year },
  ];
  return status?.plan === 'illimite' ? all.filter((o) => o.plan === 'illimite') : all;
}

export function limitLabel(limit) {
  return limit === null || limit === undefined ? 'Articles illimités' : `${limit} articles en ligne`;
}

// Erreur de la base quand la limite est atteinte
export const isLimitError = (msg) => /limite atteinte/i.test(String(msg || ''));
