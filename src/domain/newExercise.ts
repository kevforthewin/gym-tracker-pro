/**
 * Neue Übung direkt im Gym anlegen: aus dem Namen ableiten, was die App braucht
 * (Muskel, Bereich, Typ, Freihantel, einseitig) – und ähnliche vorhandene Übungen finden, damit keine Dubletten entstehen.
 */
import type { Exercise, ExerciseType, Split } from '../model/types';
import { guessMuscleGroup, guessSharedAcrossGyms } from './exerciseDefaults';
import { canonMuscle, MUSCLE_ORDER } from './planVolume';
import { matchCatalog } from '../import/legacyBackup';

/** Feinere Regeln zuerst (Beine aufteilen), sonst die allgemeinen */
const FINE: [RegExp, string][] = [
  [/abdukt|abduct|hip ?abd/i, 'Abduktoren'],
  [/addukt|adduct/i, 'Adduktoren'],
  [/beinbeug|leg ?curl|hamstring|rdl|rumänisch/i, 'Beinbeuger'],
  [/beinstreck|leg ?ext|kniebeug|squat|beinpresse|leg ?press|ausfallschritt|lunge|hackenschmidt|hack/i, 'Quadrizeps'],
  [/glute|gesäß|hip ?thrust|kickback/i, 'Gesäß'],
];

export function guessMuscle(name: string): string | undefined {
  const fine = FINE.find(([re]) => re.test(name))?.[1];
  const m = fine ?? guessMuscleGroup(name);
  return m ? canonMuscle(m) : undefined;
}

const SPLIT_OF: Record<string, Split> = {
  Brust: 'push',
  Schultern: 'push',
  Trizeps: 'push',
  Rücken: 'pull',
  'Hintere Schulter': 'pull',
  Bizeps: 'pull',
  Nacken: 'pull',
  Quadrizeps: 'legs',
  Beinbeuger: 'legs',
  Gesäß: 'legs',
  Adduktoren: 'legs',
  Abduktoren: 'legs',
  Waden: 'legs',
};

export const MUSCLE_CHOICES = MUSCLE_ORDER;

export function newExerciseFrom(rawName: string, muscle?: string): Omit<Exercise, 'id' | 'updatedAt'> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  const m = muscle ?? guessMuscle(name);
  const bodyweight = /klimmz|dips|liegestütz|push.?up|pull.?up|chin.?up|plank|crunch|sit.?up|burpee/i.test(name);
  const type: ExerciseType = bodyweight ? 'bodyweight' : 'weight_reps';
  return {
    name,
    type,
    muscleGroup: m,
    split: (m && SPLIT_OF[m]) || 'other',
    freeWeight: bodyweight || guessSharedAcrossGyms(name) || undefined,
    unilateral: /einarmig|einbeinig|einseitig|single.?(arm|leg)/i.test(name) || undefined,
  };
}

/** Wörter, die fast jede Übung enthält – zählen nicht als Ähnlichkeit */
const GENERIC =
  /^(maschine|gerät|geraet|kabel|kabelzug|seilzug|turm|station|langhantel|kurzhantel|hantel|sitzend|stehend|liegend|einarmig|einbeinig|eng|weit|breit|machine|cable|seated|standing)$/;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();

/** Ähnliche vorhandene Übungen („Meintest du …?“): gleiche Katalog-Zuordnung oder Name ist enthalten */
export function similarExercises<T extends Pick<Exercise, 'id' | 'name'>>(name: string, exercises: T[], max = 2): T[] {
  const n = norm(name);
  if (n.length < 3) return [];
  const cat = matchCatalog(name);
  const words = n.split(' ').filter((w) => w.length >= 4 && !GENERIC.test(w));
  const score = (e: T) => {
    const en = norm(e.name);
    if (en === n) return 100;
    if (cat && e.id === cat) return 90;
    if (en.includes(n) || n.includes(en)) return 70;
    const hits = words.filter((w) => en.includes(w)).length;
    return hits ? 30 + hits * 10 : 0;
  };
  return exercises
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 40 || (x.s > 0 && words.length === 1))
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.e);
}
