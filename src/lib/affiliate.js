// Affiliation : suivi du lien (?ref=CODE), liens à partager et libellés.
// Les commissions sont toujours calculées par le serveur (migration « affiliation »).
import { SITE } from './share';

const KEY = 'festi_ref';
const DAYS = 30;
const CODE_RE = /^[A-Z0-9]{4,12}$/;

// Garde le dernier lien affilié ouvert (le plus récent gagne).
export function captureRef(search, now = Date.now()) {
  const code = (new URLSearchParams(search).get('ref') || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return;
  try { localStorage.setItem(KEY, JSON.stringify({ code, at: now })); } catch { /* stockage indisponible */ }
}

// Code affilié encore valable (30 jours), ou null.
export function getRef(now = Date.now()) {
  try {
    const { code, at } = JSON.parse(localStorage.getItem(KEY) || '{}');
    return CODE_RE.test(code || '') && now - at < DAYS * 86400000 ? code : null;
  } catch {
    return null;
  }
}

export const productRefLink = (id, code) => `${SITE}/produit/${id}?ref=${code}`;
export const storeRefLink = (code) => `${SITE}/register?ref=${code}`;

// Taux saisi par le vendeur : null = article non affilié ; undefined = saisie invalide.
export function parseRate(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 50 ? n : undefined;
}

export const affiliateGain = (price, rate) => Math.floor(((Number(price) || 0) * (Number(rate) || 0)) / 100);

export const COMMISSION_STATUS = {
  en_attente: { label: 'En attente de livraison', cls: 'bg-stone-100 text-ink-soft' },
  a_encaisser: { label: 'À régler par le vendeur', cls: 'bg-amber-50 text-amber-800' },
  disponible: { label: 'Gagné', cls: 'bg-green-50 text-green-700' },
  annule: { label: 'Annulé', cls: 'bg-red-50 text-red-700' },
};
