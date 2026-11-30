/**
 * Bewegungsdaten (ohne three.js, damit der Haupt-Bundle klein bleibt).
 * Bewegungen für die 3D-Figur: Gelenkwinkel in Grad (symmetrisch für beide Seiten).
 *  Arm:  flex = nach vorne heben, abd = seitlich abspreizen, rot = Außenrotation des Oberarms
 *  Hüfte: flex = Oberschenkel nach vorne, abd = nach außen
 *  Knie/Ellenbogen: Beugung
 *  Rumpf: pelvis/spine > 0 = nach vorne neigen
 */
import type { Highlight } from '../domain/movement';

export interface Pose3D {
  pelvis: number;
  spine: number;
  arm: { flex: number; abd: number; rot: number };
  elbow: number;
  hip: { flex: number; abd: number };
  knee: number;
}

export type Gear3D = 'barBack' | 'dumbbells' | 'pulldown';

export interface Move3D {
  id: string;
  title: string;
  /** 'feet': Füße bleiben am Boden; 'seat': Becken sitzt fest */
  anchor: 'feet' | 'seat';
  seatHeight?: number;
  start: Pose3D;
  end: Pose3D;
  highlight: Highlight[];
  secondary?: Highlight[];
  gear: Gear3D;
  /** Startblickwinkel in Grad (0 = von vorne); Standard 35 */
  azimuth?: number;
  /** Blickpunkt (Höhe) für die Kamera */
  focusY: number;
}

const stand = (p: Partial<Pose3D>): Pose3D => ({
  pelvis: 0,
  spine: 0,
  arm: { flex: 0, abd: 6, rot: 0 },
  elbow: 8,
  hip: { flex: 0, abd: 4 },
  knee: 0,
  ...p,
});

export const MOVES_3D: Move3D[] = [
  {
    id: 'squat',
    title: 'Kniebeuge',
    anchor: 'feet',
    start: stand({ arm: { flex: -16, abd: 2, rot: 138 }, elbow: 150, hip: { flex: 0, abd: 9 } }),
    end: stand({ pelvis: 30, spine: 10, arm: { flex: 30, abd: 10, rot: 126 }, elbow: 160, hip: { flex: 112, abd: 16 }, knee: 118 }),
    highlight: ['quads', 'glutes'],
    secondary: ['hamstrings', 'lowerBack', 'adductors', 'calves'],
    gear: 'barBack',
    focusY: 0.95,
  },
  {
    id: 'pulldown',
    title: 'Latzug',
    anchor: 'seat',
    seatHeight: 0.56,
    start: { pelvis: -6, spine: -8, arm: { flex: -14, abd: 166, rot: 75 }, elbow: 6, hip: { flex: 92, abd: 10 }, knee: 92 },
    end: { pelvis: -8, spine: -10, arm: { flex: -50, abd: 10, rot: 75 }, elbow: 156, hip: { flex: 92, abd: 10 }, knee: 92 },
    highlight: ['lats'],
    secondary: ['biceps', 'rearDelt', 'traps', 'forearm'],
    gear: 'pulldown',
    azimuth: 145,
    focusY: 1.25,
  },
  {
    id: 'lateral-raise',
    title: 'Seitheben',
    anchor: 'feet',
    start: stand({ spine: 6, arm: { flex: 12, abd: 10, rot: 16 }, elbow: 14 }),
    end: stand({ spine: 6, arm: { flex: 16, abd: 88, rot: 8 }, elbow: 16 }),
    highlight: ['sideDelt'],
    secondary: ['frontDelt', 'traps'],
    gear: 'dumbbells',
    focusY: 1.2,
  },
];

/** 2D-Animations-IDs → 3D-Bewegung (Prototyp) */
const FROM_2D: Record<string, string> = {
  squat: 'squat',
  'squat-front': 'squat',
  pulldown: 'pulldown',
  'pulldown-back': 'pulldown',
  'lateral-raise': 'lateral-raise',
};
export const move3dFor = (ids: string[]) => {
  const id = ids.map((x) => FROM_2D[x]).find(Boolean);
  return id ? MOVES_3D.find((m) => m.id === id) : undefined;
};

