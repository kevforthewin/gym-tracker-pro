/** „So geht's“: animierte Figur + kurze Anleitung zu einer Übung */
import { AlertTriangle } from 'lucide-react';
import { Modal } from './ui';
import { ExerciseDemo } from './ExerciseDemo';
import type { AnyMovement } from '../domain/movement';

export function ExplainModal({ movement, title, onClose }: { movement: AnyMovement; title: string; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={title}>
      <div className="rounded-2xl bg-black/60 py-2">
        <ExerciseDemo movement={movement} />
      </div>
      {'view' in movement && movement.view && movement.view !== 'side' && (
        <p className="mt-1 text-center text-[11px] font-semibold text-slate-400">{movement.view === 'front' ? 'Ansicht von vorne' : 'Ansicht von hinten'}</p>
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
