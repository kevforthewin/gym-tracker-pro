import { tr } from '../../i18n';
/** Doppelte Geräte anzeigen und zusammenführen (Verlauf, Notizen, Zuordnungen bleiben erhalten) */
import { askConfirm } from '../../components/confirm';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy } from 'lucide-react';
import { Button } from '../../components/ui';
import { all } from '../../local/db';
import { findMachineDuplicates, mergeAllMachineDuplicates } from '../../local/dedupe';

export function Duplicates({ gymId, showEmpty = false }: { gymId?: string; showEmpty?: boolean }) {
  const data = useLiveQuery(async () => {
    const [groups, gyms] = await Promise.all([findMachineDuplicates(gymId), all('gyms')]);
    return { groups, gymName: new Map(gyms.map((g) => [g.id, g.name])) };
  }, [gymId]);
  if (!data) return null;
  const { groups, gymName } = data;
  if (!groups.length) return showEmpty ? <p className="text-sm text-emerald-400">{tr('Keine doppelten Geräte gefunden ✓')}</p> : null;
  const count = groups.reduce((n, g) => n + g.remove.length, 0);
  return (
    <div className="space-y-2 rounded-card bg-amber-500/10 p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-amber-200">
        <Copy size={16} /> {count === 1 ? tr('1 Gerät ist doppelt') : tr('{0} Geräte sind doppelt', [count])}
      </p>
      <ul className="space-y-1 text-amber-100/80">
        {groups.map((g) => (
          <li key={g.keep.id}>
            {!gymId && <span className="text-amber-200/60">{gymName.get(g.gymId)}: </span>}„{g.keep.label}“ = {g.remove.map((m) => `„${m.label}“`).join(', ')}
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        className="w-full"
        onClick={async () => {
          if (!(await askConfirm(tr('Doppelte Geräte zusammenführen? Dein Verlauf und deine Notizen bleiben erhalten.'), { ok: tr('Zusammenführen'), danger: false }))) return;
          const n = await mergeAllMachineDuplicates(gymId);
          alert(tr('{0} {1} zusammengeführt.', [n, n === 1 ? tr('Gerät') : tr('Geräte|Anzahl')]));
        }}
      >
        {tr('Zusammenführen')}
      </Button>
    </div>
  );
}
