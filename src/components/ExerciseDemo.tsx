/** Animierte Übungsfigur (SVG): bewegt sich zwischen Start- und Endposition, Zielmuskel orange. */
import { useEffect, useRef, useState } from 'react';
import { cycle, joints, lerpPose, type Joints, type Movement } from '../domain/movement';
import { AnatomyFigure } from './AnatomyFigure';

const EQUIP = '#48484a';
const PERIOD = 3200;

const L = (a: [number, number], b: [number, number], w: number, c: string, o = 1) => (
  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" opacity={o} />
);
const along = (a: [number, number], b: [number, number], k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
/** Punkt seitlich zur Strecke a→b (positiv = rechts in Laufrichtung) */
const side = (a: [number, number], b: [number, number], k: number, off: number): [number, number] => {
  const [x, y] = along(a, b, k);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [x - (dy / len) * off, y + (dx / len) * off];
};

function Equipment({ m, j, j0 }: { m: Movement; j: Joints; j0: Joints }) {
  const floor = <line x1={20} y1={190} x2={180} y2={190} stroke={EQUIP} strokeWidth={2} strokeLinecap="round" />;
  switch (m.equipment) {
    case 'pressMachine':
      return (
        <g>
          {floor}
          {/* Sitz + Rückenlehne */}
          <rect x={j0.pelvis[0] - 18} y={j0.pelvis[1] + 8} width={46} height={8} rx={4} fill={EQUIP} />
          <line x1={j0.pelvis[0] - 16} y1={j0.pelvis[1] + 4} x2={j0.neck[0] - 14} y2={j0.neck[1] - 12} stroke={EQUIP} strokeWidth={8} strokeLinecap="round" />
          <line x1={j0.pelvis[0] - 4} y1={j0.pelvis[1] + 16} x2={j0.pelvis[0] - 4} y2={190} stroke={EQUIP} strokeWidth={5} />
          {/* Griff */}
          <rect x={j.hand[0] - 3} y={j.hand[1] - 11} width={6} height={22} rx={3} fill={EQUIP} stroke="#8e8e93" strokeWidth={1} />
        </g>
      );
    case 'pulldown': {
      const pulley: [number, number] = [j0.shoulder[0] + 8, 10];
      return (
        <g>
          {floor}
          <circle cx={pulley[0]} cy={pulley[1]} r={5} fill={EQUIP} />
          {L(pulley, j.hand, 1.5, '#8e8e93')}
          <rect x={j.hand[0] - 22} y={j.hand[1] - 2.5} width={44} height={5} rx={2.5} fill="#8e8e93" />
          <rect x={j0.pelvis[0] - 18} y={j0.pelvis[1] + 8} width={46} height={8} rx={4} fill={EQUIP} />
          <line x1={j0.pelvis[0] - 4} y1={j0.pelvis[1] + 16} x2={j0.pelvis[0] - 4} y2={190} stroke={EQUIP} strokeWidth={5} />
          {/* Knie-Polster */}
          <rect x={j0.knee[0] - 12} y={j0.knee[1] - 16} width={24} height={8} rx={4} fill={EQUIP} />
        </g>
      );
    }
    case 'barbellBack': {
      const bar = side(j.neck, j.pelvis, 0.05, 9);
      return (
        <g>
          {floor}
          <circle cx={bar[0]} cy={bar[1]} r={17} fill="none" stroke="#8e8e93" strokeWidth={5} />
          <circle cx={bar[0]} cy={bar[1]} r={3} fill="#8e8e93" />
        </g>
      );
    }
    case 'dumbbell':
      return (
        <g>
          {floor}
          <rect x={j.hand[0] - 10} y={j.hand[1] - 2} width={20} height={4} rx={2} fill="#8e8e93" />
          <rect x={j.hand[0] - 13} y={j.hand[1] - 6} width={5} height={12} rx={2} fill="#8e8e93" />
          <rect x={j.hand[0] + 8} y={j.hand[1] - 6} width={5} height={12} rx={2} fill="#8e8e93" />
        </g>
      );
  }
}

/** Ausschnitt so wählen, dass die Figur über die ganze Bewegung groß im Bild ist */
function viewBoxFor(m: Movement): string {
  const pts: [number, number][] = [];
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const j = joints(lerpPose(m.start, m.end, k));
    pts.push(j.head, j.hand, j.toe, j.ankle, j.knee, j.pelvis, j.elbow);
  }
  if (m.equipment === 'pulldown') pts.push([joints(m.start).shoulder[0] + 8, 6]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 16;
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad;
  const y1 = Math.max(190, Math.max(...ys)) + 6;
  const size = Math.max(x1 - x0, y1 - y0, 110);
  const cx = (x0 + x1) / 2;
  return `${(cx - size / 2).toFixed(1)} ${(y1 - size).toFixed(1)} ${size.toFixed(1)} ${size.toFixed(1)}`;
}

export function ExerciseDemo({ movement, size = 220, progress }: { movement: Movement; size?: number; /** fester Zeitpunkt 0–1 statt Animation */ progress?: number }) {
  const reduced = progress !== undefined || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [k, setK] = useState(progress ?? (reduced ? 1 : 0));
  const raf = useRef(0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      setK(cycle((t - t0) / PERIOD));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [reduced, movement.id]);

  const j0 = joints(movement.start);
  const j = joints(lerpPose(movement.start, movement.end, k));
  const vb = viewBoxFor(movement);
  return (
    <svg viewBox={vb} width={size} height={size} role="img" aria-label={`Animation: ${movement.title}`} className="mx-auto block">
      <Equipment m={movement} j={j} j0={j0} />
      {/* Startposition als Schatten zur Orientierung */}
      <g opacity={0.22}>
        <AnatomyFigure j={j0} primary={[]} ghost />
      </g>
      <AnatomyFigure j={j} primary={movement.highlight} secondary={movement.secondary} />
    </svg>
  );
}
