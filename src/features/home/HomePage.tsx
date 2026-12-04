import { useEffect, useState } from 'react';
import { ChevronDown, Dumbbell, Footprints, HeartPulse, MapPin } from 'lucide-react';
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
import { shortGymName } from '../../domain/gymName';
import type { Gym, Session } from '../../model/types';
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
      if (v) setGymId(v.gymId);
      setNextDayId(next);
      setDayId(next ?? v?.dayId ?? '');
    })();
  }, []);

  const active = sessions?.find((s) => !s.finishedAt && Date.now() - s.startedAt < 6 * 3600_000);
  const validGym = gyms?.some((g) => g.id === gymId) ? gymId : (gyms?.[0]?.id ?? '');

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
    return {
      d,
      trained: !!sessions?.some((x) => x.startedAt >= from && x.startedAt < to),
      cardio: !!cardio?.some((c) => c.date === iso),
      today: d.toDateString() === new Date().toDateString(),
    };
  });
  const weekStartIso = isoOf(ws);
  const thisWeek = sessions?.filter((x) => x.startedAt >= ws).length ?? 0;
  const cardioWeek = cardio?.filter((c) => c.date >= weekStartIso) ?? [];
  const cardioMin = Math.round(cardioWeek.reduce((a, c) => a + c.durationMin, 0));

  return (
    <>
      <PageHeader title="Training" subtitle={new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })} right={<SyncBadge />} />
      <DemoBanner />
      {deload?.active && (
        <div className="mb-4 flex items-center gap-3 rounded-card bg-sky-500/10 px-4 py-3 text-sm">
          <span className="flex-1 text-sky-200">
            <span className="block font-semibold text-white">Deload-Woche</span>
            Diese Woche leichter trainieren: weniger Sätze, etwa 10 % weniger Gewicht.
          </span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => setDeloadThisWeek(false)}>
            Normal trainieren
          </button>
        </div>
      )}
      {active && (
        <Link to={`/session/${active.id}`} className="mb-4 block rounded-card bg-emerald-500 p-4 font-semibold text-black">
          ▶ Laufendes Training fortsetzen · {names?.day.get(active.planDayId ?? '') ?? 'Freies Training'}
        </Link>
      )}
      <section className="mb-4 rounded-card bg-slate-900 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">Diese Woche</h2>
          <span className="text-sm text-slate-500">
            {thisWeek} {thisWeek === 1 ? 'Training' : 'Trainings'}
            {cardioWeek.length > 0 && ` · ${cardioMin} min Cardio`}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {week.map(({ d, trained, cardio: c, today }) => (
            <div key={d.toISOString()} className={`rounded-2xl py-1.5 ${today ? 'bg-white text-black' : ''}`}>
              <p className={`text-[10px] font-semibold uppercase ${today ? '' : 'text-slate-500'}`}>{d.toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2)}</p>
              <p className="text-base font-bold tabular-nums">{d.getDate()}</p>
              <span
                className={`relative mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                  trained ? (today ? 'bg-black text-white' : 'bg-white text-black') : c ? 'bg-best text-black' : today ? 'border-2 border-black/20' : 'border-2 border-slate-800'
                }`}
              >
                {trained ? <Dumbbell size={14} strokeWidth={2.2} /> : c ? <Footprints size={14} strokeWidth={2.2} /> : null}
                {trained && c && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-black bg-best" />}
              </span>
            </div>
          ))}
        </div>
      </section>

      {gyms && gyms.length === 0 ? (
        <EmptyState title="Willkommen!">
          <p className="mb-3 text-sm">Drei kurze Fragen – dann steht dein Plan, passend zu deinem Gym.</p>
          <Button onClick={() => nav('/setup')}>Plan einrichten</Button>
        </EmptyState>
      ) : (
        <>
          <Card className="space-y-4">
            <div>
              <span className="label">Wo trainierst du heute?</span>
              {gyms && <GymPicker gyms={gyms} sessions={sessions ?? []} value={validGym} onChange={setGymId} />}
            </div>
            <div>
              <span className="label">Was steht an?</span>
              <div className="flex flex-wrap gap-2">
                {days?.map((d) => (
                  <Chip key={d.id} on={d.id === dayId} onClick={() => setDayId(d.id)}>
                    {d.name}
                    {(days?.filter((x) => x.planId !== d.planId).length ?? 0) > 0 && <span className="font-normal opacity-60">{d.planName}</span>}
                    {d.id === nextDayId && <span className={`h-1.5 w-1.5 rounded-full ${d.id === dayId ? 'bg-emerald-600' : 'bg-emerald-400'}`} aria-label="als Nächstes" />}
                  </Chip>
                ))}
                <Chip on={!dayId} onClick={() => setDayId('')}>
                  Frei
                </Chip>
              </div>
              {nextDayId && (
                <p className="mt-1.5 text-xs text-slate-500">
                  <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
                  als Nächstes laut Plan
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
              {days?.find((d) => d.id === dayId)?.name ?? 'Freies Training'} starten
            </Button>
            {!days?.length && (
              <Link to="/setup" className="block rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                <span className="block font-semibold text-white">Noch kein Plan?</span>
                Drei Fragen, dann steht er – passend zu deinem Gym ›
              </Link>
            )}
          </Card>
          <button type="button" className="mt-3 flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-slate-400" onClick={() => setCardioOpen(true)}>
            <HeartPulse size={16} strokeWidth={2} /> Nur Cardio eintragen
          </button>
        </>
      )}

      <CardioSheet open={cardioOpen} onClose={() => setCardioOpen(false)} />
    </>
  );
}

