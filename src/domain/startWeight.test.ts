import { describe, expect, it } from 'vitest';
import { estimateStartWeight, implementOf, relatedVariants } from './startWeight';

const lh = { id: 'a', name: 'Schrägbankdrücken (Langhantel)', type: 'weight_reps', muscleGroup: 'Brust' };
const kh = { id: 'b', name: 'Schrägbankdrücken (Kurzhantel)', type: 'weight_reps', muscleGroup: 'Brust' };
const ma = { id: 'c', name: 'Schrägbankdrücken (Maschine)', type: 'weight_reps', muscleGroup: 'Brust' };
const other = { id: 'd', name: 'Rudern (Langhantel)', type: 'weight_reps', muscleGroup: 'Rücken' };

describe('startWeight', () => {
  it('erkennt die Hantelart', () => {
    expect(implementOf(lh.name)).toBe('barbell');
    expect(implementOf(kh.name)).toBe('dumbbell');
    expect(implementOf(ma.name)).toBeUndefined();
  });

  it('nimmt nur dieselbe Bewegung mit umrechenbarer Hantel', () => {
    expect(relatedVariants(kh, [lh, kh, ma, other]).map((e) => e.id)).toEqual(['a']);
    expect(relatedVariants(ma, [lh, kh])).toEqual([]);
  });

  it('LH → KH: vorsichtig, je Hand, auf Stufe abgerundet', () => {
    // 60 kg × 10 → 1RM 80 → KH 32 → bei 10 Wdh. 24 → −10 % = 21,6 → 20 kg
    const est = estimateStartWeight(kh, [{ exercise: lh, date: 1, sets: [{ weightKg: 60, reps: 10 }] }], { repMin: 8, repMax: 12 });
    expect(est?.weightKg).toBe(20);
    expect(est?.fromExerciseId).toBe('a');
  });

  it('KH → LH', () => {
    const est = estimateStartWeight(lh, [{ exercise: kh, date: 1, sets: [{ weightKg: 24, reps: 10 }] }], { repMin: 8, repMax: 12 });
    expect(est?.weightKg).toBe(52.5);
  });

  it('ohne verwertbare Sätze keine Schätzung', () => {
    expect(estimateStartWeight(kh, [{ exercise: lh, date: 1, sets: [{ reps: 10 }] }], { repMin: 8, repMax: 12 })).toBeUndefined();
    expect(estimateStartWeight(ma, [{ exercise: lh, date: 1, sets: [{ weightKg: 60, reps: 10 }] }], { repMin: 8, repMax: 12 })).toBeUndefined();
  });
});
