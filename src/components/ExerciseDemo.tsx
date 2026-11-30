/** Animierte Übungsfigur (SVG): bewegt sich zwischen Start- und Endposition, Zielmuskel orange. */
import { useEffect, useRef, useState } from 'react';
import { cycle, isFront, joints, lerpPose, type AnyMovement, type Joints, type Movement } from '../domain/movement';
import { frontJoints, lerpFront, type FrontJoints, type FrontMovement } from '../domain/movementFront';
import { FrontFigure } from './FrontFigure';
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

export function ExerciseDemo({ movement, size = 220, progress }: { movement: AnyMovement; size?: number; /** fester Zeitpunkt 0–1 statt Animation */ progress?: number }) {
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

  if (isFront(movement)) return <FrontScene m={movement} k={k} size={size} />;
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
      {movement.id === 'pulldown' && <PulldownGuides j={j} j0={j0} end={joints(movement.end)} />}
    </svg>
  );
}

/** Hilfslinien Latzug (Seite): gerade Zugbahn zur oberen Brust + leichte Rücklage des Oberkörpers */
function PulldownGuides({ j, j0, end }: { j: Joints; j0: Joints; end: Joints }) {
  const GUIDE = '#ffd60a';
  // Rücklage: Winkel zwischen Senkrechter und Rumpf
  const dx = j.neck[0] - j.pelvis[0];
  const dy = j.pelvis[1] - j.neck[1];
  const lean = Math.round((Math.atan2(-dx, dy) * 180) / Math.PI);
  const r = 84;
  const l = Math.hypot(dx, dy) || 1;
  const a1: [number, number] = [j.pelvis[0], j.pelvis[1] - r];
  const a2: [number, number] = [j.pelvis[0] + (dx / l) * r, j.pelvis[1] - (dy / l) * r];
  const tip = (k: number): [number, number] => [j.pelvis[0] + (dx / l) * k, j.pelvis[1] - (dy / l) * k];
  return (
    <g pointerEvents="none">
      {/* Zugbahn der Stange */}
      <line x1={j0.hand[0]} y1={j0.hand[1]} x2={end.hand[0]} y2={end.hand[1]} stroke={GUIDE} strokeWidth={1} strokeDasharray="3 3" opacity={0.8} />
      <circle cx={end.hand[0]} cy={end.hand[1]} r={2.2} fill={GUIDE} opacity={0.9} />
      {/* Senkrechte + Rumpflinie über den Kopf hinaus, Bogen dazwischen = Rücklage */}
      <line x1={j.pelvis[0]} y1={j.pelvis[1] - 60} x2={j.pelvis[0]} y2={j.pelvis[1] - r - 6} stroke={GUIDE} strokeWidth={0.8} strokeDasharray="2 2" opacity={0.7} />
      <line x1={tip(60)[0]} y1={tip(60)[1]} x2={tip(r + 6)[0]} y2={tip(r + 6)[1]} stroke={GUIDE} strokeWidth={0.8} strokeDasharray="2 2" opacity={0.7} />
      <path d={`M${a1[0]},${a1[1]} A${r},${r} 0 0 0 ${a2[0].toFixed(1)},${a2[1].toFixed(1)}`} fill="none" stroke={GUIDE} strokeWidth={1.4} />
      <text x={a2[0] - 3} y={a2[1] + 2} fontSize={8} fill={GUIDE} fontWeight={700} textAnchor="end">
        ≈{Math.max(0, lean)}°
      </text>
    </g>
  );
}

function FrontEquipment({ m, j }: { m: FrontMovement; j: FrontJoints }) {
  const hands = [j.hand, j.mirror(j.hand)];
  const bell = (h: [number, number], key: number) => (
    <g key={key}>
      <circle cx={h[0]} cy={h[1]} r={6.5} fill="#636366" stroke="#2c2c2e" strokeWidth={1} />
      <circle cx={h[0]} cy={h[1]} r={2.4} fill="#3a3a3c" />
    </g>
  );
  if (m.equipment === 'pulldownBack') {
    const y = (hands[0][1] + hands[1][1]) / 2;
    return (
      <g>
        <circle cx={100} cy={6} r={4.5} fill={EQUIP} />
        <line x1={100} y1={6} x2={100} y2={y} stroke="#8e8e93" strokeWidth={1.4} />
        <rect x={hands[1][0] - 10} y={y - 2.5} width={hands[0][0] - hands[1][0] + 20} height={5} rx={2.5} fill="#8e8e93" />
      </g>
    );
  }
  return <g>{hands.map(bell)}</g>;
}

function FrontBackdrop({ m }: { m: FrontMovement }) {
  const floor = <line x1={40} y1={198} x2={160} y2={198} stroke={EQUIP} strokeWidth={2} strokeLinecap="round" />;
  if (m.equipment === 'benchDumbbells')
    return (
      <g>
        {floor}
        <rect x={76} y={40} width={48} height={92} rx={8} fill="#2c2c2e" />
        <rect x={68} y={126} width={64} height={9} rx={4} fill={EQUIP} />
        <rect x={97} y={135} width={6} height={63} fill={EQUIP} />
      </g>
    );
  if (m.equipment === 'pulldownBack')
    return (
      <g>
        {floor}
        <rect x={70} y={126} width={60} height={9} rx={4} fill={EQUIP} />
        <rect x={97} y={135} width={6} height={63} fill={EQUIP} />
      </g>
    );
  return floor;
}

function FrontScene({ m, k, size }: { m: FrontMovement; k: number; size: number }) {
  const j0 = frontJoints(m.start, m.seated);
  const j = frontJoints(lerpFront(m.start, m.end, k), m.seated);
  // Ausschnitt über die ganze Bewegung
  const pts: [number, number][] = [[100, 22], [100, 200]];
  for (const t of [0, 0.5, 1]) {
    const x = frontJoints(lerpFront(m.start, m.end, t), m.seated);
    pts.push(x.hand, x.mirror(x.hand), x.elbow, x.mirror(x.elbow));
  }
  if (m.equipment === 'pulldownBack') pts.push([100, 2]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 12;
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad / 2;
  const y1 = Math.max(...ys) + 2;
  const sz = Math.max(x1 - x0, y1 - y0);
  const vb = `${((x0 + x1) / 2 - sz / 2).toFixed(1)} ${(y1 - sz).toFixed(1)} ${sz.toFixed(1)} ${sz.toFixed(1)}`;
  void y0;
  return (
    <svg viewBox={vb} width={size} height={size} role="img" aria-label={`Animation: ${m.title} (${m.view === 'front' ? 'von vorne' : 'von hinten'})`} className="mx-auto block">
      <FrontBackdrop m={m} />
      {/* von hinten liegt die Stange hinter der Person */}
      {m.view === 'back' && <FrontEquipment m={m} j={j} />}
      <g opacity={0.22}>
        <FrontFigure j={j0} view={m.view} primary={[]} ghost />
      </g>
      <FrontFigure j={j} view={m.view} primary={m.highlight} secondary={m.secondary} />
      {m.view === 'front' && <FrontEquipment m={m} j={j} />}
    </svg>
  );
}
