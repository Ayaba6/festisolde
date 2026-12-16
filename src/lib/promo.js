// Promos programmées : date de fin du prix promo (products.sale_ends_at).

// Fin de journée (23:59:59) d'une date locale.
export const endOfDay = (d) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 0);
  return x;
};

// Raccourcis proposés au vendeur.
export const PROMO_PRESETS = [
  ['none', 'Sans fin'],
  ['today', 'Ce soir'],
  ['3d', '3 jours'],
  ['7d', '1 semaine'],
];

export function presetEnd(kind, now = new Date()) {
  const days = { today: 0, '3d': 3, '7d': 7 }[kind];
  if (days === undefined) return null;
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return endOfDay(d).toISOString();
}

// Valeur 'AAAA-MM-JJ' (champ date) <-> ISO de fin de journée.
export const dateInputValue = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const fromDateInput = (v) => (v ? endOfDay(new Date(`${v}T12:00:00`)).toISOString() : null);

// La promo s'applique-t-elle encore ?
export function promoActive(p, now = new Date()) {
  const sale = Number(p?.sale_price) || 0;
  if (!(sale > 0 && sale < (Number(p?.price) || 0))) return false;
  return !p.sale_ends_at || new Date(p.sale_ends_at) > now;
}

// Texte court pour les clients et le vendeur.
export function promoEndLabel(iso, now = new Date()) {
  if (!iso) return '';
  const end = new Date(iso);
  const ms = end - now;
  if (ms <= 0) return 'Promo terminée';
  const hours = Math.floor(ms / 3600000);
  if (hours < 1) return 'Dernière heure !';
  const sameDay = end.toDateString() === now.toDateString();
  if (sameDay) return `Se termine ce soir`;
  const days = Math.round((endOfDay(end) - endOfDay(now)) / 86400000);
  if (days === 1) return 'Se termine demain';
  if (days <= 6) return `Encore ${days} jours`;
  return `Jusqu’au ${end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
}
