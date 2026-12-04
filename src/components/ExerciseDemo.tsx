import { tr } from '../i18n';
/** Animierte Übungsfigur (SVG): bewegt sich zwischen Start- und Endposition, Zielmuskel orange. */
import { useEffect, useRef, useState } from 'react';
import { cycle, isFront, joints, poseAt, type AnyMovement, type Gear, type Joints, type Movement } from '../domain/movement';
import { frontJoints, lerpFront, type FrontGear, type FrontJoints, type FrontMovement } from '../domain/movementFront';
import { AnatomyFigure } from './AnatomyFigure';
import { FrontFigure } from './FrontFigure';

const EQUIP = '#48484a';
const METAL = '#8e8e93';
const PAD = '#3a3a3c';
const PERIOD = 3200;
type P = [number, number];

const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const scale = (a: P, k: number): P => [a[0] * k, a[1] * k];
const unit = (a: P, b: P): P => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
/** Normale, die nach unten (zum Boden) zeigt */
const downNormal = (a: P, b: P): P => {
  const u = unit(a, b);
  const n: P = [-u[1], u[0]];
  return n[1] >= 0 ? n : [-n[0], -n[1]];
};
/** Normale zur Rückseite des Rumpfs (Blick nach rechts) */
const backNormal = (pelvis: P, neck: P): P => {
  const u = unit(pelvis, neck);
  return [u[1], -u[0]];
};
const bar = (a: P, b: P, w: number, c: string, key?: string | number) => (
  <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />
);

/** Geräteteil hinter der Figur (Sitz, Lehne, Bank, Polster) */
function GearBack({ g, j, j0 }: { g: Gear; j: Joints; j0: Joints }) {
  switch (g.k) {
    case 'seat':
      return (
        <g>
          <rect x={j0.pelvis[0] - 18} y={j0.pelvis[1] + 8} width={46} height={8} rx={4} fill={EQUIP} />
          <rect x={j0.pelvis[0] - 6} y={j0.pelvis[1] + 16} width={5} height={190 - j0.pelvis[1] - 16} fill={EQUIP} />
        </g>
      );
    case 'backrest': {
      const n = backNormal(j0.pelvis, j0.neck);
      const a = add(j0.pelvis, scale(n, 13));
      const b = add(add(j0.neck, scale(n, 13)), scale(unit(j0.pelvis, j0.neck), 10));
      return bar(a, b, 9, EQUIP);
    }
    case 'bench': {
      // Polster unter dem Rumpf (zum Boden hin) + Bankbein
      const n = downNormal(j0.pelvis, j0.neck);
      const u = unit(j0.pelvis, j0.neck);
      const a = add(add(j0.pelvis, scale(n, 13)), scale(u, -6));
      const b = add(add(j0.neck, scale(n, 13)), scale(u, 4));
      const mid: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return (
        <g>
          {bar(a, b, 9, EQUIP)}
          <rect x={mid[0] - 2.5} y={mid[1]} width={5} height={Math.max(0, 190 - mid[1])} fill={EQUIP} />
        </g>
      );
    }
    case 'backPad': {
      const n = backNormal(j.pelvis, j.neck);
      return bar(add(j.pelvis, scale(n, 13)), add(j.neck, scale(n, 13)), 9, EQUIP);
    }
    case 'chestPad': {
      const n = backNormal(j0.pelvis, j0.neck);
      const c: P = [j0.pelvis[0] * 0.45 + j0.neck[0] * 0.55 - n[0] * 15, j0.pelvis[1] * 0.45 + j0.neck[1] * 0.55 - n[1] * 15];
      return (
        <g>
          <rect x={c[0] - 4} y={c[1] - 12} width={8} height={24} rx={4} fill={PAD} />
          {bar([c[0] + 4, c[1]], [c[0] + 18, c[1]], 3, EQUIP)}
        </g>
      );
    }
    case 'hipPad': {
      const c = add(j0.pelvis, scale(unit(j0.pelvis, j0.knee), 6));
      return (
        <g>
          <circle cx={c[0] + 8} cy={c[1] + 6} r={8} fill={PAD} />
          <rect x={c[0] + 5} y={c[1] + 10} width={5} height={190 - c[1] - 10} fill={EQUIP} />
          <circle cx={j0.ankle[0] + 6} cy={j0.ankle[1] - 8} r={4} fill={PAD} />
        </g>
      );
    }
    case 'step':
      return <rect x={j0.toe[0] - 8} y={(j0.toe[1] ?? 182) + 3} width={22} height={190 - j0.toe[1] - 3} rx={2} fill={EQUIP} />;
    case 'armPad': {
      const a = add(j0.shoulder, scale(unit(j0.shoulder, j0.elbow), 6));
      const n = downNormal(j0.shoulder, j0.elbow);
      return bar(add(a, scale(n, 7)), add(j0.elbow, scale(n, 7)), 8, PAD);
    }
    case 'shoulderBench': {
      // Bankkante unter den Schulterblättern
      const c = add(j0.shoulder, scale(downNormal(j0.pelvis, j0.neck), 12));
      return (
        <g>
          <rect x={c[0] - 26} y={c[1]} width={30} height={9} rx={3} fill={EQUIP} />
          <rect x={c[0] - 22} y={c[1] + 9} width={22} height={Math.max(0, 190 - c[1] - 9)} fill={EQUIP} />
        </g>
      );
    }
    case 'dipBars':
      return (
        <g>
          <rect x={j0.hand[0] - 6} y={j0.hand[1] + 2} width={12} height={4} rx={2} fill={METAL} />
          <rect x={j0.hand[0] - 2} y={j0.hand[1] + 6} width={4} height={190 - j0.hand[1] - 6} fill={EQUIP} />
        </g>
      );
    default:
      return null;
  }
}

