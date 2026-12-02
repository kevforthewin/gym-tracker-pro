/**
 * Qualitäts-Audit aller 3D-Übungen (nur mit AUDIT=1): misst am echten, verformten Mesh
 *  - Boden: wie tief Haut/Muskeln unter den Boden sinken
 *  - Geräte: wie tief Körperpunkte in Geräteteilen stecken (orientierte Quader der Teile)
 *  - Springen: plötzliche Beschleunigungen einzelner Muskelpunkte zwischen Animationsschritten
 * Ergebnis als JSON in AUDIT_OUT.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { TECHNIK_KEYS } from '../domain/technik';
import { buildGear } from './gear3d';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

import mm from '../assets/muscles.json';
const MM = mm as unknown as { vertices: number; triangles: number; parts: { name: string }[] };
const MPARTS = MM.parts.map((p) => p.name);
const MPART = (() => {
  const raw = buf('src/assets/muscles.bin');
  const n = MM.vertices;
  const pad = (x: number) => x + ((4 - (x % 4)) % 4);
  const off = n * 12 + pad(MM.triangles * 6) + pad(n * 4) + pad(n * 4) + pad(n);
  return new Uint8Array(raw, off, n);
})();

it.skipIf(!process.env.AUDIT)('Audit', async () => {
  void ALL_MOVEMENTS;
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  const meshes: THREE.SkinnedMesh[] = [];
  b.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
  // Stichprobe: jeder 7. Punkt
  const sample = meshes.map((m) => Array.from({ length: Math.floor(m.geometry.attributes.position.count / 7) }, (_, i) => i * 7));
  const posAll = () => {
    b.root.updateMatrixWorld(true);
    return meshes.map((m, mi) => {
      m.skeleton.update();
      const v = new THREE.Vector3();
      return sample[mi].map((i) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone());
    });
  };
  const only = process.env.IDS?.split(',');
  const out: Record<string, unknown> = {};
  for (const id of only ?? TECHNIK_KEYS) {
    const spec = spec3D(id)!;
    for (const S of ['R', 'L'] as const) b.grip[S].clear();
    const group = new THREE.Group();
    const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
    const gear = buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
    const N = 24;
    let floor = 0;
    let floorK = 0;
    let floorAt = '';
    const inGear = new Map<string, { d: number; k: number }>();
    let jump = 0;
    let jumpK = 0;
    let jumpPart = '';
    let prev: THREE.Vector3[][] | null = null;
    let prev2: THREE.Vector3[][] | null = null;
    for (let s = 0; s <= N; s++) {
      const k = s / N;
      pose(k);
      gear.update();
      group.updateMatrixWorld(true);
      const P = posAll();
      // Boden (Haut = Mesh 0, Muskeln = Mesh 1)
      for (const arr of P)
        for (const p of arr)
          if (-p.y > floor) {
            floor = -p.y;
            floorK = k;
            let best = 9;
            for (const [n, j] of Object.entries(b.joints)) {
              const d = j.getWorldPosition(new THREE.Vector3()).distanceTo(p);
              if (d < best) ((best = d), (floorAt = n));
            }
          }
      // Geräte: Punkt in orientiertem Quader eines Geräteteils (ohne Griffe/Hanteln an der Hand)
      const grips = [b.grip.R.getWorldPosition(new THREE.Vector3()), b.grip.L.getWorldPosition(new THREE.Vector3())];
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const kind = (o.userData.kind as string) ?? o.parent?.userData.kind ?? '?';
        m.geometry.computeBoundingBox();
        const bb = m.geometry.boundingBox!;
        const inv = m.matrixWorld.clone().invert();
        const sc = new THREE.Vector3().setFromMatrixScale(m.matrixWorld);
        for (const arr of P)
          for (const p of arr) {
            if (grips.some((g) => g.distanceTo(p) < 0.12)) continue;
            const q = p.clone().applyMatrix4(inv);
            if (!bb.containsPoint(q)) continue;
            // Eindringtiefe = Abstand zur nächsten Fläche (in Metern)
            const d = Math.min(
              (q.x - bb.min.x) * sc.x,
              (bb.max.x - q.x) * sc.x,
              (q.y - bb.min.y) * sc.y,
              (bb.max.y - q.y) * sc.y,
              (q.z - bb.min.z) * sc.z,
              (bb.max.z - q.z) * sc.z,
            );
            if (d > (inGear.get(kind)?.d ?? 0.015)) inGear.set(kind, { d, k });
          }
      });
      // Springen: zweite Differenz der Muskelpunkte (Mesh 1) relativ zum Median
      if (prev && prev2) {
        const acc: number[] = [];
        P[P.length - 1].forEach((p, i) => acc.push(p.clone().sub(prev![P.length - 1][i].clone().multiplyScalar(2)).add(prev2![P.length - 1][i]).length()));
        const sorted = [...acc].sort((a, c) => a - c);
        const max = sorted[sorted.length - 1];
        if (max > jump) {
          jump = max;
          jumpK = k;
          const vi = sample[P.length - 1][acc.indexOf(max)];
          jumpPart = MPARTS[MPART[vi]] ?? '?';
        }
      }
      prev2 = prev;
      prev = P;
    }
    out[id] = {
      floorCm: +(floor * 100).toFixed(1),
      floorK,
      floorAt,
      gear: Object.fromEntries([...inGear].map(([kd, v]) => [kd, { cm: +(v.d * 100).toFixed(1), k: v.k }])),
      jumpCm: +(jump * 100).toFixed(1),
      jumpK: +jumpK.toFixed(2),
      jumpPart,
    };
    console.log(id, JSON.stringify(out[id]));
  }
  if (process.env.AUDIT_OUT) writeFileSync(process.env.AUDIT_OUT, JSON.stringify(out, null, 1));
}, 3_000_000);
