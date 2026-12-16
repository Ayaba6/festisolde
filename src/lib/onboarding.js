// Premiers pas du vendeur : « Boutique prête à vendre ».
// Chaque étape se coche toute seule d'après les données de la boutique.

const sharedKey = (storeId) => `fs_shared_${storeId}`;
const hiddenKey = (storeId) => `fs_onboarding_hidden_${storeId}`;

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ } };

// À appeler dès que le vendeur partage sa boutique ou un produit.
export function markShared(storeId) {
  if (storeId) write(sharedKey(storeId), '1');
}
export const hasShared = (storeId) => !!storeId && read(sharedKey(storeId)) === '1';
export const isOnboardingHidden = (storeId) => !!storeId && read(hiddenKey(storeId)) === '1';
export const hideOnboarding = (storeId) => storeId && write(hiddenKey(storeId), '1');

export const MIN_PRODUCTS = 3;

export function onboardingSteps({ store, products = [], orders = [], counterSales = [], shared = false }) {
  const withPhoto = products.filter((p) => p.image_url || (Array.isArray(p.images) && p.images.length)).length;
  const sold = orders.some((o) => o.status !== 'annulé') || counterSales.some((s) => s.status !== 'annule');
  const zones = Array.isArray(store?.delivery_zones) ? store.delivery_zones.length : 0;

  return [
    {
      id: 'whatsapp',
      title: 'Ajouter votre numéro WhatsApp',
      text: 'Les commandes des clients arrivent directement sur ce numéro.',
      done: !!String(store?.whatsapp_number || '').replace(/\D/g, ''),
      to: '/settings',
      cta: 'Ajouter',
    },
    {
      id: 'logo',
      title: 'Mettre votre logo',
      text: 'Une boutique avec un logo inspire confiance.',
      done: !!store?.logo_url,
      to: '/ma-boutique',
      cta: 'Ajouter le logo',
    },
    {
      id: 'products',
      title: `Publier ${MIN_PRODUCTS} produits avec photo`,
      text: withPhoto >= MIN_PRODUCTS
        ? 'Votre vitrine est remplie.'
        : `${withPhoto}/${MIN_PRODUCTS} pour l’instant. Une photo prise au téléphone suffit.`,
      done: withPhoto >= MIN_PRODUCTS,
      action: 'add-product',
      cta: 'Ajouter un produit',
      progress: Math.min(withPhoto, MIN_PRODUCTS) / MIN_PRODUCTS,
    },
    {
      id: 'delivery',
      title: 'Indiquer vos tarifs de livraison',
      text: 'Le client voit le prix exact avant de commander.',
      done: zones > 0,
      to: '/settings#livraison',
      cta: 'Régler',
    },
    {
      id: 'share',
      title: 'Partager votre boutique',
      text: 'Sur votre statut WhatsApp, un groupe ou Facebook.',
      done: shared || sold,
      action: 'share',
      cta: 'Partager',
    },
    {
      id: 'sale',
      title: 'Faire votre première vente',
      text: 'En ligne, ou au comptoir avec la caisse.',
      done: sold,
      to: '/caisse',
      cta: 'Ouvrir la caisse',
    },
  ];
}

export function onboardingProgress(steps) {
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, complete: done === steps.length, next: steps.find((s) => !s.done) || null };
}
