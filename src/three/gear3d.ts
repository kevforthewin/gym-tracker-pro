/**
 * Geräte für die 3D-Ansicht. Wie in 2D werden sie an Gelenkpositionen ausgerichtet:
 * feste Teile (Sitz, Lehne, Bank, Stangenhalter) an der Startpose, bewegte Teile (Griffe, Polster, Kabel) in jedem Frame.
 */
import * as THREE from 'three';
import type { Gear } from '../domain/movement';
import type { FrontGear } from '../domain/movementFront';
import type { Body3D, JointName } from './human3d';
import { yz, type Spec3D } from './library3d';

const metal = (color = 0x9a9aa2) => new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.85 });
const frame = () => new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.6, metalness: 0.4 });
const pad = () => new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.85 });
const plateMat = () => new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.5, metalness: 0.3 });

const W = (b: Body3D, n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
const mid = (a: THREE.Vector3, c: THREE.Vector3) => a.clone().add(c).multiplyScalar(0.5);
const UP = new THREE.Vector3(0, 1, 0);
const XAX = new THREE.Vector3(1, 0, 0);

function shadow<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

/** Quader zwischen a und b (Länge), Breite entlang x, Dicke senkrecht dazu */
function slab(a: THREE.Vector3, c: THREE.Vector3, width: number, thick: number, mat: THREE.Material) {
  const len = a.distanceTo(c);
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, len, thick), mat);
  placeAlong(m, a, c);
  return shadow(m);
}
function placeAlong(m: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3) {
  const y = c.clone().sub(a).normalize();
  const x = XAX.clone().sub(y.clone().multiplyScalar(XAX.dot(y)));
  if (x.lengthSq() < 1e-6) x.set(0, 0, 1);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  m.position.copy(mid(a, c));
}
/** Zylinder zwischen a und b */
function rod(a: THREE.Vector3, c: THREE.Vector3, r: number, mat: THREE.Material, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, seg), mat);
  setRod(m, a, c);
  return shadow(m);
}
function setRod(m: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3) {
  const d = c.clone().sub(a);
  m.scale.set(1, Math.max(1e-4, d.length()), 1);
  m.position.copy(mid(a, c));
  m.quaternion.setFromUnitVectors(UP, d.normalize());
}
const box = (w: number, h: number, d: number, mat: THREE.Material, pos: THREE.Vector3) => {
  const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.copy(pos);
  return m;
};
/** senkrechter Pfosten bis zum Boden */
const post = (top: THREE.Vector3, mat: THREE.Material, w = 0.06) => box(w, Math.max(0.01, top.y), w, mat, new THREE.Vector3(top.x, top.y / 2, top.z));

/** Langhantel entlang x */
function barbell(length = 1.9, plateR = 0.2) {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, length, 16), metal());
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  for (const s of [-1, 1]) {
    for (const [i, r] of [plateR, plateR * 0.8].entries()) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 40), plateMat());
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * (length / 2 - 0.12 - i * 0.05);
      g.add(plate);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 16), metal(0xc0c0c8));
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * (length / 2 - 0.2);
    g.add(collar);
  }
  return shadow(g);
}
/** Kurzhantel entlang z (Griffachse) */
function dumbbell() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), metal());
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), plateMat());
    head.rotation.x = Math.PI / 2;
    head.position.z = s * 0.1;
    g.add(head);
  }
  return shadow(g);
}
/** Griff am Gerät: kurzer Zylinder entlang der Griffachse (Kind des Griffpunkts) */
function handleGrip() {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.15, 14), pad());
  h.rotation.x = Math.PI / 2;
  g.add(h);
  return shadow(g);
}

interface Ctx {
  scene: THREE.Scene;
  b: Body3D;
  spec: Spec3D;
  /** Pose der Figur bei k setzen (für Startpositionen fester Teile) */
  pose: (k: number) => void;
}
type Updater = () => void;

