import { describe, it, expect } from 'vitest';
import { customerWaPhone, nextOrderStep, customerOrderMessage, customerWhatsappUrl } from '../orders';

const order = {
  id: 'abcdef12-0000-0000-0000-000000000000',
  customer_name: 'Awa Ouédraogo',
  customer_phone: '70 12 34 56',
  total_amount: 15000,
  payment_status: 'non_paye',
  status: 'nouveau',
  items: [{ quantity: 2, name: 'Robe wax' }],
};
const store = { name: 'Chez Awa', slug: 'chez-awa' };

describe('customerWaPhone', () => {
  it('ajoute l’indicatif du Burkina aux numéros à 8 chiffres', () => {
    expect(customerWaPhone('70 12 34 56')).toBe('22670123456');
    expect(customerWaPhone('+226 70123456')).toBe('22670123456');
    expect(customerWaPhone('0022570123456')).toBe('22570123456');
    expect(customerWaPhone('')).toBe('');
  });
});

describe('nextOrderStep', () => {
  it('enchaîne nouveau -> en cours -> livré', () => {
    expect(nextOrderStep('nouveau').to).toBe('en cours');
    expect(nextOrderStep(undefined).to).toBe('en cours');
    expect(nextOrderStep('en_attente').to).toBe('en cours');
    expect(nextOrderStep('en cours').to).toBe('livré');
    expect(nextOrderStep('livré')).toBeNull();
    expect(nextOrderStep('annulé')).toBeNull();
  });
});

describe('customerOrderMessage', () => {
  it('confirme avec les articles, le total et le lien de suivi', () => {
    const msg = customerOrderMessage({ ...order, status: 'en cours' }, store);
    expect(msg).toContain('Bonjour Awa, ici Chez Awa');
    expect(msg).toContain('#ABCDEF12 est confirmée');
    expect(msg).toContain('• 2 × Robe wax');
    expect(msg).toContain('à régler à la livraison');
    expect(msg).toContain('https://festisolde.com/commande/abcdef12-0000');
  });
  it('remercie après la livraison avec le lien boutique', () => {
    const msg = customerOrderMessage({ ...order, status: 'livré', payment_status: 'paye' }, store);
    expect(msg).toContain('est livrée');
    expect(msg).toContain('https://festisolde.com/chez-awa');
  });
  it('construit le lien WhatsApp du client', () => {
    expect(customerWhatsappUrl(order, store).startsWith('https://wa.me/22670123456?text=')).toBe(true);
    expect(customerWhatsappUrl({ ...order, customer_phone: '' }, store)).toBeNull();
  });
});
