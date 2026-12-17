// Stock Pro : calculs de marge, valeur du stock, bénéfice, réapprovisionnement et export.
// Aucune dépendance à Supabase : la page fournit produits, prix d'achat, ventes.

export const MOVEMENT_LABELS = {
  creation: { label: 'Création du produit', tone: 'in' },
  commande: { label: 'Commande en ligne', tone: 'out' },
  annulation: { label: 'Commande annulée', tone: 'in' },
  caisse: { label: 'Vente au comptoir', tone: 'out' },
  annulation_caisse: { label: 'Vente comptoir annulée', tone: 'in' },
  reception: { label: 'Réception de marchandise', tone: 'in' },
  perte: { label: 'Perte / casse', tone: 'loss' },
  inventaire: { label: 'Inventaire', tone: 'neutral' },
  ajustement: { label: 'Correction manuelle', tone: 'neutral' },
};

// Seuil d'alerte par défaut (même règle que le tableau de bord gratuit)
export const DEFAULT_THRESHOLD = 2;

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const isTracked = (p) => p && p.stock_quantity !== null && p.stock_quantity !== undefined;

// Prix de vente réel d'un produit (prix promo s'il est plus bas)
export function salePrice(p) {
  const price = Number(p?.price) || 0;
  const promo = Number(p?.sale_price) || 0;
  return promo > 0 && promo < price ? promo : price;
}

// Marge d'un prix de vente par rapport au coût d'achat
export function margin(price, cost) {
  const pr = num(price);
  const c = num(cost);
  if (pr === null || c === null) return null;
  const amount = pr - c;
  return { amount, pct: pr > 0 ? Math.round((amount / pr) * 100) : 0 };
}

// costs : { [product_id]: { cost_price, alert_threshold } }
export function costIndex(rows) {
  return Object.fromEntries((rows || []).map((r) => [r.product_id, r]));
}

export function thresholdOf(product, costs) {
  const t = num(costs?.[product.id]?.alert_threshold);
  return t === null ? DEFAULT_THRESHOLD : t;
}

// Valeur du stock : au prix d'achat (si connu) et au prix de vente
export function stockValue(products, costs) {
  let units = 0;
  let costValue = 0;
  let saleValue = 0;
  let missingCost = 0;
  for (const p of products || []) {
    if (!isTracked(p) || p.stock_quantity <= 0) continue;
    const q = Number(p.stock_quantity);
    units += q;
    saleValue += q * salePrice(p);
    const c = num(costs?.[p.id]?.cost_price);
    if (c === null) missingCost += 1;
    else costValue += q * c;
  }
  return { units, costValue, saleValue, potentialProfit: saleValue - costValue, missingCost };
}

// Bénéfice sur les ventes (commandes en ligne non annulées + ventes au comptoir valides) depuis `from`.
// Les lignes sans prix d'achat connu sont comptées à part (coverage).
export function salesProfit(orders, sales, costs, from) {
  const since = from ? new Date(from).getTime() : 0;
  let revenue = 0;
  let cogs = 0;
  let covered = 0;
  let uncovered = 0;
  const add = (items) => {
    for (const it of items || []) {
      const qty = Number(it.quantity) || 0;
      const line = qty * (Number(it.unit_price) || 0);
      const c = it.id ? num(costs?.[it.id]?.cost_price) : null;
      if (c === null) { uncovered += line; continue; }
      revenue += line;
      cogs += qty * c;
      covered += line;
    }
  };
  for (const o of orders || []) {
    if (o.status === 'annulé' || new Date(o.created_at).getTime() < since) continue;
    add(o.items);
  }
  for (const s of sales || []) {
    if (s.status === 'annule' || new Date(s.created_at).getTime() < since) continue;
    add(s.items);
  }
  const total = covered + uncovered;
  return {
    revenue,
    cogs,
    profit: revenue - cogs,
    pct: revenue > 0 ? Math.round(((revenue - cogs) / revenue) * 100) : 0,
    coverage: total > 0 ? Math.round((covered / total) * 100) : 100,
    uncovered,
  };
}

// Produits à racheter : stock suivi et au seuil d'alerte ou en dessous
export function reorderList(products, costs) {
  return (products || [])
    .filter((p) => isTracked(p) && p.stock_quantity <= thresholdOf(p, costs))
    .map((p) => {
      const threshold = thresholdOf(p, costs);
      const stock = Number(p.stock_quantity);
      return { ...p, threshold, suggested: Math.max(1, Math.max(threshold, 1) * 2 - stock) };
    })
    .sort((a, b) => a.stock_quantity - b.stock_quantity || a.name.localeCompare(b.name));
}

// Message WhatsApp pour le fournisseur
export function reorderMessage(storeName, list, qty = {}) {
  const lines = list.map((p) => `• ${p.name} : ${qty[p.id] ?? p.suggested}`);
  return `Bonjour, ici ${storeName || 'votre client'}.\nJe souhaite commander :\n${lines.join('\n')}\n\nMerci de me confirmer la disponibilité et le prix.`;
}

// Écarts d'inventaire : counts = { [product_id]: nombre compté (texte ou nombre) }
export function inventoryDiffs(products, counts) {
  const out = [];
  for (const p of products || []) {
    const raw = counts?.[p.id];
    if (raw === undefined || raw === null || raw === '') continue;
    const counted = Number(raw);
    if (!Number.isInteger(counted) || counted < 0) continue;
    const before = isTracked(p) ? Number(p.stock_quantity) : null;
    if (before === counted) continue;
    out.push({ product_id: p.id, name: p.name, before, counted, diff: counted - (before ?? 0) });
  }
  return out;
}

// Export CSV lisible par Excel (séparateur « ; », BOM UTF-8)
export function toCSV(header, rows) {
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${[header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}`;
}

export function stockCSV(products, costs) {
  const header = ['Produit', 'Stock', 'Seuil alerte', "Prix d'achat", 'Prix de vente', 'Marge unitaire', 'Valeur achat', 'Valeur vente'];
  const rows = (products || []).map((p) => {
    const c = num(costs?.[p.id]?.cost_price);
    const q = isTracked(p) ? Number(p.stock_quantity) : null;
    const pv = salePrice(p);
    return [
      p.name,
      q,
      thresholdOf(p, costs),
      c,
      pv,
      c === null ? null : pv - c,
      c === null || q === null ? null : q * c,
      q === null ? null : q * pv,
    ];
  });
  return toCSV(header, rows);
}
