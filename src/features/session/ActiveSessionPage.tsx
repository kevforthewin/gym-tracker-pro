import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { askConfirm } from '../../components/confirm';
import { useEffect, useMemo, useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ExerciseName } from '../../components/ExerciseName';
import { ChevronDown, EyeOff, ListChecks } from 'lucide-react';
import { hiddenUnits, REASON_TEXT } from '../../domain/sessionVisibility';
import { matchCatalog } from '../../import/legacyBackup';
import { splitSide } from '../../domain/exerciseDefaults';
import { TechnikTile } from '../../components/Technik';
import { TechnikHint } from '../technik/TechnikHint';
import { MapPin } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader } from '../../components/ui';
import { alive, all, db, patch, remove, save } from '../../local/db';
import { lastMachineFor, prescriptionOf } from '../../local/queries';
import { resolveSlotInGym } from '../../local/plans';
import { planDayForGym } from '../../local/dayPlan';
import { slotById } from '../../domain/slots';
import { isCardioExercise, type CardioEntry, type Exercise, type GymMachine, type PlanDayExercise, type SetEntry } from '../../model/types';
import { CardioRow, CardioSheet } from '../cardio/CardioSheet';
import { AddMachineModal } from '../gyms/MachineForm';
import { ExerciseCard, PickMachineModal } from './ExerciseCard';

interface Unit {
  key: string;
  exercise: Exercise;
  pde?: PlanDayExercise;
}

const exOfKey = (k: string) => k.split(':')[1];

