import { Star } from 'lucide-react';

// Affichage d'une note (lecture seule).
export function Stars({ value = 0, size = 16, className = '' }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${rounded} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= rounded ? 'fill-amber-400 text-amber-400' : 'fill-stone-200 text-stone-200'} aria-hidden="true" />
      ))}
    </span>
  );
}

// Choix d'une note (gros boutons, faciles au doigt).
export function StarPicker({ value, onChange, size = 36 }) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="Votre note">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} étoile${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded-lg p-1 transition active:scale-90"
        >
          <Star size={size} className={n <= (value || 0) ? 'fill-amber-400 text-amber-400' : 'fill-stone-100 text-stone-300'} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
