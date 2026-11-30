/** Animierte Übungsfigur (SVG): bewegt sich zwischen Start- und Endposition, Zielmuskel orange. */
import { useEffect, useRef, useState } from 'react';
import { cycle, joints, lerpPose, type Joints, type Movement } from '../domain/movement';

const BODY = '#d1d1d6';
const FAR = '#636366';
const HL = '#ff7a45';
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

function Figure({ j, m, ghost }: { j: Joints; m: Movement; ghost?: boolean }) {
  const c = ghost ? FAR : BODY;
  const o = ghost ? 0.35 : 1;
  const hl = (k: Movement['highlight'][number]) => !ghost && m.highlight.includes(k);
  return (
    <g opacity={o}>
      {/* Bein */}
      {L(j.pelvis, j.knee, 14, c)}
      {L(j.knee, j.ankle, 11, c)}
      {L(j.ankle, j.toe, 7, c)}
      {hl('quads') && L(along(j.pelvis, j.knee, 0.15), along(j.pelvis, j.knee, 0.85), 8, HL)}
      {/* Rumpf + Kopf */}
      {L(j.pelvis, j.neck, 18, c)}
      <circle cx={j.head[0]} cy={j.head[1]} r={10} fill={c} />
      {hl('chest') && <ellipse cx={side(j.neck, j.pelvis, 0.25, -5)[0]} cy={side(j.neck, j.pelvis, 0.25, -5)[1]} rx={6} ry={9} fill={HL} />}
      {hl('lats') && <ellipse cx={side(j.neck, j.pelvis, 0.4, 5)[0]} cy={side(j.neck, j.pelvis, 0.4, 5)[1]} rx={5} ry={13} fill={HL} />}
      {hl('glutes') && <circle cx={side(j.pelvis, j.neck, 0.04, -7)[0]} cy={side(j.pelvis, j.neck, 0.04, -7)[1]} r={8} fill={HL} />}
      {/* Arm */}
      {L(j.shoulder, j.elbow, 10, c)}
      {L(j.elbow, j.hand, 9, c)}
      {hl('biceps') && L(along(j.shoulder, j.elbow, 0.2), along(j.shoulder, j.elbow, 0.85), 6, HL)}
    </g>
  );
}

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
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={`Animation: ${movement.title}`} className="mx-auto block">
      <Equipment m={movement} j={j} j0={j0} />
      {/* Startposition als Schatten zur Orientierung */}
      <Figure j={j0} m={movement} ghost />
      <Figure j={j} m={movement} />
    </svg>
  );
}
