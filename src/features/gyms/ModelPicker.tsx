/**
 * Geräteauswahl: erst Hersteller wählen, dann die komplette Liste des Herstellers –
 * nach Bereich gruppiert, Gerätename vorne, Produktlinie hinten, ohne Modellnummern.
 * Alternativ „Ohne Hersteller“: nur die Übung wählen.
 */
import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { MuscleTile } from '../../components/MuscleIcon';
import { useLiveQuery } from 'dexie-react-hooks';
import { all, getMeta, setMeta } from '../../local/db';
import { gymBrands } from '../../local/queries';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { isCardioExercise, type EquipmentModel, type Exercise, type Split } from '../../model/types';

const NONE = '__none__';
const SPLITS: Split[] = ['push', 'pull', 'legs', 'other'];

export interface PickResult {
  exercise: Exercise;
  model?: EquipmentModel;
}

export function ModelPicker({
  onPick,
  preferExerciseId,
  allowNoModel = true,
  split,
  added,
  gymId,
}: {
  onPick: (r: PickResult) => void;
  /** Gym: dessen Hersteller stehen oben und sind vorausgewählt */
  gymId?: string;
  /** passende Übung (z. B. beim Zuordnen eines bestehenden Geräts) – wird oben gezeigt */
  preferExerciseId?: string;
  allowNoModel?: boolean;
  /** nur Geräte/Übungen dieses Bereichs (Push/Pull/Legs) */
  split?: Split;
  /** schon hinzugefügt (Schlüssel `m:<modelId>` bzw. `e:<exerciseId>`) – wird abgehakt */
  added?: Set<string>;
}) {
  const data = useLiveQuery(async () => {
    const [models, mfs, exercises, brands] = await Promise.all([all('equipmentModels'), all('manufacturers'), all('exercises'), gymId ? gymBrands(gymId) : []]);
    const strength = models.filter((m) => m.kind !== 'cardio' && m.exerciseId);
    const withModels = new Set(strength.map((m) => m.manufacturerId));
    const here = brands.map((b) => b.id).filter((id) => withModels.has(id));
    return {
      models: strength,
      manufacturers: mfs.filter((m) => withModels.has(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      exercises: new Map(exercises.map((e) => [e.id, e])),
      here,
    };
  }, [gymId]);
  const [mf, setMfState] = useState('');
  // Vorauswahl: zuletzt gewählter Hersteller, wenn er im Gym steht – sonst der erste Hersteller des Gyms
  useEffect(() => {
    if (!data) return;
    getMeta<string>('lastManufacturer').then((v) =>
      setMfState((cur) => cur || (v && (!data.here.length || data.here.includes(v)) ? v : (data.here[0] ?? v ?? ''))),
    );
  }, [data]);
  const setMf = (v: string) => {
    setMfState(v);
    setMeta('lastManufacturer', v);
  };
  const [line, setLineState] = useState('');
  // zuletzt gewählte Produktlinie je Hersteller merken
  useEffect(() => {
    if (!mf || mf === NONE) return;
    getMeta<Record<string, string>>('lastLine').then((m) => m?.[mf] && setLineState(m[mf]));
  }, [mf]);
  const setLine = (l: string) => {
    setLineState(l);
    getMeta<Record<string, string>>('lastLine').then((m) => setMeta('lastLine', { ...(m ?? {}), [mf]: l }));
  };
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    if (!data || !mf || mf === NONE) return [];
    const t = q.trim().toLowerCase();
    return data.models
      .filter((m) => m.manufacturerId === mf && (!line || m.line === line))
      .filter((m) => !split || data.exercises.get(m.exerciseId!)?.split === split)
      .filter((m) => !t || `${m.name} ${m.line} ${data.exercises.get(m.exerciseId!)?.name}`.toLowerCase().includes(t))
      .sort((a, b) => a.name.localeCompare(b.name, 'en') || (a.line ?? '').localeCompare(b.line ?? ''));
  }, [data, mf, line, q, split]);

  const lines = useMemo(
    () => [...new Set((data?.models ?? []).filter((m) => m.manufacturerId === mf).map((m) => m.line ?? ''))].filter(Boolean).sort(),
    [data, mf],
  );

  const exercisesNoModel = useMemo(() => {
    if (!data || mf !== NONE) return [];
    const t = q.trim().toLowerCase();
    return [...data.exercises.values()]
      .filter((e) => !isCardioExercise(e) && (!split || e.split === split))
      .filter((e) => !t || e.name.toLowerCase().includes(t) || e.muscleGroup?.toLowerCase().includes(t))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [data, mf, q, split]);

  if (!data) return null;
  const exOf = (m: EquipmentModel) => data.exercises.get(m.exerciseId!)!;
  const preferred = preferExerciseId ? list.filter((m) => m.exerciseId === preferExerciseId) : [];

  return (
    <div className="space-y-3">
      {data.here.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">In diesem Gym:</span>
          {data.here.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMf(id);
                setLineState('');
                setQ('');
              }}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${mf === id ? 'bg-white text-black' : 'bg-slate-800 text-slate-200'}`}
            >
              {data.manufacturers.find((m) => m.id === id)?.name ?? id}
            </button>
          ))}
        </div>
      )}
      <select
        className="input"
        aria-label="Hersteller"
        value={mf}
        onChange={(e) => {
          setMf(e.target.value);
          setLineState('');
          setQ('');
        }}
      >
        <option value="">Hersteller wählen …</option>
        {data.here.length > 0 ? (
          <>
            <optgroup label="In diesem Gym">
              {data.here.map((id) => {
                const m = data.manufacturers.find((x) => x.id === id);
                return m ? (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ) : null;
              })}
            </optgroup>
            <optgroup label="Weitere Hersteller">
              {data.manufacturers
                .filter((m) => !data.here.includes(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </optgroup>
          </>
        ) : (
          data.manufacturers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))
        )}
        {allowNoModel && <option value={NONE}>Anderer / unbekannt – nur Übung wählen</option>}
      </select>

      {mf && mf !== NONE && (
        <>
          {lines.length > 1 && (
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {['', ...lines].map((l) => (
                <button
                  key={l || 'all'}
                  type="button"
                  onClick={() => setLine(l)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${line === l ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`}
                >
                  {l || 'Alle'}
                </button>
              ))}
            </div>
          )}
          <input className="input" placeholder="Filtern, z. B. „press“ oder „Latzug“" value={q} onChange={(e) => setQ(e.target.value)} />
          {preferred.length > 0 && (
            <Group title={`Passend zu ${data.exercises.get(preferExerciseId!)?.name}`}>
              {preferred.map((m) => (
                <ModelRow key={m.id} model={m} exercise={exOf(m)} done={added?.has(`m:${m.id}`)} onPick={() => onPick({ exercise: exOf(m), model: m })} />
              ))}
            </Group>
          )}
          {SPLITS.map((s) => {
            const items = list.filter((m) => exOf(m)?.split === s);
            if (!items.length) return null;
            return (
              <Group key={s} title={SPLIT_LABEL[s] === 'Frei' ? 'Rumpf & Sonstiges' : SPLIT_LABEL[s]}>
                {items.map((m) => (
                  <ModelRow key={m.id} model={m} exercise={exOf(m)} done={added?.has(`m:${m.id}`)} onPick={() => onPick({ exercise: exOf(m), model: m })} />
                ))}
              </Group>
            );
          })}
          {list.length === 0 && <p className="text-sm text-slate-500">Nichts gefunden.</p>}
          {allowNoModel && (
            <button type="button" className="w-full py-2 text-sm text-slate-400" onClick={() => setMf(NONE)}>
              Gerät nicht dabei? Nur die Übung wählen ›
            </button>
          )}
        </>
      )}

      {mf === NONE && (
        <>
          <input className="input" placeholder="Übung suchen" value={q} onChange={(e) => setQ(e.target.value)} />
          {SPLITS.map((s) => {
            const items = exercisesNoModel.filter((e) => e.split === s);
            if (!items.length) return null;
            return (
              <Group key={s} title={SPLIT_LABEL[s] === 'Frei' ? 'Rumpf & Sonstiges' : SPLIT_LABEL[s]}>
                {items.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => onPick({ exercise: e })}>
                      <MuscleTile muscle={e.muscleGroup} exerciseId={e.id} />
                      <span className="min-w-0 flex-1">
                        {e.name}
                        <span className="block text-xs text-slate-500">{e.muscleGroup}</span>
                      </span>
                      {added?.has(`e:${e.id}`) && <Check size={18} className="text-emerald-400" />}
                    </button>
                  </li>
                ))}
              </Group>
            );
          })}
        </>
      )}

      {!mf && (
        <p className="text-xs text-slate-500">
          Mit Hersteller und Modell werden deine Werte am gleichen Gerät in anderen Gyms vergleichbar.
        </p>
      )}
    </div>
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

function ModelRow({ model, exercise, onPick, done }: { model: EquipmentModel; exercise?: Exercise; onPick: () => void; done?: boolean }) {
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={onPick}>
        <MuscleTile muscle={exercise?.muscleGroup} exerciseId={exercise?.id} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{model.name}</span>
          <span className="block text-xs text-slate-500">{exercise?.name}</span>
        </span>
        <span className="shrink-0 text-right text-xs text-slate-400">{model.line}</span>
        {done && <Check size={18} className="shrink-0 text-emerald-400" />}
      </button>
    </li>
  );
}
