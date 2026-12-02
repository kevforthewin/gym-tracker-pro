import { askConfirm } from '../components/confirm';
import { useRef, useState } from 'react';
import { ArrowDown, Check, Link2, MapPin, Repeat2, Rotate3d } from 'lucide-react';
import { thumbUrl } from '../domain/technik';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { all, getMeta, setMeta } from '../local/db';
import { hasDemo, loadDemo, removeDemo } from './demoData';

/* ---------- Bildelemente: echte Ausschnitte im Stil der App statt Symbolen ---------- */

function GymsVisual() {
  const rows = [
    { gym: 'Studio Ehrenfeld', machine: 'Brustpresse · Hoist', last: '50 kg × 10', active: true },
    { gym: 'Studio Südstadt', machine: 'Brustpresse', last: '45 kg × 12' },
    { gym: 'Studio Nippes', machine: 'Brustpresse · Technogym', last: '52,5 kg × 8' },
  ];
  return (
    <div className="w-full max-w-xs space-y-2.5">
      <p className="mb-1 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Brustpresse · dein letzter Satz</p>
      {rows.map((r, i) => (
        <div
          key={r.gym}
          className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${r.active ? 'bg-slate-800 shadow-[0_10px_40px_-10px_rgba(255,106,44,0.45)]' : 'bg-slate-900'}`}
          style={{ transform: `translateX(${i * 10}px)`, opacity: r.active ? 1 : 0.75 - i * 0.12 }}
        >
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${r.active ? 'bg-[#ff6a2c] text-black' : 'bg-slate-800 text-slate-400'}`}>
            <MapPin size={17} strokeWidth={2.2} />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-sm font-semibold">{r.gym}</span>
            <span className="block truncate text-xs text-slate-500">{r.machine}</span>
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{r.last}</span>
        </div>
      ))}
    </div>
  );
}

