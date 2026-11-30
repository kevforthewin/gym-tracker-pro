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
import muscleMeta from '../assets/muscles.json';
import muscleBinUrl from '../assets/muscles.bin?url';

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
  /** Länge des Segments, das am Gelenk beginnt (Oberarm, Unterarm bis Handgelenk, Oberschenkel, Unterschenkel) */
  length: Partial<Record<JointName, number>>;
  /** Gelenkpositionen in der Bindpose (Meter) */
  bindPos: Record<JointName, THREE.Vector3>;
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

/** Darstellungs-Varianten der Muskulatur (zum Vergleichen; in der App gilt LOOK) */
export interface Look {
  /** Faserlinien: Stärke bei inaktiven / aktiven Muskeln */
  fiberIdle: number;
  fiberActive: number;
  /** Trennfugen (Farbe) */
  edge: number;
  /** Muskelbäuche wölben (m) und Fugen vertiefen (m) – echte Geometrie */
  bulge: number;
  groove: number;
  /** Fasern als Relief (Licht/Schatten) statt nur Farbe */
  bump: number;
  /** Farbe inaktiver Muskeln (null = Hautfarbe) und wie stark sie gegenüber der Haut abgesetzt sind */
  idleMuscle: THREE.Color | null;
  idleMix: number;
  primary: THREE.Color;
  secondary: THREE.Color;
  /** Eigenleuchten des Zielmuskels */
  glow: number;
  /** echte Muskelkörper (BodyParts3D) statt aufgemalter Regionen */
  muscles?: { idle: THREE.Color; tendon: THREE.Color };
}
/**
 * Gewählter Look („Zwischending 1“): echte Muskelkörper, inaktive Muskeln in warmem Grau,
 * Zielmuskel orange mit leichtem Leuchten, mithelfende Muskeln braun.
 * (Die Vergleichsvarianten von damals – aufgemalte Muskeln, Kontrast, Relief, Atlas, Anatomisch rot – sind im Git-Verlauf.)
 */
const DEFAULT_LOOK: Look = {
  fiberIdle: 0.16,
  fiberActive: 0.3,
  edge: 0.45,
  bulge: 0.009,
  groove: 0.007,
  bump: 0.1,
  idleMuscle: new THREE.Color(0x9d9aa6),
  idleMix: 1,
  primary: new THREE.Color(0xff5a1c),
  secondary: new THREE.Color(0x9a4628),
  glow: 0.12,
  muscles: { idle: new THREE.Color(0xaa9d9a), tendon: new THREE.Color(0xdcd8d0) },
};
export const LOOKS: Record<string, Look> = { mitte1: DEFAULT_LOOK };
let LOOK: Look = DEFAULT_LOOK;
export const setLook = (name: string) => (LOOK = LOOKS[name] ?? DEFAULT_LOOK);

/**
 * Haut-Material mit Muskelzeichnung wie in der 2D-Figur:
 *  - Faserstränge: feine Linien in Faserrichtung (Winkel pro Vertex als cos/sin, 50 Linien pro Umdrehung)
 *  - Trennfugen zwischen den Muskeln (und Sixpack-Linien) als dunkle Rillen
 *  - optional: Muskelbäuche gewölbt, Fugen vertieft, Fasern als Relief
 * Bei kleiner Darstellung blenden die Linien aus, damit nichts flimmert.
 */
function muscleMaterial(look: Look, shrink = 0) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.03 });
  const f = (n: number) => n.toFixed(4);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float muscle;
