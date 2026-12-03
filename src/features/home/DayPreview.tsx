/**
 * Vorschau „So läuft dein Training heute in diesem Gym“: Übungen des Plantags, aufgelöst auf die Geräte des Gyms,
 * mit dem letzten Arbeitssatz. Genau diese Zuordnung wird beim Start übernommen.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Repeat2 } from 'lucide-react';
import { splitSide } from '../../domain/exerciseDefaults';
import { TechnikTile } from '../../components/Technik';
import { ExerciseName } from '../../components/ExerciseName';
import { REASON_LABEL } from '../../domain/dayPlan';
import { fmtNumber } from '../../domain/units';
import { all } from '../../local/db';
import { planDayForGym } from '../../local/dayPlan';
import { machineViews } from '../../local/queries';

export function DayPreview({ dayId, gymId, gymName }: { dayId: string; gymId: string; gymName: string }) {
  const data = useLiveQuery(async () => {
    const [items, exercises, machines] = await Promise.all([planDayForGym(dayId, gymId), all('exercises'), all('gymMachines')]);
    const views = new Map((await machineViews(machines.filter((m) => m.gymId === gymId))).map((m) => [m.id, m]));
    return { items, ex: new Map(exercises.map((e) => [e.id, e])), views };
  }, [dayId, gymId]);
  const [open, setOpen] = useState(false);
  if (!data) return null;
  // Links/Rechts derselben Übung als eine Zeile
  const seen = new Set<string>();
  const visible = data.items.filter((i) => {
    if (i.skipped) return false;
    const ex = data.ex.get(i.exerciseId);
    const { base, side } = splitSide(ex?.name ?? '');
    if (!side) return true;
    const k = base.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const paired = (name: string) => {
    const { base, side } = splitSide(name);
    return side &&
      data.items.some((i) => {
        const o = splitSide(data.ex.get(i.exerciseId)?.name ?? '');
        return o.side && o.side !== side && o.base.toLowerCase() === base.toLowerCase();
      })
      ? `${base} (links + rechts)`
      : name;
  };
  // eingeklappt: die ersten drei Übungen, Rest per Tipp
  const shown = open ? visible : visible.slice(0, 3);
  const more = visible.length - shown.length;
  const skipped = data.items.length - visible.length;
  const missing = visible.filter((i) => i.reason === 'missing').length;
  if (!data.items.length) return null;
  return (
    <div className="rounded-2xl bg-black/40 p-3">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Heute in {gymName}</p>
      <ul className="divide-y divide-slate-800/70">
        {shown.map((it) => {
          const ex = data.ex.get(it.exerciseId);
          if (!ex) return null;
          const m = it.machineId ? data.views.get(it.machineId) : undefined;
          // Gerätename nur zeigen, wenn er mehr sagt als der Übungsname; sonst warum diese Übung
          const base = ex.name.toLowerCase().replace(/\s*\(.*\)/, '');
          const label = m && !m.label.toLowerCase().includes(base) && !base.includes(m.label.toLowerCase()) ? m.label : undefined;
          const where = it.machineId === '' ? 'Freihantel' : label || REASON_LABEL[it.reason];
          return (
            <li key={it.id} className="flex items-center gap-3 py-2">
              <TechnikTile exercise={ex} size="sm" />
              <span className="min-w-0 flex-1">
                <ExerciseName name={ex.unilateral ? `${ex.name} (links + rechts)` : paired(ex.name)} className="block text-sm font-semibold leading-snug" />
                {it.reason === 'missing' ? (
                  // „neu hier“ nur, wenn du die Übung schon woanders gemacht hast – beim allerersten Training ist alles neu
                  <span className="block text-xs text-sky-300">{it.last ? 'neu in diesem Gym' : ex.muscleGroup}</span>
                ) : (
                  <span className="block truncate text-xs text-slate-500">
                    {where}
                    {it.reason === 'model-known' && it.knownFrom && <span className="text-emerald-400"> · gleiches Gerät wie in {it.knownFrom}</span>}
                  </span>
                )}
              </span>
              {it.last && (
                <span className="shrink-0 text-right text-xs tabular-nums">
                  <span className="font-semibold text-slate-200">{it.last.w > 0 ? `${fmtNumber(it.last.w)} × ${it.last.r}` : `${it.last.r} Wdh.`}</span>
                  <span className="block text-[10px] text-slate-500">{it.last.sameMachine ? 'zuletzt' : 'zuletzt, anderes Gerät'}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {visible.length > 3 && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 flex w-full items-center justify-center gap-1 py-1.5 text-xs font-semibold text-slate-400">
          {open ? 'Weniger anzeigen' : `${more} weitere ${more === 1 ? 'Übung' : 'Übungen'} anzeigen`}
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {open && (skipped > 0 || missing > 0) && (
        <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
          <Repeat2 size={12} className="mt-0.5 shrink-0" />
          <span>
            {skipped > 0 && `${skipped} Übung${skipped === 1 ? '' : 'en'} hier ausgeblendet. `}
            Übungen tauschst du im Training mit einem Tipp.
          </span>
        </p>
      )}
    </div>
  );
}
