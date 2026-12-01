import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';
const buf = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
it.skipIf(!process.env.CORE)('core', async () => {
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  const w = (n: string) => b.joints[n as 'hipR'].getWorldPosition(new THREE.Vector3());
  const ang = (a: THREE.Vector3, c: THREE.Vector3) => Math.round((a.angleTo(c) * 180) / Math.PI);
  for (const id of ['crunch', 'leg-raise']) for (const k of [0, 1]) {
    const f = sampleP3(spec3D(id)!.frames, k);
    applyP3(b, f);
    const pelvisUp = w('spine').sub(w('pelvis'));
    const chestUp = w('neck').sub(w('chest'));
    const thigh = w('kneeR').sub(w('hipR'));
    console.log('CORE', id, k, 'Becken-Neigung', ang(pelvisUp, new THREE.Vector3(0, 1, 0)), 'Wirbelsäulen-Einrollung', ang(pelvisUp, chestUp), 'Hüftbeugung', 180 - ang(thigh, pelvisUp), 'pitch', f.pitch.toFixed(0), 'spine', f.spine.toFixed(0));
  }
});
