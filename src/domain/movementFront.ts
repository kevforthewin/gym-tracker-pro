/**
 * Bewegungen in Front- bzw. Rückansicht (Arme bewegen sich seitlich, z. B. Seitheben, Schulterdrücken, Latzug).
 * Winkel wie in der Seitenansicht: 0 = nach unten, 90 = nach außen, 180 = nach oben (für die rechte Bildseite,
 * die linke wird gespiegelt).
 */
import type { Highlight } from './movement';

export type FP = [number, number];
export interface FrontPose {
  arm: number;
  forearm: number;
}
export interface FrontMovement {
  id: string;
  view: 'front' | 'back';
  title: string;
  seated: boolean;
  start: FrontPose;
  end: FrontPose;
  highlight: Highlight[];
  secondary?: Highlight[];
  equipment: 'dumbbells' | 'pulldownBack' | 'benchDumbbells';
  setup: string;
  steps: string[];
  mistake: string;
}

export const FLEN = { upperArm: 30, forearm: 27 };
const CX = 100;
const rad = (a: number) => (a * Math.PI) / 180;
const step = (p: FP, a: number, l: number): FP => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];
const mirror = (p: FP): FP => [2 * CX - p[0], p[1]];

export interface FrontJoints {
  head: FP;
  neck: FP;
  pelvis: FP;
  /** rechts im Bild; links = gespiegelt */
  shoulder: FP;
  elbow: FP;
  hand: FP;
  hip: FP;
  knee: FP;
  ankle: FP;
  mirror: (p: FP) => FP;
}

export function frontJoints(p: FrontPose, seated: boolean): FrontJoints {
  const shoulder: FP = [CX + 25, 62];
  const elbow = step(shoulder, p.arm, FLEN.upperArm);
  const hand = step(elbow, p.forearm, FLEN.forearm);
  const hip: FP = [CX + 13, 122];
  const knee: FP = seated ? [CX + 19, 132] : [CX + 13, 160];
  const ankle: FP = seated ? [CX + 20, 184] : [CX + 12, 194];
  return { head: [CX, 36], neck: [CX, 52], pelvis: [CX, 120], shoulder, elbow, hand, hip, knee, ankle, mirror };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const lerpFront = (a: FrontPose, b: FrontPose, k: number): FrontPose => ({ arm: mix(a.arm, b.arm, k), forearm: mix(a.forearm, b.forearm, k) });

export const FRONT_MOVEMENTS: FrontMovement[] = [
  {
    id: 'lateral-raise',
    view: 'front',
    title: 'Seitheben',
    seated: false,
    start: { arm: 8, forearm: 10 },
    end: { arm: 86, forearm: 94 },
    highlight: ['sideDelt'],
    secondary: ['traps'],
    equipment: 'dumbbells',
    setup: 'Aufrecht stehen, Hanteln seitlich am Körper, Ellenbogen ganz leicht gebeugt.',
    steps: ['Arme seitlich anheben, bis sie etwa waagerecht sind', 'Ellenbogen führen, Hände nicht höher als die Ellenbogen', 'Langsam absenken, ohne ganz abzulegen'],
    mistake: 'Mit Schwung arbeiten oder die Schultern zu den Ohren ziehen.',
  },
  {
    id: 'shoulder-press',
    view: 'front',
    title: 'Schulterdrücken',
    seated: true,
    start: { arm: 96, forearm: 178 },
    end: { arm: 166, forearm: 174 },
    highlight: ['frontDelt', 'sideDelt'],
    secondary: ['triceps', 'traps'],
    equipment: 'benchDumbbells',
    setup: 'Rücken an die Lehne, Hanteln auf Schulterhöhe, Unterarme senkrecht.',
    steps: ['Hanteln über den Kopf drücken, bis die Arme fast gestreckt sind', 'Oben nicht zusammenschlagen', 'Kontrolliert zurück auf Schulterhöhe'],
    mistake: 'Hohlkreuz machen oder die Ellenbogen zu weit nach hinten nehmen.',
  },
  {
    id: 'pulldown-back',
    view: 'back',
    title: 'Latzug',
    seated: true,
    start: { arm: 158, forearm: 168 },
    end: { arm: 40, forearm: 172 },
    highlight: ['lats'],
    secondary: ['rearDelt', 'traps', 'triceps'],
    equipment: 'pulldownBack',
    setup: 'Knie unter dem Polster fixieren, Stange etwas breiter als schulterbreit greifen.',
    steps: ['Brust leicht raus, Schultern nach unten ziehen', 'Stange zur oberen Brust ziehen – Ellenbogen zeigen nach unten', 'Kontrolliert nach oben führen, bis die Arme lang sind'],
    mistake: 'Mit Schwung aus dem Oberkörper ziehen oder die Stange in den Nacken ziehen.',
  },
];
