/** Einmaliger Hinweis im Training: „Technik in 3D“ – verschwindet nach dem Schließen dauerhaft */
import { useLiveQuery } from 'dexie-react-hooks';
import { Rotate3d, X } from 'lucide-react';
import { getMeta, setMeta } from '../../local/db';

export function TechnikHint() {
  // undefined = lädt noch, danach true/false
  const seen = useLiveQuery(async () => (await getMeta<boolean>('technikHintSeen')) ?? false, []);
  if (seen !== false) return null;
  return (
    <div className="mb-3 flex items-start gap-3 rounded-card bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
      <Rotate3d size={18} className="mt-0.5 shrink-0 text-orange-300" />
      <p className="flex-1">
        <span className="font-semibold">Neu: Technik in 3D.</span> Tippe auf das Bild einer Übung – die Figur zeigt dir die saubere Ausführung und welche Muskeln arbeiten.
      </p>
      <button type="button" aria-label="Hinweis schließen" className="shrink-0 text-orange-200" onClick={() => setMeta('technikHintSeen', true)}>
        <X size={18} />
      </button>
    </div>
  );
}
