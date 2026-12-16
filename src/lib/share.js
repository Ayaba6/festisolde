// Partage des produits par le vendeur (WhatsApp, statut, Facebook…).
// Les liens pointent toujours vers festisolde.com : c'est là que les aperçus
// (photo, nom, prix) sont générés pour WhatsApp et Facebook (api/og.js).

export const SITE = 'https://festisolde.com';

const f = (v) => `${Math.round(Number(v) || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} F`;

export const productUrl = (p) => `${SITE}/produit/${p.id}`;
export const storeUrl = (store) => (store?.slug ? `${SITE}/${store.slug}` : SITE);

export function productPrices(p) {
  const price = Number(p.price) || 0;
  const sale = Number(p.sale_price) || 0;
  const promo = sale > 0 && sale < price && !(p.sale_ends_at && new Date(p.sale_ends_at) <= new Date());
  return { current: promo ? sale : price, old: promo ? price : null, discount: promo ? Math.round(((price - sale) / price) * 100) : 0 };
}

const priceLine = (p) => {
  const { current, old, discount } = productPrices(p);
  return old ? `${f(current)} au lieu de ${f(old)} (-${discount} %)` : f(current);
};

export function productShareText(p, store) {
  const stock = p.stock_quantity;
  return [
    `${productPrices(p).old ? '🔥' : '🛍️'} *${String(p.name || '').trim()}*`,
    `💰 ${priceLine(p)}`,
    stock !== null && stock !== undefined && stock > 0 && stock <= 3 ? `⏳ Plus que ${stock} en stock !` : null,
    '',
    `🛒 Commandez ici : ${productUrl(p)}`,
    store?.name ? `— ${store.name} sur FestiSolde` : null,
  ].filter((l) => l !== null).join('\n');
}

export function catalogueShareText(products, store) {
  const anyPromo = products.some((p) => productPrices(p).old);
  const lines = products.map((p, i) => `${i + 1}. *${String(p.name || '').trim()}* — ${priceLine(p)}\n👉 ${productUrl(p)}`);
  return [
    `${anyPromo ? '🔥 *Les promos' : '🛍️ *Les articles'} de ${store?.name || 'ma boutique'}*`,
    '',
    lines.join('\n\n'),
    '',
    `Toute la boutique : ${storeUrl(store)}`,
    'Livraison possible · paiement à la livraison ou Mobile Money',
  ].join('\n');
}

export const whatsappShareUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const facebookShareUrl = (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

// Partage natif avec les photos (WhatsApp, statut, Facebook… sur téléphone).
// Renvoie 'shared', 'cancelled' ou 'unsupported'.
export async function shareWithImages({ text, imageUrls = [], title }) {
  if (!navigator.share) return 'unsupported';
  try {
    const files = [];
    for (const [i, url] of imageUrls.slice(0, 5).entries()) {
      const res = await fetch(url);
      if (!res.ok) continue;
      const blob = await res.blob();
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      files.push(new File([blob], `festisolde-${i + 1}.${ext}`, { type: blob.type || 'image/jpeg' }));
    }
    if (!files.length || !navigator.canShare?.({ files })) return 'unsupported';
    await navigator.share({ files, text, title });
    return 'shared';
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}

export const canShareFiles = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] });
  } catch {
    return false;
  }
};