/** Häufigste Gyms der letzten 90 Tage als Chips, der Rest hinter „Weitere“ (native Auswahl) */
function GymPicker({ gyms, sessions, value, onChange }: { gyms: Gym[]; sessions: Session[]; value: string; onChange: (id: string) => void }) {
  const TOP = 3;
  const since = Date.now() - 90 * 86400000;
  const use = new Map<string, { n: number; last: number }>();
  for (const x of sessions) {
    const u = use.get(x.gymId) ?? { n: 0, last: 0 };
    if (x.startedAt >= since) u.n++;
    u.last = Math.max(u.last, x.startedAt);
    use.set(x.gymId, u);
  }
  const ranked = [...gyms].sort(
    (a, b) => (use.get(b.id)?.n ?? 0) - (use.get(a.id)?.n ?? 0) || (use.get(b.id)?.last ?? 0) - (use.get(a.id)?.last ?? 0) || a.name.localeCompare(b.name, 'de'),
  );
  // bis 4 Gyms alle zeigen; sonst die Top 3 – ein gewähltes Gym von weiter unten ersetzt den dritten Platz
  let shown = ranked.length <= TOP + 1 ? ranked : ranked.slice(0, TOP);
  if (!shown.some((g) => g.id === value)) {
    const sel = ranked.find((g) => g.id === value);
    if (sel) shown = [...shown.slice(0, TOP - 1), sel];
  }
  const rest = ranked.filter((g) => !shown.includes(g)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <div className="flex flex-wrap gap-2">
      {shown.map((g) => (
        <Chip key={g.id} on={g.id === value} onClick={() => onChange(g.id)}>
          <MapPin size={14} /> {shortGymName(g)}
        </Chip>
      ))}
      {rest.length > 0 && (
        <label className="relative flex cursor-pointer items-center gap-1 rounded-full bg-slate-800 px-3 py-1 text-sm font-semibold text-slate-200">
          Weitere ({rest.length}) <ChevronDown size={14} />
          <select aria-label="Weiteres Gym wählen" className="absolute inset-0 cursor-pointer opacity-0" value="" onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="">Gym wählen …</option>
            {rest.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
