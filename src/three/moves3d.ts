import * as THREE from 'three';
import type { Body3D, JointName } from './human3d';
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
const FIST = 80;
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const eul = new THREE.Euler(0, 0, 0, 'XZY');
const qInv = new THREE.Quaternion();
const qClav = new THREE.Quaternion();

/**
 * Pose anwenden und Figur verankern (Füße am Boden bzw. Becken auf dem Sitz).
 * Winkel beschreiben die hängende Grundhaltung; die Ruhe-Korrektur der A-Pose wird hier eingerechnet:
 *   lokal = rest(Eltern)⁻¹ · Pose · rest(Segment)
 */
export function applyPose(b: Body3D, m: Move3D, p: Pose3D) {
  const j = b.joints;
  const set = (name: JointName, x: number, y: number, z: number, pre?: THREE.Quaternion) => {
    const o = j[name];
    o.quaternion.setFromEuler(eul.set(x, y, z, 'XZY'));
    if (pre) o.quaternion.premultiply(pre);
    const parent = b.parentOf[name];
    const rp = parent && b.rest[parent];
    if (rp) o.quaternion.premultiply(qInv.copy(rp).invert());
    const rs = b.rest[name];
    if (rs) o.quaternion.multiply(rs);
  };
  set('pelvis', R(p.pelvis), 0, 0);
  set('spine', R(p.spine * 0.5), 0, 0);
  set('chest', R(p.spine * 0.5), 0, 0);
  set('neck', R(-p.spine * 0.3 - p.pelvis * 0.4), 0, 0);
  set('head', R(-p.spine * 0.15 - p.pelvis * 0.2), 0, 0);
  for (const [side, s] of [['R', -1], ['L', 1]] as const) {
    // Schulterblatt-Rhythmus: ab ~30° Armhebung hebt sich die Schulter ein Stück mit
    const elev = 0.2 * Math.max(0, Math.max(p.arm.abd, p.arm.flex) - 30);
    set(`clavicle${side}`, 0, 0, R(s * elev));
    qClav.setFromEuler(eul.set(0, 0, R(s * elev), 'XZY')).invert();
    // Reihenfolge XZY: erst Drehung um die Oberarmachse, dann Abspreizen, dann nach vorne heben
    set(`shoulder${side}`, R(-p.arm.flex), R(s * p.arm.rot), R(s * p.arm.abd), qClav);
    set(`elbow${side}`, R(-p.elbow), 0, 0);
    set(`wrist${side}`, 0, 0, 0);
    // Faust: Finger um die Grundgelenk-Achse einrollen (Hand hält Stange bzw. Hantel)
    j[`fingers${side}`].quaternion.setFromAxisAngle(b.knuckleAxis[side], R(FIST * (side === 'R' ? 1 : -1)));
    set(`hip${side}`, R(-p.hip.flex), 0, R(s * p.hip.abd));
    set(`knee${side}`, R(p.knee), 0, 0);
  }
  b.root.position.set(0, 0, 0);
  b.root.updateMatrixWorld(true);
  // Füße flach auf den Boden stellen (Fuß hat keine Ruhe-Korrektur)
  for (const side of ['R', 'L'] as const) {
    const an = j[`ankle${side}`];
    an.parent!.getWorldQuaternion(an.quaternion);
    an.quaternion.invert();
  }
  b.root.updateMatrixWorld(true);
  if (m.anchor === 'feet') {
    const a = j.ankleR.getWorldPosition(tmpV).add(j.ankleL.getWorldPosition(tmpV2)).multiplyScalar(0.5);
    b.root.position.set(0, b.bind.ankleY - a.y, -a.z);
  } else {
    // Sitzbeinhöcker liegen etwa 9 cm unter den Hüftgelenken
    const h = j.hipR.getWorldPosition(tmpV).add(j.hipL.getWorldPosition(tmpV2)).multiplyScalar(0.5);
    b.root.position.set(0, (m.seatHeight ?? 0.55) + 0.09 - h.y, -h.z);
  }
  b.root.updateMatrixWorld(true);
}
