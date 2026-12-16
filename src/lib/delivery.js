// Livraison par zone : réglages de la boutique (stores.delivery_zones, stores.delivery_free_from).
// Le serveur (place_order) refait exactement le même calcul : ceci ne sert qu'à l'affichage.

export const ZONE_SUGGESTIONS = [
  { name: 'Retrait en boutique', fee: 0 },
  { name: 'Ouaga centre', fee: 1000 },
  { name: 'Ouaga périphérie', fee: 1500 },
  { name: 'Autre ville (envoi par car)', fee: 2500 },
];

// Zones propres : nom non vide et unique, tarif entier >= 0, 20 au plus.
export function cleanZones(zones) {
  const seen = new Set();
  const out = [];
  for (const z of Array.isArray(zones) ? zones : []) {
    const name = String(z?.name || '').trim().slice(0, 60);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, fee: Math.max(0, Math.round(Number(z?.fee) || 0)) });
  }
  return out.slice(0, 20);
}

// Frais pour une zone (null si la zone n'existe pas).
export function deliveryFee(zones, freeFrom, subtotal, zoneName) {
  const zone = cleanZones(zones).find((z) => z.name === zoneName);
  if (!zone) return null;
  if (freeFrom !== null && freeFrom !== undefined && freeFrom !== '' && Number(subtotal) >= Number(freeFrom)) return 0;
  return zone.fee;
}

// Combien manque-t-il pour la livraison offerte ? (0 si atteinte, null si pas d'offre)
export function missingForFree(freeFrom, subtotal) {
  if (freeFrom === null || freeFrom === undefined || freeFrom === '') return null;
  return Math.max(0, Number(freeFrom) - Number(subtotal || 0));
}
