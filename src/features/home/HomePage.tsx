import { tr } from '../../i18n';
import { LOCALE } from '../../i18n';
import { HealthNotice } from '../legal/HealthNotice';
import { useEffect, useState } from 'react';
import { ChevronDown, Footprints, HeartPulse, MapPin } from 'lucide-react';
import { Chip } from '../../components/MuscleAccordion';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, EmptyState, PageHeader } from '../../components/ui';
import { all, getMeta, save, setMeta } from '../../local/db';
import { myGyms } from '../../local/queries';
import { weekStart } from '../../domain/insights';
import { isoOf } from '../../domain/dashboard';
import { CardioSheet } from '../cardio/CardioSheet';
import { deloadState, setDeloadThisWeek, suggestNextDay } from '../../local/plans';
import { DemoBanner, Tour, useFirstRunTour } from '../../demo/Tour';
import { SyncBadge } from '../profile/SyncBadge';
import { DayPreview } from './DayPreview';
import { DayIcon, dayKind } from '../../components/DayIcon';
import { shortGymName } from '../../domain/gymName';
import type { Gym } from '../../model/types';
import { sessionMappingFor } from '../../local/dayPlan';

export function HomePage() {
  const nav = useNavigate();
  const gyms = useLiveQuery(myGyms, []);
  const days = useLiveQuery(async () => {
    const [plans, days] = await Promise.all([all('plans'), all('planDays')]);
    const pm = new Map(plans.map((p) => [p.id, p]));
    return days
      .filter((d) => pm.has(d.planId))
      .sort((a, b) => pm.get(a.planId)!.order - pm.get(b.planId)!.order || a.order - b.order)
      .map((d) => ({ ...d, planName: pm.get(d.planId)!.name }));
  }, []);
  const sessions = useLiveQuery(async () => (await all('sessions')).sort((a, b) => b.startedAt - a.startedAt), []);
  const cardio = useLiveQuery(() => all('cardio'), []);
  const deload = useLiveQuery(() => deloadState(), []);
  const [cardioOpen, setCardioOpen] = useState(false);
  const names = useLiveQuery(async () => {
    const [g, d] = await Promise.all([all('gyms'), all('planDays')]);
    return { gym: new Map(g.map((x) => [x.id, x.name])), day: new Map(d.map((x) => [x.id, x.name])) };
  }, []);

  const firstRun = useFirstRunTour();
  const [tourDone, setTourDone] = useState(false);
  const [gymId, setGymId] = useState('');
  const [dayId, setDayId] = useState('');
  const [nextDayId, setNextDayId] = useState<string | undefined>();
  useEffect(() => {
    (async () => {
      const v = await getMeta<{ gymId: string; dayId: string }>('lastStart');
      const next = await suggestNextDay();
      setNextDayId(next);
      setDayId(next ?? v?.dayId ?? '');
    })();
  }, []);

  const active = sessions?.find((s) => !s.finishedAt && Date.now() - s.startedAt < 6 * 3600_000);
  // vorausgewählt: Gym des letzten Trainings (bis du selbst eins wählst)
  const lastGym = sessions?.find((x) => gyms?.some((g) => g.id === x.gymId))?.gymId;
  const validGym = gyms?.some((g) => g.id === gymId) ? gymId : (lastGym ?? gyms?.[0]?.id ?? '');

  const start = async () => {
    const deload = (await deloadState()).active;
    // Vorschlag aus der Vorschau übernehmen: Übung je Bewegungsplatz und Gerät je Übung
    const mapping = dayId ? await sessionMappingFor(dayId, validGym) : {};
    const s = await save('sessions', { gymId: validGym, planDayId: dayId || undefined, startedAt: Date.now(), deload: deload || undefined, ...mapping });
    await setMeta('lastStart', { gymId: validGym, dayId });
    nav(`/session/${s.id}`);
  };

  if (firstRun && !tourDone && gyms?.length === 0) return <Tour onDone={() => setTourDone(true)} />;

  const ws = weekStart(Date.now());
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(ws);
    d.setDate(d.getDate() + i);
    const from = d.getTime();
    const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const iso = isoOf(from);
    const done = sessions?.filter((x) => x.startedAt >= from && x.startedAt < to) ?? [];
    return {
      d,
      trained: done.length > 0,
      // Art des Trainings (bei zwei an einem Tag: das erste)
      dayName: done.length ? names?.day.get(done[done.length - 1].planDayId ?? '') : undefined,
      cardio: !!cardio?.some((c) => c.date === iso),
      today: d.toDateString() === new Date().toDateString(),
    };
  });
  // Legende: welche Trainingsarten diese Woche dabei waren (je Art einmal, Hantel = frei ohne Erklärung)
  const legend = [...new Map(week.filter((w) => w.trained && dayKind(w.dayName) !== 'free').map((w) => [dayKind(w.dayName), w.dayName!])).values()];
  const weekStartIso = isoOf(ws);
  const thisWeek = sessions?.filter((x) => x.startedAt >= ws).length ?? 0;
  const cardioWeek = cardio?.filter((c) => c.date >= weekStartIso) ?? [];
  const cardioMin = Math.round(cardioWeek.reduce((a, c) => a + c.durationMin, 0));

  return (
    <>
      <PageHeader title={tr('Training')} subtitle={new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })} right={<SyncBadge />} />
      <DemoBanner />
      <HealthNotice />
      {deload?.active && (
        <div className="mb-4 flex items-center gap-3 rounded-card bg-sky-500/10 px-4 py-3 text-sm">
          <span className="flex-1 text-sky-200">
            <span className="block font-semibold text-white">{tr('Deload-Woche')}</span>
            {tr('Diese Woche leichter trainieren: weniger Sätze, etwa 10 % weniger Gewicht.')}
          </span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => setDeloadThisWeek(false)}>
            {tr('Normal trainieren')}
          </button>
        </div>
      )}
      {active && (
        <Link to={`/session/${active.id}`} className="mb-4 block rounded-card bg-emerald-500 p-4 font-semibold text-black">
          {tr('▶ Laufendes Training fortsetzen · {0}', [names?.day.get(active.planDayId ?? '') ?? tr('Freies Training')])}
        </Link>
      )}
      <section className="mb-4 rounded-card bg-slate-900 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">{tr('Diese Woche')}</h2>
          <span className="text-sm text-slate-500">
            {thisWeek} {thisWeek === 1 ? tr('Training') : tr('Trainings')}
            {cardioWeek.length > 0 && ` · ${cardioMin} min Cardio`}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {week.map(({ d, trained, dayName, cardio: c, today }) => (
            <div key={d.toISOString()} className={`rounded-2xl py-1.5 ${today ? 'bg-white text-black' : ''}`}>
              <p className={`text-[10px] font-semibold uppercase ${today ? '' : 'text-slate-500'}`}>{d.toLocaleDateString(LOCALE, { weekday: 'short' }).slice(0, 2)}</p>
              <p className="text-base font-bold tabular-nums">{d.getDate()}</p>
              <span
                title={trained ? (dayName ?? tr('Freies Training')) : undefined}
                className={`relative mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                  trained ? (today ? 'bg-black text-white' : 'bg-white text-black') : c ? 'bg-best text-black' : today ? 'border-2 border-black/20' : 'border-2 border-slate-800'
                }`}
              >
                {trained ? <DayIcon name={dayName} size={14} strokeWidth={2.2} /> : c ? <Footprints size={14} strokeWidth={2.2} /> : null}
                {trained && c && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-black bg-best" />}
              </span>
            </div>
          ))}
        </div>
        {legend.length > 0 && (
          <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {legend.map((n) => (
              <span key={n} className="flex items-center gap-1">
                <DayIcon name={n} size={12} strokeWidth={2.2} /> {n}
              </span>
            ))}
          </p>
        )}
      </section>

      {gyms && gyms.length === 0 ? (
        <EmptyState title={tr('Willkommen!')}>
          <p className="mb-3 text-sm">{tr('Drei kurze Fragen – dann steht dein Plan, passend zu deinem Gym.')}</p>
          <Button onClick={() => nav('/setup')}>{tr('Plan einrichten')}</Button>
        </EmptyState>
      ) : (
        <>
          <Card className="space-y-4">
            <div>
              <span className="label">{tr('Wo trainierst du heute?')}</span>
              {gyms && <GymPicker gyms={gyms} lastVisit={new Map([...(sessions ?? [])].reverse().map((x) => [x.gymId, x.startedAt]))} value={validGym} onChange={setGymId} />}
            </div>
            <div>
              <span className="label">{tr('Was steht an?')}</span>
              <div className="flex flex-wrap gap-2">
                {days?.map((d) => (
                  <Chip key={d.id} on={d.id === dayId} onClick={() => setDayId(d.id)}>
                    {d.name}
                    {(days?.filter((x) => x.planId !== d.planId).length ?? 0) > 0 && <span className="font-normal opacity-60">{d.planName}</span>}
                    {d.id === nextDayId && <span className={`h-1.5 w-1.5 rounded-full ${d.id === dayId ? 'bg-emerald-600' : 'bg-emerald-400'}`} aria-label={tr('als Nächstes')} />}
                  </Chip>
                ))}
                <Chip on={!dayId} onClick={() => setDayId('')}>
                  {tr('Frei')}
                </Chip>
              </div>
              {nextDayId && (
                <p className="mt-1.5 text-xs text-slate-500">
                  <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
                  {tr('als Nächstes laut Plan')}
                </p>
              )}
            </div>
            {dayId && validGym && days?.some((d) => d.id === dayId) && (
              <DayPreview
                dayId={dayId}
                gymId={validGym}
                gymName={(() => {
                  const g = gyms?.find((x) => x.id === validGym);
                  return g ? shortGymName(g) : '';
                })()}
              />
            )}
            <Button className="w-full" disabled={!validGym} onClick={start}>
              {tr('{0} starten', [days?.find((d) => d.id === dayId)?.name ?? tr('Freies Training')])}
            </Button>
            {!days?.length && (
              <Link to="/setup" className="block rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                <span className="block font-semibold text-white">{tr('Noch kein Plan?')}</span>
                {tr('Drei Fragen, dann steht er – passend zu deinem Gym ›')}
              </Link>
            )}
          </Card>
          <button type="button" className="mt-3 flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-slate-400" onClick={() => setCardioOpen(true)}>
            <HeartPulse size={16} strokeWidth={2} /> {tr('Nur Cardio eintragen')}
          </button>
        </>
      )}

      <CardioSheet open={cardioOpen} onClose={() => setCardioOpen(false)} />
    </>
  );
}

/** Gym-Auswahl als Dropdown (native Auswahl), sortiert nach letztem Besuch, vorausgewählt: zuletzt genutztes Gym */
function GymPicker({ gyms, lastVisit, value, onChange }: { gyms: Gym[]; lastVisit: Map<string, number>; value: string; onChange: (id: string) => void }) {
  const current = gyms.find((g) => g.id === value);
  // zuletzt besuchte Gyms zuerst, nie besuchte alphabetisch dahinter
  const sorted = [...gyms].sort((a, b) => (lastVisit.get(b.id) ?? 0) - (lastVisit.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'de'));
  return (
    <label className="relative flex h-12 w-full cursor-pointer items-center gap-2 rounded-2xl bg-slate-800 px-4 text-base font-semibold">
      <MapPin size={18} className="shrink-0 text-slate-400" />
      <span className="min-w-0 flex-1 truncate">{current ? shortGymName(current) : tr('Gym wählen')}</span>
      <ChevronDown size={18} className="shrink-0 text-slate-400" />
      <select aria-label={tr('Gym wählen')} className="absolute inset-0 cursor-pointer opacity-0" value={value} onChange={(e) => onChange(e.target.value)}>
        {sorted.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}
