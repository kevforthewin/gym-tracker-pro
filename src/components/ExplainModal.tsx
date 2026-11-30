/** „So geht's“: animierte Figur + kurze Anleitung zu einer Übung */
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal, Segmented } from './ui';
import { ExerciseDemo } from './ExerciseDemo';
import { viewLabel, type AnyMovement } from '../domain/movement';

/** Mehrere Ansichten (z. B. von hinten / von der Seite) per Umschalter */
export function ExplainModal({ views, title, onClose }: { views: AnyMovement[]; title: string; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const movement = views[idx] ?? views[0];
  return (
    <Modal open onClose={onClose} title={title}>
      {views.length > 1 && (
        <div className="mb-3">
          <Segmented value={String(idx)} onChange={(v) => setIdx(Number(v))} options={views.map((v, i) => ({ value: String(i), label: viewLabel(v) }))} />
        </div>
      )}
      <div className="rounded-2xl bg-black/60 py-2">
        <ExerciseDemo key={movement.id} movement={movement} />
      </div>
      {views.length === 1 && movement.view && movement.view !== 'side' && (
        <p className="mt-1 text-center text-[11px] font-semibold text-slate-400">Ansicht {movement.view === 'front' ? 'von vorne' : 'von hinten'}</p>
      )}
      <p className="mt-1 text-center text-[11px] text-slate-500">Orange: Zielmuskel · Braun: hilft mit · Schatten: Startposition</p>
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
    </Modal>
  );
}
