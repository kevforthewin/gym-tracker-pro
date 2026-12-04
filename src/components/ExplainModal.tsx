/** „Technik“: drehbare 3D-Figur (Standard), 2D-Ansichten und kurze Anleitung zu einer Übung */
import { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal, Segmented } from './ui';
import { ExerciseDemo } from './ExerciseDemo';
import { viewLabel, type AnyMovement } from '../domain/movement';

// three.js wird erst geladen, wenn jemand die 3D-Ansicht öffnet
const Exercise3D = lazy(() => import('./Exercise3D'));

/** Mehrere Ansichten (z. B. von hinten / von der Seite) per Umschalter */
export function ExplainModal({ views, title, onClose }: { views: AnyMovement[]; title: string; onClose: () => void }) {
  // 3D ist der Standard; die 2D-Ansichten folgen als weitere Reiter
  const [idx, setIdx] = useState(views.length);
  const is3d = idx === views.length;
  const movement = views[Math.min(idx, views.length - 1)] ?? views[0];
  const options = [{ value: String(views.length), label: '3D' }, ...views.map((v, i) => ({ value: String(i), label: viewLabel(v).replace('Von der ', '').replace('Von ', '') }))];
  return (
    <Modal open onClose={onClose} title={title}>
      <p className="-mt-2 mb-3 text-xs font-semibold uppercase tracking-wide text-orange-400">Technik</p>
      {options.length > 1 && (
        <div className="mb-3">
          <Segmented value={String(idx)} onChange={(v) => setIdx(Number(v))} options={options} />
        </div>
      )}
      <div className="rounded-2xl bg-black/60 py-2">
        {is3d ? (
          <Suspense fallback={<div className="flex h-80 items-center justify-center text-sm text-slate-500">3D wird geladen …</div>}>
            <Exercise3D ids={views.map((v) => v.id)} />
          </Suspense>
        ) : (
          <ExerciseDemo key={movement.id} movement={movement} />
        )}
      </div>
      {is3d && (
        <p className="mt-1 text-center text-[11px] text-slate-400">
          Mit dem Finger drehen · zwei Finger zum Zoomen
          <span className="block text-[10px] text-slate-600">Modell: MakeHuman (CC0) · Muskeln: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)</span>
        </p>
      )}
      {!is3d && views.length === 1 && movement.view && movement.view !== 'side' && (
        <p className="mt-1 text-center text-[11px] font-semibold text-slate-400">Ansicht {movement.view === 'front' ? 'von vorne' : 'von hinten'}</p>
      )}
      <p className="mt-1 text-center text-[11px] text-slate-500">Orange: Zielmuskel · Braun: hilft mit{is3d ? '' : ' · Schatten: Startposition'}</p>
      <p className="mt-3 text-sm text-slate-300">{movement.setup}</p>
      <ol className="mt-3 space-y-2 text-sm">
        {movement.steps.map((s, i) => (
          <li key={s} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {movement.mistake}
      </p>
      <p className="mt-3 text-center text-[11px] text-slate-500">Orientierung, keine Trainerberatung – bei Schmerzen abbrechen.</p>
    </Modal>
  );
}
