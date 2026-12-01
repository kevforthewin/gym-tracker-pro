import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { findMachineDuplicates, mergeAllMachineDuplicates, repairExerciseDuplicates } from './dedupe';

describe('Doppelte Geräte', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  const setup = async () => {
    const mf = await save('manufacturers', { name: 'Matrix' });
    const model = await save('equipmentModels', { manufacturerId: mf.id, name: 'Pectoral Fly Rear Delt', line: 'Versa', kind: 'selectorized' } as never);
    const cat = await save('gymMachines', { gymId: 'iron', exerciseId: 'butterfly', modelId: model.id, label: 'Butterfly', weightStepKg: 2.5 });
    const own = await save('gymMachines', { gymId: 'iron', exerciseId: 'butterfly', label: 'Butterfly Matrix', weightStepKg: 5 });
    const other = await save('gymMachines', { gymId: 'iron', exerciseId: 'butterfly', label: 'Butterfly alte Maschine', weightStepKg: 5 });
    return { cat, own, other, model };
  };

  it('erkennt Katalog-Gerät + eigenes „Butterfly Matrix“ als Duplikat, nicht aber eine andere Maschine', async () => {
    const { cat, own, other } = await setup();
    const groups = await findMachineDuplicates();
    expect(groups).toHaveLength(1);
    const ids = [groups[0].keep.id, ...groups[0].remove.map((m) => m.id)].sort();
    expect(ids).toEqual([cat.id, own.id].sort());
    expect(ids).not.toContain(other.id);
  });

  it('behält das Gerät mit Verlauf, übernimmt Modell, Sätze und Notizen', async () => {
    const { cat, own, model } = await setup();
    const s = await save('sessions', { gymId: 'iron', startedAt: 1, machineFor: { x: cat.id } });
    await save('sets', { sessionId: s.id, machineId: own.id, exerciseId: 'butterfly', setIndex: 1, isWarmup: false, createdAt: 1, weightKg: 40, reps: 10 });
    await save('machineNotes', { machineId: cat.id, note: 'Sitz 4' });
    expect(await mergeAllMachineDuplicates()).toBe(1);
    const machines = (await all('gymMachines')).filter((m) => m.exerciseId === 'butterfly');
    const kept = machines.find((m) => m.id === own.id)!;
    expect(kept.modelId).toBe(model.id); // Modell vom Katalog-Gerät übernommen
    expect(machines.find((m) => m.id === cat.id)).toBeUndefined();
    expect((await all('sets'))[0].machineId).toBe(own.id);
    expect((await all('machineNotes'))[0].machineId).toBe(own.id);
    expect((await all('sessions'))[0].machineFor?.x).toBe(own.id);
    expect(await findMachineDuplicates()).toHaveLength(0);
  });
});

describe('Doppelte Übungen', () => {
  it('stellt eigene „Shrugs“ auf die Katalog-Übung um', async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    const own = await save('exercises', { name: 'Shrugs', type: 'weight_reps', muscleGroup: 'Nacken', split: 'pull' });
    await save('sets', { sessionId: 's', exerciseId: own.id, setIndex: 1, isWarmup: false, createdAt: 1, weightKg: 30, reps: 12 });
    await save('planDayExercises', { planDayId: 'd', exerciseId: own.id, order: 1, sets: 3, repMin: 8, repMax: 12 });
    expect(await repairExerciseDuplicates()).toBe(1);
    expect((await all('sets'))[0].exerciseId).toBe('shrug');
    expect((await all('planDayExercises'))[0].exerciseId).toBe('shrug');
    expect((await all('exercises')).find((e) => e.id === own.id)).toBeUndefined();
  });
});
