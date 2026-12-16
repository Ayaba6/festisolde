import { describe, it, expect } from 'vitest';
import { productShareText, catalogueShareText, productPrices, whatsappShareUrl } from '../share';

const store = { name: 'Chez Awa', slug: 'chez-awa' };
const robe = { id: 'p1', name: 'Robe wax ', price: 10000, sale_price: 7500, stock_quantity: 2 };
const sac = { id: 'p2', name: 'Sac', price: 5000, sale_price: null, stock_quantity: 10 };

describe('partage vendeur', () => {
  it('calcule la remise', () => {
    expect(productPrices(robe)).toEqual({ current: 7500, old: 10000, discount: 25 });
    expect(productPrices(sac)).toEqual({ current: 5000, old: null, discount: 0 });
  });
  it('rédige le message produit avec prix barré, urgence et lien', () => {
    const t = productShareText(robe, store);
    expect(t).toContain('🔥 *Robe wax*');
    expect(t).toContain('7 500 F au lieu de 10 000 F (-25 %)');
    expect(t).toContain('Plus que 2 en stock');
    expect(t).toContain('https://festisolde.com/produit/p1');
    expect(t).toContain('— Chez Awa sur FestiSolde');
    expect(productShareText(sac, store)).not.toContain('en stock');
  });
  it('rédige le catalogue avec le lien de la boutique', () => {
    const t = catalogueShareText([robe, sac], store);
    expect(t).toContain('*Les promos de Chez Awa*');
    expect(t).toContain('2. *Sac* — 5 000 F');
    expect(t).toContain('https://festisolde.com/chez-awa');
  });
  it('construit le lien WhatsApp sans destinataire', () => {
    expect(whatsappShareUrl('a b')).toBe('https://wa.me/?text=a%20b');
  });
});
