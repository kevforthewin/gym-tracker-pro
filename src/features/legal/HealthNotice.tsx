import { tr } from '../../i18n';
/** Einmaliger Gesundheitshinweis auf der Startseite, bis er bestätigt wurde */
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { getMeta, setMeta } from '../../local/db';

export function HealthNotice() {
  const ack = useLiveQuery(async () => (await getMeta<boolean>('healthAck')) ?? false, []);
  if (ack !== false) return null;
  return (
    <div className="mb-4 rounded-card bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
      <p className="font-semibold text-white">{tr('Kurz vorab')}</p>
      <p className="mt-1">
        {tr(
          'HopTrack ersetzt keine ärztliche oder trainerische Beratung. Gewichtsvorschläge und Technik-Animationen sind eine Orientierung: Steigere vorsichtig und brich bei Schmerzen ab. Bei Vorerkrankungen vorher ärztlich abklären.',
        )}
      </p>
      <div className="mt-2 flex items-center gap-4">
        <button type="button" className="font-semibold text-white" onClick={() => setMeta('healthAck', true)}>
          {tr('Verstanden')}
        </button>
        <Link to="/rechtliches?s=gesundheit" className="text-amber-200 underline">
          {tr('Mehr dazu')}
        </Link>
      </div>
    </div>
  );
}
