/** Nur in der Entwicklung: 3D-Figur mit festem Zeitpunkt und Blickwinkel (für Screenshots) */
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { setLook } from '../three/human3d';

const Exercise3D = lazy(() => import('../components/Exercise3D'));

export default function Dev3D() {
  const [p] = useSearchParams();
  setLook(p.get('look') ?? 'mitte1');
  (globalThis as { HT_NOSKIN?: boolean }).HT_NOSKIN = p.get('noskin') === '1';
  (globalThis as { HT_NOCLAV?: boolean }).HT_NOCLAV = p.get('noclav') === '1';
  (globalThis as { HT_ONLY?: string }).HT_ONLY = p.get('only') ?? undefined;
  (globalThis as { HT_NOFIX?: boolean }).HT_NOFIX = p.get('nofix') === '1';
  const az = p.get('az');
  return (
    <div style={{ width: Number(p.get('w') ?? 360), height: Number(p.get('h') ?? 320), background: p.get('bg') ?? '#0b0b0c' }}>
      <Suspense fallback={null}>
        <Exercise3D ids={[p.get('id') ?? 'squat']} progress={Number(p.get('k') ?? 0)} azimuth={az === null || az === 'auto' ? undefined : Number(az)} distance={p.get('d') ? Number(p.get('d')) : undefined} className="h-full w-full" fit={p.get('fit') ? Number(p.get('fit')) : undefined} />
      </Suspense>
    </div>
  );
}
