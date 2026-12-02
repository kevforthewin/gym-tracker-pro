import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Field, Modal } from '../../components/ui';
import { MuscleTile } from '../../components/MuscleIcon';
import { ExerciseName } from '../../components/ExerciseName';
import { all, save } from '../../local/db';
import { gymBrands } from '../../local/queries';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { isCardioExercise, type EquipmentModel, type Exercise, type GymMachine, type Split } from '../../model/types';

const SPLITS: Split[] = ['push', 'pull', 'legs', 'other'];
const splitTitle = (s: Split) => (s === 'other' ? 'Rumpf & Sonstiges' : SPLIT_LABEL[s]);

/**
 * Gerät zu einem Gym hinzufügen – Übung zuerst, Hersteller/Modell optional:
 * 1. Übung wählen („Brustpresse“, „Latzug“ …)
 * 2. Optional „Welche Marke?“ – die Hersteller des Gyms stehen als Knöpfe oben, danach nur die Modelle dieser Übung
 * Ohne `onCreated` (Gym-Seite) bleibt die Liste nach dem Hinzufügen offen, um mehrere Geräte nacheinander zu erfassen.
 */
export function AddMachineModal({
  gymId,
  open,
  onClose,
  exerciseId: presetExercise,
  onCreated,
  split,
}: {
  gymId: string;
  open: boolean;
  onClose: () => void;
  /** Vorauswahl, z. B. wenn im Training ein Gerät fehlt */
  exerciseId?: string;
  onCreated?: (m: GymMachine) => void;
  /** nur Übungen dieses Bereichs anzeigen */
  split?: Split;
}) {
  const quick = !onCreated;
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [model, setModel] = useState<EquipmentModel | undefined>();
  const [label, setLabel] = useState('');
  const [step, setStep] = useState('2.5');
  const [added, setAdded] = useState<string[]>([]);
  const exercises = useLiveQuery(() => all('exercises'), []);

  useEffect(() => {
    if (!open) {
      setExercise(null);
      setAdded([]);
    }
  }, [open]);
  // aus dem Training: Übung steht fest → direkt zur Marke
  useEffect(() => {
    if (open && presetExercise && exercises && !exercise) choose(exercises.find((e) => e.id === presetExercise) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetExercise, exercises]);

  const choose = (e: Exercise | null) => {
    setExercise(e);
    setModel(undefined);
    setLabel(e?.name ?? '');
    setStep('2.5');
  };
  const pickModel = (m?: EquipmentModel) => {
    setModel(m);
    if (m?.weightStepKg) setStep(String(m.weightStepKg));
  };

  // kein zweites Gerät anlegen, wenn es im Gym schon dasselbe gibt (gleiche Übung + gleiches Modell bzw. gleicher Name)
  const store = async (exerciseId: string, name: string, stepKg: number, modelId?: string): Promise<GymMachine> => {
    const n = (x: string) => x.trim().toLowerCase();
    const existing = (await all('gymMachines')).find(
      (m) => m.gymId === gymId && m.exerciseId === exerciseId && (modelId ? m.modelId === modelId : !m.modelId && n(m.label) === n(name)),
    );
    return existing ?? save('gymMachines', { gymId, exerciseId, modelId, label: name.trim(), weightStepKg: stepKg });
  };

  const stepKg = Number(step.replace(',', '.'));
  const create = async () => {
    if (!exercise) return;
    const m = await store(exercise.id, label, stepKg, model?.id);
    if (quick) {
      setAdded((a) => [...a, model ? `${exercise.name} · ${model.name}` : exercise.name]);
      setExercise(null);
      return;
    }
    onCreated?.(m);
    onClose();
  };

  const title = exercise ? exercise.name : split ? `Gerät hinzufügen · ${splitTitle(split)}` : 'Gerät hinzufügen';
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {!exercise ? (
        <>
          {added.length > 0 && (
            <p className="mb-3 flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              <Check size={16} /> Hinzugefügt: {added[added.length - 1]}
              {added.length > 1 && <span className="text-emerald-400/70"> (+{added.length - 1})</span>}
            </p>
          )}
          <ExercisePicker gymId={gymId} split={split} preferId={presetExercise} onPick={choose} />
          {quick && added.length > 0 && (
            <div className="sticky bottom-0 -mx-5 mt-3 border-t border-slate-800 bg-slate-900 px-5 pb-1 pt-3">
              <Button className="w-full" onClick={onClose}>
                Fertig
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <BrandModelChooser gymId={gymId} exerciseId={exercise.id} value={model} onChange={pickModel} />
          <Field label="Name im Gym">
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Kleinster Gewichtssprung (kg)">
            <input className="input" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            {!presetExercise && (
              <Button variant="secondary" className="flex-1" onClick={() => setExercise(null)}>
                Zurück
              </Button>
            )}
            <Button className="flex-1" disabled={!label.trim() || !(stepKg > 0)} onClick={create}>
              Hinzufügen
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Übung wählen: nach Bereich gruppiert, mit Suche; was es im Gym schon gibt, ist markiert */
function ExercisePicker({ gymId, split, preferId, onPick }: { gymId: string; split?: Split; preferId?: string; onPick: (e: Exercise) => void }) {
  const data = useLiveQuery(async () => {
    const [exercises, machines] = await Promise.all([all('exercises'), all('gymMachines')]);
    const inGym = new Map<string, number>();
    for (const m of machines) if (m.gymId === gymId) inGym.set(m.exerciseId, (inGym.get(m.exerciseId) ?? 0) + 1);
    return { exercises: exercises.filter((e) => !isCardioExercise(e)), inGym };
  }, [gymId]);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.exercises ?? [])
      .filter((e) => !split || e.split === split)
      .filter((e) => !t || e.name.toLowerCase().includes(t) || e.muscleGroup?.toLowerCase().includes(t))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [data, q, split]);
  if (!data) return null;
  const row = (e: Exercise) => (
    <li key={e.id}>
      <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => onPick(e)}>
        <MuscleTile muscle={e.muscleGroup} exerciseId={e.id} />
        <span className="min-w-0 flex-1">
          <ExerciseName name={e.name} className="block font-medium leading-snug" />
          <span className="block text-xs text-slate-500">
            {e.muscleGroup}
            {data.inGym.get(e.id) ? ` · schon ${data.inGym.get(e.id)}× hier` : ''}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-slate-600" />
      </button>
    </li>
  );
  const prefer = preferId ? list.filter((e) => e.id === preferId) : [];
  return (
    <div className="space-y-3">
      <CleanupHint />
      <input className="input" placeholder="Übung suchen, z. B. „Latzug“ oder „Brust“" value={q} onChange={(e) => setQ(e.target.value)} />
      {prefer.length > 0 && <Group title="Passend">{prefer.map(row)}</Group>}
      {SPLITS.map((s) => {
        const items = list.filter((e) => e.split === s);
        return items.length ? (
          <Group key={s} title={splitTitle(s)}>
            {items.map(row)}
          </Group>
        ) : null;
      })}
      {list.length === 0 && <p className="text-sm text-slate-500">Keine Übung gefunden.</p>}
    </div>
  );
}

/**
 * „Welche Marke?“ für eine Übung: Hersteller des Gyms als Knöpfe, weitere über „Andere Marke“,
 * danach nur die Modelle dieser Übung. Alles optional – „Ohne Marke“ ist jederzeit möglich.
 */
export function BrandModelChooser({
  gymId,
  exerciseId,
  value,
  onChange,
}: {
  gymId: string;
  exerciseId: string;
  value?: EquipmentModel;
  onChange: (m?: EquipmentModel) => void;
}) {
  const data = useLiveQuery(async () => {
    const [models, mfs, brands] = await Promise.all([all('equipmentModels'), all('manufacturers'), gymBrands(gymId)]);
    const forEx = models.filter((m) => m.exerciseId === exerciseId);
    const mfIds = new Set(forEx.map((m) => m.manufacturerId));
    const here = brands.map((b) => b.id);
    return {
      forEx,
      here: here.filter((id) => mfIds.has(id)),
      others: mfs.filter((m) => mfIds.has(m.id) && !here.includes(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      name: new Map(mfs.map((m) => [m.id, m.name])),
    };
  }, [gymId, exerciseId]);
  const [brand, setBrand] = useState<string>('');
  useEffect(() => {
    if (value) setBrand(value.manufacturerId);
  }, [value]);
  if (!data) return null;
  const models = data.forEx.filter((m) => m.manufacturerId === brand).sort((a, b) => (a.line ?? '').localeCompare(b.line ?? '') || a.name.localeCompare(b.name));
  const chip = (id: string) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setBrand(id);
        const ms = data.forEx.filter((m) => m.manufacturerId === id);
        onChange(ms.length === 1 ? ms[0] : undefined);
      }}
      className={`rounded-full px-3.5 py-2 text-sm font-semibold ${brand === id ? 'bg-white text-black' : 'bg-slate-800 text-slate-200'}`}
    >
      {data.name.get(id)}
    </button>
  );
  if (!data.forEx.length) return <p className="text-sm text-slate-500">Für diese Übung sind noch keine Herstellermodelle hinterlegt.</p>;
  return (
    <section>
      <h3 className="label">Welche Marke? (optional)</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {data.here.map(chip)}
        {data.others.length > 0 && (
          <select
            className={`input w-auto py-2 text-sm ${brand && !data.here.includes(brand) ? 'border-white' : ''}`}
            value={brand && !data.here.includes(brand) ? brand : ''}
            onChange={(e) => {
              setBrand(e.target.value);
              const ms = data.forEx.filter((m) => m.manufacturerId === e.target.value);
              onChange(ms.length === 1 ? ms[0] : undefined);
            }}
          >
            <option value="">{data.here.length ? 'Andere Marke …' : 'Marke wählen …'}</option>
            {data.others.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => {
            setBrand('');
            onChange(undefined);
          }}
          className={`rounded-full px-3.5 py-2 text-sm ${!brand ? 'bg-slate-700 font-semibold text-white' : 'text-slate-400'}`}
        >
          Ohne Marke
        </button>
      </div>
      {brand && models.length > 1 && (
        <ul className="mt-2 divide-y divide-slate-800 rounded-2xl bg-slate-800/50">
          {models.map((m) => (
            <li key={m.id}>
              <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => onChange(m)}>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{m.name}</span>
                  <span className="block text-xs text-slate-500">{m.line}</span>
                </span>
                {value?.id === m.id && <Check size={18} className="shrink-0 text-emerald-400" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value && models.length <= 1 && (
        <p className="mt-2 text-xs text-slate-400">
          Modell: {value.name}
          {value.line ? ` · ${value.line}` : ''}
        </p>
      )}
      <p className="mt-1.5 text-[11px] text-slate-500">Mit Modell werden deine Gewichte am gleichen Gerät in anderen Gyms vergleichbar.</p>
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="label">{title}</h3>
      <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/50">{children}</ul>
    </section>
  );
}
