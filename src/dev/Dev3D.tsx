/** Nur in der Entwicklung: 3D-Figur mit festem Zeitpunkt und Blickwinkel (für Screenshots) */
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MOVES_3D } from '../three/moves3d';

const Exercise3D = lazy(() => import('../components/Exercise3D'));

export default function Dev3D() {
  const [p] = useSearchParams();
  const move = MOVES_3D.find((m) => m.id === p.get('id')) ?? MOVES_3D[0];
  return (
    <div style={{ width: 360, height: 320, background: '#0b0b0c' }}>
      <Suspense fallback={null}>
        <Exercise3D move={move} progress={Number(p.get('k') ?? 0)} azimuth={Number(p.get('az') ?? 35)} distance={p.get('d') ? Number(p.get('d')) : undefined} />
      </Suspense>
    </div>
  );
}
