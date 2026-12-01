/**
 * Prüft für alle Übungen, ob Geräteteile oder Kabel sichtbar in den Körper ragen.
 * Körper als Kapseln (Rumpf, Kopf, Arme, Beine); Kontakt mit Polstern bis 3 cm ist erlaubt,
 * alles in Griffnähe (Hände halten es) wird ignoriert.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { describe, expect, it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { buildGear } from './gear3d';
import { loadHuman, type Body3D, type JointName } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const W = (b: Body3D, n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
type Cap = { name: string; a: THREE.Vector3; c: THREE.Vector3; r: number };

function capsules(b: Body3D): Cap[] {
  const hipC = W(b, 'hipR').add(W(b, 'hipL')).multiplyScalar(0.5);
  const neck = W(b, 'neck');
  const q = b.joints.chest.getWorldQuaternion(new THREE.Quaternion());
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const up = neck.clone().sub(hipC).normalize();
  const caps: Cap[] = [];
  // Rumpf am Modell vermessen: vorne +13 cm, hinten −7 cm zur Gelenklinie, halbe Breite 13–16 cm
  for (const s of [-1, 1])
    caps.push({
      name: 'Rumpf',
      a: hipC.clone().addScaledVector(side, s * 0.06).addScaledVector(fwd, 0.03).addScaledVector(up, 0.04),
      c: neck.clone().addScaledVector(side, s * 0.06).addScaledVector(fwd, 0.03).addScaledVector(up, -0.08),
      r: 0.1,
    });
  const head = W(b, 'head').addScaledVector(up, 0.08);
  caps.push({ name: 'Kopf', a: head, c: head.clone(), r: 0.1 });
  for (const S of ['R', 'L'] as const) {
    caps.push({ name: 'Oberarm', a: W(b, `shoulder${S}`), c: W(b, `elbow${S}`), r: 0.05 });
    caps.push({ name: 'Unterarm', a: W(b, `elbow${S}`), c: W(b, `wrist${S}`), r: 0.04 });
    caps.push({ name: 'Oberschenkel', a: W(b, `hip${S}`), c: W(b, `knee${S}`), r: 0.075 });
    // Unterschenkel ohne Knöchel/Fuß (dort ist Bodenkontakt gewollt)
    caps.push({ name: 'Unterschenkel', a: W(b, `knee${S}`), c: W(b, `ankle${S}`).lerp(W(b, `knee${S}`), 0.15), r: 0.05 });
  }
  return caps;
}
const segDist = (p: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3) => {
  const ac = c.clone().sub(a);
  const t = ac.lengthSq() < 1e-9 ? 0 : THREE.MathUtils.clamp(p.clone().sub(a).dot(ac) / ac.lengthSq(), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ac, t));
};

describe('3D-Geräte ragen nicht in den Körper', () => {
  it('alle Übungen, alle Phasen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    for (const m of ALL_MOVEMENTS) {
      const spec = spec3D(m.id)!;
      const group = new THREE.Group();
      const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
      // frische Griffe (vorige Übung hat evtl. Hanteln angehängt)
      for (const S of ['R', 'L'] as const) b.grip[S].clear();
      const gear = buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
      const worst = new Map<string, { depth: number; k: number; cap: string; at?: string }>();
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        pose(k);
        gear.update();
        group.updateMatrixWorld(true);
        const caps = capsules(b);
        const grips = [b.grip.R.getWorldPosition(new THREE.Vector3()), b.grip.L.getWorldPosition(new THREE.Vector3())];
        const pts: { p: THREE.Vector3; kind: string }[] = [];
        group.traverse((o) => {
          const kind = (o.userData.kind as string) ?? o.parent?.userData.kind ?? '?';
          if ((o as THREE.Line).isLine && !(o as THREE.Mesh).isMesh) {
            const pos = (o as THREE.Line).geometry.attributes.position;
            const a = new THREE.Vector3().fromBufferAttribute(pos, 0).applyMatrix4(o.matrixWorld);
            const c = new THREE.Vector3().fromBufferAttribute(pos, 1).applyMatrix4(o.matrixWorld);
            for (let i = 0; i <= 30; i++) pts.push({ p: a.clone().lerp(c, i / 30), kind: kind + ' (Kabel)' });
          } else if ((o as THREE.Mesh).isMesh) {
            // deterministische Stichprobe (gleiches Ergebnis bei jedem Lauf)
            let seed = 12345;
            const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
            const base = new MeshSurfaceSampler(o as THREE.Mesh) as unknown as { setRandomGenerator(f: () => number): MeshSurfaceSampler };
            const sampler = base.setRandomGenerator(rnd).build();
            const p = new THREE.Vector3();
            const geo = ((o as THREE.Mesh).geometry as THREE.BufferGeometry).type.replace('Geometry', '');
            for (let i = 0; i < 300; i++) {
              sampler.sample(p);
              pts.push({ p: p.clone().applyMatrix4(o.matrixWorld), kind: `${kind} [${geo}]` });
            }
          }
        });
        for (const { p, kind } of pts) {
          if (grips.some((g) => g.distanceTo(p) < 0.05)) continue;
          for (const cap of caps) {
            const depth = cap.r - segDist(p, cap.a, cap.c);
            const key = kind;
            if (depth > 0.03 && depth > (worst.get(key)?.depth ?? 0)) worst.set(key, { depth, k, cap: cap.name, at: p.toArray().map((x) => x.toFixed(2)).join('/') + ' grip ' + grips[0].toArray().map((x) => x.toFixed(2)).join('/') });
          }
        }
      }
      for (const [kind, w] of worst) problems.push(`${m.id}: ${kind} steckt ${(w.depth * 100).toFixed(0)} cm im ${w.cap} (Phase ${w.k}) bei ${w.at}`);
    }
    console.log('KOLLISIONEN\n' + (problems.join('\n') || 'keine'));
    expect(problems).toEqual([]);
  }, 300000);
});
