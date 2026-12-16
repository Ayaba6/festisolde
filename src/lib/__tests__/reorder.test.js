import { describe, it, expect } from 'vitest';
import { buildReorder, reorderNotice } from '../reorder';

const items = [
  { id: 'a', name: 'Robe wax', quantity: 2, unit_price: 7500, size: 'M', color: 'Bleu' },
  { id: 'b', name: 'Sac', quantity: 3, unit_price: 5000 },
  { id: 'c', name: 'Foulard', quantity: 1, unit_price: 2000 },
  { id: 'd', name: 'Ancien article', quantity: 1, unit_price: 1000 },
];
const products = [
  { id: 'a', store_id: 's', price: 10000, sale_price: 7500, stock_quantity: null },
  { id: 'b', store_id: 's', price: 5500, stock_quantity: 1 },
  { id: 'c', store_id: 's', price: 2000, stock_quantity: 0 },
];

describe('commander à nouveau', () => {
  it('reprend les articles disponibles avec taille et couleur', () => {
    const r = buildReorder(items, products, 's');
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ quantity: 2, product: { id: 'a', selectedSize: 'M', selectedColor: 'Bleu' } });
    expect(r.lines[1].quantity).toBe(1);
    expect(r.skipped.map((s) => s.name)).toEqual(['Foulard', 'Ancien article']);
    expect(r.reduced).toEqual([{ name: 'Sac', quantity: 1 }]);
    expect(r.priceChanged).toBe(true);
  });
  it('ignore un produit d’une autre boutique', () => {
    const r = buildReorder([items[0]], [{ ...products[0], store_id: 'x' }], 's');
    expect(r.lines).toHaveLength(0);
  });
  it('explique ce qui a changé', () => {
    const notice = reorderNotice(buildReorder(items, products, 's'));
    expect(notice).toContain('« Foulard » est épuisé');
    expect(notice).toContain('« Ancien article » n’est plus en vente');
    expect(notice).toContain('« Sac » : 1 pièce disponible');
    expect(notice).toContain('prix ont changé');
    expect(reorderNotice(buildReorder([items[0]], products, 's'))).toBe('');
  });
});
