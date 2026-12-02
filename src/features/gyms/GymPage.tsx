import { askConfirm } from '../../components/confirm';
import { useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ExerciseName } from '../../components/ExerciseName';
import { ChevronRight, ExternalLink, Plus, X } from 'lucide-react';
import { UscPlans } from './UscPlans';
import { MergeGym } from './MergeGym';
import { Duplicates } from './Duplicates';
import { MuscleTile } from '../../components/MuscleIcon';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, EmptyState, Field, Modal, PageHeader, Segmented, StatRow } from '../../components/ui';
import { all, currentUserId, db, patch, remove, save } from '../../local/db';
import { counted, gymBrands, gymMachines, type MachineView } from '../../local/queries';
import { e1rm } from '../../domain/metrics';
import { fmtNumber } from '../../domain/units';
import { SPLIT_LABEL } from '../../domain/dashboard';
import type { Split } from '../../model/types';
import { AddMachineModal, BrandModelChooser } from './MachineForm';

const SPLIT_ORDER: Split[] = ['push', 'pull', 'legs', 'other'];

export function GymPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const gym = useLiveQuery(() => db.gyms.get(id), [id]);
  const machines = useLiveQuery(() => gymMachines(id), [id]);
  const me = useLiveQuery(currentUserId, []);
  const [adding, setAdding] = useState<false | { split?: Split }>(false);
  const [open, setOpen] = useState<MachineView | null>(null);
  const [sort, setSort] = useState<'split' | 'exercise' | 'az'>('split');
  const stats = useLiveQuery(async () => {
    const sessions = (await db.sessions.where('gymId').equals(id).toArray()).filter((s) => !s.deletedAt);
    const machineIds = new Set((await db.gymMachines.where('gymId').equals(id).toArray()).map((m) => m.id));
    const perMachine = new Map<string, { best: { w: number; r: number; v: number }; last: number }>();
    for (const st of (await db.sets.toArray()).filter((x) => counted(x) && x.machineId && machineIds.has(x.machineId))) {
      const cur = perMachine.get(st.machineId!) ?? {
        best: { w: 0, r: 0, v: -1 },
        last: 0,
      };
      const v = e1rm(st.weightKg ?? 0, st.reps ?? 0);
      if (v > cur.best.v) cur.best = { w: st.weightKg ?? 0, r: st.reps ?? 0, v };
      cur.last = Math.max(cur.last, st.createdAt);
      perMachine.set(st.machineId!, cur);
    }
    return {
      visits: sessions.length,
      last: Math.max(0, ...sessions.map((x) => x.startedAt)),
      perMachine,
    };
  }, [id]);

  if (gym === undefined) return null;
  if (!gym)
    return (
      <>
        <PageHeader title="Gym" back={() => nav('/plan')} />
        <EmptyState title="Gym nicht gefunden." />
      </>
    );

  const sorted = [...(machines ?? [])].sort((a, b) =>
    sort === 'az' ? a.label.localeCompare(b.label, 'de') : (a.exercise && b.exercise ? compareExercises(a.exercise, b.exercise) : 0) || a.label.localeCompare(b.label, 'de'),
  );
  const groups =
    sort === 'split'
      ? SPLIT_ORDER.map((s) => ({
          key: s,
          title: s === 'other' ? 'Rumpf & Sonstiges' : SPLIT_LABEL[s],
          items: sorted.filter((m) => (m.exercise?.split ?? 'other') === s),
        }))
      : sort === 'exercise'
        ? [...new Set(sorted.map((m) => m.exercise?.name ?? '?'))]
            .sort((a, b) => a.localeCompare(b, 'de'))
            .map((n) => ({
              key: n,
              title: n,
              items: sorted.filter((m) => (m.exercise?.name ?? '?') === n),
            }))
        : [{ key: 'az', title: '', items: sorted }];
  const lastVisit = stats?.last ? relDay(stats.last, true) : '—';
  const leave = async () => {
    if (!(await askConfirm(`„${gym.name}“ aus deinen Gyms entfernen? Deine Trainings bleiben erhalten.`, { ok: 'Entfernen' }))) return;
    for (const l of (await all('userGyms')).filter((l) => l.gymId === id)) await remove('userGyms', l.id);
    nav('/plan');
  };

  return (
    <>
      <PageHeader
        title={gym.name}
        subtitle={
          <>
            {[gym.address, gym.district, gym.city].filter(Boolean).join(' · ')}
            {gym.uscPlans && (
              <span className="mt-1.5 flex flex-wrap items-center gap-2">
                <UscPlans plans={gym.uscPlans} />
                {gym.sourceUrl && (
                  <a href={gym.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-xs text-slate-400 underline">
                    bei USC ansehen <ExternalLink size={11} />
                  </a>
                )}
              </span>
            )}
          </>
        }
        back={() => nav('/plan')}
        right={!!machines?.length && <Button onClick={() => setAdding({})}>+ Gerät</Button>}
      />
      <StatRow
        items={[
          { label: 'Besuche', value: stats?.visits ?? 0 },
          { label: 'Letzter Besuch', value: lastVisit },
          {
            label: 'Geräte',
            value: machines?.filter((m) => !m.exercise?.freeWeight).length ?? 0,
          },
        ]}
      />

      {id && <GymBrands gymId={id} brands={gym.brands ?? []} />}

      {machines?.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Noch keine Geräte erfasst.">
            <p className="mb-3 text-sm">Was du hier anlegst, sehen auch andere Mitglieder dieses Gyms.</p>
            <Button onClick={() => setAdding({})}>Erstes Gerät hinzufügen</Button>
          </EmptyState>
        </div>
      ) : (
        <>
          <h2 className="section-title">Geräte</h2>
          {id && (
            <div className="mb-3">
              <Duplicates gymId={id} />
            </div>
          )}
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { value: 'split', label: 'Bereich' },
              { value: 'exercise', label: 'Übung' },
              { value: 'az', label: 'A–Z' },
            ]}
          />
        </>
      )}

      <div className="mt-4 space-y-5">
        {groups
          .filter((g) => g.items.length || (sort === 'split' && machines?.length))
          .map((g) => (
            <section key={g.key}>
              {g.title && (
                <h3 className="mb-2 text-base font-semibold">
                  {g.title} <span className="font-normal text-slate-500">{g.items.length}</span>
                </h3>
              )}
              <Card className="divide-y divide-slate-800 p-0">
                {g.items.map((m) => {
                  const st = stats?.perMachine.get(m.id);
                  return (
                    <button key={m.id} type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(m)}>
                      <MuscleTile muscle={m.exercise?.muscleGroup} exerciseId={m.exerciseId} />
                      <span className="min-w-0 flex-1">
                        <ExerciseName name={m.label} className="block font-semibold leading-snug" />
                        <span className="line-clamp-2 text-xs text-slate-500">
                          {m.modelTitle ?? (m.exercise?.freeWeight ? 'Freihantel' : `${m.exercise?.name ?? ''} · ohne Modell`)}
                        </span>
                      </span>
                      {st && st.best.v > 0 && (
                        <span className="shrink-0 text-right text-sm">
                          <span className="font-semibold tabular-nums">
                            <span className="text-best">✦</span> {fmtNumber(st.best.w)} × {st.best.r}
                          </span>
                          <span className="block text-xs text-slate-500">{relDay(st.last)}</span>
                        </span>
                      )}
                      <ChevronRight size={18} className="text-slate-600" />
                    </button>
                  );
                })}
                {sort === 'split' && (
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-300 active:bg-slate-800"
                    onClick={() => setAdding({ split: g.key as Split })}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-600">
                      <Plus size={18} />
                    </span>
                    Gerät zu {g.title} hinzufügen
                  </button>
                )}
              </Card>
            </section>
          ))}
      </div>

      {gym.createdBy && gym.createdBy === me && !gym.uscPlans && <MergeGym gym={gym} />}

      <button type="button" className="mt-8 w-full py-2 pb-16 text-sm text-slate-500" onClick={leave}>
        Gym aus meiner Liste entfernen
      </button>

      <AddMachineModal gymId={id} open={!!adding} split={adding ? adding.split : undefined} onClose={() => setAdding(false)} />

      {open && <MachineModal machine={open} mine={open.createdBy === me} onClose={() => setOpen(null)} />}
    </>
  );
}

