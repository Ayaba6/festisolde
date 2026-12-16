// Caisse : ventes faites au comptoir (table store_sales, fonctions record_store_sale / cancel_store_sale).
import { customerWaPhone } from './orders';

export const PAYMENT_METHODS = [
  ['especes', 'Espèces'],
  ['orange_money', 'Orange Money'],
  ['moov_money', 'Moov Money'],
  ['wave', 'Wave'],
  ['autre', 'Autre'],
];
export const paymentLabel = (m) => (PAYMENT_METHODS.find(([k]) => k === m) || [m, m || ''])[1];

const fcfa = (v) => `${Math.round(Number(v) || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} F`;

// Ligne de panier : { key, product_id?, name, quantity, unit_price, max? }
export const lineTotal = (l) => (Number(l.unit_price) || 0) * (Number(l.quantity) || 0);
export const cartTotal = (lines) => lines.reduce((n, l) => n + lineTotal(l), 0);
export const cartCount = (lines) => lines.reduce((n, l) => n + (Number(l.quantity) || 0), 0);

// Ajoute un produit (ou +1 s'il est déjà dans le panier), sans dépasser le stock.
export function addProduct(lines, product, price) {
  const max = product.stock_quantity === null || product.stock_quantity === undefined ? null : Number(product.stock_quantity);
  const i = lines.findIndex((l) => l.product_id === product.id);
  if (i >= 0) {
    const l = lines[i];
    if (max !== null && l.quantity >= max) return lines;
    return lines.map((x, j) => (j === i ? { ...x, quantity: x.quantity + 1 } : x));
  }
  if (max !== null && max <= 0) return lines;
  return [...lines, { key: product.id, product_id: product.id, name: product.name, quantity: 1, unit_price: price, max }];
}

export const toRpcItems = (lines) =>
  lines.map((l) =>
    l.product_id
      ? { product_id: l.product_id, quantity: l.quantity, unit_price: Number(l.unit_price) || 0 }
      : { name: l.name, quantity: l.quantity, unit_price: Number(l.unit_price) || 0 }
  );

// Résumé d'une période : nombre de ventes, total, total par moyen de paiement.
export function summarize(sales) {
  const valid = sales.filter((s) => s.status !== 'annule');
  const byMethod = {};
  for (const s of valid) byMethod[s.payment_method] = (byMethod[s.payment_method] || 0) + (Number(s.total_amount) || 0);
  return { count: valid.length, total: valid.reduce((n, s) => n + (Number(s.total_amount) || 0), 0), byMethod };
}

export const saleReference = (sale) => String(sale?.id || '').slice(0, 6).toUpperCase();

export function receiptText(sale, store = {}) {
  const date = new Date(sale.created_at || Date.now()).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  const lines = (sale.items || []).map((i) => `• ${i.quantity} × ${i.name} — ${fcfa(i.unit_price * i.quantity)}`).join('\n');
  return [
    store.name ? `🧾 *Reçu ${store.name}*` : '🧾 *Reçu de vente*',
    `Vente #${saleReference(sale)} du ${date}`,
    '',
    lines,
    '',
    `*Total : ${fcfa(sale.total ?? sale.total_amount)}*`,
    `Payé : ${paymentLabel(sale.payment_method)}`,
    '',
    'Merci pour votre achat !',
    store.slug ? `Nos articles en ligne : https://festisolde.com/${store.slug}` : null,
  ].filter((l) => l !== null).join('\n');
}

export function receiptWhatsappUrl(sale, store) {
  const phone = customerWaPhone(sale.customer_phone);
  return `https://wa.me/${phone}?text=${encodeURIComponent(receiptText(sale, store))}`;
}
