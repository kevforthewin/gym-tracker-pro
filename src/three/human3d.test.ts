import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loadHuman } from './human3d';
import { applyPose, MOVES_3D } from './moves3d';

const load = () => {
  const buf = readFileSync('src/assets/human.bin');
  return loadHuman(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const move = (id: string) => MOVES_3D.find((m) => m.id === id)!;
const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe('3D-Figur (MakeHuman)', () => {
  it('steht mit den Füßen auf dem Boden und ist ~1,77 m groß', async () => {
    const b = await load();
    applyPose(b, move('lateral-raise'), move('lateral-raise').start);
    expect(w(b.joints.ankleR).y).toBeCloseTo(b.bind.ankleY, 2);
    expect(w(b.joints.head).y).toBeGreaterThan(1.5);
  });

  it('Kniebeuge: Hände greifen die Stange hinter dem Hals', async () => {
    const b = await load();
    const m = move('squat');
    for (const p of [m.start, m.end]) {
      applyPose(b, m, p);
      const bar = b.joints.chest.localToWorld(b.joints.neck.position.clone().add(new THREE.Vector3(0, -0.035, -0.08)));
      const g = w(b.grip.R);
      expect(Math.abs(g.y - bar.y)).toBeLessThan(0.05);
      expect(Math.abs(g.z - bar.z)).toBeLessThan(0.05);
      expect(w(b.joints.elbowR).y).toBeLessThan(g.y - 0.15);
    }
  });

  it('Latzug: Stange endet vor der oberen Brust, Ellenbogen unten', async () => {
    const b = await load();
    const m = move('pulldown');
    applyPose(b, m, m.end);
    const g = w(b.grip.R);
    const neck = w(b.joints.neck);
    expect(g.z).toBeGreaterThan(neck.z + 0.08);
    expect(Math.abs(g.y - neck.y)).toBeLessThan(0.1);
    expect(w(b.joints.elbowR).y).toBeLessThan(g.y - 0.2);
    applyPose(b, m, m.start);
    expect(w(b.grip.R).y).toBeGreaterThan(neck.y + 0.5);
  });
});
