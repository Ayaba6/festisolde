import { describe, it, expect } from 'vitest';
import { buildOrderWhatsappUrl, cleanPhone } from '../whatsapp';

const order = {
  order_id: '1234abcd-0000-4000-8000-000000000000',
  total: 14000,
  whatsapp_number: '+226 70 00 00 00',
  store_slug: 'belle-en-pagne',
  items: [{ name: 'Pagne wax', quantity: 2, unit_price: 7000, size: 'M', color: 'Bleu' }],
};

const decode = (url) => decodeURIComponent(new URL(url).searchParams.get('text'));

describe('buildOrderWhatsappUrl', () => {
  it('cible le numéro du vendeur nettoyé', () => {
    expect(buildOrderWhatsappUrl({ order }).startsWith('https://wa.me/22670000000?text=')).toBe(true);
  });

  it('renvoie null si le vendeur n’a pas de numéro', () => {
    expect(buildOrderWhatsappUrl({ order: { ...order, whatsapp_number: '' } })).toBeNull();
  });

  it('contient la référence, les articles, le total et le lien de suivi', () => {
    const text = decode(buildOrderWhatsappUrl({ order, customer: { name: 'Awa', phone: '70112233', city: 'Ouaga' } }));
    expect(text).toContain('#1234ABCD');
    expect(text).toContain('Pagne wax');
    expect(text).toContain('Taille: M');
    expect(text).toContain('À PAYER À LA LIVRAISON');
    expect(text).toContain('festisolde.com/commande/1234abcd-0000-4000-8000-000000000000');
    expect(text).toContain('AWA');
  });

  it('indique une commande payée en ligne', () => {
    const text = decode(buildOrderWhatsappUrl({ order, paidOnline: true }));
    expect(text).toContain('PAYÉE EN LIGNE');
    expect(text).not.toContain('À PAYER À LA LIVRAISON');
  });
});

describe('cleanPhone', () => {
  it('ne garde que les chiffres', () => {
    expect(cleanPhone('+226 70-00 00 00')).toBe('22670000000');
    expect(cleanPhone(null)).toBe('');
  });
});

describe('buildOrderWhatsappUrl et livraison', () => {
  it('indique la zone et les frais de livraison', () => {
    const t = decode(buildOrderWhatsappUrl({ order: { ...order, delivery_zone: 'Ouaga centre', delivery_fee: 1000 } }));
    expect(t).toMatch(/Livraison :\* Ouaga centre — 1.000 CFA/);
    const free = decode(buildOrderWhatsappUrl({ order: { ...order, delivery_zone: 'Ouaga centre', delivery_fee: 0 } }));
    expect(free).toContain('Ouaga centre — offerte');
    expect(decode(buildOrderWhatsappUrl({ order }))).not.toContain('Livraison :');
  });
});

describe('buildOrderWhatsappUrl et code promo', () => {
  it('indique la réduction du code promo', () => {
    const t = decode(buildOrderWhatsappUrl({ order: { ...order, discount: 1500, promo_code: 'FETES10' } }));
    expect(t).toMatch(/Code promo FETES10 :\* -1.500 CFA/);
    expect(decode(buildOrderWhatsappUrl({ order }))).not.toContain('Code promo');
  });
});
