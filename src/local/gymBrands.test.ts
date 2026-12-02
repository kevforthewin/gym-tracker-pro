import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, save } from './db';
import { gymBrands } from './queries';

describe('Hersteller je Gym', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('hinterlegte Hersteller zuerst, dann aus Geräten erkannte (nach Anzahl)', async () => {
    const life = await save('manufacturers', { name: 'Life Fitness' });
    const gym80 = await save('manufacturers', { name: 'gym80' });
    const gym = await save('gyms', { name: 'Test', brands: ['matrix'] });
    const m1 = await save('equipmentModels', { manufacturerId: life.id, name: 'Leg Press', kind: 'selectorized' } as never);
    const m2 = await save('equipmentModels', { manufacturerId: gym80.id, name: 'Row', kind: 'selectorized' } as never);
    for (const modelId of [m1.id, m1.id, m2.id]) await save('gymMachines', { gymId: gym.id, exerciseId: 'leg-press', modelId, label: 'x', weightStepKg: 5 });
    const list = await gymBrands(gym.id);
    expect(list.map((b) => b.id)).toEqual(['matrix', life.id, gym80.id]);
    expect(list[0]).toMatchObject({ manual: true, machines: 0 });
    expect(list[1]).toMatchObject({ manual: false, machines: 2 });
  });
});
