/**
 * Messwerte einer 3D-Pose für die Best-Practice-Prüfung (Winkel in Grad, Längen in cm).
 * Rumpf-Koordinaten: x = zur Körperseite, y = Rumpfachse nach oben, z = nach vorne (aus dem Brustkorb).
 */
import * as THREE from 'three';
import type { Body3D, JointName } from './human3d';

const W = (b: Body3D, n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
const deg = (r: number) => (r * 180) / Math.PI;
const ang = (a: THREE.Vector3, c: THREE.Vector3) => deg(a.angleTo(c));

export interface PoseMetrics {
  /** Ellenbogenbeugung (0 = gestreckt) */
  elbowFlex: number;
  /** Oberarm-Winkel zum Rumpf (0 = hängt am Körper, 90 = waagerecht abgespreizt bzw. vorgehoben) */
  armToTorso: number;
  /** Oberarm vor der Körperebene (0 = genau seitlich, 90 = genau nach vorne, negativ = hinter dem Körper) */
  armForward: number;
  /** Oberarm über (+) / unter (−) Schulterhöhe relativ zum Rumpf (Höhenwinkel) */
  armElevation: number;
  /** Unterarm-Abweichung von der Senkrechten (Welt) */
  forearmFromVertical: number;
  /** Griffbreite / Schulterbreite */
  gripWidthRatio: number;
  /** Hand relativ zur Schulter im Rumpfsystem (cm): [seitlich, oben, vorne] */
  handRel: [number, number, number];
  /** Rumpfneigung zur Senkrechten (Welt, 0 = aufrecht, 90 = waagerecht) */
  torsoFromVertical: number;
  kneeFlex: number;
  /** Hüftbeugung (0 = Bein in Rumpfverlängerung) */
  hipFlex: number;
}

export function measure(b: Body3D, side: 'R' | 'L' = 'R'): PoseMetrics {
  const sh = W(b, `shoulder${side}`);
  const el = W(b, `elbow${side}`);
  const gr = b.grip[side].getWorldPosition(new THREE.Vector3());
  const hip = W(b, `hip${side}`);
  const knee = W(b, `knee${side}`);
  const ankle = W(b, `ankle${side}`);
  const hipC = W(b, 'hipR').add(W(b, 'hipL')).multiplyScalar(0.5);
  const neck = W(b, 'neck');
  const up = neck.clone().sub(hipC).normalize();
  const q = b.joints.chest.getWorldQuaternion(new THREE.Quaternion());
  let fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  fwd = fwd.sub(up.clone().multiplyScalar(fwd.dot(up))).normalize();
  const sideV = new THREE.Vector3().crossVectors(up, fwd).normalize().multiplyScalar(side === 'R' ? -1 : 1);
  const toT = (v: THREE.Vector3): [number, number, number] => [v.dot(sideV), v.dot(up), v.dot(fwd)];
  const ua = el.clone().sub(sh);
  // Unterarm bis zum Handgelenk (Griffpunkt liegt in der Faust und dreht mit der Hand)
  const fa = W(b, `wrist${side}`).sub(el);
  const u = toT(ua.clone().normalize());
  const hr = toT(gr.clone().sub(sh));
  const shoulderW = W(b, 'shoulderR').distanceTo(W(b, 'shoulderL'));
  const gripW = b.grip.R.getWorldPosition(new THREE.Vector3()).distanceTo(b.grip.L.getWorldPosition(new THREE.Vector3()));
  const r = (x: number) => Math.round(x);
  return {
    elbowFlex: r(ang(ua, fa)),
    armToTorso: r(ang(ua, up.clone().negate())),
    armForward: r(deg(Math.atan2(u[2], Math.max(1e-6, Math.abs(u[0]))) * (u[0] < 0 && Math.abs(u[0]) > 0.15 ? 1 : 1))),
    armElevation: r(deg(Math.asin(Math.max(-1, Math.min(1, u[1]))))),
    forearmFromVertical: r(Math.min(ang(fa, new THREE.Vector3(0, 1, 0)), ang(fa, new THREE.Vector3(0, -1, 0)))),
    gripWidthRatio: Math.round((gripW / shoulderW) * 100) / 100,
    handRel: [r(hr[0] * 100), r(hr[1] * 100), r(hr[2] * 100)],
    torsoFromVertical: r(ang(up, new THREE.Vector3(0, 1, 0))),
    kneeFlex: r(ang(knee.clone().sub(hip), ankle.clone().sub(knee))),
    hipFlex: r(ang(knee.clone().sub(hip), up.clone().negate())),
  };
}
