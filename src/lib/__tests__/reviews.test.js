import { describe, it, expect } from 'vitest';
import { formatAverage, starShares, reviewUrl, RATING_LABELS } from '../reviews';
import { customerOrderMessage } from '../orders';

describe('avis clients', () => {
  it('formate la moyenne à la française', () => {
    expect(formatAverage(4.75)).toBe('4,8');
    expect(formatAverage(5)).toBe('5,0');
    expect(formatAverage(null)).toBe('');
    expect(formatAverage(0)).toBe('');
  });
  it('calcule la répartition des notes de 5 à 1', () => {
    const s = starShares({ 5: 3, 4: 1 }, 4);
    expect(s.map((x) => x.stars)).toEqual([5, 4, 3, 2, 1]);
    expect(s[0]).toEqual({ stars: 5, count: 3, share: 0.75 });
    expect(s[4].share).toBe(0);
    expect(starShares({}, 0)[0].share).toBe(0);
  });
  it('a un libellé pour chaque note', () => {
    expect(Object.keys(RATING_LABELS)).toHaveLength(5);
    expect(reviewUrl('https://festisolde.com', 'abc')).toBe('https://festisolde.com/commande/abc#avis');
  });
  it('le message « livrée » invite à donner son avis', () => {
    const msg = customerOrderMessage({ id: 'abc-123', status: 'livré', customer_name: 'Awa', items: [] }, { name: 'Chez Awa', slug: 'chez-awa' });
    expect(msg).toContain('festisolde.com/commande/abc-123#avis');
    expect(customerOrderMessage({ status: 'livré', items: [] }, {})).not.toContain('#avis');
  });
});
