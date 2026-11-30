/**
 * Bewegungs-Animationen für Übungserklärungen: eine 2D-Figur (Seitenansicht, Blick nach rechts),
 * deren Gelenkwinkel zwischen Start- und Endposition interpoliert werden.
 *
 * Winkel in Grad, Richtung eines Segments = (sin a, cos a) im SVG-Koordinatensystem:
 *   0 = nach unten, 90 = nach vorne (rechts), 180 = nach oben, 270 = nach hinten (links).
 */

import type { FrontMovement } from './movementFront';

export const LEN = { torso: 54, neck: 6, head: 10, upperArm: 30, forearm: 27, thigh: 42, shin: 40, foot: 13 };

export interface Pose {
  /** Wurzelpunkt: Becken (sitzend) oder Knöchel (stehend) */
  root: [number, number];
  rootAt: 'pelvis' | 'ankle';
  torso: number;
  upperArm: number;
  forearm: number;
  thigh: number;
  shin: number;
  /** Hand relativ zur Schulter (Griff-Bahn) – dann wird der Ellenbogen berechnet (inverse Kinematik) */
  hand?: [number, number];
  /** wohin der Ellenbogen ausweicht */
  elbow?: 'back' | 'down' | 'up' | 'front';
  /** Knöchel relativ zum Becken (Fußplatte/Polster-Bahn) – Knie wird berechnet; nur bei rootAt 'pelvis' */
  foot?: [number, number];
  knee?: 'back' | 'down' | 'up' | 'front';
  /** Fußwinkel (90 = flach nach vorne, kleiner = Ferse hoch) */
  footAngle?: number;
}

export interface Joints {
  pelvis: [number, number];
  neck: [number, number];
  head: [number, number];
  shoulder: [number, number];
  elbow: [number, number];
  hand: [number, number];
  knee: [number, number];
  ankle: [number, number];
  toe: [number, number];
}

const rad = (a: number) => (a * Math.PI) / 180;
const step = (p: [number, number], a: number, l: number): [number, number] => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];

export function joints(p: Pose): Joints {
  let pelvis: [number, number];
  let knee: [number, number];
  let ankle: [number, number];
  if (p.rootAt === 'pelvis') {
    pelvis = p.root;
    if (p.foot) {
      ankle = [pelvis[0] + p.foot[0], pelvis[1] + p.foot[1]];
      knee = solveTwo(pelvis, ankle, LEN.thigh, LEN.shin, p.knee ?? 'up');
    } else {
      knee = step(pelvis, p.thigh, LEN.thigh);
      ankle = step(knee, p.shin, LEN.shin);
    }
  } else {
    // stehend: Kette vom Knöchel nach oben (Winkel zeigen dann vom Knöchel zum Knie bzw. Knie zur Hüfte)
    ankle = p.root;
    knee = step(ankle, p.shin, LEN.shin);
    pelvis = step(knee, p.thigh, LEN.thigh);
  }
  const neck = step(pelvis, p.torso, LEN.torso);
  const head = step(neck, p.torso, LEN.neck + LEN.head);
  const shoulder = step(pelvis, p.torso, LEN.torso - 4);
  let elbow: [number, number];
  let hand: [number, number];
  if (p.hand) {
    hand = [shoulder[0] + p.hand[0], shoulder[1] + p.hand[1]];
    elbow = solveTwo(shoulder, hand, LEN.upperArm, LEN.forearm, p.elbow ?? 'down');
  } else {
    elbow = step(shoulder, p.upperArm, LEN.upperArm);
    hand = step(elbow, p.forearm, LEN.forearm);
  }
  const toe = step(ankle, p.footAngle ?? 90, LEN.foot);
  return { pelvis, neck, head, shoulder, elbow, hand, knee, ankle, toe };
}

/** Zwei-Glieder-IK: mittleres Gelenk (Ellenbogen/Knie) so, dass beide Glieder Start und Ziel verbinden */
export function solveTwo(s: [number, number], h: [number, number], a: number, b: number, pref: 'back' | 'down' | 'up' | 'front'): [number, number] {
  const dx = h[0] - s[0];
  const dy = h[1] - s[1];
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const alpha = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const cands: [number, number][] = [base + alpha, base - alpha].map((t) => [s[0] + Math.cos(t) * a, s[1] + Math.sin(t) * a]);
  const score = (e: [number, number]) => (pref === 'back' ? -e[0] : pref === 'front' ? e[0] : pref === 'up' ? -e[1] : e[1]);
  return score(cands[0]) >= score(cands[1]) ? cands[0] : cands[1];
}

