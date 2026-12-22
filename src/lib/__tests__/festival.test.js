import { describe, it, expect } from 'vitest';
import { FESTIVAL, festivalPhase, countdown, totalPlaces, standWhatsappUrl, standAmountDue } from '../festival';

const PREVU = { ...FESTIVAL, postponed: false };

describe('festival', () => {
  it('un festival reporté n’est jamais annoncé comme à venir ou ouvert', () => {
    expect(festivalPhase(new Date('2026-12-20T10:00:00Z'), { ...FESTIVAL, postponed: true })).toBe('reporte');
  });

  it('compte 50 places au total', () => {
    expect(totalPlaces()).toBe(50);
  });

  it('donne la bonne phase autour des dates', () => {
    expect(festivalPhase(new Date('2026-12-17T23:59:00Z'), PREVU)).toBe('avant');
    expect(festivalPhase(new Date('2026-12-18T00:00:00Z'), PREVU)).toBe('pendant');
    expect(festivalPhase(new Date('2026-12-27T23:59:00Z'), PREVU)).toBe('pendant');
    expect(festivalPhase(new Date('2026-12-28T00:00:00Z'), PREVU)).toBe('apres');
  });

  it('calcule le compte à rebours', () => {
    expect(countdown(new Date('2026-12-16T21:30:00Z'))).toEqual({ days: 1, hours: 2, minutes: 30 });
    expect(countdown(new Date('2026-12-18T08:00:00Z'))).toBeNull();
  });

  it('prépare un message WhatsApp pour réserver un stand', () => {
    const url = standWhatsappUrl();
    expect(url.startsWith(`https://wa.me/${FESTIVAL.whatsapp}?text=`)).toBe(true);
    expect(decodeURIComponent(url)).toContain('réserver un stand');
  });

  it('demande l’acompte, puis le solde, puis plus rien', () => {
    expect(standAmountDue(0)).toBe(22500);
    expect(standAmountDue(10000)).toBe(12500);
    expect(standAmountDue(22500)).toBe(22500);
    expect(standAmountDue(30000)).toBe(15000);
    expect(standAmountDue(45000)).toBe(0);
  });
});
