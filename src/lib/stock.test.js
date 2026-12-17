import { describe, expect, it } from 'vitest';
import {
  costIndex, inventoryDiffs, margin, reorderList, reorderMessage, salePrice, salesProfit, stockCSV, stockValue, toCSV,
} from './stock';

const products = [
  { id: 'a', name: 'Robe', price: 15000, sale_price: 12000, stock_quantity: 10 },
  { id: 'b', name: 'Sac', price: 20000, sale_price: null, stock_quantity: 1 },
  { id: 'c', name: 'Pagne', price: 5000, sale_price: 6000, stock_quantity: 0 },
  { id: 'd', name: 'Service', price: 3000, stock_quantity: null },
];
const costs = costIndex([
  { product_id: 'a', cost_price: 8000, alert_threshold: 12 },
  { product_id: 'b', cost_price: null, alert_threshold: null },
]);

describe('prix et marge', () => {
  it('prend le prix promo seulement s’il est plus bas', () => {
    expect(salePrice(products[0])).toBe(12000);
    expect(salePrice(products[2])).toBe(5000);
  });
  it('calcule la marge en F et en %', () => {
    expect(margin(12000, 8000)).toEqual({ amount: 4000, pct: 33 });
    expect(margin(12000, null)).toBeNull();
    expect(margin(0, 500)).toEqual({ amount: -500, pct: 0 });
  });
});

describe('stockValue', () => {
  it('additionne les articles en stock et signale les coûts manquants', () => {
    expect(stockValue(products, costs)).toEqual({
      units: 11, costValue: 80000, saleValue: 140000, potentialProfit: 60000, missingCost: 1,
    });
  });
});

describe('salesProfit', () => {
  const orders = [
    { status: 'livré', created_at: '2026-12-10T10:00:00Z', items: [{ id: 'a', quantity: 2, unit_price: 12000 }, { id: 'b', quantity: 1, unit_price: 20000 }] },
    { status: 'annulé', created_at: '2026-12-11T10:00:00Z', items: [{ id: 'a', quantity: 5, unit_price: 12000 }] },
    { status: 'livré', created_at: '2026-11-01T10:00:00Z', items: [{ id: 'a', quantity: 9, unit_price: 12000 }] },
  ];
  const sales = [
    { status: 'valide', created_at: '2026-12-12T10:00:00Z', items: [{ id: 'a', quantity: 1, unit_price: 11000 }, { id: null, name: 'Divers', quantity: 1, unit_price: 500 }] },
    { status: 'annule', created_at: '2026-12-12T11:00:00Z', items: [{ id: 'a', quantity: 3, unit_price: 12000 }] },
  ];
  it('compte seulement les ventes valides depuis la date, avec un coût connu', () => {
    const r = salesProfit(orders, sales, costs, '2026-12-01T00:00:00Z');
    expect(r.revenue).toBe(35000);
    expect(r.cogs).toBe(24000);
    expect(r.profit).toBe(11000);
    expect(r.pct).toBe(31);
    expect(r.uncovered).toBe(20500);
    expect(r.coverage).toBe(63);
  });
  it('sans vente : couverture 100 %', () => {
    expect(salesProfit([], [], costs).coverage).toBe(100);
  });
});

describe('réapprovisionnement', () => {
  it('liste les produits au seuil, du plus urgent au moins urgent', () => {
    const list = reorderList(products, costs);
    expect(list.map((p) => [p.id, p.threshold, p.suggested])).toEqual([['c', 2, 4], ['b', 2, 3], ['a', 12, 14]]);
  });
  it('prépare le message fournisseur', () => {
    const list = reorderList(products, costs);
    const msg = reorderMessage('Awa Mode', list, { b: 6 });
    expect(msg).toContain('ici Awa Mode');
    expect(msg).toContain('• Sac : 6');
    expect(msg).toContain('• Pagne : 4');
  });
});

describe('inventoryDiffs', () => {
  it('ne garde que les écarts valides', () => {
    expect(inventoryDiffs(products, { a: '8', b: '1', c: 'x', d: '4', e: '3' })).toEqual([
      { product_id: 'a', name: 'Robe', before: 10, counted: 8, diff: -2 },
      { product_id: 'd', name: 'Service', before: null, counted: 4, diff: 4 },
    ]);
    expect(inventoryDiffs(products, { a: '-1', b: '1.5' })).toEqual([]);
  });
});

describe('export CSV', () => {
  it('échappe les cellules et met le BOM', () => {
    const csv = toCSV(['A', 'B'], [['x;y', 1.5], ['dit "oui"', null]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"x;y";1,5');
    expect(csv).toContain('"dit ""oui""";');
  });
  it('exporte l’état du stock', () => {
    const lines = stockCSV(products, costs).split('\r\n');
    expect(lines[0]).toContain("Prix d'achat");
    expect(lines[1]).toBe('Robe;10;12;8000;12000;4000;80000;120000');
    expect(lines[4]).toBe('Service;;2;;3000;;;');
  });
});
