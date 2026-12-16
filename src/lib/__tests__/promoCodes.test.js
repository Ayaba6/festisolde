import { describe, it, expect } from 'vitest';
import { normalizeCode, computeDiscount, promoStatus, promoShareText, validatePromo, promoValueLabel } from '../promoCodes';

describe('codes promo', () => {
  it('normalise la saisie', () => {
    expect(normalizeCode(' tabaski 10 ')).toBe('TABASKI10');
    expect(normalizeCode('Fête-2026!')).toBe('FETE-2026');
  });
  it('calcule la réduction sans dépasser le panier', () => {
    expect(computeDiscount({ kind: 'percent', value: 10 }, 15000)).toBe(1500);
    expect(computeDiscount({ kind: 'amount', value: 1000 }, 15000)).toBe(1000);
    expect(computeDiscount({ kind: 'amount', value: 5000 }, 3000)).toBe(3000);
    expect(computeDiscount(null, 3000)).toBe(0);
  });
  it('donne l’état du code', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(promoStatus({ active: true }, now).key).toBe('on');
    expect(promoStatus({ active: false }, now).key).toBe('off');
    expect(promoStatus({ active: true, ends_at: '2026-12-15T00:00:00Z' }, now).key).toBe('expired');
    expect(promoStatus({ active: true, max_uses: 5, used_count: 5 }, now).key).toBe('used');
  });
  it('prépare le message de partage', () => {
    const t = promoShareText({ code: 'TABASKI10', kind: 'percent', value: 10, min_amount: 10000 }, { name: 'Chez Awa', slug: 'chez-awa' });
    expect(t).toContain('*TABASKI10*');
    expect(t).toContain('-10 %');
    expect(t).toMatch(/dès 10.000 F/);
    expect(t).toContain('festisolde.com/chez-awa');
    expect(promoValueLabel({ kind: 'amount', value: 1000 })).toMatch(/-1.000 F/);
  });
  it('valide le formulaire', () => {
    expect(validatePromo({ code: 'AB', kind: 'amount', value: 100 })).toMatch(/3 à 20/);
    expect(validatePromo({ code: 'NOEL', kind: 'percent', value: 95 })).toMatch(/90 %/);
    expect(validatePromo({ code: 'NOEL', kind: 'amount', value: 0 })).toMatch(/réduction/);
    expect(validatePromo({ code: 'NOEL', kind: 'percent', value: 10 })).toBeNull();
  });
});
