import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';
const buf = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
it.skipIf(!process.env.GAP)('gap', async () => {
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  for (const id of ['bench', 'incline-bench']) {
    applyP3(b, sampleP3(spec3D(id)!.frames, 0));
    b.root.updateMatrixWorld(true);
    const bar = b.grip.R.getWorldPosition(new THREE.Vector3()).add(b.grip.L.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    // höchster Punkt der Haut-/Muskeloberfläche direkt unter der Stangenmitte (Richtung Rumpf-Vorderseite)
    let best = -1e9;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(b.joints.chest.getWorldQuaternion(new THREE.Quaternion()));
    b.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const pos = m.geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        m.getVertexPosition(i, v);
        v.applyMatrix4(m.matrixWorld);
        const d = v.clone().sub(bar);
        const along = d.dot(fwd);
        const lateral = d.clone().sub(fwd.clone().multiplyScalar(along)).length();
        if (lateral < 0.04) best = Math.max(best, along);
      }
    });
    console.log('GAP', id, 'Stange über Brustoberfläche (cm):', (-best * 100).toFixed(1));
  }
}, 120000);
