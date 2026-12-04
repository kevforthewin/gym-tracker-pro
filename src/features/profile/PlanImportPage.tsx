import { tr } from '../../i18n';
import { useMemo, useState } from 'react';
import { ExerciseName } from '../../components/ExerciseName';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, PageHeader } from '../../components/ui';
import { all } from '../../local/db';
import { importSharedPlan, setActivePlan } from '../../local/plans';
import { decodePlan, type SharedPlan } from '../../domain/planShare';
import { slotById } from '../../domain/slots';

/** Geöffneter Plan-Link: Vorschau und übernehmen */
export function PlanImportPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const exercises = useLiveQuery(async () => new Map((await all('exercises')).map((e) => [e.id, e.name])), []);
  const parsed = useMemo((): { plan?: SharedPlan; error?: string } => {
    try {
      return { plan: decodePlan(params.get('d') ?? '') };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [params]);

  if (parsed.error || !parsed.plan)
    return (
      <>
        <PageHeader title={tr('Plan übernehmen')} back={() => nav('/plan')} />
        <EmptyState title={parsed.error ?? tr('Kein Plan im Link.')} />
      </>
    );
  const p = parsed.plan;
  const nameOf = (s: string | undefined, e: string) => slotById(s)?.label ?? exercises?.get(e) ?? p.ex?.find((x) => x.id === e)?.name ?? tr('Unbekannte Übung');

  return (
    <>
      <PageHeader title={p.name} subtitle={tr('Geteilter Plan')} back={() => nav('/plan')} />
      <div className="space-y-3">
        <p className="text-sm text-slate-400">
          {tr('{0} Trainingstage{1}{2}', [
            p.days.length,
            p.perWeek ? tr(' · {0}× pro Woche', [p.perWeek]) : '',
            p.deloadEvery ? tr(' · Deload alle {0} Wochen', [p.deloadEvery]) : '',
          ])}
        </p>
        {p.days.map((d, i) => (
          <Card key={i}>
            <h2 className="mb-1 font-semibold">{d.n}</h2>
            <ul className="space-y-0.5 text-sm text-slate-300">
              {d.x.map((it, k) => (
                <li key={k} className="flex justify-between gap-2">
                  <ExerciseName name={nameOf(it.s, it.e)} />
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {it.k} × {it.a}–{it.b}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        <Button
          className="w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const plan = await importSharedPlan(p);
            // übernommener Plan wird gleich der aktive (auf der Startseite vorausgewählt)
            await setActivePlan(plan.id);
            nav(`/plan/${plan.id}`, { replace: true });
          }}
        >
          {tr('Plan übernehmen')}
        </Button>
        <p className="text-center text-xs text-slate-500">{tr('Wird als eigener Plan angelegt – du kannst ihn danach frei anpassen.')}</p>
      </div>
    </>
  );
}