/** Geräteteil vor bzw. an der Figur (Griffe, Hanteln, Kabel, Polster an Gliedmaßen) */
function GearFront({ g, j, j0 }: { g: Gear; j: Joints; j0: Joints }) {
  switch (g.k) {
    case 'handle':
      return <rect x={j.hand[0] - 3} y={j.hand[1] - 10} width={6} height={20} rx={3} fill={EQUIP} stroke={METAL} strokeWidth={1} />;
    case 'barbell':
      return (
        <g>
          <circle cx={j.hand[0]} cy={j.hand[1]} r={15} fill="none" stroke={METAL} strokeWidth={4.5} />
          <circle cx={j.hand[0]} cy={j.hand[1]} r={2.6} fill={METAL} />
        </g>
      );
    case 'barHip':
      return (
        <g>
          <circle cx={j.pelvis[0] + 2} cy={j.pelvis[1] - 18} r={15} fill="none" stroke={METAL} strokeWidth={4.5} />
          <circle cx={j.pelvis[0] + 2} cy={j.pelvis[1] - 18} r={2.6} fill={METAL} />
        </g>
      );
    case 'barBack': {
      const n = backNormal(j.pelvis, j.neck);
      const c = add(add(j.neck, scale(n, 9)), scale(unit(j.neck, j.pelvis), 3));
      return (
        <g>
          <circle cx={c[0]} cy={c[1]} r={17} fill="none" stroke={METAL} strokeWidth={5} opacity={0.9} />
          <circle cx={c[0]} cy={c[1]} r={3} fill={METAL} />
        </g>
      );
    }
    case 'dumbbell':
      return (
        <g>
          <rect x={j.hand[0] - 10} y={j.hand[1] - 2} width={20} height={4} rx={2} fill={METAL} />
          <rect x={j.hand[0] - 13} y={j.hand[1] - 6} width={5} height={12} rx={2} fill={METAL} />
          <rect x={j.hand[0] + 8} y={j.hand[1] - 6} width={5} height={12} rx={2} fill={METAL} />
        </g>
      );
    case 'cable': {
      // Säule des Kabelzugs (nicht beim Latzug – da hängt die Rolle über dem Kopf)
      const awayFromBody = g.from[0] > j.hand[0] ? 3 : -3;
      return (
        <g>
          {g.tower !== false && (
            <rect x={g.from[0] + awayFromBody - 3} y={Math.min(g.from[1], 20) - 6} width={6} height={190 - Math.min(g.from[1], 20) + 6} rx={2} fill="#2c2c2e" />
          )}
          <circle cx={g.from[0]} cy={g.from[1]} r={4.5} fill={EQUIP} />
          <line x1={g.from[0]} y1={g.from[1]} x2={j.hand[0]} y2={j.hand[1]} stroke={METAL} strokeWidth={1.4} />
          {g.bar && <rect x={j.hand[0] - 12} y={j.hand[1] - 2} width={24} height={4} rx={2} fill={METAL} />}
          {g.rope && <path d={`M${j.hand[0] - 2},${j.hand[1] - 6} q4,6 0,12`} fill="none" stroke="#c9a227" strokeWidth={2.4} strokeLinecap="round" />}
        </g>
      );
    }
    case 'kneePad':
      return <rect x={j0.knee[0] - 12} y={j0.knee[1] - 17} width={24} height={8} rx={4} fill={PAD} />;
    case 'anklePad': {
      const n = scale(downNormal(j.knee, j.ankle), -1);
      const c = add(add(j.ankle, scale(unit(j.ankle, j.knee), 4)), scale(n, -7));
      return <circle cx={c[0]} cy={c[1]} r={5.5} fill={PAD} />;
    }
    case 'shinPadBack': {
      const u = unit(j.knee, j.ankle);
      const n: P = [-u[1], u[0]];
      // hinter der Ferse: zur Seite, die vom Schienbein wegzeigt (Richtung Wade)
      const c = add(add(j.ankle, scale(u, -4)), scale(n, n[0] < 0 ? 7 : -7));
      return <circle cx={c[0]} cy={c[1]} r={5.5} fill={PAD} />;
    }
    case 'thighPad': {
      const n = downNormal(j0.pelvis, j0.knee);
      const a = add(add(j0.pelvis, scale(unit(j0.pelvis, j0.knee), 22)), scale(n, -12));
      const b = add(j0.knee, scale(n, -12));
      return bar(a, b, 7, PAD);
    }
    case 'footPlate': {
      // Platte steht senkrecht zur Schlittenbahn
      const u = g.dir ? unit([0, 0], g.dir) : unit(j0.pelvis, j0.ankle);
      const n: P = [-u[1], u[0]];
      const c = add(j.ankle, scale(u, 7));
      return bar(add(c, scale(n, 16)), add(c, scale(n, -16)), 6, EQUIP);
    }
    case 'pullupBar':
      return (
        <g>
          <circle cx={j0.hand[0]} cy={j0.hand[1]} r={3.2} fill={METAL} />
          <line x1={j0.hand[0]} y1={j0.hand[1] - 3} x2={j0.hand[0]} y2={Math.max(0, j0.hand[1] - 30)} stroke={EQUIP} strokeWidth={3} />
        </g>
      );
    case 'beltWeight':
      return (
        <g>
          <line x1={j.pelvis[0]} y1={j.pelvis[1]} x2={j.pelvis[0]} y2={176} stroke={METAL} strokeWidth={1.6} />
          <rect x={j.pelvis[0] - 9} y={176} width={18} height={10} rx={2} fill={METAL} />
        </g>
      );
    default:
      return null;
  }
}
const BACK_KINDS = new Set<Gear['k']>(['seat', 'backrest', 'bench', 'backPad', 'chestPad', 'hipPad', 'step', 'armPad', 'dipBars', 'shoulderBench']);