/** Bezugspunkte der Figur in der aktuellen Pose */
function snap(b: Body3D) {
  const hipC = mid(W(b, 'hipR'), W(b, 'hipL'));
  const neck = W(b, 'neck');
  const shC = mid(W(b, 'shoulderR'), W(b, 'shoulderL'));
  const kneeC = mid(W(b, 'kneeR'), W(b, 'kneeL'));
  const ankleC = mid(W(b, 'ankleR'), W(b, 'ankleL'));
  const grips = { R: b.grip.R.getWorldPosition(new THREE.Vector3()), L: b.grip.L.getWorldPosition(new THREE.Vector3()) };
  const up = neck.clone().sub(hipC).normalize();
  // Rückseite des Rumpfs (in der Sagittalebene senkrecht zur Rumpfachse, nach hinten)
  const back = new THREE.Vector3(0, up.z, -up.y).normalize();
  return { hipC, neck, shC, kneeC, ankleC, grips, up, back, head: W(b, 'head') };
}

export function buildGear(ctx: Ctx): { update: Updater } {
  const { scene, b, spec } = ctx;
  const ups: Updater[] = [];
  const kinds: (Gear | FrontGear)[] = spec.src.gear;
  ctx.pose(0);
  const s0 = snap(b);
  const fr = frame();
  const pd = pad();
  let current = '';
  /** Teil hinzufügen; `kind` markiert, zu welchem Geräteteil es gehört (für die Kollisionsprüfung) */
  const add = <T extends THREE.Object3D>(o: T) => ((o.userData.kind = current), scene.add(o), o);

  for (const g of kinds) {
    current = g.k;
    switch (g.k) {
      case 'seat': {
        const top = s0.hipC.y - 0.105;
        add(box(0.42, 0.07, 0.44, pd, new THREE.Vector3(0, top - 0.035, s0.hipC.z + 0.06)));
        add(post(new THREE.Vector3(0, top - 0.07, s0.hipC.z + 0.02), fr, 0.07));
        break;
      }
      case 'backrest':
      case 'bench': {
        if (spec.src.view === 'front' || spec.src.view === 'back') {
          // Frontansicht „bench“ = Sitz mit Lehne
          const top = s0.hipC.y - 0.105;
          add(box(0.42, 0.07, 0.44, pd, new THREE.Vector3(0, top - 0.035, s0.hipC.z + 0.06)));
          add(post(new THREE.Vector3(0, top - 0.07, s0.hipC.z + 0.02), fr, 0.07));
          add(slab(s0.hipC.clone().addScaledVector(s0.back, 0.13), s0.neck.clone().addScaledVector(s0.back, 0.13).addScaledVector(s0.up, 0.08), 0.38, 0.08, pd));
          break;
        }
        const lying = Math.abs(s0.up.y) < 0.75;
        // Lehne hinter bzw. Bank unter dem Rumpf. Der Rumpf reicht vorne ~13 cm, hinten ~7 cm über die Gelenklinie:
        // in Bauchlage liegt das Polster daher tiefer als in Rückenlage
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(b.joints.chest.getWorldQuaternion(new THREE.Quaternion()));
        const n = g.k === 'bench' && lying ? new THREE.Vector3(0, -1, 0) : s0.back;
        const prone = lying && fwd.y < -0.5;
        const off = (prone ? 0.135 : 0.08) + 0.04;
        // Rückenlage: Bank endet am Gesäß (Beine gehen zum Boden), Bauchlage: Polster bis zu den Knien
        const a = s0.hipC.clone().addScaledVector(n, off).addScaledVector(s0.up, g.k === 'bench' && lying ? (prone ? -0.5 : -0.1) : -0.04);
        const c = s0.neck.clone().addScaledVector(n, off).addScaledVector(s0.up, 0.12);
        add(slab(a, c, spec.id === 'seated-dip' ? 0.2 : 0.25, 0.08, pd));
        if (g.k === 'bench' && lying) {
          for (const p of [a, c]) add(post(p.clone().addScaledVector(n, 0.05).setY(p.y - 0.04), fr, 0.06));
        } else {
          const low = a.y < c.y ? a : c;
          add(post(low.clone().addScaledVector(n, 0.05), fr, 0.06));
        }
        break;
      }
      case 'backPad': {
        const p = add(slab(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.24, 0.08, pd));
        ups.push(() => {
          const s = snap(b);
          placeAlong(p, s.hipC.clone().addScaledVector(s.back, 0.125), s.neck.clone().addScaledVector(s.back, 0.125).addScaledVector(s.up, 0.1));
        });
        // Schienen
        for (const x of [-0.45, 0.45]) add(rod(new THREE.Vector3(x, 0.05, s0.hipC.z - 0.5), new THREE.Vector3(x, 2.0, s0.hipC.z - 0.25), 0.03, fr));
        break;
      }
      case 'chestPad': {
        const c = s0.hipC.clone().lerp(s0.neck, 0.58).addScaledVector(s0.back, -0.16);
        add(box(0.3, 0.3, 0.07, pd, c));
        add(rod(c.clone().add(new THREE.Vector3(0, 0, 0.05)), c.clone().add(new THREE.Vector3(0, 0, 0.3)), 0.025, fr));
        add(post(c.clone().add(new THREE.Vector3(0, -0.1, 0.3)), fr, 0.07));
        break;
      }
      case 'hipPad': {
        const thigh = s0.kneeC.clone().sub(s0.hipC).normalize();
        // Vorderseite des Oberschenkels = Richtung, in die das Knie zeigt
        const kp = new THREE.Vector3(...spec.frames[0].R.leg.pole).setX(0);
        const front = kp.sub(thigh.clone().multiplyScalar(kp.dot(thigh))).normalize();
        // Rolle an den oberen Oberschenkeln unterhalb der Hüftbeuge, damit die Hüfte frei beugen kann
        const c = s0.hipC.clone().addScaledVector(thigh, 0.2).addScaledVector(front, 0.075 + 0.075);
        add(rod(c.clone().setX(-0.25), c.clone().setX(0.25), 0.07, pd, 20));
        add(post(c.clone().add(new THREE.Vector3(0, -0.08, -0.05)), fr, 0.07));
        const ak = s0.ankleC.clone().add(new THREE.Vector3(0, 0.08, -0.08));
        add(rod(ak.clone().setX(-0.2), ak.clone().setX(0.2), 0.045, pd, 16));
        // erhöhte Fußplattform unter den Füßen, Rahmen schräg zum Hüftpolster
        const foot = s0.ankleC.clone().add(new THREE.Vector3(0, -0.085, 0.04));
        add(box(0.42, 0.04, 0.3, fr, foot));
        add(post(foot.clone().add(new THREE.Vector3(0, -0.02, 0)), fr, 0.07));
        add(slab(foot.clone().add(new THREE.Vector3(0, -0.04, 0)), c.clone().add(new THREE.Vector3(0, -0.08, -0.05)), 0.1, 0.06, fr));
        break;
      }
      case 'step': {
        // Fußspitzen in der Startpose: Stufe darunter
        if (spec.id === 'hack-squat') {
          add(box(0.7, 0.06, 0.5, fr, new THREE.Vector3(0, 0.03, s0.ankleC.z + 0.05)));
          break;
        }
        // Stufe unter dem Vorfuß, Fersen hängen nach hinten frei
        const h = (spec.cfg.raise ?? 0.12) + 0.012;
        // Kante 3 cm hinter dem Fußballen (13 cm vor dem Sprunggelenk)
        add(box(0.7, h, 0.28, fr, new THREE.Vector3(0, h / 2, s0.ankleC.z + 0.1 + 0.14)));
        break;
      }
      case 'armPad': {
        const sR = W(b, 'shoulderR');
        const eR = W(b, 'elbowR');
        const dir = eR.clone().sub(sR).normalize();
        const down = new THREE.Vector3(0, -dir.z, dir.y).normalize();
        if (down.y > 0) down.negate();
        // Polster unter den Oberarmen, oberer Rand vor der Brust (Brust lehnt sich an)
        const a = sR.clone().addScaledVector(dir, 0.21).addScaledVector(down, 0.085).setX(0);
        const c = eR.clone().addScaledVector(dir, 0.03).addScaledVector(down, 0.085).setX(0);
        add(slab(a, c, 0.6, 0.06, pd));
        add(post(c.clone().add(new THREE.Vector3(0, -0.05, 0.06)), fr, 0.07));
        break;
      }
      case 'shoulderBench': {
        const c = s0.shC.clone().add(new THREE.Vector3(0, -0.19, -0.06));
        add(box(1.0, c.y, 0.36, pd, new THREE.Vector3(0, c.y / 2, c.z - 0.1)));
        break;
      }
      case 'dipBars': {
        for (const S of ['R', 'L'] as const) {
          const g0 = s0.grips[S];
          const a = g0.clone().add(new THREE.Vector3(0, -0.03, -0.32));
          const c = g0.clone().add(new THREE.Vector3(0, -0.03, 0.22));
          add(rod(a, c, 0.022, metal()));
          for (const p of [a, c]) add(post(p.clone().setY(p.y - 0.02), fr, 0.05));
        }
        break;
      }
      case 'handle': {
        if (spec.id === 'preacher' || spec.id === 'pullover') {
          // Bizeps-/Pullover-Maschine: durchgehende Griffstange zwischen den Händen
          const bar = add(rod(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0.016, metal()));
          ups.push(() => {
            const gR = b.grip.R.getWorldPosition(new THREE.Vector3());
            const gL = b.grip.L.getWorldPosition(new THREE.Vector3());
            const d = gL.clone().sub(gR).normalize();
            setRod(bar, gR.clone().addScaledVector(d, -0.08), gL.clone().addScaledVector(d, 0.08));
          });
          break;
        }
        for (const S of ['R', 'L'] as const) {
          if (spec.cfg.only && spec.cfg.only.side !== S) continue;
          const h = handleGrip();
          b.grip[S].add(h);
          // Hebel: vom Griff kurz nach außen, dann außen am Körper vorbei nach unten (bewegt sich mit)
          const out = S === 'R' ? -1 : 1;
          const a1 = add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.02, fr));
          const a2 = add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.024, fr));
          ups.push(() => {
            const gp = b.grip[S].getWorldPosition(new THREE.Vector3());
            const elbowSide = gp.clone().add(new THREE.Vector3(out * 0.13, 0, 0));
            setRod(a1, gp.clone().add(new THREE.Vector3(out * 0.05, 0, 0)), elbowSide);
            setRod(a2, elbowSide, elbowSide.clone().add(new THREE.Vector3(out * 0.02, -0.42, 0)));
          });
        }
        break;
      }
      case 'barbell':
      case 'barHip': {
        if (spec.id === 't-bar-row') {
          // Landmine: Stange vom Bodenanker zu den Händen, Scheiben am Ende
          // Anker weit hinten: Stange läuft flach zwischen den Beinen unter dem Körper durch
          const anchor = new THREE.Vector3(0, 0.03, s0.hipC.z - 1.8);
          const bar = add(rod(anchor, anchor.clone().add(new THREE.Vector3(0, 1, 0)), 0.016, metal()));
          const plate = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 36), plateMat()));
          const handle = add(rod(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0.016, metal()));
          ups.push(() => {
            const gm = mid(b.grip.R.getWorldPosition(new THREE.Vector3()), b.grip.L.getWorldPosition(new THREE.Vector3()));
            // Griff hängt unter der Stange; Stangenende mit Scheibe vor den Händen
            const onBar = gm.clone().add(new THREE.Vector3(0, 0.05, 0));
            const dir = onBar.clone().sub(anchor).normalize();
            const end = onBar.clone().addScaledVector(dir, 0.24);
            setRod(bar, anchor, end);
            plate.position.copy(end.clone().addScaledVector(dir, -0.04));
            plate.quaternion.setFromUnitVectors(UP, dir);
            setRod(handle, gm.clone().setX(-0.09), gm.clone().setX(0.09));
          });
          break;
        }
        const floorLift = ['deadlift', 'rdl', 'hip-thrust'].includes(spec.id);
        // SZ-Curl: kurze Stange mit kleinen Scheiben
        const bb = add(spec.id === 'ez-curl' ? barbell(1.2, 0.12) : barbell(floorLift ? 2.0 : 1.9, floorLift ? 0.225 : 0.2));
        ups.push(() => {
          const gm = mid(b.grip.R.getWorldPosition(new THREE.Vector3()), b.grip.L.getWorldPosition(new THREE.Vector3()));
          bb.position.copy(gm);
        });
        break;
      }
      case 'barBack': {
        const bb = add(barbell(2.0, 0.22));
        ups.push(() => {
          const p = b.joints.chest.localToWorld(b.joints.neck.position.clone().add(new THREE.Vector3(0, -0.035, -0.08)));
          bb.position.copy(p);
        });
        break;
      }
      case 'dumbbell':
      case 'dumbbells': {
        for (const S of ['R', 'L'] as const) {
          if (spec.cfg.only && spec.cfg.only.side !== S) continue;
          b.grip[S].add(dumbbell());
        }
        if (spec.cfg.only) {
          // Abstützen auf einer Bank
          const rest = W(b, spec.cfg.only.side === 'R' ? 'wristL' : 'wristR');
          const top = Math.max(0.1, rest.y - 0.05);
          add(box(0.32, 0.06, 0.55, pd, new THREE.Vector3(rest.x + 0.02, top - 0.03, rest.z - 0.12)));
          for (const dz of [-0.32, 0.08]) add(post(new THREE.Vector3(rest.x + 0.02, top - 0.06, rest.z + dz), fr, 0.05));
        }
        break;
      }
      case 'cable': {
        const [py, pz] = yz(g.from);
        const pulley = new THREE.Vector3(0, py, pz);
        const away = Math.sign(pz - (s0.grips.R.z + s0.grips.L.z) / 2) || 1;
        if (g.tower !== false) {
          const tz = pz + away * 0.08;
          const top = Math.max(py + 0.15, 2.1);
          add(box(0.12, top, 0.12, fr, new THREE.Vector3(0, top / 2, tz)));
        } else {
          // Latzug: Turm vor der Figur, Ausleger zur Rolle über dem Kopf
          const tz = s0.kneeC.z + 0.45;
          add(box(0.14, 2.5, 0.14, fr, new THREE.Vector3(0, 1.25, tz)));
          add(slab(new THREE.Vector3(0, py + 0.06, tz), new THREE.Vector3(0, py + 0.06, pz - 0.05), 0.08, 0.08, fr));
        }
        const wheel = add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 24), metal(0x6a6a72)));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.copy(pulley);
        const cableGeo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
        add(new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
        let bar: THREE.Object3D | null = null;
        // Kabelrudern: V-Griff mit zwei parallelen Handgriffen statt gerader Stange
        const vgrip = spec.id === 'row-cable';
        const vRods = vgrip ? [add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.014, metal())), add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.014, metal()))] : [];
        if (vgrip) for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip());
        if (g.bar && !vgrip) {
          const wide = spec.id === 'pulldown';
          bar = add(new THREE.Group());
          const straight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, wide ? 0.9 : 0.42, 14), metal());
          straight.rotation.z = Math.PI / 2;
          bar.add(straight);
          if (wide) {
            for (const s of [-1, 1]) {
              const end = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 12), metal());
              end.rotation.z = Math.PI / 2 + s * 0.35;
              end.position.set(s * 0.55, -0.045, 0);
              bar.add(end);
            }
          }
          shadow(bar);
        }
        const ropes = g.rope ? [add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.011, new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.8 }))), add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.011, new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.8 })))] : [];
        ups.push(() => {
          const gR = b.grip.R.getWorldPosition(new THREE.Vector3());
          const gL = b.grip.L.getWorldPosition(new THREE.Vector3());
          const gm = mid(gR, gL);
          let end = gm;
          if (bar) {
            bar.position.copy(gm).add(new THREE.Vector3(0, 0.015, 0));
          }
          if (vRods.length) {
            end = gm.clone().addScaledVector(pulley.clone().sub(gm).normalize(), 0.11);
            setRod(vRods[0], end, gR);
            setRod(vRods[1], end, gL);
          }
          if (ropes.length) {
            end = gm.clone().addScaledVector(pulley.clone().sub(gm).normalize(), 0.12);
            setRod(ropes[0], end, gR);
            setRod(ropes[1], end, gL);
          }
          cableGeo.setFromPoints([pulley, end]);
        });
        break;
      }
      case 'kneePad':
      case 'kneePads': {
        if (g.k === 'kneePads') {
          // Abduktoren: Polster außen, Adduktoren: innen – bewegen sich mit den Knien
          const outside = spec.id === 'abductor';
          for (const S of ['R', 'L'] as const) {
            const p = add(box(0.06, 0.16, 0.2, pd, new THREE.Vector3()));
            ups.push(() => {
              const k = W(b, `knee${S}`);
              const t = k.clone().sub(W(b, `hip${S}`)).setY(0).normalize();
              const out = new THREE.Vector3(S === 'R' ? -1 : 1, 0, 0);
              const n = out.sub(t.clone().multiplyScalar(out.dot(t))).normalize().multiplyScalar(outside ? 1 : -1);
              p.position.copy(k).addScaledVector(t, -0.07).addScaledVector(n, 0.115);
              p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
            });
          }
          break;
        }
        const roll = add(rod(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0.055, pd, 20));
        ups.push(() => {
          const s = snap(b);
          const t = s.kneeC.clone().sub(s.hipC).normalize();
          let n = new THREE.Vector3(0, t.z, -t.y).normalize();
          if (n.y < 0) n = n.negate();
          const c = s.kneeC.clone().addScaledVector(t, -0.05).addScaledVector(n, 0.075 + 0.06);
          setRod(roll, c.clone().setX(-0.26), c.clone().setX(0.26));
        });
        break;
      }
      case 'anklePad':
      case 'shinPadBack': {
        const r = add(rod(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0.055, pd, 20));
        ups.push(() => {
          const a = mid(W(b, 'ankleR'), W(b, 'ankleL'));
          const k = mid(W(b, 'kneeR'), W(b, 'kneeL'));
          const shin = k.clone().sub(a).normalize();
          // Schienbein-Vorderseite: senkrecht zum Unterschenkel, zur Fußspitze hin
          const toe = b.joints.ankleR.localToWorld(new THREE.Vector3(0, 0, 0.1)).sub(W(b, 'ankleR')).normalize();
          let front = toe.clone().sub(shin.clone().multiplyScalar(toe.dot(shin))).normalize();
          if (g.k === 'shinPadBack') front = front.negate();
          const c = a.clone().addScaledVector(shin, 0.06).addScaledVector(front, g.k === 'shinPadBack' ? 0.13 : 0.1);
          setRod(r, c.clone().setX(-0.22), c.clone().setX(0.22));
        });
        break;
      }
      case 'thighPad': {
        const kR = W(b, 'kneeR');
        const hR = W(b, 'hipR');
        const a = hR.clone().lerp(kR, 0.55).add(new THREE.Vector3(0, 0.12, 0)).setX(0);
        const c = kR.clone().add(new THREE.Vector3(0, 0.1, 0)).setX(0);
        add(slab(a, c, 0.42, 0.07, pd));
        break;
      }
      case 'footPlate': {
        const d = g.dir ? new THREE.Vector3(0, -g.dir[1], g.dir[0]).normalize() : s0.ankleC.clone().sub(s0.hipC).normalize();
        const plate = add(box(0.62, 0.55, 0.05, fr, new THREE.Vector3()));
        plate.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
        const moving = spec.id === 'leg-press';
        const place = () => {
          const a = mid(W(b, 'ankleR'), W(b, 'ankleL'));
          // Fußsohle: ca. 8 cm vom Sprunggelenk in Richtung Platte; Plattenmitte etwas Richtung Zehen
          const toes = new THREE.Vector3(0, d.z, -d.y);
          if (toes.y < 0) toes.negate();
          plate.position.copy(a).addScaledVector(d, 0.095).addScaledVector(toes, 0.08);
        };
        place();
        if (moving) {
          ups.push(place);
          const a0 = plate.position.clone();
          for (const x of [-0.36, 0.36]) add(rod(a0.clone().setX(x).addScaledVector(d, -0.2), a0.clone().setX(x).addScaledVector(d, 0.75), 0.025, frame()));
        } else add(post(plate.position.clone().add(new THREE.Vector3(0, -0.2, 0.05)), fr, 0.06));
        break;
      }
      case 'pullupBar':
      case 'pulldownBar': {
        if (g.k === 'pulldownBar') break;
        const y = (s0.grips.R.y + s0.grips.L.y) / 2 + 0.02;
        const z = (s0.grips.R.z + s0.grips.L.z) / 2;
        add(rod(new THREE.Vector3(-0.7, y, z), new THREE.Vector3(0.7, y, z), 0.016, metal()));
        for (const x of [-0.7, 0.7]) add(box(0.06, y + 0.25, 0.06, fr, new THREE.Vector3(x, (y + 0.25) / 2, z - 0.1)));
        break;
      }
      case 'beltWeight': {
        // Haltebügel vorne
        const gm = mid(s0.grips.R, s0.grips.L);
        add(rod(gm.clone().setX(-0.32), gm.clone().setX(0.32), 0.018, metal()));
        for (const x of [-0.32, 0.32]) add(post(gm.clone().setX(x), fr, 0.05));
        const chain = add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.008, metal()));
        const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 32), plateMat()));
        ups.push(() => {
          const p = s0.hipC.clone().add(new THREE.Vector3(0, 0, 0.12));
          const now = snap(b).hipC.clone().add(new THREE.Vector3(0, -0.05, 0.12));
          w.position.set(0, Math.max(0.05, now.y - 0.55), p.z);
          setRod(chain, now, w.position.clone().add(new THREE.Vector3(0, 0.03, 0)));
        });
        break;
      }
      case 'pecDeck': {
        // Rahmen hinter (Butterfly) bzw. vor (Reverse) der Figur, Arme von Drehpunkten über den Schultern
        const reverse = spec.id === 'reverse-fly';
        const zf = reverse ? s0.hipC.z + 0.7 : s0.hipC.z - 0.25;
        add(box(0.12, 2.0, 0.12, fr, new THREE.Vector3(0, 1.0, zf)));
        for (const S of ['R', 'L'] as const) {
          b.grip[S].add(handleGrip());
          // senkrechte Drehachse über/hinter dem Schultergelenk, waagerechter Arm zum Griff
          const sh = W(b, `shoulder${S}`);
          const axis = new THREE.Vector3(sh.x * 1.05, 0, sh.z + (reverse ? 0.05 : -0.06));
          add(rod(axis.clone().setY(sh.y + 0.2), axis.clone().setY(sh.y + 0.45), 0.03, fr));
          add(rod(axis.clone().setY(sh.y + 0.45), new THREE.Vector3(axis.x, sh.y + 0.45, zf), 0.03, fr));
          const arm = add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.022, fr));
          const drop = add(rod(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.02, fr));
          ups.push(() => {
            const gp = b.grip[S].getWorldPosition(new THREE.Vector3());
            // Arm über dem Oberarm führen (Griff hängt 17 cm darunter)
            const top = gp.clone().add(new THREE.Vector3(0, 0.17, 0));
            setRod(drop, gp, top);
            setRod(arm, top, axis.clone().setY(top.y));
          });
        }
        if (reverse) add(box(0.22, 0.3, 0.07, pd, s0.hipC.clone().lerp(s0.neck, 0.74).add(new THREE.Vector3(0, 0, 0.17))));
        break;
      }
      case 'cablesSide': {
        const hy = g.high ? 2.0 : 0.25;
        for (const S of ['R', 'L'] as const) {
          const sx = S === 'R' ? -1 : 1;
          const pulley = new THREE.Vector3(sx * 1.05, hy, s0.hipC.z - 0.05);
          add(box(0.12, 2.2, 0.12, fr, new THREE.Vector3(sx * 1.15, 1.1, pulley.z)));
          const geo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
          add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
          b.grip[S].add(handleGrip());
          ups.push(() => geo.setFromPoints([pulley, b.grip[S].getWorldPosition(new THREE.Vector3())]));
        }
        break;
      }
      default:
        break;
    }
  }
  current = 'cable';
  if (spec.id === 'ext-rotation') {
    // Kabel von der Gegenseite auf Ellenbogenhöhe
    const pulley = new THREE.Vector3(0.75, W(b, 'elbowR').y, s0.hipC.z + 0.25);
    add(box(0.12, 2.0, 0.12, fr, new THREE.Vector3(0.85, 1.0, pulley.z)));
    const geo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
    add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
    b.grip.R.add(handleGrip());
    ups.push(() => geo.setFromPoints([pulley, b.grip.R.getWorldPosition(new THREE.Vector3())]));
  }
  return { update: () => ups.forEach((u) => u()) };
}
