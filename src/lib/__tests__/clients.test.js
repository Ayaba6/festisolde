import { describe, it, expect } from 'vitest';
import { buildClients, inSegment, relanceMessage, toVCard, clientWhatsappUrl } from '../clients';

const d = (s) => new Date(s).toISOString();
const orders = [
  { customer_name: 'Awa O.', customer_phone: '70 12 34 56', customer_city: 'Ouaga', total_amount: 10000, status: 'livré', created_at: d('2026-10-01'), items: [{ name: 'Robe', quantity: 1 }] },
  { customer_name: 'Awa Ouédraogo', customer_phone: '+22670123456', total_amount: 5000, status: 'nouveau', created_at: d('2026-12-10'), items: [{ name: 'Robe', quantity: 2 }] },
  { customer_name: 'Ali', customer_phone: '76000000', total_amount: 9999, status: 'annulé', created_at: d('2026-12-01'), items: [] },
];
const counter = [
  { customer_name: 'Ali', customer_phone: '76000000', total_amount: 3000, status: 'valide', created_at: d('2026-09-01'), items: [{ name: 'Sac', quantity: 1 }] },
  { customer_name: null, customer_phone: null, total_amount: 2000, status: 'valide', created_at: d('2026-12-01'), items: [] },
];

describe('carnet de clients', () => {
  const clients = buildClients(orders, counter);
  it('regroupe par numéro, sans les annulations ni les ventes anonymes', () => {
    expect(clients).toHaveLength(2);
    const awa = clients[0];
    expect(awa.key).toBe('22670123456');
    expect(awa.name).toBe('Awa Ouédraogo');
    expect(awa.city).toBe('Ouaga');
    expect(awa.total).toBe(15000);
    expect(awa.count).toBe(2);
    expect(awa.topProducts).toEqual(['Robe']);
    expect(clients[1]).toMatchObject({ name: 'Ali', count: 1, counter: 1, online: 0, total: 3000 });
  });
  it('classe en segments', () => {
    const now = new Date('2026-12-16').getTime();
    expect(inSegment(clients[0], 'fideles', now)).toBe(true);
    expect(inSegment(clients[1], 'inactifs', now)).toBe(true);
    expect(inSegment(clients[0], 'inactifs', now)).toBe(false);
    expect(inSegment(clients[0], 'nouveaux', now)).toBe(false);
  });
  it('personnalise le message de relance', () => {
    const t = relanceMessage('Bonjour {prenom}, ici {boutique} : {lien}', clients[0], { name: 'Chez Awa', slug: 'chez-awa' });
    expect(t).toBe('Bonjour Awa, ici Chez Awa : https://festisolde.com/chez-awa');
    expect(relanceMessage('Bonjour {prenom}, salut', { name: '' }, {})).toBe('Bonjour, salut');
    expect(clientWhatsappUrl(clients[0], 'a b')).toBe('https://wa.me/22670123456?text=a%20b');
  });
  it('exporte les contacts en vCard', () => {
    const v = toVCard(clients, 'Chez Awa');
    expect(v).toContain('FN:Awa Ouédraogo (Chez Awa)');
    expect(v).toContain('TEL;TYPE=CELL:+22670123456');
    expect(v.match(/BEGIN:VCARD/g)).toHaveLength(2);
  });
});
