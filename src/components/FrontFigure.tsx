/**
 * Anatomische Figur in Front- oder Rückansicht (symmetrisch, Arme bewegen sich seitlich).
 * Gleicher Stil wie die Seitenansicht: Zielmuskel orange mit Leuchten, Hilfsmuskeln gedämpft, Rest als feine Kontur.
 */
import type { Highlight } from '../domain/movement';
import type { FP, FrontJoints } from '../domain/movementFront';
import { ACCENT, path, segment, SKIN, type Profile } from './AnatomyFigure';

type Role = 'primary' | 'secondary' | 'none';

const UA: Profile = { w0: 5.6, wm: 5.4, w1: 3.8, peak: 0.3 };
const FA: Profile = { w0: 4.4, wm: 4.2, w1: 2.6, peak: 0.25 };
const TH: Profile = { w0: 8.6, wm: 8, w1: 5.2, peak: 0.25 };
const SH: Profile = { w0: 5, wm: 5.4, w1: 3, peak: 0.3 };

const at = (a: FP, b: FP, t: number): FP => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** symmetrischer Muskelbauch entlang eines Segments */
function centerBelly(a: FP, b: FP, t1: number, t2: number, half: number, steps = 12): FP[] {
  const d: FP = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(d[0], d[1]) || 1;
  const n: FP = [-d[1] / l, d[0] / l];
  const left: FP[] = [];
  const right: FP[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const c = at(a, b, t1 + (t2 - t1) * u);
    const w = half * Math.pow(Math.sin(Math.PI * u), 0.8);
    left.push([c[0] + n[0] * w, c[1] + n[1] * w]);
    right.push([c[0] - n[0] * w, c[1] - n[1] * w]);
  }
  return [...left, ...right.reverse()];
}

function Shape({ pts, role }: { pts: FP[]; role: Role }) {
  if (role === 'none') return <path d={path(pts)} fill="none" stroke="rgba(0,0,0,0.16)" strokeWidth={0.6} strokeLinejoin="round" />;
  return (
    <path
      d={path(pts)}
      fill={role === 'primary' ? 'url(#hl-primary-f)' : ACCENT.secondary}
      stroke={role === 'primary' ? '#b33f10' : SKIN.line}
      strokeWidth={0.7}
      strokeLinejoin="round"
      filter={role === 'primary' ? 'url(#glow-f)' : undefined}
    />
  );
}

/** Rumpf-Umriss (rechte Hälfte, wird gespiegelt) */
const TORSO_R: FP[] = [
  [100, 50],
  [107, 53],
  [123, 58],
  [128, 64],
  [122, 80],
  [117, 100],
  [115, 108],
  [117, 120],
  [114, 128],
  [100, 131],
];

