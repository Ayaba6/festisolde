import { describe, expect, it } from 'vitest';
import { catalogUsage, upgradeOptions, limitLabel, isLimitError } from './catalog';

describe('catalogUsage', () => {
  it('calcule la place restante et les alertes', () => {
    expect(catalogUsage({ used: 6, limit: 15 })).toEqual({ used: 6, limit: 15, left: 9, pct: 40, full: false, near: false });
    expect(catalogUsage({ used: 12, limit: 15 })).toMatchObject({ left: 3, near: true, full: false });
    expect(catalogUsage({ used: 22, limit: 15 })).toMatchObject({ left: 0, pct: 100, full: true, near: false });
  });
  it('illimité : jamais plein', () => {
    expect(catalogUsage({ used: 400, limit: null })).toMatchObject({ limit: null, full: false, near: false });
    expect(catalogUsage(null)).toBeNull();
  });
});

describe('upgradeOptions', () => {
  it('propose les deux forfaits, sauf retour en arrière', () => {
    expect(upgradeOptions({ plan: 'gratuit' }).map((o) => [o.plan, o.limit, o.year])).toEqual([['plus', 50, 5000], ['illimite', null, 15000]]);
    expect(upgradeOptions({ plan: 'illimite' }).map((o) => o.plan)).toEqual(['illimite']);
  });
});

describe('libellés', () => {
  it('affiche la limite et reconnaît l’erreur', () => {
    expect(limitLabel(50)).toBe('50 articles en ligne');
    expect(limitLabel(null)).toBe('Articles illimités');
    expect(isLimitError('Limite atteinte : votre boutique peut avoir 15 articles')).toBe(true);
    expect(isLimitError('autre')).toBe(false);
  });
});
