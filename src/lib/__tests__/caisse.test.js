import { describe, it, expect } from 'vitest';
import { addProduct, cartTotal, cartCount, toRpcItems, summarize, receiptText, receiptWhatsappUrl } from '../caisse';

const robe = { id: 'p1', name: 'Robe', stock_quantity: 2 };

describe('caisse', () => {
  it('ajoute un produit et respecte le stock', () => {
    let c = addProduct([], robe, 7500);
    c = addProduct(c, robe, 7500);
    expect(c).toHaveLength(1);
    expect(c[0].quantity).toBe(2);
    expect(addProduct(c, robe, 7500)).toBe(c); // stock atteint
    expect(addProduct([], { ...robe, stock_quantity: 0 }, 7500)).toEqual([]);
    expect(addProduct([], { ...robe, stock_quantity: null }, 7500)[0].max).toBeNull();
  });
  it('calcule le total et prépare les articles pour le serveur', () => {
    const c = [
      { key: 'p1', product_id: 'p1', name: 'Robe', quantity: 2, unit_price: 7000 },
      { key: 'x', name: 'Sachet', quantity: 1, unit_price: '100' },
    ];
    expect(cartTotal(c)).toBe(14100);
    expect(cartCount(c)).toBe(3);
    expect(toRpcItems(c)).toEqual([
      { product_id: 'p1', quantity: 2, unit_price: 7000 },
      { name: 'Sachet', quantity: 1, unit_price: 100 },
    ]);
  });
  it('résume la journée par moyen de paiement, sans les ventes annulées', () => {
    const s = summarize([
      { total_amount: 5000, payment_method: 'especes', status: 'valide' },
      { total_amount: 3000, payment_method: 'orange_money', status: 'valide' },
      { total_amount: 2000, payment_method: 'especes', status: 'valide' },
      { total_amount: 9999, payment_method: 'especes', status: 'annule' },
    ]);
    expect(s).toEqual({ count: 3, total: 10000, byMethod: { especes: 7000, orange_money: 3000 } });
  });
  it('rédige le reçu WhatsApp', () => {
    const sale = { id: 'abcdef99', created_at: '2026-12-16T10:00:00Z', total: 14000, payment_method: 'wave', customer_phone: '70123456', items: [{ name: 'Robe', quantity: 2, unit_price: 7000 }] };
    const t = receiptText(sale, { name: 'Chez Awa', slug: 'chez-awa' });
    expect(t).toContain('Reçu Chez Awa');
    expect(t).toContain('Vente #ABCDEF');
    expect(t).toContain('• 2 × Robe — 14 000 F');
    expect(t).toContain('Total : 14 000 F');
    expect(t).toContain('Payé : Wave');
    expect(receiptWhatsappUrl(sale, {}).startsWith('https://wa.me/22670123456?text=')).toBe(true);
    expect(receiptWhatsappUrl({ ...sale, customer_phone: null }, {}).startsWith('https://wa.me/?text=')).toBe(true);
  });
});
