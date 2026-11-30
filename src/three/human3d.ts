/**
 * Anatomische 3D-Figur auf Basis des MakeHuman-Basismodells (CC0 1.0).
 * Mesh, Skelett und Gewichte werden mit scripts/build-human.py nach src/assets/human.* konvertiert.
 *
 * Koordinaten: Meter, y nach oben, Füße auf y = 0, Figur blickt nach +z, rechte Körperseite bei −x.
 * Die Knochen sind in der Bindpose achsenparallel. Weil das Modell in A-Pose modelliert ist, hat jedes
 * Arm-/Beinsegment eine Ruhe-Korrektur (`rest`), die es in die hängende Grundhaltung dreht. Posen werden in
 * dieser hängenden Grundhaltung beschrieben (siehe moves3d.ts).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';
import meta from '../assets/human.json';
import binUrl from '../assets/human.bin?url';

export type Side = 'R' | 'L';
export type JointName =
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | `clavicle${Side}`
  | `shoulder${Side}`
  | `elbow${Side}`
  | `wrist${Side}`
  | `fingers${Side}`
  | `hip${Side}`
  | `knee${Side}`
  | `ankle${Side}`;

export interface Body3D {
  root: THREE.Group;
  joints: Record<JointName, THREE.Object3D>;
  /** Achse der Fingergrundgelenke (Zeigefinger ← kleiner Finger), im Handgelenk-System */
  knuckleAxis: Record<Side, THREE.Vector3>;
  /** Griffpunkt in der Faust (Kind der Finger); seine z-Achse liegt entlang der Fingergrundgelenke */
  grip: Record<Side, THREE.Object3D>;
  /** Ruhe-Korrektur je Segment (A-Pose → hängend), Weltorientierung */
  rest: Partial<Record<JointName, THREE.Quaternion>>;
  parentOf: Partial<Record<JointName, JointName>>;
  /** Höhe der Hüftgelenke und Knöchel in der Bindpose */
  bind: { ankleY: number; hipY: number };
  setRoles: (primary: Highlight[], secondary: Highlight[]) => void;
}

export const COLORS = {
  skin: new THREE.Color(0xb4b4bb),
  primary: new THREE.Color(0xff5a1c),
  secondary: new THREE.Color(0xa0583a),
};

interface Meta {
  vertices: number;
  triangles: number;
  joints: { name: JointName; parent: JointName | null; pos: number[]; end?: number[] }[];
  regions: string[];
  eyeR: number[];
  tipR: number[];
  tipL: number[];
  knuckleAxisR: number[];
  knuckleAxisL: number[];
  eyeL: number[];
}
const M = meta as unknown as Meta;

let bufferPromise: Promise<ArrayBuffer> | null = null;
const loadBuffer = () => (bufferPromise ??= fetch(binUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`human.bin: ${r.status}`)))));

/** Abschnitte der Binärdatei (jeweils auf 4 Byte aufgefüllt) */
function sections(buf: ArrayBuffer) {
  const n = M.vertices;
  const t = M.triangles;
  let off = 0;
  const take = <T>(make: (o: number, len: number) => T, bytes: number, len: number) => {
    const v = make(off, len);
    off += bytes + ((4 - (bytes % 4)) % 4);
    return v;
  };
  return {
    pos: take((o, l) => new Float32Array(buf, o, l), n * 12, n * 3),
    index: take((o, l) => new Uint16Array(buf, o, l), t * 6, t * 3),
    skinIndex: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    skinWeight: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    region: take((o, l) => new Uint8Array(buf, o, l), n, n),
    strength: take((o, l) => new Uint8Array(buf, o, l), n, n),
    edge: take((o, l) => new Uint8Array(buf, o, l), n, n),
    fiber: take((o, l) => new Int16Array(buf, o, l), n * 4, n * 2),
  };
}

/**
 * Haut-Material mit Muskelzeichnung wie in der 2D-Figur:
 *  - Faserstränge: feine Linien in Faserrichtung (Winkel pro Vertex als cos/sin, 50 Linien pro Umdrehung)
 *  - Trennfugen zwischen den Muskeln (und Sixpack-Linien) als dunkle Rillen
 * Bei kleiner Darstellung blenden die Linien aus, damit nichts flimmert.
 */
function muscleMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.03 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float muscle;
attribute float edge;
attribute vec2 fiber;
attribute float role;
varying float vRole;
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vMuscle = muscle; vEdge = edge; vFiber = fiber; vRole = role;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;
varying float vRole;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float a = atan(vFiber.y, vFiber.x) / 6.2831853 * 50.0;
  float w = fwidth(a);
  float fade = 1.0 - smoothstep(0.25, 0.55, w);
  float d = abs(fract(a) - 0.5) * 2.0;           // 0 = Linie, 1 = zwischen den Linien
  float line = 1.0 - smoothstep(0.0, 0.32 + w, d);
  float fib = line * fade * vMuscle * step(0.2, length(vFiber));
  diffuseColor.rgb *= 1.0 - mix(0.07, 0.24, vRole) * fib;
  diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.25, 0.9, vEdge);
}`,
      );
  };
  return mat;
}

const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const DOWN = new THREE.Vector3(0, -1, 0);

/** `buffer` nur für Tests/Skripte (sonst wird human.bin geladen) */
export async function loadHuman(buffer?: ArrayBuffer): Promise<Body3D> {
  const s = sections(buffer ?? (await loadBuffer()));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(s.skinIndex), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from(s.skinWeight, (w) => w / 255), 4));
  g.computeVertexNormals();
  g.setAttribute('muscle', new THREE.BufferAttribute(new Float32Array(Array.from(s.strength, (v) => v / 255)), 1));
  g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(Array.from(s.edge, (v) => v / 255)), 1));
  // 0 = inaktiv, 0,6 = hilft mit, 1 = Zielmuskel (steuert, wie deutlich die Fasern gezeichnet werden)
  const roles = new Float32Array(M.vertices);
  g.setAttribute('role', new THREE.BufferAttribute(roles, 1));
  g.setAttribute('fiber', new THREE.BufferAttribute(new Float32Array(Array.from(s.fiber, (v) => v / 32767)), 2));
  const colors = new Float32Array(M.vertices * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Skelett
  const root = new THREE.Group();
  const joints = {} as Record<JointName, THREE.Bone>;
  const bones: THREE.Bone[] = [];
  const rest: Body3D['rest'] = {};
  const parentOf: Body3D['parentOf'] = {};
  for (const j of M.joints) {
    const b = new THREE.Bone();
    b.name = j.name;
    b.rotation.order = 'XZY';
    const pos = v3(j.pos);
    if (j.parent) {
      b.position.copy(pos.clone().sub(v3(M.joints.find((p) => p.name === j.parent)!.pos)));
      joints[j.parent].add(b);
      parentOf[j.name] = j.parent;
    } else {
      b.position.copy(pos);
      root.add(b);
    }
    if (j.end) rest[j.name] = new THREE.Quaternion().setFromUnitVectors(v3(j.end).sub(pos).normalize(), DOWN);
    joints[j.name] = b;
    bones.push(b);
  }
  // Hand folgt dem Unterarm ohne eigene Verdrehung
  for (const S of ['R', 'L'] as const) rest[`wrist${S}`] = rest[`elbow${S}`]!.clone();

  const mat = muscleMaterial();
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));

  // Augen (dezent, damit das Gesicht nicht leer wirkt)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.25 });
  const headPos = v3(M.joints.find((j) => j.name === 'head')!.pos);
  for (const e of [M.eyeR, M.eyeL]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 16, 12), eyeMat);
    eye.position.copy(v3(e).sub(headPos));
    joints.head.add(eye);
  }

  const knuckleAxis = { R: v3(M.knuckleAxisR), L: v3(M.knuckleAxisL) };
  const grip = {} as Record<Side, THREE.Object3D>;
  for (const S of ['R', 'L'] as const) {
    const o = new THREE.Object3D();
    // Mitte der Faust: ein Stück vom Fingergrundgelenk Richtung Fingerspitze; dreht mit den Fingern ein
    o.position.copy(v3(S === 'R' ? M.tipR : M.tipL).sub(v3(M.joints.find((j) => j.name === `fingers${S}`)!.pos)).multiplyScalar(0.42));
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), knuckleAxis[S]);
    joints[`fingers${S}`].add(o);
    grip[S] = o;
  }

  const setRoles = (primary: Highlight[], secondary: Highlight[]) => {
    const c = new THREE.Color();
    for (let i = 0; i < M.vertices; i++) {
      const name = M.regions[s.region[i]] as Highlight;
      const k = s.strength[i] / 255;
      c.copy(COLORS.skin);
      roles[i] = 0;
      if (primary.includes(name)) {
        c.lerp(COLORS.primary, k);
        roles[i] = 1;
      } else if (secondary.includes(name)) {
        c.lerp(COLORS.secondary, k * 0.9);
        roles[i] = 0.6;
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.attributes.color.needsUpdate = true;
    g.attributes.role.needsUpdate = true;
  };
  setRoles([], []);

  const y = (n: JointName) => M.joints.find((j) => j.name === n)!.pos[1];
  return { root, joints, grip, knuckleAxis, rest, parentOf, bind: { ankleY: y('ankleR'), hipY: y('hipR') }, setRoles };
}
