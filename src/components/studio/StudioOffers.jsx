// Bandeaux du Studio : cadeau de bienvenue et offre de lancement Pro.
import { useEffect, useState } from 'react';
import { Gift, Crown, X, Timer } from 'lucide-react';
import { formatF } from '../vendor/ui';
import { launchActive, timeLeft } from '../../lib/studio/offers';

export function WelcomeGift({ onClose }) {
  return (
    <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl bg-gradient-to-r from-orange-500 to-pink-500 p-4 text-white shadow-card">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20"><Gift size={22} /></span>
      <div className="flex-1 text-sm">
        <p className="text-base font-extrabold">Cadeau de bienvenue : 1 vidéo Pro offerte !</p>
        <p className="mt-0.5 text-white/90">Choisissez le modèle qui vous plaît, même Cinéma ou Typo Cinétique : votre vidéo sortira sans filigrane.</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Fermer" className="text-white/80 hover:text-white"><X size={18} /></button>
    </div>
  );
}

export function LaunchOffer({ status, onOpenPro }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  if (!launchActive(status, now)) return null;
  const prices = status.prices || {};
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-ink p-4 text-white">
      <Crown size={22} className="shrink-0 text-amber-300" />
      <p className="flex-1 text-sm">
        <b className="text-amber-300">Offre de lancement</b> : formule Pro à <b>{formatF(prices.pro_launch ?? 1000)}</b>{' '}
        <s className="text-white/50">{formatF(prices.pro ?? 2000)}</s> le premier mois.
        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold">
          <Timer size={13} /> Plus que {timeLeft(status.launch_until, now)}
        </span>
      </p>
      <button type="button" onClick={onOpenPro} className="shop-btn bg-amber-400 px-5 py-2.5 text-ink hover:bg-amber-300">En profiter</button>
    </div>
  );
}