attribute float edge;
attribute vec2 fiber;
attribute float role;
attribute float cover;
varying float vRole;
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vMuscle = muscle; vEdge = edge; vFiber = fiber; vRole = role;
transformed += normal * (muscle * (1.0 - edge) * ${f(look.bulge)} - edge * ${f(look.groove)} - cover * ${f(shrink)});`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;
varying float vRole;
float gFib;`,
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
  gFib = line * fade * vMuscle * step(0.2, length(vFiber));
  diffuseColor.rgb *= 1.0 - mix(${f(look.fiberIdle)}, ${f(look.fiberActive)}, vRole) * gFib;
  diffuseColor.rgb *= 1.0 - ${f(look.edge)} * smoothstep(0.25, 0.9, vEdge);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // Fasern als feines Relief: Höhe = -Linie, Normale über Bildschirm-Ableitungen kippen
  float h = -gFib * ${f(look.bump)} * 0.004;
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * ${f(look.glow)} * smoothstep(0.8, 1.0, vRole) * vMuscle;`,
      );
  };
  return mat;
}

const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const DOWN = new THREE.Vector3(0, -1, 0);

interface MuscleMeta {
  vertices: number;
  triangles: number;
  skinVertices: number;
  parts: { fma: string; name: string; region: string }[];
}
const MM = muscleMeta as unknown as MuscleMeta;
let musclePromise: Promise<ArrayBuffer> | null = null;
const loadMuscleBuffer = () =>
  (musclePromise ??= fetch(muscleBinUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`muscles.bin: ${r.status}`)))));

function muscleSections(buf: ArrayBuffer) {
  const n = MM.vertices;
  const t = MM.triangles;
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
    part: take((o, l) => new Uint8Array(buf, o, l), n, n),
    tendon: take((o, l) => new Uint8Array(buf, o, l), n, n),
    fiber: take((o, l) => new Int16Array(buf, o, l), n * 4, n * 2),
    cover: take((o, l) => new Uint8Array(buf, o, l), MM.skinVertices, MM.skinVertices),
  };
}

/** `buffer` nur für Tests/Skripte (sonst wird human.bin geladen) */
export async function loadHuman(buffer?: ArrayBuffer, muscleBuffer?: ArrayBuffer): Promise<Body3D> {
  const look = LOOK;
  const s = sections(buffer ?? (await loadBuffer()));
  const ms = look.muscles ? muscleSections(muscleBuffer ?? (await loadMuscleBuffer())) : null;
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

  g.setAttribute('cover', new THREE.BufferAttribute(ms ? new Float32Array(Array.from(ms.cover, (v) => v / 255)) : new Float32Array(M.vertices), 1));
  // Mit echten Muskeln: Haut nur noch als Unterlage (Kopf, Hände, Füße, Gelenke), unter den Muskeln nach innen versetzt
  const skinLook: Look = ms ? { ...look, fiberIdle: 0, fiberActive: 0, edge: 0, bulge: 0, groove: 0, bump: 0, idleMix: 0, glow: 0 } : look;
  const mat = muscleMaterial(skinLook, ms ? 0.035 : 0);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  if ((globalThis as { HT_NOSKIN?: boolean }).HT_NOSKIN) mesh.visible = false;

  // ---------- echte Muskelkörper ----------
  let muscleRoles: ((primary: Highlight[], secondary: Highlight[]) => void) | null = null;
  if (ms && look.muscles) {
    const mg = new THREE.BufferGeometry();
    const n = MM.vertices;
    mg.setAttribute('position', new THREE.BufferAttribute(ms.pos, 3));
    mg.setIndex(new THREE.BufferAttribute(ms.index, 1));
    mg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(ms.skinIndex), 4));
    mg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from(ms.skinWeight, (w) => w / 255), 4));
    mg.computeVertexNormals();
    mg.setAttribute('muscle', new THREE.BufferAttribute(new Float32Array(Array.from(ms.tendon, (v) => 1 - v / 255)), 1));
    mg.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n), 1));
    mg.setAttribute('cover', new THREE.BufferAttribute(new Float32Array(n), 1));
    mg.setAttribute('fiber', new THREE.BufferAttribute(new Float32Array(Array.from(ms.fiber, (v) => v / 32767)), 2));
    const mRoles = new Float32Array(n);
    mg.setAttribute('role', new THREE.BufferAttribute(mRoles, 1));
    const mColors = new Float32Array(n * 3);
    mg.setAttribute('color', new THREE.BufferAttribute(mColors, 3));
    const mm = new THREE.SkinnedMesh(mg, muscleMaterial({ ...look, edge: 0, bulge: 0, groove: 0 }));
    mm.castShadow = true;
    mm.receiveShadow = true;
    mm.frustumCulled = false;
    root.add(mm);
    mm.bind(skeleton, mesh.bindMatrix);
    const L = look.muscles;
    muscleRoles = (primary, secondary) => {
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const name = M.regions[ms.region[i]] as Highlight;
        const tendon = ms.tendon[i] / 255;
        c.copy(L.idle);
        mRoles[i] = 0;
        if (primary.includes(name)) {
          c.copy(look.primary);
          mRoles[i] = 1;
        } else if (secondary.includes(name)) {
          c.copy(look.secondary);
          mRoles[i] = 0.6;
        }
        c.lerp(L.tendon, tendon * 0.85);
        mColors[i * 3] = c.r;
        mColors[i * 3 + 1] = c.g;
        mColors[i * 3 + 2] = c.b;
      }
      mg.attributes.color.needsUpdate = true;
      mg.attributes.role.needsUpdate = true;
    };
  }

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
    muscleRoles?.(primary, secondary);
    const c = new THREE.Color();
    if (ms) {
      // Unter den Muskeln: dunkles Tiefengewebe (liest sich als Spalt), sonst Haut (Kopf, Hände, Füße)
      const deep = new THREE.Color(0x2c2626);
      for (let i = 0; i < M.vertices; i++) {
        c.copy(COLORS.skin).lerp(deep, Math.min(1, (ms.cover[i] / 255) * 1.4));
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      g.attributes.color.needsUpdate = true;
      return;
    }
    for (let i = 0; i < M.vertices; i++) {
      const name = M.regions[s.region[i]] as Highlight;
      const k = s.strength[i] / 255;
      c.copy(COLORS.skin);
      if (look.idleMuscle && (name as string) !== 'none') c.lerp(look.idleMuscle, k * look.idleMix);
      roles[i] = 0;
      if (primary.includes(name)) {
        c.lerp(look.primary, k);
        roles[i] = 1;
      } else if (secondary.includes(name)) {
        c.lerp(look.secondary, k * 0.9);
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
  const bindPos = Object.fromEntries(M.joints.map((j) => [j.name, v3(j.pos)])) as Record<JointName, THREE.Vector3>;
  const length: Body3D['length'] = {};
  for (const S of ['R', 'L'] as const) {
    length[`shoulder${S}`] = bindPos[`shoulder${S}`].distanceTo(bindPos[`elbow${S}`]);
    length[`elbow${S}`] = bindPos[`elbow${S}`].distanceTo(bindPos[`wrist${S}`]);
    length[`hip${S}`] = bindPos[`hip${S}`].distanceTo(bindPos[`knee${S}`]);
    length[`knee${S}`] = bindPos[`knee${S}`].distanceTo(bindPos[`ankle${S}`]);
  }
  return { root, joints, grip, knuckleAxis, rest, parentOf, length, bindPos, bind: { ankleY: y('ankleR'), hipY: y('hipR') }, setRoles };
}
