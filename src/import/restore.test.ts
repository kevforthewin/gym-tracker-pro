import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from '../local/db';
import { importBackupFile } from './applyImport';

describe('HopTrack-Sicherung wiederherstellen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  it('stellt Daten wieder her, ohne Doppelte und ohne neuere Daten zu überschreiben', async () => {
    const s = await save('sessions', { gymId: 'g', startedAt: 1 });
    await save('sets', { sessionId: s.id, exerciseId: 'x', setIndex: 1, isWarmup: false, createdAt: 1, weightKg: 50, reps: 10 });
    await db.meta.put({ key: 'weeklyGoal', value: 4 });
    const backup = JSON.parse(
      JSON.stringify({ format: 'gym-tracker-pro', version: 1, tables: { sessions: await all('sessions'), sets: await all('sets'), meta: await db.meta.toArray() } }),
    );
    await Promise.all(db.tables.map((t) => t.clear()));
    expect(await importBackupFile(backup)).toContain('2 Einträge');
    expect((await all('sets'))[0].weightKg).toBe(50);
    expect((await db.meta.get('weeklyGoal'))?.value).toBe(4);
    // nochmal einlesen: nichts doppelt
    expect(await importBackupFile(backup)).toContain('neuesten Stand');
    expect(await all('sets')).toHaveLength(1);
  });
  it('erklärt unbekannte Dateien', async () => {
    await expect(importBackupFile({ foo: 1 })).rejects.toThrow('Diese Datei kenne ich nicht');
  });
});
