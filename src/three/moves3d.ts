import * as THREE from 'three';
import type { Body3D, JointName } from './body3d';
import type { Move3D, Pose3D } from './moves3dData';

export * from './moves3dData';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export function lerp3(a: Pose3D, b: Pose3D, k: number): Pose3D {
  return {
    pelvis: mix(a.pelvis, b.pelvis, k),
    spine: mix(a.spine, b.spine, k),
    arm: { flex: mix(a.arm.flex, b.arm.flex, k), abd: mix(a.arm.abd, b.arm.abd, k), rot: mix(a.arm.rot, b.arm.rot, k) },
    elbow: mix(a.elbow, b.elbow, k),
    hip: { flex: mix(a.hip.flex, b.hip.flex, k), abd: mix(a.hip.abd, b.hip.abd, k) },
    knee: mix(a.knee, b.knee, k),
  };
}

const R = THREE.MathUtils.degToRad;
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();

/** Pose anwenden und Figur verankern (Füße am Boden bzw. Becken auf dem Sitz) */
export function applyPose(b: Body3D, m: Move3D, p: Pose3D) {
  const j = b.joints;
  j.pelvis.rotation.set(R(p.pelvis), 0, 0);
  j.spine.rotation.set(R(p.spine), 0, 0);
  j.chest.rotation.set(0, 0, 0);
  j.neck.rotation.set(R(-p.spine * 0.4 - p.pelvis * 0.5), 0, 0);
  for (const [side, s] of [['R', -1], ['L', 1]] as const) {
    const sh = j[`shoulder${side}` as JointName];
    // Reihenfolge XZY: erst Drehung um die Oberarmachse, dann Abspreizen, dann nach vorne heben
    sh.rotation.set(R(-p.arm.flex), R(s * p.arm.rot), R(s * p.arm.abd));
    j[`elbow${side}` as JointName].rotation.set(R(-p.elbow), 0, 0);
    j[`wrist${side}` as JointName].rotation.set(0, 0, 0);
    j[`hip${side}` as JointName].rotation.set(R(-p.hip.flex), 0, R(s * p.hip.abd));
    j[`knee${side}` as JointName].rotation.set(R(p.knee), 0, 0);
  }
  b.root.position.set(0, 0, 0);
  b.root.updateMatrixWorld(true);
  // Füße flach auf den Boden stellen
  for (const side of ['R', 'L'] as const) {
    const an = j[`ankle${side}` as JointName];
    an.parent!.getWorldQuaternion(tmpQ);
    an.quaternion.copy(tmpQ.invert());
  }
  b.root.updateMatrixWorld(true);
  if (m.anchor === 'feet') {
    // Knöchel auf 0,068 m Höhe, Ferse an Ort und Stelle
    const a = j.ankleR.getWorldPosition(new THREE.Vector3()).add(j.ankleL.getWorldPosition(tmpV)).multiplyScalar(0.5);
    b.root.position.set(0, 0.068 - a.y, -a.z);
  } else {
    const pel = j.pelvis.getWorldPosition(tmpV);
    b.root.position.set(0, (m.seatHeight ?? 0.55) + 0.06 - pel.y, -pel.z);
  }
  b.root.updateMatrixWorld(true);
}
