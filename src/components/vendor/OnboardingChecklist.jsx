// Carte « Boutique prête à vendre » : premiers pas du vendeur, cochés automatiquement.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Rocket, X, PartyPopper } from 'lucide-react';
import { onboardingSteps, onboardingProgress, hasShared, isOnboardingHidden, hideOnboarding } from '../../lib/onboarding';

export default function OnboardingChecklist({ store, products, orders, counterSales, onAddProduct, onShare }) {
  const [hidden, setHidden] = useState(() => isOnboardingHidden(store?.id));
  const steps = onboardingSteps({ store, products, orders, counterSales, shared: hasShared(store?.id) });
  const { done, total, complete, next } = onboardingProgress(steps);

  if (hidden || !store) return null;

  const close = () => {
    hideOnboarding(store.id);
    setHidden(true);
  };

  if (complete) {
    return (
      <section className="mb-8 flex items-center gap-4 rounded-3xl bg-green-50 p-5 text-green-900">
        <PartyPopper size={26} className="shrink-0" />
        <p className="flex-1 text-[15px]">
          <span className="block font-extrabold">Votre boutique est prête à vendre !</span>
          Continuez à partager vos promos pour attirer de nouveaux clients.
        </p>
        <button type="button" onClick={close} className="rounded-full p-2 hover:bg-green-100" aria-label="Masquer">
          <X size={18} />
        </button>
      </section>
    );
  }

  const act = (step) => {
    if (step.action === 'add-product') onAddProduct?.();
    if (step.action === 'share') onShare?.();
  };

  return (
    <section className="mb-8 overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-card" aria-labelledby="onboarding-title">
      <div className="flex items-start gap-3 bg-gradient-to-r from-orange-50 to-amber-50 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-600 text-white">
          <Rocket size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="onboarding-title" className="text-lg font-extrabold text-ink">Boutique prête à vendre</h2>
          <p className="text-sm text-ink-muted">{done} étape{done > 1 ? 's' : ''} sur {total} · quelques minutes suffisent</p>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Progression">
            <div className="h-full rounded-full bg-orange-600 transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>
        <button type="button" onClick={close} className="-mr-1 -mt-1 rounded-full p-2 text-ink-muted hover:bg-white hover:text-ink" aria-label="Masquer les premiers pas">
          <X size={18} />
        </button>
      </div>

      <ol className="divide-y divide-stone-100">
        {steps.map((step) => {
          const isNext = next?.id === step.id;
          const button = step.done ? null : step.to ? (
            <Link to={step.to} className={isNext ? 'shop-btn-primary shrink-0 px-4 py-2 text-sm' : 'shrink-0 text-sm font-bold text-orange-600 hover:underline'}>
              {step.cta} {!isNext && <ChevronRight size={14} className="inline" />}
            </Link>
          ) : (
            <button type="button" onClick={() => act(step)} className={isNext ? 'shop-btn-primary shrink-0 px-4 py-2 text-sm' : 'shrink-0 text-sm font-bold text-orange-600 hover:underline'}>
              {step.cta}
            </button>
          );
          return (
            <li key={step.id} className={`flex items-center gap-3 px-5 py-3.5 ${isNext ? 'bg-orange-50/40' : ''}`}>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${step.done ? 'border-green-600 bg-green-600 text-white' : isNext ? 'border-orange-600' : 'border-stone-300'}`}
                aria-hidden="true"
              >
                {step.done && <Check size={15} strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-semibold ${step.done ? 'text-ink-muted line-through' : 'text-ink'}`}>
                  {step.title}
                  <span className="sr-only">{step.done ? ' (fait)' : ' (à faire)'}</span>
                </p>
                {!step.done && <p className="text-sm text-ink-muted">{step.text}</p>}
              </div>
              {button}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
