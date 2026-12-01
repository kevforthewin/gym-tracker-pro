import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const load = () => loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe('3D-Übungen', () => {
  it('jede Übung hat eine 3D-Fassung ohne kaputte Werte', async () => {
    const b = await load();
    for (const m of ALL_MOVEMENTS) {
      const s = spec3D(m.id);
      expect(s, m.id).toBeDefined();
      for (const k of [0, 0.5, 1]) {
        applyP3(b, sampleP3(s!.frames, k));
        for (const n of ['head', 'wristR', 'ankleL'] as const) {
          const p = w(b.joints[n]);
          expect(Number.isFinite(p.x + p.y + p.z), `${m.id} ${n}`).toBe(true);
          expect(p.y, `${m.id} ${n} über dem Boden`).toBeGreaterThan(-0.02);
        }
      }
    }
  });
});

describe('3D-Haltungen (Best Practice)', () => {
  const at = async (id: string, k: number) => {
    const b = await load();
    applyP3(b, sampleP3(spec3D(id)!.frames, k));
    return b;
  };
  it('Kniebeuge: Hände an der Stange auf dem oberen Rücken, unten Oberschenkel etwa waagerecht', async () => {
    for (const k of [0, 1]) {
      const b = await at('squat', k);
      const bar = b.joints.chest.localToWorld(b.joints.neck.position.clone().add(new THREE.Vector3(0, -0.035, -0.08)));
      expect(Math.abs(w(b.grip.R).y - bar.y)).toBeLessThan(0.08);
      expect(w(b.joints.ankleR).y).toBeCloseTo(b.bindPos.ankleR.y, 2);
    }
    const b = await at('squat', 1);
    expect(Math.abs(w(b.joints.hipR).y - w(b.joints.kneeR).y)).toBeLessThan(0.12);
  });
  it('Latzug: Stange endet vor der oberen Brust, Ellenbogen unten', async () => {
    const b = await at('pulldown', 1);
    const neck = w(b.joints.neck);
    const g = w(b.grip.R);
    expect(g.z).toBeGreaterThan(neck.z + 0.05);
    expect(Math.abs(g.y - neck.y)).toBeLessThan(0.15);
    // Ellenbogen deutlich unter der Stange (nach unten-hinten gezogen)
    expect(w(b.joints.elbowR).y).toBeLessThan(g.y - 0.1);
  });
  it('Bankdrücken: Rücken flach auf der Bank, Füße am Boden', async () => {
    const b = await at('bench', 0);
    expect(Math.abs(w(b.joints.pelvis).y - w(b.joints.neck).y)).toBeLessThan(0.15);
    expect(w(b.joints.ankleR).y).toBeLessThan(0.12);
  });
  it('Kreuzheben: oben aufrecht, Stange vor den Oberschenkeln', async () => {
    const b = await at('deadlift', 1);
    expect(w(b.joints.neck).y - w(b.joints.pelvis).y).toBeGreaterThan(0.5);
    expect(w(b.grip.R).z).toBeGreaterThan(w(b.joints.hipR).z - 0.05);
  });
  it('Klimmzug: Füße hängen frei', async () => {
    const b = await at('pullup', 0);
    expect(w(b.joints.ankleR).y).toBeGreaterThan(0.1);
  });
});

describe('Bankdrücken: Berührpunkt der Stange', () => {
  const handInChest = async (id: string) => {
    const b = await load();
    applyP3(b, sampleP3(spec3D(id)!.frames, 0));
    const sh = b.joints.chest.worldToLocal(w(b.joints.shoulderR));
    const g = b.joints.chest.worldToLocal(w(b.grip.R));
    return g.y - sh.y; // Höhe relativ zum Schultergelenk entlang der Rumpfachse (m)
  };
  it('Schrägbank: obere Brust (0–10 cm unter dem Schultergelenk)', async () => {
    const dy = await handInChest('incline-bench');
    expect(dy).toBeLessThan(0);
    expect(dy).toBeGreaterThan(-0.1);
  });
  it('Flachbank: untere/mittlere Brust (10–22 cm unter dem Schultergelenk)', async () => {
    const dy = await handInChest('bench');
    expect(dy).toBeLessThan(-0.1);
    expect(dy).toBeGreaterThan(-0.22);
  });
});
