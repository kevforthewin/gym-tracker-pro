import { tr } from '../../i18n';
/** Einmaliger kleiner Tipp unter der ersten Übung: „Bild antippen = Technik in 3D“ – verschwindet nach dem Schließen dauerhaft */
import { useLiveQuery } from 'dexie-react-hooks';
import { Rotate3d, X } from 'lucide-react';
import { getMeta, setMeta } from '../../local/db';

export function TechnikHint() {
  // undefined = lädt noch, danach true/false
  const seen = useLiveQuery(async () => (await getMeta<boolean>('technikHintSeen')) ?? false, []);
  if (seen !== false) return null;
  return (
    <div className="mt-2 flex items-center gap-2 text-xs text-orange-200">
      <Rotate3d size={14} className="shrink-0 text-orange-300" />
      <span className="flex-1">{tr('Tipp: Bild antippen – die Figur zeigt dir die Technik in 3D.')}</span>
      <button type="button" aria-label={tr('Tipp schließen')} className="-m-2 shrink-0 p-2 text-orange-200/70" onClick={() => setMeta('technikHintSeen', true)}>
        <X size={14} />
      </button>
    </div>
  );
}
