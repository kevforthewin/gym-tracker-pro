/**
 * Bewegungsqualität aller 3D-Übungen:
 *  - kein Gelenk springt (Lage-Beschleunigung, Drehung je Schritt), auch nicht bei fast gestreckten Gelenken
 *  - Ferse und Zehen bleiben über dem Boden
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TECHNIK_KEYS } from '../domain/technik';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('3D-Bewegungen laufen ruhig und bleiben über dem Boden', () => {
  it('alle Übungen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    const N = 96;
    // Ferse und Zehenspitze im System des Sprunggelenks (am Modell gemessen)
    const footPts = [new THREE.Vector3(0, -0.073, -0.06), new THREE.Vector3(0, -0.09, 0.27)];
    for (const id of TECHNIK_KEYS) {
      const spec = spec3D(id)!;
      const P: Record<string, THREE.Vector3[]> = {};
      const Q: Record<string, THREE.Quaternion[]> = {};
      let low = 0;
      for (let s = 0; s <= N; s++) {
        applyP3(b, sampleP3(spec.frames, s / N));
        for (const [n, j] of Object.entries(b.joints)) {
          (P[n] ??= []).push(j.getWorldPosition(new THREE.Vector3()));
          (Q[n] ??= []).push(j.getWorldQuaternion(new THREE.Quaternion()));
        }
        for (const S of ['R', 'L'] as const) for (const f of footPts) low = Math.min(low, b.joints[`ankle${S}`].localToWorld(f.clone()).y);
      }
      for (const n of Object.keys(P)) {
        for (let s = 1; s < N; s++) {
          const acc = P[n][s + 1].clone().sub(P[n][s].clone().multiplyScalar(2)).add(P[n][s - 1]).length();
          const rot = THREE.MathUtils.radToDeg(Q[n][s].angleTo(Q[n][s + 1]));
          if (acc > 0.025 || rot > 15) {
            problems.push(`${id}: ${n} springt bei k=${(s / N).toFixed(2)} (${(acc * 100).toFixed(1)} cm, ${rot.toFixed(0)}°)`);
            break;
          }
        }
      }
      if (low < -0.025) problems.push(`${id}: Fuß ${(-low * 100).toFixed(1)} cm im Boden`);
    }
    console.log('QUALITÄT\n' + (problems.join('\n') || 'ok'));
    expect(problems).toEqual([]);
  }, 600_000);
});