export function ActiveSessionPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    if (!alive(session)) return null;
    const [gym, day, pdes, sets, machines, exercises, cardio] = await Promise.all([
      db.gyms.get(session.gymId),
      session.planDayId ? db.planDays.get(session.planDayId) : undefined,
      session.planDayId ? db.planDayExercises.where('planDayId').equals(session.planDayId).toArray() : [],
      db.sets.where('sessionId').equals(id).toArray(),
      db.gymMachines.where('gymId').equals(session.gymId).toArray(),
      all('exercises'),
      all('cardio'),
    ]);
    return {
      session,
      gym,
      day,
      pdes: pdes.filter(alive).sort((a, b) => a.order - b.order),
      sets: sets.filter(alive).sort((a, b) => a.createdAt - b.createdAt),
      machines: machines.filter(alive),
      exercises: new Map(exercises.map((e) => [e.id, e])),
      cardio: cardio.filter((c) => c.sessionId === id).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
    };
  }, [id]);

  const [picking, setPicking] = useState<Unit | null>(null);
  const [addingMachine, setAddingMachine] = useState<{ unit: Unit } | null>(null);
  const [addingExercise, setAddingExercise] = useState(false);
  const [cardioSheet, setCardioSheet] = useState<{ entry?: CardioEntry } | null>(null);

  const units: Unit[] = useMemo(() => {
    if (!data) return [];
    const { session, pdes, sets, exercises } = data;
    const planUnits = pdes
      .map((p) => ({ key: p.id, exercise: exercises.get((p.slotId && session.exerciseFor?.[p.id]) || p.exerciseId)!, pde: p }))
      .filter((u) => u.exercise);
    const extraKeys = (session.order ?? []).filter((k) => k.startsWith('ex:'));
    const extras = extraKeys.map((k) => ({ key: k, exercise: exercises.get(exOfKey(k))! })).filter((u) => u.exercise);
    // Sätze ohne passende Einheit (z. B. importiert) als eigene Einheiten zeigen
    const covered = new Set([...planUnits, ...extras].map((u) => u.exercise.id));
    const orphans = [...new Set(sets.filter((s) => !covered.has(s.exerciseId)).map((s) => s.exerciseId))]
      .map((ex) => ({ key: `ex:${ex}:imp`, exercise: exercises.get(ex)! }))
      .filter((u) => u.exercise);
    const list = [...planUnits, ...extras, ...orphans];
    const order = session.order ?? [];
    const rank = (k: string) => {
      const i = order.indexOf(k);
      return i === -1 ? 1000 : i;
    };
    return list.map((u, i) => ({ u, i })).sort((a, b) => rank(a.u.key) - rank(b.u.key) || a.i - b.i).map((x) => x.u);
  }, [data]);

  // Plätze aus Vorlagen auflösen (welche Übung in diesem Gym) und Geräte zuordnen
  // (zuletzt in diesem Gym genutztes Gerät der Übung)
  useEffect(() => {
    if (!data) return;
    const ef = data.session.exerciseFor ?? {};
    const mf = data.session.machineFor ?? {};
    const slotMissing = units.filter((u) => u.pde?.slotId && !(u.key in ef));
    const machineMissing = units.filter((u) => !(u.key in mf) && !(u.pde?.slotId && !(u.key in ef)));
    if (!slotMissing.length && !machineMissing.length) return;
    (async () => {
      const nextEf = { ...ef };
      // gleiche Auflösung wie die Vorschau (ohne doppelte Übungen am Tag); einzelne Plätze notfalls direkt
      const planned = data.session.planDayId ? await planDayForGym(data.session.planDayId, data.session.gymId) : [];
      for (const u of slotMissing) {
        const ex = planned.find((p) => p.id === u.key)?.exerciseId ?? (await resolveSlotInGym(u.pde!.slotId!, data.session.gymId));
        if (ex) nextEf[u.key] = ex;
      }
      const nextMf = { ...mf };
      for (const u of machineMissing) {
        const p = planned.find((x) => x.id === u.key && x.exerciseId === u.exercise.id && x.machineId);
        const m = p?.machineId ?? (await lastMachineFor(data.session.gymId, u.exercise.id));
        if (m) nextMf[u.key] = m;
        else if (u.exercise.freeWeight) nextMf[u.key] = '';
      }
      const changed = Object.keys(nextEf).length !== Object.keys(ef).length || Object.keys(nextMf).length !== Object.keys(mf).length;
      if (changed) await patch('sessions', data.session.id, { exerciseFor: nextEf, machineFor: nextMf });
    })();
  }, [data, units]);

  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        <PageHeader title="Training" back={() => nav('/')} />
        <EmptyState title="Training nicht gefunden." />
      </>
    );

  const { session, gym, day, sets, machines } = data;
  const mf = session.machineFor ?? {};
  const machineOf = (u: Unit) => machines.find((m) => m.id === mf[u.key]);
  const setsOf = (u: Unit): SetEntry[] => {
    const sameEx = units.filter((x) => x.exercise.id === u.exercise.id);
    const mine = sets.filter((s) => s.exerciseId === u.exercise.id);
    if (sameEx.length <= 1) return mine;
    return mine.filter((s) => (s.machineId ?? '') === (mf[u.key] ?? ''));
  };

  const setOrder = (keys: string[]) => patch('sessions', session.id, { order: keys });
  const move = (u: Unit, dir: 'up' | 'down') => {
    const keys = units.map((x) => x.key);
    const i = keys.indexOf(u.key);
    const j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    setOrder(keys);
  };
  const swapExercise = async (u: Unit, exerciseId: string) => {
    const nextMf = { ...mf };
    delete nextMf[u.key];
    await patch('sessions', session.id, { exerciseFor: { ...(session.exerciseFor ?? {}), [u.key]: exerciseId }, machineFor: nextMf });
  };
  const pickMachine = async (u: Unit, machineId: string | undefined) => {
    await patch('sessions', session.id, { machineFor: { ...mf, [u.key]: machineId ?? '' } });
    setPicking(null);
  };
  const addExercise = async (exerciseId: string, machineId?: string) => {
    const key = `ex:${exerciseId}:${Math.random().toString(36).slice(2, 7)}`;
    await patch('sessions', session.id, {
      order: [...units.map((u) => u.key), key],
      machineFor: { ...mf, [key]: machineId ?? '' },
    });
    setAddingExercise(false);
  };
  const finish = async () => {
    await patch('sessions', session.id, { finishedAt: Date.now() });
    nav(`/session/${session.id}/summary`, { replace: true });
  };
  const discard = async () => {
    if (!(await askConfirm('Training verwerfen? Alle Sätze dieses Trainings werden gelöscht.', { ok: 'Verwerfen' }))) return;
    for (const s of sets) await remove('sets', s.id);
    for (const c of data.cardio) await remove('cardio', c.id);
    await remove('sessions', session.id);
    nav('/', { replace: true });
  };

  const hidden = hiddenUnits(
    units.map((u) => ({
      key: u.key,
      exerciseId: u.exercise.id,
      name: u.exercise.name,
      slotId: u.pde?.slotId,
      freeWeight: u.exercise.freeWeight,
      hasMachineInGym: machines.some((m) => m.exerciseId === u.exercise.id),
      workSets: setsOf(u).filter((s) => !s.isWarmup).length,
      // eigene Übungen (z. B. aus dem Import) über den Namen einer Katalog-Übung zuordnen
      baseExerciseId: u.exercise.createdBy ? matchCatalog(u.exercise.name) : undefined,
      side: splitSide(u.exercise.name).side,
      gymExcluded: !!u.pde?.skipGyms?.includes(session.gymId),
    })),
    session.skipped,
    session.shown,
  );
  const visible = units.filter((u) => !hidden.has(u.key));
  const hiddenList = units.filter((u) => hidden.has(u.key));
  const skip = (u: Unit) => patch('sessions', session.id, { skipped: [...(session.skipped ?? []).filter((k) => k !== u.key), u.key] });
  const restore = (u: Unit) =>
    patch('sessions', session.id, {
      skipped: (session.skipped ?? []).filter((k) => k !== u.key),
      shown: [...(session.shown ?? []).filter((k) => k !== u.key), u.key],
    });

  // Plan dauerhaft anpassen
  const excludeInGym = async (u: Unit) => {
    if (!u.pde) return;
    await patch('planDayExercises', u.pde.id, { skipGyms: [...(u.pde.skipGyms ?? []).filter((g) => g !== session.gymId), session.gymId] });
    await patch('sessions', session.id, { shown: (session.shown ?? []).filter((k) => k !== u.key) });
  };
  const removeFromPlan = (u: Unit) => u.pde && remove('planDayExercises', u.pde.id);
  const addToPlan = async (u: Unit) => {
    if (!day) return;
    const row = await save('planDayExercises', {
      planDayId: day.id,
      exerciseId: u.exercise.id,
      order: data.pdes.length,
      sets: u.exercise.type === 'time_distance' ? 1 : 3,
      repMin: 8,
      repMax: 12,
    });
    const nextMf = { ...mf, [row.id]: mf[u.key] ?? '' };
    delete nextMf[u.key];
    await patch('sessions', session.id, { order: units.map((x) => (x.key === u.key ? row.id : x.key)), machineFor: nextMf });
  };

  const work = sets.filter((s) => !s.isWarmup);
  const doneSets = work.length;
  const plannedSets = Math.max(
    doneSets,
    visible.reduce((n, u) => n + Math.max(prescriptionOf(u.pde).sets, setsOf(u).filter((s) => !s.isWarmup).length), 0),
  );
  const volume = Math.round(work.filter((s) => !s.excluded).reduce((a, s) => a + (s.weightKg ?? 0) * (s.reps ?? 0), 0));

  const machinesFor = (u?: Unit): GymMachine[] => (u ? machines.filter((m) => m.exerciseId === u.exercise.id) : []);

  // Links/Rechts derselben Übung als eine Kachel (nur wenn beide sichtbar sind)
  const groups: Unit[][] = [];
  const paired = new Set<string>();
  for (const u of visible) {
    if (paired.has(u.key)) continue;
    const { base, side } = splitSide(u.exercise.name);
    const partner = side
      ? visible.find((x) => {
          const o = splitSide(x.exercise.name);
          return x.key !== u.key && !paired.has(x.key) && o.side && o.side !== side && o.base.toLowerCase() === base.toLowerCase();
        })
      : undefined;
    if (partner) {
      const pairUnits = side === 'links' ? [u, partner] : [partner, u];
      pairUnits.forEach((x) => paired.add(x.key));
      groups.push(pairUnits);
    } else groups.push([u]);
  }
  const renderCard = (u: Unit, pair?: 'first' | 'second', group: Unit[] = [u]) => (
          <ExerciseCard
            key={u.key}
            pair={pair}
            onSkip={pair === 'second' ? undefined : () => group.forEach((x) => skip(x))}
            deload={session.deload}
            sessionId={session.id}
            gymId={session.gymId}
            exercise={u.exercise}
            machine={machineOf(u)}
            alternatives={machinesFor(u)}
            prescription={prescriptionOf(u.pde)}
            sets={setsOf(u)}
            onPickMachine={() => setPicking(u)}
            onMove={(d) => move(u, d)}
            onRemove={u.pde ? undefined : () => setOrder(units.filter((x) => x.key !== u.key).map((x) => x.key))}
            plan={
              day
                ? {
                    gymName: gym?.name ?? 'diesem Gym',
                    dayName: day.name,
                    onExcludeGym: u.pde ? () => group.forEach((x) => excludeInGym(x)) : undefined,
                    onRemove: u.pde ? () => group.forEach((x) => removeFromPlan(x)) : undefined,
                    onAdd: u.pde ? undefined : () => group.forEach((x) => addToPlan(x)),
                  }
                : undefined
            }
            slot={
              u.pde?.slotId && setsOf(u).length === 0
                ? {
                    label: slotById(u.pde.slotId)?.label ?? '',
                    options: (slotById(u.pde.slotId)?.alternatives ?? [])
                      .map((id) => data.exercises.get(id))
                      .filter((e): e is Exercise => !!e)
                      .map((e) => ({ exercise: e, inGym: machines.some((m) => m.exerciseId === e.id) || !!e.freeWeight })),
                    onSwap: (id: string) => swapExercise(u, id),
                  }
                : undefined
            }
          />
  );

  return (
    <>
      <PageHeader
        title={day?.name ?? 'Freies Training'}
        back={() => nav('/')}
        right={
          <Button className="px-3" onClick={finish}>
            {session.finishedAt ? 'Fertig' : 'Beenden'}
          </Button>
        }
      />
      <ProgressBar gymName={gym?.name ?? ''} done={doneSets} planned={plannedSets} volume={volume} />
      <TechnikHint />
      {session.deload && (
        <div className="mb-3 flex items-center gap-3 rounded-card bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
          <span className="flex-1">Deload-Woche: weniger Sätze, etwa 10 % leichter. Zählt nicht für die Steigerung.</span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => patch('sessions', session.id, { deload: false })}>
            Normal
          </button>
        </div>
      )}

      <div className="space-y-3">
        {groups.map((g) =>
          g.length === 2 ? (
            <div key={g[0].key} className="rounded-card bg-slate-900">
              {renderCard(g[0], 'first', g)}
              {renderCard(g[1], 'second', g)}
            </div>
          ) : (
            renderCard(g[0])
          ),
        )}
      </div>

      {hiddenList.length > 0 && <HiddenUnits units={hiddenList} reason={(u) => REASON_TEXT(hidden.get(u.key)!)} onRestore={restore} />}
      {day && (
        <button
          type="button"
          className="mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-sm font-semibold text-slate-400"
          onClick={() => nav(`/plan/${day.planId}?gym=${session.gymId}&day=${day.id}`)}
        >
          <ListChecks size={16} /> Plan „{day.name}“ für {gym?.name ?? 'dieses Gym'} bearbeiten
        </button>
      )}

      {data.cardio.length > 0 && (
        <div className="mt-3 space-y-2">
          {data.cardio.map((c) => (
            <CardioRow key={c.id} entry={c} onClick={() => setCardioSheet({ entry: c })} />
          ))}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setAddingExercise(true)}>
          + Übung
        </Button>
        <Button variant="secondary" onClick={() => setCardioSheet({})}>
          + Cardio
        </Button>
      </div>
      <CardioSheet
        open={!!cardioSheet}
        onClose={() => setCardioSheet(null)}
        entry={cardioSheet?.entry}
        sessionId={session.id}
        gymId={session.gymId}
      />
      <button type="button" className="mt-6 w-full py-2 text-sm text-slate-500" onClick={discard}>
        Training verwerfen
      </button>

      <PickMachineModal
        open={!!picking}
        onClose={() => setPicking(null)}
        exercise={picking?.exercise}
        machines={machinesFor(picking ?? undefined)}
        onPick={(mid) => picking && pickMachine(picking, mid)}
        onAddNew={() => {
          setAddingMachine({ unit: picking! });
          setPicking(null);
        }}
      />
      {addingMachine && (
        <AddMachineModal
          gymId={session.gymId}
          open
          exerciseId={addingMachine.unit.exercise.id}
          onClose={() => setAddingMachine(null)}
          onCreated={(m) => pickMachine(addingMachine.unit, m.id)}
        />
      )}
      <AddExerciseModal open={addingExercise} onClose={() => setAddingExercise(false)} machines={machines} exercises={data.exercises} onAdd={addExercise} />
    </>
  );
}