function SetVisual() {
  const rows = [
    { n: 1, prev: '50 × 10', kg: '50', reps: '11', done: true },
    { n: 2, prev: '50 × 10', kg: '50', reps: '11', done: true, best: true },
    { n: 3, prev: '50 × 9', kg: '50', reps: '10', done: false },
  ];
  return (
    <div className="w-full max-w-xs rounded-3xl bg-slate-900 p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="font-bold">Brustpresse</span>
        <span className="text-xs text-slate-500">Studio Ehrenfeld</span>
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.n} className={`grid grid-cols-[1.6rem_1fr_3rem_2.6rem_2.4rem] items-center gap-2 rounded-xl px-1.5 py-1.5 ${r.done ? 'bg-emerald-500/10' : ''}`}>
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${r.done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}
            >
              {r.n}
            </span>
            <span className="text-xs tabular-nums text-slate-500">{r.prev}</span>
            <span className={`text-center text-sm font-semibold tabular-nums ${r.done ? '' : 'text-slate-500'}`}>{r.kg}</span>
            <span className={`text-center text-sm font-semibold tabular-nums ${r.done ? '' : 'text-slate-500'}`}>{r.reps}</span>
            <span className="relative mx-auto">
              {r.best && <span className="absolute -right-2 -top-2 rounded-full bg-best px-1 text-[8px] font-black leading-4 text-black">PR</span>}
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${r.done ? 'bg-emerald-500 text-black' : 'animate-pulse bg-white text-black'}`}>
                <Check size={16} strokeWidth={3} />
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ModelVisual() {
  return (
    <div className="w-full max-w-xs space-y-2">
      <div className="rounded-2xl bg-slate-900 px-4 py-3 text-left opacity-80">
        <span className="block text-xs text-slate-500">Studio Südstadt</span>
        <span className="flex items-baseline justify-between">
          <span className="font-semibold">Brustpresse</span>
          <span className="text-sm font-semibold tabular-nums">45 kg × 12</span>
        </span>
      </div>
      <div className="flex items-center justify-center gap-2 py-1 text-xs font-semibold text-emerald-300">
        <Link2 size={15} /> „Gleiches Gerät“ – ein Tipp <ArrowDown size={14} />
      </div>
      <div className="rounded-2xl bg-slate-800 px-4 py-3 text-left shadow-[0_10px_40px_-10px_rgba(48,209,88,0.4)]">
        <span className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Studio Nippes · erster Besuch</span>
          <span className="whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">gleiches Gerät</span>
        </span>
        <span className="mt-0.5 block font-semibold">Brustpresse</span>
        <span className="mt-2 flex items-center gap-2 rounded-xl bg-black/40 px-3 py-2 text-sm">
          <span className="text-slate-400">Ziel heute</span>
          <span className="ml-auto font-semibold tabular-nums">45 kg × 13</span>
        </span>
      </div>
    </div>
  );
}

function PlanVisual() {
  const rows: { name: string; where: string; last?: string; swap?: string }[] = [
    { name: 'Brustpresse', where: 'Hoist · hinten links', last: '50 × 10' },
    { name: 'Schrägbankdrücken', where: 'Kurzhanteln', last: '22,5 × 9' },
    { name: 'Schulterdrücken', where: 'Kurzhanteln', swap: 'statt Maschine', last: '16 × 10' },
    { name: 'Seitheben', where: 'Kabelzug', last: '7,5 × 14' },
  ];
  return (
    <div className="w-full max-w-xs rounded-3xl bg-slate-900 p-4 text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Push · heute in Studio Nippes</p>
      <ul className="mt-2 divide-y divide-slate-800">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{r.name}</span>
              <span className="block truncate text-xs text-slate-500">
                {r.swap ? (
                  <span className="text-[#ff8a50]">
                    <Repeat2 size={11} className="mr-0.5 inline" />
                    {r.where} {r.swap}
                  </span>
                ) : (
                  r.where
                )}
              </span>
            </span>
            {r.last && <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-300">{r.last}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StartVisual() {
  const steps = [
    { t: 'Gym wählen', d: 'Kölner Urban-Sports-Club-Studios sind schon drin.' },
    { t: 'Vorlage nehmen', d: 'Upper/Lower, Push/Pull/Legs, Ganzkörper.' },
    { t: 'Einfach trainieren', d: 'Geräte musst du nicht erfassen – sie entstehen beim Training.' },
  ];
  return (
    <ol className="w-full max-w-xs space-y-2 text-left">
      {steps.map((s, i) => (
        <li key={s.t} className="flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-black">{i + 1}</span>
          <span>
            <span className="block font-semibold">{s.t}</span>
            <span className="block text-xs leading-snug text-slate-400">{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function TechnikVisual() {
  return (
    <div className="relative h-64 w-full max-w-xs">
      {[
        { k: 'pulldown', cls: 'left-0 top-8 h-36 w-36 -rotate-6 opacity-80' },
        { k: 'squat', cls: 'right-0 top-8 h-36 w-36 rotate-6 opacity-80' },
        { k: 'bench', cls: 'left-1/2 top-0 h-48 w-48 -translate-x-1/2 z-10 shadow-2xl shadow-orange-500/20' },
      ].map(({ k, cls }) => (
        <img key={k} src={thumbUrl(k)} alt="" className={`absolute rounded-3xl object-cover ring-1 ring-white/10 ${cls}`} />
      ))}
      <span className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/80 px-3 py-1.5 text-sm font-semibold text-orange-300 ring-1 ring-orange-400/30">
        <Rotate3d size={16} /> 360° drehbar
      </span>
    </div>
  );
}

const SLIDES = [
  {
    visual: GymsVisual,
    kicker: 'Für mehrere Studios',
    title: '50 kg sind nicht überall 50 kg.',
    text: 'Die Brustpresse in Ehrenfeld zieht anders als die in der Südstadt. Deshalb merkt sich HopTrack deine Gewichte pro Gym und pro Gerät – du siehst immer, was du genau dort zuletzt geschafft hast.',
  },
  {
    visual: ModelVisual,
    kicker: 'Bekanntes Gerät, neues Studio',
    title: 'Ein Tipp, und deine Werte ziehen mit.',
    text: 'Machst du eine Übung zum ersten Mal in einem anderen Gym, fragt HopTrack kurz: gleiches Gerät wie dort? Dann startest du mit deinen Werten statt mit Herumprobieren. Ohne Herstellerlisten, ohne Formular.',
  },
  {
    visual: PlanVisual,
    kicker: 'Plan passt sich an',
    title: 'Push-Tag in Nippes? Passt.',
    text: 'Dein Plan legt Bewegungen fest, keine Geräte. Vor dem Start siehst du, was du heute in diesem Studio machst – fehlt die Schulterpresse, nimmst du Kurzhanteln.',
  },
  {
    visual: TechnikVisual,
    kicker: 'Technik in 3D',
    title: 'Wie war das Gerät nochmal gedacht?',
    text: 'Tipp auf das Bild einer Übung: Die Figur zeigt die Bewegung am Gerät und welche Muskeln arbeiten. Mit dem Finger drehst du sie in jede Richtung.',
  },
  {
    visual: SetVisual,
    kicker: 'Im Training',
    title: 'Ein Tipp pro Satz.',
    text: 'Das Ziel steht schon drin – eine Wiederholung mehr oder mehr Gewicht. Geschafft? Abhaken. Bestwerte markiert HopTrack selbst, ohne Punkte und Abzeichen.',
  },
  {
    visual: StartVisual,
    kicker: 'So startest du',
    title: 'In drei Schritten startklar.',
    text: 'Ohne Konto bleiben alle Daten auf deinem Handy.',
  },
];

/** Rundgang beim ersten Start (oder aus dem Profil). */
export function Tour({ onDone }: { onDone: () => void }) {
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const touch = useRef<number | null>(null);
  const last = i === SLIDES.length - 1;
  const go = (n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n)));
  const finish = async (demo: boolean) => {
    await setMeta('tourSeen', true);
    if (demo) await loadDemo();
    onDone();
    // ohne Beispieldaten: direkt in die Einrichtung (Gym, Häufigkeit, Ziel → fertiger Plan)
    nav(demo ? '/' : (await all('plans')).length ? '/' : '/setup');
  };
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-black px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1rem)]"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {/* sanftes Licht hinter dem Bild */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#ff6a2c] opacity-[0.12] blur-3xl" />

      {/* Fortschritt wie bei Stories + Marke */}
      <div className="relative flex gap-1.5">
        {SLIDES.map((_, k) => (
          <button key={k} type="button" aria-label={`Seite ${k + 1}`} className="h-1 flex-1 rounded-full bg-slate-800" onClick={() => go(k)}>
            <span className={`block h-full rounded-full bg-white transition-all duration-500 ${k <= i ? 'w-full' : 'w-0'}`} />
          </button>
        ))}
      </div>
      <div className="relative mt-4 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-7 w-7 rounded-lg" /> HopTrack
        </span>
        <button type="button" className="text-sm text-slate-500" onClick={() => finish(false)}>
          Überspringen
        </button>
      </div>

      {/* Folien */}
      <div className="relative flex-1">
        {SLIDES.map((s, k) => {
          const V = s.visual;
          return (
            <section
              key={k}
              aria-hidden={k !== i}
              className="absolute inset-0 flex flex-col transition-all duration-500 ease-out"
              style={{ opacity: k === i ? 1 : 0, transform: `translateX(${(k - i) * 24}px)`, pointerEvents: k === i ? 'auto' : 'none' }}
            >
              {/* auf kleinen Bildschirmen (iPhone SE) schrumpft das Bild, damit der Text Platz hat */}
              <div className="flex min-h-0 flex-1 items-center justify-center py-4">
                <div className="flex w-full origin-center justify-center [@media(max-height:700px)]:scale-[0.8]">
                  <V />
                </div>
              </div>
              <div className="pb-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ff8a50]">{s.kicker}</p>
                <h1 className="mt-2 text-[1.7rem] font-bold leading-[1.1] tracking-tight [@media(min-height:720px)]:text-[2rem]">{s.title}</h1>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-400 [@media(min-height:720px)]:text-[15px]">{s.text}</p>
              </div>
            </section>
          );
        })}
      </div>

      {last ? (
        <div className="relative space-y-2">
          <Button className="w-full" onClick={() => finish(false)}>
            Loslegen
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => finish(true)}>
            Erst mit Beispieldaten umsehen
          </Button>
        </div>
      ) : (
        <Button className="relative w-full" onClick={() => go(i + 1)}>
          Weiter
        </Button>
      )}
    </div>
  );
}

/** Rundgang automatisch beim ersten Start zeigen */
export function useFirstRunTour() {
  return useLiveQuery(async () => !(await getMeta<boolean>('tourSeen')), []);
}

/** Hinweis, solange Beispieldaten geladen sind */
export function DemoBanner() {
  const demo = useLiveQuery(hasDemo, []);
  if (!demo) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-card bg-best/10 px-4 py-3 text-sm">
      <span className="flex-1 text-best">Du siehst Beispieldaten. Probier alles aus – es wird nichts gespeichert, was andere sehen.</span>
      <button type="button" className="shrink-0 font-semibold text-white" onClick={async () => (await askConfirm('Beispieldaten entfernen?', { ok: 'Entfernen' })) && removeDemo()}>
        Entfernen
      </button>
    </div>
  );
}
