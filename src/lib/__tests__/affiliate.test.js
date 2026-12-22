import { describe, it, expect, beforeEach, vi } from 'vitest';
import { captureRef, getRef, parseRate, affiliateGain, productRefLink } from '../affiliate';

const DAY = 86400000;

describe('affiliation', () => {
  beforeEach(() => {
    const m = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  });

  it('retient le dernier lien pendant 30 jours', () => {
    captureRef('?ref=awa1234', 0);
    captureRef('?ref=IDRI5678', DAY);
    expect(getRef(2 * DAY)).toBe('IDRI5678');
    expect(getRef(31 * DAY)).toBeNull();
  });

  it('ignore un code absent ou mal formé sans perdre le précédent', () => {
    captureRef('?ref=AWA1234', 0);
    captureRef('?q=robe', 1);
    captureRef('?ref=<script>', 2);
    expect(getRef(3)).toBe('AWA1234');
  });

  it('survit à un stockage abîmé', () => {
    localStorage.setItem('festi_ref', 'null');
    expect(getRef()).toBeNull();
  });

  it('valide le pourcentage du vendeur', () => {
    expect(parseRate('')).toBeNull();
    expect(parseRate('10')).toBe(10);
    for (const bad of ['0', '51', '7.5', 'abc']) expect(parseRate(bad)).toBeUndefined();
  });

  it('calcule le gain et le lien', () => {
    expect(affiliateGain(7550, 10)).toBe(755);
    expect(productRefLink('p1', 'AWA1234')).toBe('https://festisolde.com/produit/p1?ref=AWA1234');
  });
});
