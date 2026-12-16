// « Commander à nouveau » : reconstruit le panier à partir d'une commande passée,
// avec les produits ACTUELS (prix, stock) — le serveur revérifie tout à la commande.
import { unitPrice } from '../context/CartContext';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function buildReorder(orderItems = [], products = [], storeId = null) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = [];
  const skipped = [];
  const reduced = [];
  let priceChanged = false;

  for (const item of orderItems) {
    const product = byId.get(item.id);
    if (!product || (storeId && product.store_id !== storeId)) {
      skipped.push({ name: item.name, reason: 'n’est plus en vente' });
      continue;
    }
    const wanted = Math.max(1, Number(item.quantity) || 1);
    const stock = product.stock_quantity;
    if (stock !== null && stock !== undefined && stock <= 0) {
      skipped.push({ name: item.name, reason: 'est épuisé' });
      continue;
    }
    const quantity = stock !== null && stock !== undefined ? Math.min(wanted, stock) : wanted;
    if (quantity < wanted) reduced.push({ name: item.name, quantity });
    if (item.unit_price !== undefined && Number(item.unit_price) !== unitPrice(product)) priceChanged = true;
    lines.push({
      product: { ...product, selectedSize: item.size || null, selectedColor: item.color || null },
      quantity,
    });
  }

  return { lines, skipped, reduced, priceChanged };
}

// Phrase de compte rendu pour le client (vide si tout est repris tel quel).
export function reorderNotice({ lines, skipped, reduced, priceChanged }) {
  const parts = [];
  if (skipped.length) parts.push(skipped.map((s) => `« ${s.name} » ${s.reason}`).join(', '));
  if (reduced.length) parts.push(reduced.map((r) => `« ${r.name} » : ${plural(r.quantity, 'pièce')} disponible${r.quantity > 1 ? 's' : ''}`).join(', '));
  if (priceChanged && lines.length) parts.push('certains prix ont changé depuis votre commande');
  return parts.length ? `${parts.join(' ; ')}.` : '';
}
