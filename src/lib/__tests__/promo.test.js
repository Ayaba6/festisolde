import { describe, it, expect } from 'vitest';
import { presetEnd, promoActive, promoEndLabel, dateInputValue, fromDateInput } from '../promo';

const now = new Date(2026, 11, 16, 10, 0, 0); // 16 déc. 2026, 10 h

describe('promos programmées', () => {
  it('calcule les raccourcis en fin de journée', () => {
    const today = new Date(presetEnd('today', now));
    expect([today.getDate(), today.getHours(), today.getMinutes()]).toEqual([16, 23, 59]);
    expect(new Date(presetEnd('3d', now)).getDate()).toBe(19);
    expect(promoEndLabel(presetEnd('3d', now), now)).toBe('Encore 3 jours');
    expect(new Date(presetEnd('7d', now)).getDate()).toBe(23);
    expect(presetEnd('none', now)).toBeNull();
  });
  it('convertit le champ date aller-retour', () => {
    const iso = fromDateInput('2026-12-25');
    expect(dateInputValue(iso)).toBe('2026-12-25');
    expect(new Date(iso).getHours()).toBe(23);
    expect(fromDateInput('')).toBeNull();
  });
  it('sait si la promo est encore valable', () => {
    const p = { price: 10000, sale_price: 7500 };
    expect(promoActive(p, now)).toBe(true);
    expect(promoActive({ ...p, sale_ends_at: new Date(2026, 11, 16, 9).toISOString() }, now)).toBe(false);
    expect(promoActive({ ...p, sale_ends_at: new Date(2026, 11, 17).toISOString() }, now)).toBe(true);
    expect(promoActive({ price: 10000, sale_price: null }, now)).toBe(false);
  });
  it('rédige un compte à rebours lisible', () => {
    expect(promoEndLabel(new Date(2026, 11, 16, 10, 30).toISOString(), now)).toBe('Dernière heure !');
    expect(promoEndLabel(new Date(2026, 11, 16, 23, 59).toISOString(), now)).toBe('Se termine ce soir');
    expect(promoEndLabel(new Date(2026, 11, 17, 23, 59).toISOString(), now)).toBe('Se termine demain');
    expect(promoEndLabel(new Date(2026, 11, 20, 23, 59).toISOString(), now)).toBe('Encore 4 jours');
    expect(promoEndLabel(new Date(2027, 0, 5).toISOString(), now)).toBe('Jusqu’au 5 janv.');
    expect(promoEndLabel(new Date(2026, 11, 15).toISOString(), now)).toBe('Promo terminée');
  });
});
