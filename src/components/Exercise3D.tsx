/**
 * 3D-Ansicht einer Übung: anatomische Figur mit Licht, Schatten und Gerät; mit dem Finger 360° drehbar.
 * Wird nur bei Bedarf geladen (three.js ist groß).
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { cycle } from '../domain/movement';
import { loadHuman, type Body3D } from '../three/human3d';
import { applyPose, lerp3, type Move3D } from '../three/moves3d';

const PERIOD = 3200;
/** Langhantel relativ zum Halsansatz: etwas tiefer und hinter dem Hals auf dem oberen Trapez */
const BAR_ON_TRAPS = new THREE.Vector3(0, -0.035, -0.08);

function metal(color = 0x9a9aa2) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.85 });
}
function frameMat() {
  return new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.6, metalness: 0.4 });
}
function padMat() {
  return new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.85 });
}

/** Langhantel entlang x */
function barbell(length = 1.9, plateR = 0.2) {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, length, 16), metal());
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  for (const s of [-1, 1]) {
    for (const [i, r] of [plateR, plateR * 0.8].entries()) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 40), new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.5, metalness: 0.3 }));
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * (length / 2 - 0.12 - i * 0.05);
      plate.castShadow = true;
      g.add(plate);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 16), metal(0xc0c0c8));
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * (length / 2 - 0.2);
    g.add(collar);
  }
  bar.castShadow = true;
  return g;
}

/** Kurzhantel entlang z (im Handgriff) */
function dumbbell() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), metal());
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.55, metalness: 0.25 }));
    head.rotation.x = Math.PI / 2;
    head.position.z = s * 0.1;
    head.castShadow = true;
    g.add(head);
  }
  return g;
}

interface GearState {
  update: (b: Body3D) => void;
}

function buildGear(scene: THREE.Scene, m: Move3D, b: Body3D): GearState {
  const off = new THREE.Vector3();
  if (m.gear === 'barBack') {
    const bb = barbell(2.0, 0.22);
    scene.add(bb);
    return {
      update: () => {
        // Stange liegt auf dem oberen Trapez, hinter dem Hals
        const p = b.joints.chest.localToWorld(off.copy(b.joints.neck.position).add(BAR_ON_TRAPS));
        bb.position.copy(p);
        bb.rotation.set(0, 0, 0);
      },
    };
  }
  if (m.gear === 'dumbbells') {
    const ds = [dumbbell(), dumbbell()];
    ds.forEach((d, i) => b.grip[i ? 'L' : 'R'].add(d));
    return { update: () => undefined };
  }
  // Latzug: Sitz, Knie-Polster, Turm mit Rolle, Seil und Stange zwischen den Händen
  const seatH = m.seatHeight ?? 0.55;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), padMat());
  seat.position.set(0, seatH - 0.04, 0.05);
  seat.castShadow = seat.receiveShadow = true;
  scene.add(seat);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, seatH - 0.08, 0.08), frameMat());
  post.position.set(0, (seatH - 0.08) / 2, 0.05);
  scene.add(post);
  const kneePad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 20), padMat());
  kneePad.rotation.z = Math.PI / 2;
  kneePad.position.set(0, seatH + 0.16, 0.42);
  kneePad.castShadow = true;
  scene.add(kneePad);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.5, 0.12), frameMat());
  tower.position.set(0, 1.25, 0.75);
  tower.castShadow = true;
  scene.add(tower);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.75), frameMat());
  arm.position.set(0, 2.46, 0.38);
  scene.add(arm);
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 24), metal(0x6a6a72));
  pulley.rotation.z = Math.PI / 2;
  pulley.position.set(0, 2.4, 0.08);
  scene.add(pulley);
  const bar = new THREE.Group();
  const straight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.9, 14), metal());
  straight.rotation.z = Math.PI / 2;
  bar.add(straight);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 12), metal());
    end.rotation.z = Math.PI / 2 + s * 0.35;
    end.position.set(s * 0.55, -0.045, 0);
    bar.add(end);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.14, 12), padMat());
    grip.rotation.z = Math.PI / 2 + s * 0.35;
    grip.position.set(s * 0.6, -0.065, 0);
    bar.add(grip);
  }
  scene.add(bar);
  const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const cable = new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 }));
  scene.add(cable);
  const a = new THREE.Vector3();
  const c = new THREE.Vector3();
  return {
    update: () => {
      // Stange in der Mitte zwischen den Händen
      b.grip.R.getWorldPosition(a);
      b.grip.L.getWorldPosition(c);
      bar.position.copy(a).add(c).multiplyScalar(0.5);
      bar.position.y += 0.02;
      const top = pulley.position;
      cableGeo.setFromPoints([top, bar.position]);
    },
  };
}

export default function Exercise3D({ move, progress, azimuth, distance }: { move: Move3D; /** fester Zeitpunkt (Screenshots) */ progress?: number; azimuth?: number; distance?: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: progress !== undefined });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 30);
    const dist = distance ?? 3.3;
    const az = azimuth ?? move.azimuth ?? 35;
    camera.position.set(Math.sin(THREE.MathUtils.degToRad(az)) * dist, move.focusY + 0.35, Math.cos(THREE.MathUtils.degToRad(az)) * dist);

    // Licht: weiches Himmelslicht, Hauptlicht von vorne-oben (mit Schatten), kühles Kantenlicht von hinten
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1a1e, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.2, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -2;
    key.shadow.camera.right = 2;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -1;
    key.shadow.radius = 4;
    // gegen Schatten-Akne auf der eigenen Haut
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fb7ff, 1.4);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffe2cc, 0.5);
    fill.position.set(-2.5, 1, 2);
    scene.add(fill);

    // Boden: Schattenfläche + dezente Scheibe
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 64), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.58, 1.62, 64), new THREE.MeshBasicMaterial({ color: 0x2c2c30 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    let raf = 0;
    let disposed = false;
    loadHuman().then((body) => {
      if (disposed) return;
      scene.add(body.root);
      body.setRoles(move.highlight, move.secondary ?? []);
      const gear = buildGear(scene, move, body);
      const t0 = performance.now();
      const frame = (t: number) => {
        const k = progress ?? cycle((t - t0) / PERIOD);
        applyPose(body, move, lerp3(move.start, move.end, k));
        gear.update(body);
        controls.update();
        renderer.render(scene, camera);
        if (progress === undefined) raf = requestAnimationFrame(frame);
        else el.dataset.ready = '1';
      };
      raf = requestAnimationFrame(frame);
    }, (e) => console.error(e));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, move.focusY - 0.1, 0.05);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 1.8;
    controls.maxDistance = 6;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.autoRotate = progress === undefined;
    controls.autoRotateSpeed = 1.6;
    controls.addEventListener('start', () => (controls.autoRotate = false));
    controls.update();


    const onResize = () => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [move, progress, azimuth, distance]);

  return <div ref={host} className="h-80 w-full touch-none" aria-label={`3D-Animation: ${move.title} – zum Drehen wischen`} role="img" />;
}