function MachineModal({ machine, mine, onClose }: { machine: MachineView; mine: boolean; onClose: () => void }) {
  const note = useLiveQuery(async () => (await all('machineNotes')).find((n) => n.machineId === machine.id), [machine.id]);
  const [text, setText] = useState<string | null>(null);
  const [step, setStep] = useState(String(machine.weightStepKg));
  const [label, setLabel] = useState(machine.label);
  const [choosing, setChoosing] = useState(false);
  const current = useLiveQuery(async () => {
    const m = await db.gymMachines.get(machine.id);
    const model = m?.modelId ? await db.equipmentModels.get(m.modelId) : undefined;
    const mf = model ? await db.manufacturers.get(model.manufacturerId) : undefined;
    return { model, mf };
  }, [machine.id]);
  const value = text ?? note?.note ?? '';

  const saveAll = async () => {
    if (text !== null) {
      if (note) await patch('machineNotes', note.id, { note: text });
      else if (text.trim()) await save('machineNotes', { machineId: machine.id, note: text });
    }
    const s = Number(step.replace(',', '.'));
    if (mine && s > 0 && s !== machine.weightStepKg) await patch('gymMachines', machine.id, { weightStepKg: s });
    if (mine && label.trim() && label.trim() !== machine.label) await patch('gymMachines', machine.id, { label: label.trim() });
    onClose();
  };

  return (
    <>
      <Modal open={choosing} onClose={() => setChoosing(false)} title="Modell zuordnen">
        <BrandModelChooser
          gymId={machine.gymId}
          exerciseId={machine.exerciseId}
          value={current?.model}
          onChange={async (model) => {
            if (model) {
              await patch('gymMachines', machine.id, { modelId: model.id });
              setChoosing(false);
            }
          }}
        />
        {current?.model && (
          <button
            type="button"
            className="mt-3 w-full py-2 text-sm text-slate-400"
            onClick={async () => {
              await patch('gymMachines', machine.id, { modelId: undefined });
              setChoosing(false);
            }}
          >
            Modell entfernen
          </button>
        )}
      </Modal>
      <Modal open={!choosing} onClose={onClose} title={machine.label}>
        <div className="space-y-3 text-sm">
          <p className="text-slate-400">{machine.exercise?.name}</p>
          <div className="flex items-center gap-3 rounded-2xl bg-slate-800/60 px-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="label mb-0">Modell</span>
              {current?.model ? (
                <>
                  <span className="block font-medium text-slate-100">{current.model.name}</span>
                  <span className="block text-xs text-slate-500">{[current.mf?.name, current.model.line].filter(Boolean).join(' ')}</span>
                </>
              ) : (
                <span className="block text-slate-400">Kein Modell hinterlegt</span>
              )}
            </span>
            {mine && (
              <Button variant="secondary" className="min-h-9 px-3 py-1 text-sm" onClick={() => setChoosing(true)}>
                {current?.model ? 'Ändern' : 'Zuordnen'}
              </Button>
            )}
          </div>
          {mine && (
            <Field label="Name im Gym">
              <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
          )}
          <Field label="Meine Einstellungen (privat)">
            <textarea className="input" rows={2} placeholder="z. B. Sitz 4, Polster 2" value={value} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Field label="Gewichtssprung (kg)">
            <input className="input" inputMode="decimal" disabled={!mine} value={step} onChange={(e) => setStep(e.target.value)} />
          </Field>
          {!mine && <p className="text-xs text-slate-500">Von einem anderen Mitglied angelegt – nur der Ersteller kann es ändern.</p>}
          <div className="flex gap-2">
            {mine && (
              <Button
                variant="danger"
                onClick={async () => {
                  if (!(await askConfirm('Gerät für alle entfernen? Deine bisherigen Sätze bleiben erhalten.', { ok: 'Entfernen' }))) return;
                  await remove('gymMachines', machine.id);
                  onClose();
                }}
              >
                Löschen
              </Button>
            )}
            <Button className="flex-1" onClick={saveAll}>
              Speichern
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function relDay(ts: number, short = false): string {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000);
  if (d <= 0) return 'Heute';
  if (d === 1) return 'Gestern';
  if (d < 7) return short ? `vor ${d} T.` : `vor ${d} Tagen`;
  return new Date(ts).toLocaleDateString('de-DE', {
    day: 'numeric',
    month: 'short',
  });
}

/** Hersteller in diesem Gym: hinterlegt (antippen entfernt) oder aus erfassten Geräten erkannt (antippen bestätigt) */
function GymBrands({ gymId, brands }: { gymId: string; brands: string[] }) {
  const data = useLiveQuery(
    async () => ({
      list: await gymBrands(gymId),
      mfs: await all('manufacturers'),
    }),
    [gymId, brands.join()],
  );
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  const name = (id: string) => data.mfs.find((m) => m.id === id)?.name ?? id;
  const setBrands = (next: string[]) => patch('gyms', gymId, { brands: next });
  const others = data.mfs.filter((m) => !data.list.some((b) => b.id === m.id)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <section className="mt-4">
      <h2 className="label mb-1.5">Gerätehersteller hier</h2>
      <div className="flex flex-wrap items-center gap-1.5">
        {data.list.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setBrands(b.manual ? brands.filter((x) => x !== b.id) : [...brands, b.id])}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold ${b.manual ? 'bg-white text-black' : 'border border-dashed border-slate-600 text-slate-300'}`}
            title={b.manual ? 'Antippen entfernt den Hersteller' : 'Aus erfassten Geräten erkannt – antippen bestätigt'}
          >
            {name(b.id)}
            {b.machines > 0 && <span className={b.manual ? 'text-slate-500' : 'text-slate-500'}>{b.machines}</span>}
            {b.manual ? <X size={13} /> : <Plus size={13} />}
          </button>
        ))}
        {adding ? (
          <select
            className="input w-auto py-1.5 text-sm"
            autoFocus
            value=""
            onBlur={() => setAdding(false)}
            onChange={(e) => {
              if (e.target.value) setBrands([...brands, e.target.value]);
              setAdding(false);
            }}
          >
            <option value="">Hersteller wählen …</option>
            {others.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-300">
            + Hersteller
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {data.list.length ? 'Beim Erfassen von Geräten stehen diese Hersteller oben.' : 'Welche Marken stehen hier? Dann findest du Geräte schneller.'}
      </p>
    </section>
  );
}