/** Ausschnitt so wählen, dass die Figur über die ganze Bewegung groß im Bild ist */
function viewBoxFor(m: Movement): string {
  const pts: P[] = [];
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const j = joints(poseAt(m, k));
    pts.push(j.head, j.hand, j.toe, j.ankle, j.knee, j.pelvis, j.elbow);
  }
  for (const g of m.gear) if (g.k === 'cable') pts.push(g.from);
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
  const j = joints(poseAt(movement, k));
  const vb = viewBoxFor(movement);
  return (
    <svg viewBox={vb} width={size} height={size} role="img" aria-label={tr('Animation: {0}', [movement.title])} className="mx-auto block">
      <line x1={-200} y1={190} x2={400} y2={190} stroke={EQUIP} strokeWidth={2} />
      {movement.gear
        .filter((g) => BACK_KINDS.has(g.k))
        .map((g, i) => (
          <GearBack key={i} g={g} j={j} j0={j0} />
        ))}
      {/* Startposition als Schatten zur Orientierung */}
      <g opacity={0.22}>
        <AnatomyFigure j={j0} primary={[]} ghost />
      </g>
      <AnatomyFigure j={j} primary={movement.highlight} secondary={movement.secondary} />
      {movement.gear
        .filter((g) => !BACK_KINDS.has(g.k))
        .map((g, i) => (
          <GearFront key={i} g={g} j={j} j0={j0} />
        ))}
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

/* ---------------- Front-/Rückansicht ---------------- */

function FrontGearBack({ g, j }: { g: FrontGear; j: FrontJoints }) {
  const hs = [j.hand, j.mirror(j.hand)];
  switch (g.k) {
    case 'barBack': {
      const y = (hs[0][1] + hs[1][1]) / 2;
      return (
        <g>
          <rect x={20} y={y - 2.5} width={160} height={5} rx={2.5} fill={METAL} />
          <rect x={24} y={y - 16} width={7} height={32} rx={2} fill="#636366" />
          <rect x={169} y={y - 16} width={7} height={32} rx={2} fill="#636366" />
        </g>
      );
    }

    case 'bench':
      return (
        <g>
          <rect x={76} y={40 + j.dy} width={48} height={92} rx={8} fill="#2c2c2e" />
          <rect x={68} y={126} width={64} height={9} rx={4} fill={EQUIP} />
          <rect x={97} y={135} width={6} height={63} fill={EQUIP} />
        </g>
      );
    case 'seat':
      return (
        <g>
          <rect x={70} y={126} width={60} height={9} rx={4} fill={EQUIP} />
          <rect x={97} y={135} width={6} height={63} fill={EQUIP} />
        </g>
      );
    case 'pulldownBar': {
      const y = (hs[0][1] + hs[1][1]) / 2;
      return (
        <g>
          <circle cx={100} cy={6} r={4.5} fill={EQUIP} />
          <line x1={100} y1={6} x2={100} y2={y} stroke={METAL} strokeWidth={1.4} />
          <rect x={hs[1][0] - 10} y={y - 2.5} width={hs[0][0] - hs[1][0] + 20} height={5} rx={2.5} fill={METAL} />
        </g>
      );
    }
    case 'pullupBar': {
      const y = 62 - 55;
      return <rect x={56} y={y - 2.5} width={88} height={5} rx={2.5} fill={METAL} />;
    }
    case 'cablesSide': {
      const top: P[] = g.high
        ? [
            [178, 18],
            [22, 18],
          ]
        : [
            [178, 120],
            [22, 120],
          ];
      return (
        <g>
          {top.map((t, i) => (
            <g key={i}>
              <circle cx={t[0]} cy={t[1]} r={4.5} fill={EQUIP} />
              <line x1={t[0]} y1={t[1]} x2={hs[i][0]} y2={hs[i][1]} stroke={METAL} strokeWidth={1.4} />
            </g>
          ))}
        </g>
      );
    }
    default:
      return null;
  }
}

function FrontGearFront({ g, j }: { g: FrontGear; j: FrontJoints }) {
  const hs = [j.hand, j.mirror(j.hand)];
  switch (g.k) {
    case 'dumbbells':
      return (
        <g>
          {hs.map((h, i) => (
            <g key={i}>
              <circle cx={h[0]} cy={h[1]} r={6.5} fill="#636366" stroke="#2c2c2e" strokeWidth={1} />
              <circle cx={h[0]} cy={h[1]} r={2.4} fill="#3a3a3c" />
            </g>
          ))}
        </g>
      );
    case 'pecDeck':
      return (
        <g>
          {hs.map((h, i) => (
            <rect key={i} x={h[0] - 3.5} y={h[1] - 13} width={7} height={26} rx={3.5} fill={PAD} stroke={METAL} strokeWidth={0.8} />
          ))}
        </g>
      );
    case 'kneePads':
      return (
        <g>
          {[j.knee, j.mirror(j.knee)].map((kn, i) => (
            <rect key={i} x={kn[0] + (i === 0 ? 4 : -12)} y={kn[1] - 8} width={8} height={18} rx={4} fill={PAD} />
          ))}
        </g>
      );
    default:
      return null;
  }
}
const FRONT_BACK_KINDS = new Set<FrontGear['k']>(['bench', 'seat', 'pulldownBar', 'pullupBar', 'cablesSide', 'barBack']);

function FrontScene({ m, k, size }: { m: FrontMovement; k: number; size: number }) {
  const j0 = frontJoints(m.start, m.seated);
  const j = frontJoints(lerpFront(m.start, m.end, k), m.seated);
  // Ausschnitt über die ganze Bewegung
  const pts: P[] = [
    [100, 22],
    [100, 200],
  ];
  for (const t of [0, 0.5, 1]) {
    const x = frontJoints(lerpFront(m.start, m.end, t), m.seated);
    pts.push(x.hand, x.mirror(x.hand), x.elbow, x.mirror(x.elbow), x.head, x.knee, x.mirror(x.knee));
  }
  if (m.gear.some((g) => g.k === 'pulldownBar')) pts.push([100, 2]);
  if (m.gear.some((g) => g.k === 'cablesSide')) pts.push([178, 18], [22, 18]);
  if (m.gear.some((g) => g.k === 'barBack')) pts.push([20, 60], [180, 60]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 12;
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad;
  const y1 = Math.max(...ys) + 2;
  const sz = Math.max(x1 - x0, y1 - y0);
  const vb = `${((x0 + x1) / 2 - sz / 2).toFixed(1)} ${(y1 - sz).toFixed(1)} ${sz.toFixed(1)} ${sz.toFixed(1)}`;
  return (
    <svg
      viewBox={vb}
      width={size}
      height={size}
      role="img"
      aria-label={tr('Animation: {0} ({1})', [m.title, m.view === 'front' ? 'von vorne' : 'von hinten'])}
      className="mx-auto block"
    >
      <line x1={-200} y1={198} x2={400} y2={198} stroke={EQUIP} strokeWidth={2} />
      {m.gear
        .filter((g) => FRONT_BACK_KINDS.has(g.k))
        .map((g, i) => (
          <FrontGearBack key={i} g={g} j={j} />
        ))}
      <g opacity={0.22}>
        <FrontFigure j={j0} view={m.view} primary={[]} ghost />
      </g>
      <FrontFigure j={j} view={m.view} primary={m.highlight} secondary={m.secondary} />
      {m.gear
        .filter((g) => !FRONT_BACK_KINDS.has(g.k))
        .map((g, i) => (
          <FrontGearFront key={i} g={g} j={j} />
        ))}
      {void y0}
    </svg>
  );
}