/** Eingeklappte Liste der ausgeblendeten Übungen mit „Zurückholen“ */
function HiddenUnits({ units, reason, onRestore }: { units: Unit[]; reason: (u: Unit) => string; onRestore: (u: Unit) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-4 rounded-card bg-slate-900">
      <button type="button" className="flex w-full items-center justify-between px-4 py-3 text-left" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <EyeOff size={16} className="text-slate-500" /> Ausgeblendet ({units.length})
        </span>
        <ChevronDown size={18} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="divide-y divide-slate-800 border-t border-slate-800">
          {units.map((u) => (
            <li key={u.key} className="flex items-center gap-3 px-4 py-2.5">
              <TechnikTile exercise={u.exercise} />
              <span className="min-w-0 flex-1">
                <ExerciseName name={u.exercise.name} className="block text-sm font-medium" />
                <span className="block text-xs text-slate-500">{reason(u)}</span>
              </span>
              <button type="button" className="shrink-0 text-sm font-semibold text-white" onClick={() => onRestore(u)}>
                Zurückholen
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Fortschritt im Training: Gym, Sätze als Ring, bisheriges Volumen – bewusst ohne Uhr. */
function ProgressBar({ gymName, done, planned, volume }: { gymName: string; done: number; planned: number; volume: number }) {
  const pct = planned ? Math.min(1, done / planned) : 0;
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center gap-3 bg-black/90 px-4 py-2 backdrop-blur">
      <span className="chip max-w-[45%] gap-1 truncate bg-slate-800 px-3 py-1.5 text-sm text-slate-200">
        <MapPin size={14} className="shrink-0" /> <span className="truncate">{gymName}</span>
      </span>
      <span className="flex-1 text-right text-sm text-slate-400">
        <span className="font-bold tabular-nums text-white">{volume.toLocaleString('de-DE')}</span> kg
      </span>
      <span className="flex items-center gap-2">
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden>
          <circle cx="18" cy="18" r={r} fill="none" stroke="#3a3a3c" strokeWidth="4" />
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            stroke={pct >= 1 ? '#34d399' : '#fff'}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${pct * c} ${c}`}
            transform="rotate(-90 18 18)"
          />
        </svg>
        <span className="text-sm">
          <span className="font-bold tabular-nums">
            {done}/{planned}
          </span>{' '}
          <span className="text-slate-400">Sätze</span>
        </span>
      </span>
    </div>
  );
}

function AddExerciseModal({
  open,
  onClose,
  machines,
  exercises,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  machines: GymMachine[];
  exercises: Map<string, Exercise>;
  onAdd: (exerciseId: string, machineId?: string) => void;
}) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const ms = machines
    .filter((m) => !isCardioExercise(exercises.get(m.exerciseId) ?? {}))
    .filter((m) => !t || m.label.toLowerCase().includes(t) || exercises.get(m.exerciseId)?.name.toLowerCase().includes(t))
    .sort((a, b) => {
      const ea = exercises.get(a.exerciseId);
      const eb = exercises.get(b.exerciseId);
      return (ea && eb ? compareExercises(ea, eb) : 0) || a.label.localeCompare(b.label, 'de');
    });
  const free = [...exercises.values()].filter((e) => e.freeWeight && (!t || e.name.toLowerCase().includes(t))).sort(compareExercises);
  return (
    <Modal open={open} onClose={onClose} title="Übung hinzufügen">
      <CleanupHint />
      <input className="input mb-3" placeholder="Suchen" value={q} onChange={(e) => setQ(e.target.value)} />
      <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Geräte in diesem Gym</h3>
      <ul className="mb-3 divide-y divide-slate-800">
        {ms.map((m) => (
          <li key={m.id}>
            <button type="button" className="w-full py-2 text-left text-sm" onClick={() => onAdd(m.exerciseId, m.id)}>
              {m.label} <span className="text-xs text-slate-500">· {exercises.get(m.exerciseId)?.name}</span>
            </button>
          </li>
        ))}
        {!ms.length && <li className="py-2 text-sm text-slate-500">Keine passenden Geräte – im Gym-Tab anlegen.</li>}
      </ul>
      <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Freihantel & Körpergewicht</h3>
      <ul className="divide-y divide-slate-800">
        {free.map((e) => (
          <li key={e.id}>
            <button type="button" className="w-full py-2 text-left text-sm" onClick={() => onAdd(e.id)}>
              {e.name}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
