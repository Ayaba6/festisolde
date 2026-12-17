// Offres du Studio pub : temps restant de l'offre de lancement.

// Temps restant avant `until`, en texte court (« 6 j 23 h », « 5 h 12 min », « 8 min »).
// Renvoie null si la date est passée ou invalide.
export function timeLeft(until, now = Date.now()) {
  const end = new Date(until).getTime();
  if (!Number.isFinite(end)) return null;
  const min = Math.floor((end - now) / 60000);
  if (min < 1) return null;
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return h ? `${d} j ${h} h` : `${d} j`;
  if (h > 0) return m ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}

// L'offre de lancement s'applique-t-elle ? (date future, pas déjà Pro)
export function launchActive(status, now = Date.now()) {
  return !!status?.launch_until && !status.pro && timeLeft(status.launch_until, now) !== null;
}
