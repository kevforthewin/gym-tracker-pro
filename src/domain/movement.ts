/**
 * Bewegungs-Animationen für Übungserklärungen: eine 2D-Figur (Seitenansicht, Blick nach rechts),
 * deren Gelenkwinkel zwischen Start- und Endposition interpoliert werden.
 *
 * Winkel in Grad, Richtung eines Segments = (sin a, cos a) im SVG-Koordinatensystem:
 *   0 = nach unten, 90 = nach vorne (rechts), 180 = nach oben, 270 = nach hinten (links).
 */

import { FRONT_MOVEMENTS, type FrontMovement } from './movementFront';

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
  elbow?: 'back' | 'down';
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
    knee = step(pelvis, p.thigh, LEN.thigh);
    ankle = step(knee, p.shin, LEN.shin);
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
    elbow = solveElbow(shoulder, hand, p.elbow ?? 'down');
  } else {
    elbow = step(shoulder, p.upperArm, LEN.upperArm);
    hand = step(elbow, p.forearm, LEN.forearm);
  }
  const toe = step(ankle, 90, LEN.foot);
  return { pelvis, neck, head, shoulder, elbow, hand, knee, ankle, toe };
}

/** Zwei-Glieder-IK: Ellenbogen so, dass Ober- und Unterarm Schulter und Hand verbinden */
function solveElbow(s: [number, number], h: [number, number], pref: 'back' | 'down'): [number, number] {
  const a = LEN.upperArm;
  const b = LEN.forearm;
  const dx = h[0] - s[0];
  const dy = h[1] - s[1];
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const alpha = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const cands: [number, number][] = [base + alpha, base - alpha].map((t) => [s[0] + Math.cos(t) * a, s[1] + Math.sin(t) * a]);
  const score = (e: [number, number]) => (pref === 'back' ? -e[0] : e[1]);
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
  | 'sideDelt';
export type Equipment = 'pressMachine' | 'pulldown' | 'barbellBack' | 'dumbbell';

export interface Movement {
  id: string;
  title: string;
  start: Pose;
  end: Pose;
  highlight: Highlight[];
  /** mitarbeitende Muskeln (gedämpft) */
  secondary?: Highlight[];
  equipment: Equipment;
  /** kurze Anleitung */
  setup: string;
  steps: string[];
  mistake: string;
}

const seated = (torso: number, hand: [number, number], elbow: 'back' | 'down'): Pose => ({
  root: [78, 132],
  rootAt: 'pelvis',
  torso,
  upperArm: 0,
  forearm: 0,
  thigh: 90,
  shin: 8,
  hand,
  elbow,
});
const standing = (torso: number, thighFromKnee: number, shinFromAnkle: number, upperArm: number, forearm: number): Pose => ({
  root: [96, 182],
  rootAt: 'ankle',
  torso,
  upperArm,
  forearm,
  thigh: thighFromKnee,
  shin: shinFromAnkle,
});

export const MOVEMENTS: Movement[] = [
  {
    id: 'press',
    title: 'Brustpresse',
    start: seated(188, [12, 12], 'back'),
    end: seated(188, [54, 10], 'back'),
    highlight: ['chest'],
    secondary: ['frontDelt', 'triceps'],
    equipment: 'pressMachine',
    setup: 'Sitz so einstellen, dass die Griffe auf Brusthöhe sind. Rücken und Kopf am Polster.',
    steps: ['Griffe nach vorne drücken, bis die Arme fast gestreckt sind', 'Ellenbogen nicht ganz durchdrücken', 'Langsam zurück, bis du eine Dehnung in der Brust spürst'],
    mistake: 'Schultern nach vorne ziehen oder den Rücken vom Polster lösen.',
  },
  {
    id: 'pulldown',
    title: 'Latzug',
    start: seated(194, [10, -54], 'down'),
    end: seated(198, [12, 4], 'down'),
    highlight: ['lats'],
    secondary: ['biceps', 'rearDelt', 'forearm'],
    equipment: 'pulldown',
    setup: 'Knie unter dem Polster fixieren, Stange etwas breiter als schulterbreit greifen.',
    steps: [
      'Oberkörper leicht zurücklehnen (etwa 15°), Brust raus',
      'Stange senkrecht nach unten zur oberen Brust ziehen – Ellenbogen nach unten und leicht nach hinten',
      'Kontrolliert nach oben führen, bis die Arme lang sind',
    ],
    mistake: 'Mit Schwung aus dem Oberkörper ziehen oder die Stange in den Nacken ziehen.',
  },
  {
    id: 'squat',
    title: 'Kniebeuge',
    start: standing(180, 180, 180, 330, 175),
    end: standing(148, 268, 148, 312, 168),
    highlight: ['quads', 'glutes'],
    secondary: ['hamstrings', 'lowerBack', 'calves'],
    equipment: 'barbellBack',
    setup: 'Stange auf dem oberen Rücken, Füße etwa schulterbreit, Zehen leicht nach außen.',
    steps: ['Hüfte nach hinten schieben und in die Knie gehen', 'Knie in Richtung der Zehen, Rücken gerade', 'Bis die Oberschenkel etwa waagerecht sind, dann kraftvoll hochdrücken'],
    mistake: 'Knie fallen nach innen oder der Rücken rundet sich.',
  },
  {
    id: 'curl',
    title: 'Bizepscurl',
    start: standing(180, 180, 180, 4, 6),
    end: standing(180, 180, 180, 8, 158),
    highlight: ['biceps'],
    secondary: ['forearm'],
    equipment: 'dumbbell',
    setup: 'Aufrecht stehen, Hanteln neben dem Körper, Handflächen nach vorne.',
    steps: ['Ellenbogen bleiben eng am Körper', 'Hanteln bis zur Schulter beugen', 'Langsam und vollständig ablassen'],
    mistake: 'Schwung aus dem Rücken holen oder die Ellenbogen nach vorne wandern lassen.',
  },
];

/** Seiten- oder Front-/Rückansicht */
export type AnyMovement = (Movement & { view?: 'side' }) | FrontMovement;
export const isFront = (m: AnyMovement): m is FrontMovement => m.view === 'front' || m.view === 'back';

/** Welche Animation passt zu einer Übung? */
export function movementFor(ex: { id: string; name: string }): AnyMovement | undefined {
  const n = `${ex.id} ${ex.name}`.toLowerCase();
  const side = (id: string) => MOVEMENTS.find((m) => m.id === id);
  const front = (id: string) => FRONT_MOVEMENTS.find((m) => m.id === id);
  if (/seitheb|lateral/.test(n)) return front('lateral-raise');
  if (/schulterdr|schulterpresse|shoulder-press|shoulder press/.test(n)) return front('shoulder-press');
  if (/latzug|lat-pulldown|pull ?down/.test(n)) return front('pulldown-back');
  if (/schräg|incline|negativ|decline|dips/.test(n)) return undefined;
  if (/brustpresse|chest-press|chest press/.test(n)) return side('press');
  if (/kniebeuge|squat/.test(n) && !/hack|belt|pendel|multipresse|smith/.test(n)) return side('squat');
  if (/curl|bizeps|biceps/.test(n) && !/bein|leg/.test(n)) return side('curl');
  return undefined;
}

/** Alle verfügbaren Ansichten einer Übung (erste = Standard), z. B. Latzug von hinten und von der Seite */
export function movementViewsFor(ex: { id: string; name: string }): AnyMovement[] {
  const main = movementFor(ex);
  if (!main) return [];
  const extra: Record<string, string> = { 'pulldown-back': 'pulldown' };
  const alt = extra[main.id] ? MOVEMENTS.find((m) => m.id === extra[main.id]) : undefined;
  return alt ? [main, alt] : [main];
}

export const viewLabel = (m: AnyMovement) => (m.view === 'front' ? 'Von vorne' : m.view === 'back' ? 'Von hinten' : 'Von der Seite');
