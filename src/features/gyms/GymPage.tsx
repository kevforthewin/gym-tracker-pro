import { askConfirm } from '../../components/confirm';
import { useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ExerciseName } from '../../components/ExerciseName';
import { ChevronRight, ExternalLink, Plus } from 'lucide-react';
import { UscPlans } from './UscPlans';
import { MergeGym } from './MergeGym';
import { Duplicates } from './Duplicates';
import { MuscleTile } from '../../components/MuscleIcon';
import { TechnikTile } from '../../components/Technik';
import { MuscleAccordion, SearchField } from '../../components/MuscleAccordion';
import { muscleSections } from '../../domain/exerciseGroups';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Field, Modal, PageHeader, StatRow } from '../../components/ui';
import { all, currentUserId, db, patch, remove, save } from '../../local/db';
import { counted, deviceKeys, gymMachines, linkMachines, unlinkMachine, type MachineView } from '../../local/queries';
import { e1rm } from '../../domain/metrics';
import { fmtNumber } from '../../domain/units';
import type { Split } from '../../model/types';
import { AddMachineModal } from './MachineForm';

export function GymPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const gym = useLiveQuery(() => db.gyms.get(id), [id]);
  const machines = useLiveQuery(() => gymMachines(id), [id]);
  const me = useLiveQuery(currentUserId, []);
  const [adding, setAdding] = useState<false | { split?: Split }>(false);
  const [open, setOpen] = useState<MachineView | null>(null);
  const [q, setQ] = useState('');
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

  const machineRow = (m: MachineView) => {
    const st = stats?.perMachine.get(m.id);
    return (
      <li key={m.id}>
        <button type="button" className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setOpen(m)}>
          {m.exercise ? <TechnikTile exercise={m.exercise} /> : <MuscleTile exerciseId={m.exerciseId} />}
          <span className="min-w-0 flex-1">
            <ExerciseName name={m.label} className="block text-[15px] font-semibold leading-snug" />
            <span className="line-clamp-1 text-xs text-slate-500">
              {m.exercise?.freeWeight ? 'Freihantel' : m.exercise && m.exercise.name.toLowerCase() !== m.label.toLowerCase() ? m.exercise.name : (m.exercise?.muscleGroup ?? '')}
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
          <ChevronRight size={18} className="shrink-0 text-slate-600" />
        </button>
      </li>
    );
  };

  if (gym === undefined) return null;
  if (!gym)
    return (
      <>
        <PageHeader title="Gym" back={() => nav('/plan')} />
        <EmptyState title="Gym nicht gefunden." />
      </>
    );

  const t = q.trim().toLowerCase();
  const sorted = [...(machines ?? [])].sort((a, b) => (a.exercise && b.exercise ? compareExercises(a.exercise, b.exercise) : 0) || a.label.localeCompare(b.label, 'de'));
  const hits = t ? sorted.filter((m) => [m.label, m.exercise?.name, m.exercise?.muscleGroup, m.modelTitle].some((x) => x?.toLowerCase().includes(t))) : [];
  // nach Muskelgruppe gliedern (Reihenfolge wie im Training)
  const sections = muscleSections(sorted.filter((m) => m.exercise).map((m) => ({ ...m.exercise!, machine: m }))).map((sec) => {
    const list = sec.groups.flatMap((g) => g.variants.map((v) => v.exercise.machine));
    return { muscle: sec.muscle, split: sec.split, count: list.length, body: <ul className="divide-y divide-slate-800">{list.map(machineRow)}</ul> };
  });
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

      {machines?.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Hier hast du noch nicht trainiert.">
            <p className="mb-3 text-sm">Geräte musst du nicht erfassen – sie entstehen automatisch, sobald du hier deinen ersten Satz speicherst.</p>
            <Button variant="secondary" onClick={() => setAdding({})}>
              Gerät vorab anlegen
            </Button>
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
          <SearchField value={q} onChange={setQ} placeholder="Gerät oder Übung suchen" />
        </>
      )}

      {!!machines?.length && (
        <div className="mt-1">
          {t ? (
            hits.length ? (
              <ul className="divide-y divide-slate-800">{hits.map(machineRow)}</ul>
            ) : (
              <p className="text-sm text-slate-500">Kein Gerät gefunden.</p>
            )
          ) : (
            <MuscleAccordion sections={sections} unit={['Gerät', 'Geräte']} defaultOpen={sorted.length <= 8} />
          )}
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setAdding({})}>
            <Plus size={18} /> Gerät hinzufügen
          </Button>
        </div>
      )}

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
  // „Gleiches Gerät wie in …“ (nur für dich): Geräte derselben Übung in anderen Gyms
  const link = useLiveQuery(async () => {
    const [machines, gyms, keys] = await Promise.all([all('gymMachines'), all('gyms'), deviceKeys()]);
    const gymName = new Map(gyms.map((g) => [g.id, g.name]));
    const others = machines
      .filter((m) => m.exerciseId === machine.exerciseId && m.gymId !== machine.gymId)
      .map((m) => ({ id: m.id, title: `${gymName.get(m.gymId) ?? 'Gym'} · ${m.label}`, key: keys.get(m.id) }))
      .sort((a, b) => a.title.localeCompare(b.title, 'de'));
    const myKey = keys.get(machine.id);
    return { others, linked: myKey ? others.filter((o) => o.key === myKey) : [] };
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
    <Modal open onClose={onClose} title={machine.label}>
      <div className="space-y-3 text-sm">
        <p className="text-slate-400">{machine.exercise?.name}</p>
        {mine && (
          <Field label="Name im Gym">
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        )}
        {!machine.exercise?.freeWeight && !!link?.others.length && (
          <Field label="Gleiches Gerät wie in … (nur für dich)">
            <select
              className="input"
              value={link.linked[0]?.id ?? ''}
              onChange={async (e) => (e.target.value ? linkMachines(machine.id, e.target.value) : unlinkMachine(machine.id))}
            >
              <option value="">Eigenes Gerät – nicht vergleichen</option>
              {link.others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">Gleiches Gerät: deine Gewichte gelten in beiden Gyms und der Verlauf ist vergleichbar.</span>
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
                if (!(await askConfirm('Gerät entfernen? Deine bisherigen Sätze bleiben erhalten.', { ok: 'Entfernen' }))) return;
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
