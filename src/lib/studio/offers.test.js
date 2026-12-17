import { describe, expect, it } from 'vitest';
import { launchActive, timeLeft } from './offers';

const NOW = Date.parse('2026-12-17T10:00:00Z');
const later = (min) => new Date(NOW + min * 60000).toISOString();

describe('timeLeft', () => {
  it('affiche jours et heures', () => {
    expect(timeLeft(later(6 * 1440 + 23 * 60 + 5), NOW)).toBe('6 j 23 h');
    expect(timeLeft(later(2 * 1440), NOW)).toBe('2 j');
  });
  it('affiche heures et minutes, puis minutes', () => {
    expect(timeLeft(later(5 * 60 + 12), NOW)).toBe('5 h 12 min');
    expect(timeLeft(later(120), NOW)).toBe('2 h');
    expect(timeLeft(later(8), NOW)).toBe('8 min');
  });
  it('renvoie null si la date est passée ou invalide', () => {
    expect(timeLeft(later(-5), NOW)).toBeNull();
    expect(timeLeft(later(0), NOW)).toBeNull();
    expect(timeLeft('nimporte', NOW)).toBeNull();
    expect(timeLeft(null, NOW)).toBeNull();
  });
});

describe('launchActive', () => {
  it('active seulement avec une date future et sans formule Pro', () => {
    expect(launchActive({ launch_until: later(60), pro: false }, NOW)).toBe(true);
    expect(launchActive({ launch_until: later(60), pro: true }, NOW)).toBe(false);
    expect(launchActive({ launch_until: later(-1), pro: false }, NOW)).toBe(false);
    expect(launchActive({ launch_until: null }, NOW)).toBe(false);
    expect(launchActive(null, NOW)).toBe(false);
  });
});
