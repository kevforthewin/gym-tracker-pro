import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3, type P3 } from './rig';
const buf = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
it.skipIf(!process.env.INC)('incl', async () => {
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  const id = process.env.INC!;
  const base: P3 = structuredClone(sampleP3(spec3D(id)!.frames, 0));
  const G = new THREE.Vector3(...(process.env.G!.split(',').map(Number) as [number, number, number])); // Brustkorb-lokal, rechte Seite
  applyP3(b, base);
  const S = b.joints.chest.worldToLocal(b.joints.shoulderR.getWorldPosition(new THREE.Vector3()));
  let best = { score: 1e9, e: [0, 0, 0], err: 0, fv: 0, abd: 0 };
  for (let ax = 0; ax <= 1; ax += 0.05)
    for (let ay = -1; ay <= 0.2; ay += 0.05)
      for (let az = -1; az <= 0.6; az += 0.05) {
        const u = new THREE.Vector3(-ax, ay, az);
        if (u.length() < 0.5) continue;
        u.normalize();
        const E = S.clone().addScaledVector(u, 0.258);
        const p = structuredClone(base);
        p.R.arm = { hand: G.toArray() as never, space: 'chest', elbow: E.toArray() as never, pole: [-1, 0, 0], grip: [1, 0, 0] };
        applyP3(b, p);
        const gW = b.grip.R.getWorldPosition(new THREE.Vector3());
        const err = gW.distanceTo(b.joints.chest.localToWorld(G.clone()));
        const fa = b.joints.wristR.getWorldPosition(new THREE.Vector3()).sub(b.joints.elbowR.getWorldPosition(new THREE.Vector3())).normalize();
        const fv = (Math.acos(Math.abs(fa.y)) * 180) / Math.PI;
        // Oberarm-Abspreizung zum Rumpf (Rumpfachse = Brustkorb-y)
        const ua = b.joints.chest.worldToLocal(b.joints.elbowR.getWorldPosition(new THREE.Vector3())).sub(S).normalize();
        const abd = (Math.acos(-ua.y) * 180) / Math.PI;
        const score = err * 100 + fv * 0.15 + Math.max(0, abd - 70) * 0.5 + Math.max(0, 45 - abd) * 0.5;
        if (score < best.score) best = { score, e: E.toArray().map((x) => +x.toFixed(3)), err: +(err * 100).toFixed(1), fv: +fv.toFixed(0), abd: +abd.toFixed(0) };
      }
  console.log('BEST', JSON.stringify(best), 'S', S.toArray().map((x) => +x.toFixed(3)));
}, 600000);
