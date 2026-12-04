/**
 * Icon für die Art eines Trainingstags (aus dem Namen) als kleines Piktogramm:
 * Push = Liegestütz, Pull = Klimmzug, Beine = Kniebeuge, Ober-/Unterkörper/Ganzkörper = Figur mit hervorgehobenem Teil.
 * Freies Training und Unbekanntes bleiben bei der Hantel.
 */
import { BicepsFlexed, Dumbbell } from 'lucide-react';

export type DayKind = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' | 'arms' | 'free';

export function dayKind(name?: string): DayKind {
  const n = (name ?? '').toLowerCase();
  if (/ganzk|full/.test(n)) return 'full';
  if (/upper|oberk/.test(n)) return 'upper';
  if (/lower|unterk/.test(n)) return 'lower';
  if (/leg|bein/.test(n)) return 'legs';
  if (/push|drück|brust|schulter|chest|shoulder/.test(n)) return 'push';
  if (/pull|zieh|rücken|back/.test(n)) return 'pull';
  if (/arm|bizeps|trizeps|biceps|triceps/.test(n)) return 'arms';
  return 'free';
}

type P = { size?: number };
const Svg = ({ size = 24, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

/** Liegestütz (seitlich) */
const PushUp = (p: P) => (
  <Svg {...p}>
    <circle cx="20" cy="9" r="2.2" fill="currentColor" stroke="none" />
    <path d="M17.2 11.6 L10 14.8" strokeWidth={3.4} />
    <path d="M10 14.8 L2.5 18.8" />
    <path d="M16 12.4 V19.5" />
    <path d="M1 20.5 H23" strokeWidth={1.4} />
  </Svg>
);

/** Klimmzug (von vorn) */
const PullUp = (p: P) => (
  <Svg {...p}>
    <path d="M2 2.5 H22" />
    <path d="M6.5 2.5 L9.5 10 M17.5 2.5 L14.5 10" />
    <circle cx="12" cy="7" r="2.2" fill="currentColor" stroke="none" />
    <path d="M9.5 10 H14.5 L13.5 15.5 H10.5 Z" fill="currentColor" />
    <path d="M10.8 15.5 L10 21.5 M13.2 15.5 L14 21.5" />
  </Svg>
);

/** Kniebeuge mit Langhantel (seitlich) */
const Squat = (p: P) => (
  <Svg {...p}>
    <path d="M3 7.5 H21" />
    <path d="M4 5 V10 M20 5 V10" strokeWidth={2.6} />
    <circle cx="13" cy="4" r="2.2" fill="currentColor" stroke="none" />
    <path d="M11.5 7.5 L8.5 13.5 L15 14.5 L13 21" />
    <path d="M13 21 H16" />
  </Svg>
);

/** Figur, ein Teil hervorgehoben: oben, unten oder alles */
const Body = ({ part, ...p }: P & { part: 'upper' | 'lower' | 'full' }) => {
  const up = part !== 'lower' ? 1 : 0.3;
  const low = part !== 'upper' ? 1 : 0.3;
  return (
    <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <g opacity={up}>
        <circle cx="12" cy="3.6" r="2.4" />
        <rect x="8" y="7" width="8" height="7" rx="2" />
        <rect x="4.6" y="7.3" width="2.6" height="7.5" rx="1.3" />
        <rect x="16.8" y="7.3" width="2.6" height="7.5" rx="1.3" />
      </g>
      <g opacity={low}>
        <rect x="8.3" y="14.8" width="3.2" height="8" rx="1.4" />
        <rect x="12.5" y="14.8" width="3.2" height="8" rx="1.4" />
      </g>
    </svg>
  );
};

export function DayIcon({ name, size = 16 }: { name?: string; size?: number }) {
  switch (dayKind(name)) {
    case 'push':
      return <PushUp size={size} />;
    case 'pull':
      return <PullUp size={size} />;
    case 'legs':
      return <Squat size={size} />;
    case 'upper':
      return <Body part="upper" size={size} />;
    case 'lower':
      return <Body part="lower" size={size} />;
    case 'full':
      return <Body part="full" size={size} />;
    case 'arms':
      return <BicepsFlexed size={size} strokeWidth={2.2} />;
    default:
      return <Dumbbell size={size * 0.8} strokeWidth={2.2} />;
  }
}
