// Codes promo des vendeurs (le serveur refait tous les calculs et vérifications).

const SITE = 'https://festisolde.com';
const fcfa = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} F`;

// « tabaski 10 » -> « TABASKI10 » (lettres, chiffres, - et _ ; 20 caractères).
export function normalizeCode(raw) {
  return String(raw || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

export const CODE_RE = /^[A-Z0-9_-]{3,20}$/;

export function computeDiscount(promo, subtotal) {
  const s = Math.max(0, Number(subtotal) || 0);
  if (!promo) return 0;
  const raw = promo.kind === 'percent' ? Math.round((s * Number(promo.value)) / 100) : Number(promo.value);
  return Math.min(s, Math.max(0, raw || 0));
}

export const promoValueLabel = (promo) =>
  promo.kind === 'percent' ? `-${Number(promo.value)} %` : `-${fcfa(promo.value)}`;

// État d'un code pour le vendeur.
export function promoStatus(promo, now = new Date()) {
  if (!promo.active) return { key: 'off', label: 'Désactivé' };
  if (promo.ends_at && new Date(promo.ends_at) < now) return { key: 'expired', label: 'Expiré' };
  if (promo.max_uses && promo.used_count >= promo.max_uses) return { key: 'used', label: 'Épuisé' };
  return { key: 'on', label: 'Actif' };
}

export function promoConditions(promo) {
  const parts = [];
  if (promo.min_amount) parts.push(`dès ${fcfa(promo.min_amount)} d’achat`);
  if (promo.ends_at) parts.push(`jusqu’au ${new Date(promo.ends_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`);
  if (promo.max_uses) parts.push(`${promo.max_uses} utilisations max.`);
  return parts.join(' · ');
}

// Message prêt à partager sur WhatsApp.
export function promoShareText(promo, store = {}) {
  const shop = store.slug ? `${SITE}/${store.slug}` : SITE;
  const cond = promoConditions(promo);
  return (
    `🎁 Code promo ${store.name ? `chez *${store.name}*` : ''} : *${promo.code}*\n` +
    `${promoValueLabel(promo)} sur votre commande${cond ? ` (${cond})` : ''}.\n\n` +
    `Saisissez le code dans votre panier 👉 ${shop}`
  );
}

// Validation du formulaire vendeur : renvoie un message d'erreur ou null.
export function validatePromo({ code, kind, value }) {
  if (!CODE_RE.test(code)) return 'Le code doit faire 3 à 20 caractères (lettres, chiffres, - ou _).';
  const v = Number(value);
  if (!v || v <= 0) return 'Indiquez la réduction.';
  if (kind === 'percent' && v > 90) return 'La réduction ne peut pas dépasser 90 %.';
  return null;
}
