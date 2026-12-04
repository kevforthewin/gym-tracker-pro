/**
 * Icon für die Art eines Trainingstags (aus dem Namen): Push, Pull, Ober-/Unterkörper, Ganzkörper, Arme.
 * Freies Training und Unbekanntes bleiben bei der Hantel.
 */
import { ArrowBigDown, ArrowBigUp, BicepsFlexed, Dumbbell, PersonStanding, Shirt, type LucideProps } from 'lucide-react';

export type DayKind = 'push' | 'pull' | 'upper' | 'lower' | 'full' | 'arms' | 'free';

export function dayKind(name?: string): DayKind {
  const n = (name ?? '').toLowerCase();
  if (/ganzk|full/.test(n)) return 'full';
  if (/upper|oberk/.test(n)) return 'upper';
  if (/lower|unterk|leg|bein/.test(n)) return 'lower';
  if (/push|drück|brust|schulter|chest|shoulder/.test(n)) return 'push';
  if (/pull|zieh|rücken|back/.test(n)) return 'pull';
  if (/arm|bizeps|trizeps|biceps|triceps/.test(n)) return 'arms';
  return 'free';
}

/** Hose im Stil der Lucide-Icons, Gegenstück zum Shirt */
function Pants({ size = 24, strokeWidth = 2, ...rest }: LucideProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d="M6 3h12l1.5 18h-5L12 10l-2.5 11h-5z" />
      <path d="M6 7h12" />
    </svg>
  );
}

const ICON: Record<DayKind, (p: LucideProps) => React.ReactNode> = {
  push: ArrowBigUp,
  pull: ArrowBigDown,
  upper: Shirt,
  lower: Pants,
  full: PersonStanding,
  arms: BicepsFlexed,
  free: Dumbbell,
};

export function DayIcon({ name, ...p }: LucideProps & { name?: string }) {
  const k = dayKind(name);
  const I = ICON[k];
  // die Pfeile füllen ihr Raster weniger aus als die übrigen Icons
  const size = (k === 'push' || k === 'pull') && typeof p.size === 'number' ? Math.round(p.size * 1.25) : p.size;
  return <I {...p} size={size} />;
}
