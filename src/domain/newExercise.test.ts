import { describe, expect, it } from 'vitest';
import { guessMuscle, newExerciseFrom, similarExercises } from './newExercise';

describe('Neue Übung aus dem Namen', () => {
  it('leitet Muskel, Bereich, Typ, Freihantel und einseitig ab', () => {
    expect(newExerciseFrom('  Hip Abduktor stehend ')).toMatchObject({ name: 'Hip Abduktor stehend', muscleGroup: 'Abduktoren', split: 'legs', type: 'weight_reps' });
    expect(newExerciseFrom('KH Curl einarmig')).toMatchObject({ muscleGroup: 'Bizeps', split: 'pull', freeWeight: true, unilateral: true });
    expect(newExerciseFrom('Dips am Gerät')).toMatchObject({ type: 'bodyweight', muscleGroup: 'Trizeps', freeWeight: true });
    expect(newExerciseFrom('Kabel Kickback')).toMatchObject({ muscleGroup: 'Gesäß', split: 'legs' });
    expect(newExerciseFrom('Kabel Kickback').freeWeight).toBeUndefined();
    expect(guessMuscle('Leg Curl liegend')).toBe('Beinbeuger');
    expect(guessMuscle('Bauchmaschine')).toBe('Bauch');
  });

  it('ohne Treffer: Muskel offen, Bereich „other“; gewählter Muskel gewinnt', () => {
    expect(newExerciseFrom('Zirkel 3')).toMatchObject({ muscleGroup: undefined, split: 'other' });
    expect(newExerciseFrom('Zirkel 3', 'Rücken')).toMatchObject({ muscleGroup: 'Rücken', split: 'pull' });
  });

  it('findet ähnliche vorhandene Übungen', () => {
    const ex = [
      { id: 'lat-pulldown', name: 'Latzug' },
      { id: 'a', name: 'Abduktoren (Maschine)' },
      { id: 'b', name: 'Bankdrücken' },
    ];
    expect(similarExercises('Latzug eng', ex).map((e) => e.id)).toContain('lat-pulldown');
    expect(similarExercises('Abduktoren stehend', ex).map((e) => e.id)).toEqual(['a']);
    expect(similarExercises('Zirkel', ex)).toEqual([]);
    // „Maschine“ allein macht keine Ähnlichkeit
    expect(
      similarExercises('Glute Kickback Maschine', [
        { id: 'bm', name: 'Bauchmaschine' },
        { id: 'x', name: 'Beinpresse Maschine' },
      ]),
    ).toEqual([]);
  });
});
