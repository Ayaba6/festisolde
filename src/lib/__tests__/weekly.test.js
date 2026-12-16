import { describe, it, expect } from 'vitest';
import { weeklyReport, pctChange } from '../weekly';

const now = new Date('2026-12-16T12:00:00Z').getTime();
const ago = (d) => new Date(now - d * 86400000).toISOString();
const day = (d) => ago(d).slice(0, 10);

describe('bilan de la semaine', () => {
  it('calcule les variations', () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
  });

  it('additionne en ligne et comptoir, compare à la semaine d’avant et trouve la meilleure vente', () => {
    const r = weeklyReport({
      now,
      orders: [
        { total_amount: 10000, status: 'livré', created_at: ago(2), items: [{ name: 'Robe', quantity: 2 }], customer_phone: '70000001' },
        { total_amount: 9999, status: 'annulé', created_at: ago(2), items: [{ name: 'Robe', quantity: 5 }] },
        { total_amount: 10000, status: 'livré', created_at: ago(9), items: [{ name: 'Sac', quantity: 1 }] },
      ],
      counterSales: [{ total_amount: 5000, status: 'valide', created_at: ago(1), items: [{ name: 'Sac', quantity: 1 }] }],
      analytics: [{ visit_date: day(1), views_count: 40 }, { visit_date: day(10), views_count: 100 }],
      products: [{ name: 'Robe', stock_quantity: 1, created_at: ago(3) }],
    });
    expect(r.revenue).toBe(15000);
    expect(r.online).toBe(10000);
    expect(r.counter).toBe(5000);
    expect(r.revDelta).toBe(50);
    expect(r.views).toBe(40);
    expect(r.viewsDelta).toBe(-60);
    expect(r.best).toEqual({ name: 'Robe', quantity: 2 });
    expect(r.headline).toMatch(/hausse de 50 %/);
    expect(r.tips[0].text).toMatch(/meilleure vente.*réapprovisionner/);
    expect(r.tips.some((t) => /Moins de visites/.test(t.text))).toBe(true);
  });

  it('signale les commandes en attente en premier, et garde 3 conseils au plus', () => {
    const r = weeklyReport({
      now,
      orders: [{ total_amount: 1000, status: 'nouveau', created_at: ago(2), items: [] }],
      products: [
        { name: 'Montre', views: 80, sold_count: 0, stock_quantity: 3, created_at: ago(30) },
        { name: 'Promo', price: 100, sale_price: 50, sale_ends_at: ago(-1), created_at: ago(30) },
      ],
    });
    expect(r.tips).toHaveLength(3);
    expect(r.tips[0].text).toMatch(/1 commande attend/);
    expect(r.tips[1].text).toMatch(/se termine bientôt/);
    expect(r.tips[2].text).toMatch(/vu 80 fois/);
  });
});
