import { describe, it, expect, beforeEach } from 'vitest';
import { onboardingSteps, onboardingProgress, markShared, hasShared, hideOnboarding, isOnboardingHidden } from '../onboarding';

const photo = (i) => ({ id: i, image_url: `https://x/${i}.jpg` });

describe('premiers pas vendeur', () => {
  it('une boutique neuve n’a rien de coché', () => {
    const p = onboardingProgress(onboardingSteps({ store: {} }));
    expect(p.done).toBe(0);
    expect(p.next.id).toBe('whatsapp');
    expect(p.complete).toBe(false);
  });

  it('coche chaque étape d’après les données', () => {
    const steps = onboardingSteps({
      store: { whatsapp_number: '+226 70 00 00 00', logo_url: 'l.png', delivery_zones: [{ name: 'Ouaga', fee: 0 }] },
      products: [photo(1), photo(2), { id: 3, images: ['a.jpg'] }, { id: 4 }],
      orders: [{ status: 'livré' }],
    });
    expect(steps.every((s) => s.done)).toBe(true);
    expect(onboardingProgress(steps).complete).toBe(true);
  });

  it('compte seulement les produits avec photo et ignore les ventes annulées', () => {
    const steps = onboardingSteps({ store: {}, products: [photo(1), { id: 2 }], orders: [{ status: 'annulé' }], counterSales: [{ status: 'annule' }] });
    const products = steps.find((s) => s.id === 'products');
    expect(products.done).toBe(false);
    expect(products.text).toContain('1/3');
    expect(steps.find((s) => s.id === 'sale').done).toBe(false);
    expect(steps.find((s) => s.id === 'share').done).toBe(false);
  });

  it('une vente au comptoir suffit pour la première vente', () => {
    const steps = onboardingSteps({ store: {}, counterSales: [{ status: 'valide' }] });
    expect(steps.find((s) => s.id === 'sale').done).toBe(true);
  });

  describe('mémoire locale', () => {
    beforeEach(() => {
      const mem = new Map();
      globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), clear: () => mem.clear() };
    });
    it('retient le partage et le masquage par boutique', () => {
      expect(hasShared('s1')).toBe(false);
      markShared('s1');
      expect(hasShared('s1')).toBe(true);
      expect(hasShared('s2')).toBe(false);
      hideOnboarding('s1');
      expect(isOnboardingHidden('s1')).toBe(true);
    });
  });
});