/** sanftes Hin und Her: 0 → 1 → 0 über einen Zyklus, mit kurzen Pausen an den Umkehrpunkten */
export function cycle(t: number): number {
  const x = t % 1;
  const ease = (u: number) => 0.5 - Math.cos(Math.PI * u) / 2;
  if (x < 0.1) return 0;
  if (x < 0.45) return ease((x - 0.1) / 0.35);
  if (x < 0.55) return 1;
  if (x < 0.95) return 1 - ease((x - 0.55) / 0.4); // nachgeben etwas langsamer (exzentrisch)
  return 0;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Winkel auf kürzestem Weg mischen */
const mixAngle = (a: number, b: number, k: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;
export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  return {
    root: [mix(a.root[0], b.root[0], k), mix(a.root[1], b.root[1], k)],
    rootAt: a.rootAt,
    torso: mixAngle(a.torso, b.torso, k),
    upperArm: mixAngle(a.upperArm, b.upperArm, k),
    forearm: mixAngle(a.forearm, b.forearm, k),
    thigh: mixAngle(a.thigh, b.thigh, k),
    shin: mixAngle(a.shin, b.shin, k),
    hand: a.hand && b.hand ? [mix(a.hand[0], b.hand[0], k), mix(a.hand[1], b.hand[1], k)] : undefined,
    elbow: a.elbow,
    foot: a.foot && b.foot ? [mix(a.foot[0], b.foot[0], k), mix(a.foot[1], b.foot[1], k)] : undefined,
    knee: a.knee,
    footAngle: a.footAngle !== undefined || b.footAngle !== undefined ? mix(a.footAngle ?? 90, b.footAngle ?? 90, k) : undefined,
  };
}

export type Highlight =
  | 'chest'
  | 'lats'
  | 'quads'
  | 'biceps'
  | 'glutes'
  | 'triceps'
  | 'frontDelt'
  | 'rearDelt'
  | 'hamstrings'
  | 'calves'
  | 'abs'
  | 'lowerBack'
  | 'forearm'
  | 'traps'
  | 'sideDelt'
  | 'abductors'
  | 'adductors';
/** Geräteteile für die Seitenansicht – werden aus Gelenkpositionen gezeichnet */
export type Gear =
  | { k: 'seat' }
  | { k: 'backrest' }
  | { k: 'bench' }
  | { k: 'handle' }
  | { k: 'barbell' }
  | { k: 'barBack' }
  | { k: 'dumbbell' }
  | { k: 'cable'; from: [number, number]; bar?: boolean; rope?: boolean; tower?: boolean }
  | { k: 'kneePad' }
  | { k: 'anklePad' }
  | { k: 'shinPadBack' }
  | { k: 'thighPad' }
  | { k: 'footPlate'; dir?: [number, number] }
  | { k: 'pullupBar' }
  | { k: 'dipBars' }
  | { k: 'step' }
  | { k: 'armPad' }
  | { k: 'backPad' }
  | { k: 'hipPad' }
  | { k: 'chestPad' }
  | { k: 'beltWeight' }
  | { k: 'lever' }
  | { k: 'barHip' }
  | { k: 'shoulderBench' };

export interface Movement {
  id: string;
  view?: 'side';
  title: string;
  start: Pose;
  end: Pose;
  highlight: Highlight[];
  /** mitarbeitende Muskeln (gedämpft) */
  secondary?: Highlight[];
  gear: Gear[];
  /** kurze Anleitung */
  setup: string;
  steps: string[];
  mistake: string;
}

/** Seiten- oder Front-/Rückansicht */
export type AnyMovement = Movement | FrontMovement;
export const isFront = (m: AnyMovement): m is FrontMovement => m.view === 'front' || m.view === 'back';
export const viewLabel = (m: AnyMovement) => (m.view === 'front' ? 'Von vorne' : m.view === 'back' ? 'Von hinten' : 'Von der Seite');
