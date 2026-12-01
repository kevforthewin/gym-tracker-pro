import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { all, seedCatalog } from './db';
import { importBackupFile } from '../import/applyImport';
import { repairMultiPec } from './repairs';
import { dedupePlanEntries } from './plans';
import { findMachineDuplicates, repairExerciseDuplicates } from './dedupe';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
it.skipIf(!process.env.BK)('dupes', async () => {
  await seedCatalog();
  console.log('IMPORT', await importBackupFile(JSON.parse(readFileSync(process.env.BK!, 'utf8'))));
  await repairMultiPec();
  await dedupePlanEntries();
  console.log('ÜBUNGEN REPARIERT', await repairExerciseDuplicates());
  console.log('STRENGE GERÄTE-DUPLIKATE', JSON.stringify((await findMachineDuplicates()).map((g) => [g.keep.label, g.remove.map((m) => m.label)])));
  const [gyms, machines, exercises, models, mfs, pdes, days] = await Promise.all([all('gyms'), all('gymMachines'), all('exercises'), all('equipmentModels'), all('manufacturers'), all('planDayExercises'), all('planDays')]);
  const gName = new Map(gyms.map((g) => [g.id, g.name]));
  const exName = new Map(exercises.map((e) => [e.id, e.name]));
  const mName = new Map(models.map((m) => [m.id, `${mfs.find((f) => f.id === m.manufacturerId)?.name} ${m.name}`]));
  const out: string[] = [];
  // 1) Geräte: gleiches Gym + gleiches Modell, oder gleiches Gym + gleicher Name, oder gleiches Gym + gleiche Übung
  const byGym = new Map<string, typeof machines>();
  for (const m of machines) byGym.set(m.gymId, [...(byGym.get(m.gymId) ?? []), m]);
  for (const [g, list] of byGym) {
    const groups = new Map<string, typeof machines>();
    for (const m of list) {
      for (const key of [m.modelId ? `modell:${m.modelId}` : '', `name:${norm(m.label)}`, `übung:${m.exerciseId}`]) if (key) groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    for (const [k, ms] of groups) if (ms.length > 1) out.push(`GERÄT ${gName.get(g)} | ${k.startsWith('modell') ? 'Modell ' + mName.get(k.slice(7)) : k.startsWith('name') ? 'Name' : 'Übung ' + exName.get(k.slice(6))}: ${ms.map((m) => `"${m.label}"${m.modelId ? ' [' + mName.get(m.modelId) + ']' : ''} (Übung: ${exName.get(m.exerciseId)})`).join(' / ')}`);
  }
  // 2) Übungen mit gleichem Namen
  const ex = new Map<string, string[]>();
  for (const e of exercises) ex.set(norm(e.name), [...(ex.get(norm(e.name)) ?? []), e.id]);
  for (const [n, ids] of ex) if (ids.length > 1) out.push(`ÜBUNG doppelt: ${n} (${ids.join(', ')})`);
  // 3) Plan-Tage: gleiche Übung mehrfach
  for (const d of days) {
    const items = pdes.filter((p) => p.planDayId === d.id);
    const c = new Map<string, number>();
    for (const p of items) c.set(p.exerciseId, (c.get(p.exerciseId) ?? 0) + 1);
    for (const [e, n] of c) if (n > 1) out.push(`PLAN ${d.name}: ${exName.get(e)} ×${n}`);
  }
  console.log('DUPES\n' + out.join('\n'));
  console.log('ANZAHL Geräte', machines.length, 'Gyms', gyms.length, 'Übungen', exercises.length);
}, 120000);
