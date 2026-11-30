/**
 * Anatomische 3D-Figur (prozedural, ohne fremde Modelle).
 *
 * Proportionen nach Drillis & Contini (1966) bzw. Winter, „Biomechanics and Motor Control of Human Movement“:
 * Körpergröße H = 1,75 m; Schulterhöhe 0,818 H, Hüftgelenk 0,530 H, Knie 0,285 H, Knöchel 0,039 H,
 * Oberarm 0,186 H, Unterarm 0,146 H, Hand 0,108 H, Oberschenkel 0,245 H, Unterschenkel 0,246 H,
 * Schulterbreite 0,259 H, Hüftbreite 0,191 H, Fußlänge 0,152 H.
 *
 * Koordinaten: y nach oben, Figur blickt nach +z, rechte Körperseite bei −x.
 * Jedes Segment hängt in Ruhe nach unten (−y) bzw. zeigt der Rumpf nach oben (+y).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';

const H = 1.75;
export const SEG = {
  upperArm: 0.186 * H,
  forearm: 0.146 * H,
  hand: 0.108 * H,
  thigh: 0.245 * H,
  shank: 0.246 * H,
  foot: 0.152 * H,
  shoulderHalf: (0.259 * H) / 2 - 0.035,
  hipHalf: (0.191 * H) / 2 - 0.01,
};

export type Side = 'R' | 'L';
export type JointName =
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | `shoulder${Side}`
  | `elbow${Side}`
  | `wrist${Side}`
  | `hip${Side}`
  | `knee${Side}`
  | `ankle${Side}`;

export interface Body3D {
  root: THREE.Group;
  joints: Record<JointName, THREE.Object3D>;
  setRoles: (primary: Highlight[], secondary: Highlight[]) => void;
}

// ---------------- Materialien ----------------
export const COLORS = {
  skin: 0xb9b9c0,
  muscle: 0xbcbcc3,
  primary: 0xff6a2c,
  secondary: 0x9b5a3f,
};
const skinMat = () => new THREE.MeshStandardMaterial({ color: COLORS.skin, roughness: 0.62, metalness: 0.02 });
const muscleMat = () => new THREE.MeshStandardMaterial({ color: COLORS.muscle, roughness: 0.5, metalness: 0.02 });

// ---------------- Formen ----------------
/** Rotationskörper entlang −y mit Radiusprofil; `sx/sz` geben elliptischen Querschnitt */
function lathe(profile: [number, number][], length: number, sx = 1, sz = 1, segments = 28) {
  // profile: [t (0..1 entlang der Länge), r]
  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(r, 0.0001), -t * length));
  const g = new THREE.LatheGeometry(pts, segments);
  g.scale(sx, 1, sz);
  g.computeVertexNormals();
  return g;
}
/** weiches Profil mit Zwischenpunkten (Catmull-Rom) */
function smooth(profile: [number, number][], n = 24): [number, number][] {
  const curve = new THREE.SplineCurve(profile.map(([t, r]) => new THREE.Vector2(t, r)));
  return curve.getPoints(n).map((p) => [p.x, p.y]);
}
/** Muskelbauch: Ellipsoid mit Position/Größe/Neigung im Segmentraum */
function belly(size: [number, number, number], pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], detail = 24) {
  const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.75));
  // leicht spindelförmig: Enden spitzer als die Mitte
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 1 - 0.18 * y * y;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.scale(size[0], size[1], size[2] * 0.78);
  g.rotateX(rot[0]);
  g.rotateY(rot[1]);
  g.rotateZ(rot[2]);
  g.translate(...pos);
  g.computeVertexNormals();
  return g;
}

