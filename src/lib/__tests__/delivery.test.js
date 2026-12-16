import { describe, it, expect } from 'vitest';
import { cleanZones, deliveryFee, missingForFree } from '../delivery';

const zones = [{ name: 'Ouaga centre', fee: 1000 }, { name: 'Retrait en boutique', fee: 0 }];

describe('livraison par zone', () => {
  it('nettoie les zones saisies par le vendeur', () => {
    expect(cleanZones([{ name: ' Ouaga ', fee: '1000.4' }, { name: 'ouaga', fee: 5 }, { name: '', fee: 1 }, { name: 'Bobo', fee: -3 }]))
      .toEqual([{ name: 'Ouaga', fee: 1000 }, { name: 'Bobo', fee: 0 }]);
    expect(cleanZones(null)).toEqual([]);
  });
  it('calcule les frais, avec la livraison offerte au-delà d’un montant', () => {
    expect(deliveryFee(zones, null, 5000, 'Ouaga centre')).toBe(1000);
    expect(deliveryFee(zones, 20000, 25000, 'Ouaga centre')).toBe(0);
    expect(deliveryFee(zones, 20000, 5000, 'Ouaga centre')).toBe(1000);
    expect(deliveryFee(zones, null, 5000, 'Inconnue')).toBeNull();
  });
  it('indique ce qu’il manque pour la livraison offerte', () => {
    expect(missingForFree(20000, 15000)).toBe(5000);
    expect(missingForFree(20000, 25000)).toBe(0);
    expect(missingForFree(null, 1)).toBeNull();
  });
});
