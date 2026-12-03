/**
 * Startgewicht-Schätzung fürs erste Mal an einer Übung – aus einer eng verwandten Variante.
 *
 * Vorgehen (bewusst vorsichtig):
 *  1. Nur dieselbe Bewegung mit anderer Hantel: gleicher Grundname + gleicher Muskel, z. B.
 *     „Schrägbankdrücken (Langhantel)“ → „Schrägbankdrücken (Kurzhantel)“.
 *     Maschine/Kabel ↔ Freihantel wird NICHT umgerechnet – Hebel und Übersetzung unterscheiden sich je Gerät zu stark.
 *  2. Bestes geschätztes 1RM (Epley) aus dem letzten Training dieser Variante.
 *  3. Umrechnung über grobe Faustwerte: 1 Kurzhantel ≈ 40 % der Langhantel-Last, Multipresse ≈ 90 % der Langhantel.
 *  4. Epley umgekehrt für die Mitte des Wdh.-Bereichs, dann 10 % Sicherheitsabschlag, abgerundet auf eine Gewichtsstufe.
 * Ergebnis ist eine Orientierung – im Training klar als „Schätzung“ gekennzeichnet.
 */
import { splitName } from '../components/ExerciseName';
import { e1rm } from './metrics';
import { canonMuscle } from './planVolume';

export type Implement = 'barbell' | 'dumbbell' | 'smith';

/** Last relativ zur Langhantel (Kurzhantel: je Hand) */
const RATIO: Record<Implement, number> = { barbell: 1, dumbbell: 0.4, smith: 0.9 };
const SAFETY = 0.9;

interface ExLike {
  id: string;
  name: string;
  type: string;
  muscleGroup?: string;
}

export function implementOf(name: string): Implement | undefined {
  const { tags } = splitName(name);
  const n = name.toLowerCase();
  if (tags.includes('KH') || /kurzhantel|\bkh\b/.test(n)) return 'dumbbell';
  if (tags.includes('LH') || /langhantel|\blh\b/.test(n)) return 'barbell';
  if (tags.includes('Multipresse') || /multipresse|smith/.test(n)) return 'smith';
  return undefined;
}

const baseKey = (e: ExLike) => `${canonMuscle(e.muscleGroup ?? '')}|${splitName(e.name).title.toLocaleLowerCase('de')}`;

/** Verwandte Varianten (gleiche Bewegung, andere Hantel), die sich umrechnen lassen */
export function relatedVariants<T extends ExLike>(target: ExLike, list: T[]): T[] {
  if (target.type !== 'weight_reps' || !implementOf(target.name)) return [];
  const key = baseKey(target);
  return list.filter((e) => e.id !== target.id && e.type === 'weight_reps' && implementOf(e.name) && baseKey(e) === key);
}

export interface StartEstimate {
  weightKg: number;
  fromExerciseId: string;
  fromName: string;
  fromE1rm: number;
}

/** Abrunden auf eine sinnvolle Stufe: Kurzhantel 1 kg (ab 10 kg 2 kg), sonst 2,5 kg */
function roundDown(w: number, imp: Implement) {
  const step = imp === 'dumbbell' ? (w < 10 ? 1 : 2) : 2.5;
  return Math.floor(w / step + 1e-9) * step;
}

/**
 * @param sources verwandte Varianten mit den Sätzen ihres letzten Trainings (neueste zuerst bevorzugt)
 */
export function estimateStartWeight(
  target: ExLike,
  sources: { exercise: ExLike; date: number; sets: { weightKg?: number; reps?: number }[] }[],
  repRange: { repMin: number; repMax: number },
): StartEstimate | undefined {
  const to = implementOf(target.name);
  if (!to) return undefined;
  const best = sources
    .map((s) => ({ ...s, from: implementOf(s.exercise.name), e: Math.max(0, ...s.sets.map((x) => e1rm(x.weightKg ?? 0, x.reps ?? 0))) }))
    .filter((s) => s.from && s.e > 0)
    .sort((a, b) => b.date - a.date)[0];
  if (!best) return undefined;
  const oneRm = (best.e / RATIO[best.from!]) * RATIO[to];
  const reps = (repRange.repMin + repRange.repMax) / 2;
  const w = roundDown((oneRm / (1 + reps / 30)) * SAFETY, to);
  if (!(w > 0)) return undefined;
  return { weightKg: w, fromExerciseId: best.exercise.id, fromName: best.exercise.name, fromE1rm: best.e };
}