export function FrontFigure({
  j,
  view,
  primary,
  secondary = [],
  ghost,
}: {
  j: FrontJoints;
  view: 'front' | 'back';
  primary: Highlight[];
  secondary?: Highlight[];
  ghost?: boolean;
}) {
  const role = (...hs: Highlight[]): Role => (ghost ? 'none' : hs.some((h) => primary.includes(h)) ? 'primary' : hs.some((h) => secondary.includes(h)) ? 'secondary' : 'none');
  const skin = ghost ? SKIN.far : 'url(#skin-f)';
  const lw = ghost ? 0 : 0.9;
  const m = j.mirror;
  const both = (pts: FP[]) => [pts, pts.map(m)];
  const torso = [...TORSO_R, ...[...TORSO_R].reverse().map(m)];

  const limb = (a: FP, b: FP, pr: Profile) => segment(a, b, 1, pr, pr);
  const arm = (side: 1 | -1) => {
    const f = side === 1 ? (p: FP) => p : m;
    return { s: f(j.shoulder), e: f(j.elbow), h: f(j.hand) };
  };
  const leg = (side: 1 | -1) => {
    const f = side === 1 ? (p: FP) => p : m;
    return { hip: f(j.hip), k: f(j.knee), a: f(j.ankle) };
  };

  return (
    <g strokeLinejoin="round">
      <defs>
        <linearGradient id="hl-primary-f" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ACCENT.primaryLight} />
          <stop offset="1" stopColor={ACCENT.primary} />
        </linearGradient>
        <radialGradient id="skin-f" cx="0.5" cy="0.4" r="0.75">
          <stop offset="0" stopColor={SKIN.near} />
          <stop offset="1" stopColor={SKIN.nearShade} />
        </radialGradient>
        <filter id="glow-f" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b" />
          <feFlood floodColor="#ff6a2c" floodOpacity="0.55" />
          <feComposite in2="b" operator="in" />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Beine */}
      {([1, -1] as const).map((s) => {
        const { hip, k, a } = leg(s);
        return (
          <g key={`leg${s}`}>
            <path d={path(limb(hip, k, TH))} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
            <path d={path(limb(k, a, SH))} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
            <ellipse cx={a[0] + s * 2} cy={a[1] + 2} rx={5} ry={3} fill={ghost ? SKIN.far : SKIN.near} stroke={SKIN.line} strokeWidth={lw} />
            {!ghost && (
              <>
                <Shape pts={centerBelly(hip, k, 0.1, 0.9, 6)} role={view === 'front' ? role('quads') : role('hamstrings')} />
                {/* Abduktoren außen an der Hüfte, Adduktoren an der Innenseite des Oberschenkels */}
                <Shape pts={centerBelly([hip[0] + s * 6, hip[1] - 4], [k[0] + s * 4, k[1] - (k[1] - hip[1]) * 0.45], 0, 1, 3.2)} role={role('abductors')} />
                {view === 'front' && <Shape pts={centerBelly([hip[0] - s * 7, hip[1] + 2], [k[0] - s * 5, k[1] - 4], 0, 1, 2.8)} role={role('adductors')} />}
                {view === 'back' && <Shape pts={centerBelly(k, a, 0.05, 0.6, 4.6)} role={role('calves')} />}
              </>
            )}
          </g>
        );
      })}

      {/* Rumpf (verschiebt sich mit dem Körper, z. B. Klimmzug/Kniebeuge) */}
      <g transform={`translate(0 ${j.dy})`}>
        <path d={path(torso)} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
        {!ghost &&
          (view === 'front' ? (
            <>
              {both([
                [102, 58],
                [121, 61],
                [123, 70],
                [114, 79],
                [102, 79],
              ]).map((pts, i) => (
                <Shape key={`pec${i}`} pts={pts} role={role('chest')} />
              ))}
              {both([
                [104, 50],
                [112, 55],
                [121, 58],
                [106, 58],
              ]).map((pts, i) => (
                <Shape key={`trf${i}`} pts={pts} role={role('traps')} />
              ))}
              <Shape
                pts={[
                  [93, 83],
                  [107, 83],
                  [108, 116],
                  [100, 120],
                  [92, 116],
                ]}
                role={role('abs')}
              />
              {[92, 100, 108].map((y) => (
                <line key={y} x1={93} y1={y} x2={107} y2={y} stroke={SKIN.line} strokeWidth={0.6} opacity={0.5} />
              ))}
              <line x1={100} y1={84} x2={100} y2={118} stroke={SKIN.line} strokeWidth={0.6} opacity={0.5} />
            </>
          ) : (
            <>
              <Shape
                pts={[
                  [100, 50],
                  [112, 55],
                  [124, 60],
                  [108, 66],
                  [100, 84],
                  [92, 66],
                  [76, 60],
                  [88, 55],
                ]}
                role={role('traps')}
              />
              {both([
                [103, 70],
                [122, 68],
                [124, 74],
                [117, 96],
                [106, 108],
                [103, 96],
              ]).map((pts, i) => (
                <Shape key={`lat${i}`} pts={pts} role={role('lats')} />
              ))}
              {both([
                [101, 98],
                [106, 102],
                [107, 120],
                [101, 122],
              ]).map((pts, i) => (
                <Shape key={`lb${i}`} pts={pts} role={role('lowerBack')} />
              ))}
              {both([
                [100, 120],
                [115, 118],
                [118, 130],
                [108, 137],
                [100, 133],
              ]).map((pts, i) => (
                <Shape key={`gl${i}`} pts={pts} role={role('glutes')} />
              ))}
              <line x1={100} y1={86} x2={100} y2={120} stroke={SKIN.line} strokeWidth={0.6} opacity={0.5} />
            </>
          ))}

        {/* Hals + Kopf */}
        <rect x={95} y={42} width={10} height={12} rx={4} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
        <ellipse cx={j.head[0]} cy={j.head[1] - j.dy} rx={9.5} ry={11.5} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
        {!ghost && view === 'front' && (
          <>
            <ellipse cx={90.5} cy={37} rx={1.5} ry={3} fill={ghost ? SKIN.far : SKIN.near} stroke={SKIN.line} strokeWidth={0.6} />
            <ellipse cx={109.5} cy={37} rx={1.5} ry={3} fill={ghost ? SKIN.far : SKIN.near} stroke={SKIN.line} strokeWidth={0.6} />
          </>
        )}
        {!ghost && view === 'back' && <path d="M91,30 Q100,22 109,30" fill="none" stroke={SKIN.line} strokeWidth={0.6} opacity={0.5} />}
      </g>

      {/* Arme */}
      {([1, -1] as const).map((s) => {
        const { s: sh, e, h } = arm(s);
        return (
          <g key={`arm${s}`}>
            <path d={path(limb(sh, e, UA))} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
            <path d={path(limb(e, h, FA))} fill={skin} stroke={SKIN.line} strokeWidth={lw} />
            <circle cx={e[0]} cy={e[1]} r={3.6} fill={ghost ? SKIN.far : SKIN.near} />
            <ellipse cx={h[0]} cy={h[1]} rx={3.6} ry={3.4} fill={ghost ? SKIN.far : SKIN.near} stroke={SKIN.line} strokeWidth={lw} />
            {!ghost && (
              <>
                <Shape pts={centerBelly(sh, e, 0.28, 0.9, 3.8)} role={view === 'front' ? role('biceps') : role('triceps')} />
                {/* Deltamuskel als Kappe über der Schulter */}
                <Shape pts={centerBelly(at(sh, e, -0.22), e, 0, 0.42, 7.2)} role={view === 'front' ? role('sideDelt', 'frontDelt') : role('sideDelt', 'rearDelt')} />
                <Shape pts={centerBelly(e, h, 0.06, 0.55, 3.2)} role={role('forearm')} />
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}