export function buildBody(): Body3D {
  const root = new THREE.Group();
  const muscles = new Map<Highlight, THREE.Mesh[]>();
  const allMuscles: THREE.Mesh[] = [];
  const joints = {} as Record<JointName, THREE.Object3D>;
  const node = (name: JointName, parent: THREE.Object3D, pos: [number, number, number]) => {
    const o = new THREE.Group();
    o.name = name;
    o.position.set(...pos);
    o.rotation.order = 'XZY';
    parent.add(o);
    joints[name] = o;
    return o;
  };
  const skin = (g: THREE.BufferGeometry, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(g, skinMat());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const muscle = (h: Highlight | null, g: THREE.BufferGeometry, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(g, muscleMat());
    m.castShadow = true;
    parent.add(m);
    allMuscles.push(m);
    if (h) muscles.set(h, [...(muscles.get(h) ?? []), m]);
    return m;
  };

  // ---------------- Becken + Rumpf ----------------
  const pelvis = node('pelvis', root, [0, 0.95, 0]);
  // Becken: breiter, flacher Körper
  skin(lathe(smooth([[0, 0.14], [0.35, 0.168], [0.75, 0.16], [1, 0.11]]), 0.2, 1, 0.68).translate(0, 0.08, 0), pelvis);

  const spine = node('spine', pelvis, [0, 0.07, 0]);
  // Taille → Brustkorb: Profil nach oben (y+), deshalb Länge negativ ausgerichtet
  const trunk = lathe(
    smooth([
      [0, 0.142],
      [0.25, 0.135],
      [0.5, 0.15],
      [0.72, 0.168],
      [0.9, 0.17],
      [1, 0.14],
    ]),
    0.46,
    1,
    0.6,
  );
  trunk.rotateX(Math.PI); // nach oben zeigen lassen
  skin(trunk, spine);

  const chest = node('chest', spine, [0, 0.27, 0]);
  // Schultergürtel: Schlüsselbein-Linie
  const yoke = new THREE.CapsuleGeometry(0.055, 0.3, 8, 18);
  yoke.rotateZ(Math.PI / 2);
  yoke.scale(1, 0.8, 0.9);
  yoke.translate(0, 0.165, -0.005);
  skin(yoke, chest);

  // ---- Brust (großer Brustmuskel): fächerförmig vom Brustbein zur Achsel
  for (const s of [-1, 1]) {
    muscle('chest', belly([0.085, 0.06, 0.035], [s * 0.075, 0.1, 0.07], [0.15, 0, s * -0.35]), chest);
  }
  // ---- Bauch: gerader Bauchmuskel in 3 Reihen × 2, schräge Bauchmuskeln seitlich
  for (const s of [-1, 1])
    for (const [i, y] of [0.15, 0.05, -0.05].entries()) {
      muscle('abs', belly([0.029, 0.038 - i * 0.003, 0.016], [s * 0.034, y, 0.08]), spine);
    }
  for (const s of [-1, 1]) muscle('abs', belly([0.035, 0.1, 0.05], [s * 0.115, 0.06, 0.035], [0, 0, s * 0.15]), spine);
  // ---- Rücken: Trapez (oben, rautenförmig), Latissimus (Flügel), Rückenstrecker (zwei Säulen)
  muscle('traps', belly([0.11, 0.09, 0.024], [0, 0.165, -0.062], [-0.25, 0, 0]), chest);
  for (const s of [-1, 1]) muscle('traps', belly([0.045, 0.06, 0.04], [s * 0.075, 0.215, -0.02], [0, 0, s * 0.6]), chest);
  for (const s of [-1, 1]) muscle('lats', belly([0.07, 0.17, 0.04], [s * 0.11, 0.0, -0.06], [0.1, s * 0.3, s * -0.32]), chest);
  for (const s of [-1, 1]) muscle('lowerBack', belly([0.03, 0.14, 0.028], [s * 0.038, 0.08, -0.082]), spine);

  // ---------------- Hals + Kopf ----------------
  const neck = node('neck', chest, [0, 0.2, 0]);
  const neckG = new THREE.CylinderGeometry(0.045, 0.055, 0.1, 20);
  neckG.translate(0, 0.04, 0);
  skin(neckG, neck);
  const head = node('head', neck, [0, 0.09, 0]);
  const skull = new THREE.SphereGeometry(1, 32, 24);
  skull.scale(0.078, 0.1, 0.094);
  skull.translate(0, 0.1, -0.005);
  skin(skull, head);
  const jaw = new THREE.SphereGeometry(1, 24, 16);
  jaw.scale(0.06, 0.055, 0.07);
  jaw.translate(0, 0.045, 0.03);
  skin(jaw, head);
  const nose = new THREE.ConeGeometry(0.014, 0.035, 12);
  nose.rotateX(Math.PI / 2);
  nose.translate(0, 0.09, 0.098);
  skin(nose, head);
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(1, 12, 10);
    ear.scale(0.012, 0.028, 0.02);
    ear.translate(s * 0.078, 0.095, -0.005);
    skin(ear, head);
  }

  // ---------------- Arme ----------------
  for (const [side, s] of [['R', -1], ['L', 1]] as const) {
    const sh = node(`shoulder${side}`, chest, [s * SEG.shoulderHalf, 0.165, -0.01]);
    // Oberarm
    skin(lathe(smooth([[0, 0.05], [0.2, 0.047], [0.55, 0.043], [0.85, 0.036], [1, 0.036]]), SEG.upperArm, 1, 0.95), sh);
    // Deltamuskel: vorderer, seitlicher, hinterer Anteil als Kappe
    muscle('frontDelt', belly([0.04, 0.075, 0.035], [s * 0.005, -0.045, 0.035], [0.25, 0, 0]), sh);
    muscle('sideDelt', belly([0.038, 0.08, 0.04], [s * 0.03, -0.05, 0], [0, 0, s * 0.15]), sh);
    muscle('rearDelt', belly([0.04, 0.072, 0.035], [s * 0.005, -0.045, -0.035], [-0.25, 0, 0]), sh);
    muscle('biceps', belly([0.03, 0.105, 0.032], [0, -0.17, 0.027]), sh);
    muscle('triceps', belly([0.034, 0.12, 0.03], [s * 0.004, -0.15, -0.028]), sh);
    const el = node(`elbow${side}`, sh, [0, -SEG.upperArm, 0]);
    const elbowBall = new THREE.SphereGeometry(0.038, 18, 14);
    skin(elbowBall, el);
    // Unterarm: oben kräftig, zum Handgelenk schmal
    skin(lathe(smooth([[0, 0.038], [0.2, 0.042], [0.5, 0.034], [0.85, 0.026], [1, 0.024]]), SEG.forearm, 1.08, 0.85), el);
    muscle('forearm', belly([0.03, 0.08, 0.025], [s * -0.008, -0.075, 0.018]), el);
    const wr = node(`wrist${side}`, el, [0, -SEG.forearm, 0]);
    // Hand: Handteller + geschlossene Finger + Daumen
    const palm = new THREE.BoxGeometry(0.075, 0.09, 0.03, 4, 4, 2);
    palm.translate(0, -0.05, 0.005);
    skin(roundBox(palm, 0.012), wr);
    const fingers = new THREE.CapsuleGeometry(0.016, 0.05, 6, 12);
    fingers.scale(2.1, 1, 1);
    fingers.translate(0, -0.11, 0.012);
    skin(fingers, wr);
    const thumb = new THREE.CapsuleGeometry(0.012, 0.035, 6, 10);
    thumb.rotateZ(s * -0.5);
    thumb.translate(s * -0.04, -0.06, 0.02);
    skin(thumb, wr);
  }

  // ---------------- Beine ----------------
  for (const [side, s] of [['R', -1], ['L', 1]] as const) {
    const hp = node(`hip${side}`, pelvis, [s * SEG.hipHalf, -0.02, 0]);
    skin(lathe(smooth([[0, 0.085], [0.2, 0.088], [0.55, 0.072], [0.85, 0.056], [1, 0.05]]), SEG.thigh, 1, 1.05), hp);
    // Gesäß (am Becken, bewegt sich mit dem Oberschenkel mit)
    muscle('glutes', belly([0.085, 0.09, 0.07], [s * 0.01, 0.0, -0.06]), hp);
    // Gesäßmuskel mittel (Abduktoren) seitlich über dem Hüftgelenk
    muscle('abductors', belly([0.04, 0.07, 0.05], [s * 0.065, 0.05, -0.01], [0, 0, s * 0.25]), hp);
    // Oberschenkel vorne: gerader Muskel, äußerer und innerer Anteil (Tropfen über dem Knie)
    muscle('quads', belly([0.034, 0.17, 0.03], [0, -0.2, 0.05]), hp);
    muscle('quads', belly([0.034, 0.16, 0.034], [s * 0.048, -0.22, 0.018]), hp);
    muscle('quads', belly([0.035, 0.08, 0.035], [s * -0.035, -0.33, 0.035]), hp);
    // hinten: Beinbeuger; innen: Adduktoren
    muscle('hamstrings', belly([0.04, 0.16, 0.03], [s * 0.012, -0.23, -0.048]), hp);
    muscle('adductors', belly([0.035, 0.13, 0.04], [s * -0.05, -0.13, 0.0], [0, 0, s * -0.15]), hp);
    const kn = node(`knee${side}`, hp, [0, -SEG.thigh, 0]);
    const kneeBall = new THREE.SphereGeometry(0.052, 18, 14);
    kneeBall.scale(1, 1, 1.05);
    skin(kneeBall, kn);
    skin(lathe(smooth([[0, 0.05], [0.25, 0.048], [0.6, 0.036], [0.9, 0.028], [1, 0.03]]), SEG.shank, 1, 1), kn);
    // Wade: zwei Köpfe hinten oben, Schienbeinmuskel vorne außen
    muscle('calves', belly([0.03, 0.11, 0.04], [s * 0.022, -0.14, -0.035]), kn);
    muscle('calves', belly([0.03, 0.1, 0.038], [s * -0.022, -0.13, -0.036]), kn);
    muscle(null, belly([0.022, 0.12, 0.02], [s * 0.022, -0.16, 0.035]), kn);
    const an = node(`ankle${side}`, kn, [0, -SEG.shank, 0]);
    const foot = new THREE.BoxGeometry(0.085, 0.06, SEG.foot + 0.03, 4, 3, 6);
    foot.translate(0, -0.035, 0.06);
    // Zehen flacher als Ferse
    const fp = foot.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const z = fp.getZ(i);
      if (z > 0.06 && fp.getY(i) > -0.035) fp.setY(i, fp.getY(i) - (z - 0.06) * 0.35);
    }
    skin(roundBox(foot, 0.02), an);
  }

  // Muskeln, die die Körperform prägen, bleiben immer sichtbar; die übrigen nur, wenn sie arbeiten
  const SHAPE: Highlight[] = ['chest', 'frontDelt', 'sideDelt', 'rearDelt', 'traps', 'lats', 'glutes', 'calves'];
  const setRoles = (primary: Highlight[], secondary: Highlight[]) => {
    for (const m of allMuscles) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.color.setHex(COLORS.muscle);
      mat.emissive.setHex(0x000000);
      m.visible = false;
    }
    for (const [h, ms] of muscles) if (SHAPE.includes(h) || primary.includes(h) || secondary.includes(h)) ms.forEach((m) => (m.visible = true));
    for (const [h, ms] of muscles) {
      const role = primary.includes(h) ? 'primary' : secondary.includes(h) ? 'secondary' : null;
      if (!role) continue;
      for (const m of ms) {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.color.setHex(role === 'primary' ? COLORS.primary : COLORS.secondary);
        if (role === 'primary') {
          mat.emissive.setHex(0xff3d00);
          mat.emissiveIntensity = 0.28;
        }
      }
    }
  };

  return { root, joints, setRoles };
}

/** Kanten eines Box-Geometrie leicht abrunden (Vertices Richtung Mittelpunkt ziehen) */
function roundBox(g: THREE.BufferGeometry, r: number) {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const c = new THREE.Vector3();
  b.getCenter(c);
  const half = new THREE.Vector3();
  b.getSize(half).multiplyScalar(0.5);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c);
    const inner = new THREE.Vector3(
      Math.sign(v.x) * Math.max(0, Math.abs(v.x) - (half.x - r)),
      Math.sign(v.y) * Math.max(0, Math.abs(v.y) - (half.y - r)),
      Math.sign(v.z) * Math.max(0, Math.abs(v.z) - (half.z - r)),
    );
    const core = v.clone().sub(inner);
    if (inner.lengthSq() > 0) inner.setLength(r);
    v.copy(core).add(inner).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
