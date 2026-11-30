#!/usr/bin/env python3
"""
Erzeugt src/assets/human.bin + human.json aus dem MakeHuman-Basismodell (CC0).

Quelle (alles CC0 1.0, siehe https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md):
  makehuman/data/3dobjs/base.obj               Basis-Mesh
  makehuman/data/rigs/default.mhskel           Skelett (Gelenkpositionen über Vertex-Gruppen)
  makehuman/data/rigs/default_weights.mhw      Skinning-Gewichte
  makehuman/data/targets/macrodetails/*.target Körperform (männlich, jung, muskulös, schlank)

Aufruf:  python3 scripts/build-human.py <ordner-mit-den-dateien>
Fehlende Dateien werden von raw.githubusercontent.com geladen.

Ausgabe:
  - Mesh nur der Gruppe „body“, trianguliert, in Metern, Füße auf y = 0, Blick nach +z
  - 17 Skinning-Gelenke (vereinfachtes Skelett), max. 4 Gewichte pro Vertex
  - Muskelregion + Stärke pro Vertex (weiche Ränder) für das Einfärben der Zielmuskeln
"""
import json
import os
import sys
import urllib.request

import numpy as np

SRC = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'
FILES = {
    'base.obj': '3dobjs/base.obj',
    'default.mhskel': 'rigs/default.mhskel',
    'default_weights.mhw': 'rigs/default_weights.mhw',
}
# Körperform: männlich (Mittel aus drei Ethnien), Muskeln 0,85, Gewicht 0,4
TARGETS = {
    'caucasian-male-young': 1 / 3,
    'african-male-young': 1 / 3,
    'asian-male-young': 1 / 3,
    'universal-male-young-maxmuscle-averageweight': 0.7 * 0.8,
    'universal-male-young-maxmuscle-minweight': 0.7 * 0.2,
    'universal-male-young-averagemuscle-minweight': 0.3 * 0.2,
}
HEIGHT = 1.78  # m

# vereinfachtes Skelett: Name, Eltern, Pivot (MakeHuman-Gelenk), Quell-Knochen
JOINTS = [
    ('pelvis', None, 'spine05____head', ['root', 'spine05', 'pelvis.L', 'pelvis.R']),
    ('spine', 'pelvis', 'spine04____head', ['spine04', 'spine03']),
    ('chest', 'spine', 'spine02____head', ['spine02', 'spine01', 'breast.L', 'breast.R']),
    ('neck', 'chest', 'neck01____head', ['neck01', 'neck02', 'neck03']),
    ('head', 'neck', 'head____head', ['head', '*face']),
]
for S, s in (('R', 'R'), ('L', 'L')):
    JOINTS += [
        (f'clavicle{S}', 'chest', f'clavicle.{s}____head', [f'clavicle.{s}', f'shoulder01.{s}']),
        (f'shoulder{S}', f'clavicle{S}', f'upperarm01.{s}____head', [f'upperarm01.{s}', f'upperarm02.{s}']),
        (f'elbow{S}', f'shoulder{S}', f'lowerarm01.{s}____head', [f'lowerarm01.{s}', f'lowerarm02.{s}']),
        (f'wrist{S}', f'elbow{S}', f'wrist.{s}____head', [f'wrist.{s}', f'*hand.{s}']),
        (f'fingers{S}', f'wrist{S}', f'finger3-1.{s}____head', [f'finger{f}-{k}.{s}' for f in range(2, 6) for k in range(1, 4)]),
        (f'hip{S}', 'pelvis', f'upperleg01.{s}____head', [f'upperleg01.{s}', f'upperleg02.{s}']),
        (f'knee{S}', f'hip{S}', f'lowerleg01.{s}____head', [f'lowerleg01.{s}', f'lowerleg02.{s}']),
        (f'ankle{S}', f'knee{S}', f'foot.{s}____head', [f'foot.{s}', f'*toes.{s}']),
    ]
# Segmente (Pivot → Ende) für die Ruhe-Korrektur A-Pose → hängend
SEGMENT_END = {}
for S, s in (('R', 'R'), ('L', 'L')):
    SEGMENT_END[f'shoulder{S}'] = f'lowerarm01.{s}____head'
    SEGMENT_END[f'elbow{S}'] = f'wrist.{s}____head'
    SEGMENT_END[f'wrist{S}'] = f'finger3-1.{s}____tail'
    SEGMENT_END[f'hip{S}'] = f'lowerleg01.{s}____head'
    SEGMENT_END[f'knee{S}'] = f'foot.{s}____head'

REGIONS = ['none', 'chest', 'abs', 'traps', 'lats', 'lowerBack', 'frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'triceps',
           'forearm', 'glutes', 'abductors', 'quads', 'hamstrings', 'adductors', 'calves']


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    items = dict(FILES)
    for t in TARGETS:
        items[f'{t}.target'] = f'targets/macrodetails/{t}.target'
    for name, rel in items.items():
        p = os.path.join(folder, name)
        if not os.path.exists(p):
            print('lade', rel)
            urllib.request.urlretrieve(SRC + rel, p)


def bone_group(name, bones):
    """Knochenname → Gelenk des vereinfachten Skeletts"""
    for jn, _, _, src in JOINTS:
        if name in src:
            return jn
    side = 'R' if name.endswith('.R') else 'L' if name.endswith('.L') else None
    if side and (name.startswith('finger') or name.startswith('metacarpal') or name.startswith('thumb')):
        return f'wrist{side}'
    if side and name.startswith('toe'):
        return f'ankle{side}'
    # alles am Kopf (Gesicht, Augen, Kiefer, Zunge …)
    b = name
    while b:
        if b == 'head':
            return 'head'
        b = bones[b]['parent'] if b in bones else None
    return 'chest'


def main(folder):
    fetch(folder)
    V, F, group = [], [], None
    for line in open(os.path.join(folder, 'base.obj')):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            group = line.split()[1]
        elif line.startswith('f ') and group == 'body':
            F.append([int(x.split('/')[0]) - 1 for x in line.split()[1:]])
    V = np.array(V)
    for t, w in TARGETS.items():
        for line in open(os.path.join(folder, f'{t}.target')):
            if line.startswith('#') or not line.strip():
                continue
            i, x, y, z = line.split()
            V[int(i)] += w * np.array([float(x), float(y), float(z)])

    skel = json.load(open(os.path.join(folder, 'default.mhskel')))
    bones = skel['bones']
    J = {k: V[v].mean(0) for k, v in skel['joints'].items()}
    weights = json.load(open(os.path.join(folder, 'default_weights.mhw')))['weights']

    used = sorted({i for f in F for i in f})
    remap = {old: new for new, old in enumerate(used)}
    P = V[used]
    floor = P[:, 1].min()
    scale = HEIGHT / (P[:, 1].max() - floor) * 0.995  # Haare fehlen; Mesh ≈ Körpergröße
    to_m = lambda p: [(p[0]) * scale, (p[1] - floor) * scale, (p[2]) * scale]
    P = np.array([to_m(p) for p in P])
    tris = []
    for f in F:
        a = [remap[i] for i in f]
        tris += [[a[0], a[1], a[2]]] + ([[a[0], a[2], a[3]]] if len(a) == 4 else [])
    T = np.array(tris)

    # Normale (für die Regionen)
    N = np.zeros_like(P)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9

    # Gewichte auf 17 Gelenke zusammenfassen
    jnames = [j[0] for j in JOINTS]
    W = np.zeros((len(P), len(jnames)))
    for b, lst in weights.items():
        g = jnames.index(bone_group(b, bones))
        for vi, w in lst:
            if vi in remap:
                W[remap[vi], g] += w
    # Schulterblatt-Bereich: shoulder01 zur Hälfte auf den Oberarm, damit der Deltamuskel mitgeht
    for S, s in (('R', 'R'), ('L', 'L')):
        cl, sh = jnames.index(f'clavicle{S}'), jnames.index(f'shoulder{S}')
        for vi, w in weights.get(f'shoulder01.{s}', []):
            if vi in remap:
                W[remap[vi], cl] -= 0.5 * w
                W[remap[vi], sh] += 0.5 * w
    W[W.sum(1) == 0, 0] = 1
    idx = np.argsort(-W, axis=1)[:, :4]
    top = np.take_along_axis(W, idx, 1)
    top /= top.sum(1, keepdims=True)
    wq = np.round(top * 255).astype(int)
    wq[:, 0] += 255 - wq.sum(1)

    # ---------- Muskelregionen ----------
    # Koordinaten in dm wie MakeHuman (für lesbare Schwellen), y relativ zum Original
    Q = V[used]
    x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
    ax = np.abs(x)
    nx, ny, nz = N[:, 0], N[:, 1], N[:, 2]
    side_out = np.sign(x) * nx  # > 0: zeigt nach außen
    g = lambda name: W[:, jnames.index(name)]
    arm_up = sum(g(f'shoulder{S}') for S in 'RL')
    arm_low = sum(g(f'elbow{S}') for S in 'RL')
    hand = sum(g(f'wrist{S}') + g(f'fingers{S}') for S in 'RL')
    thigh = sum(g(f'hip{S}') for S in 'RL')
    shin = sum(g(f'knee{S}') for S in 'RL')
    foot = sum(g(f'ankle{S}') for S in 'RL')
    headw = g('head') + g('neck')
    torso = 1 - arm_up - arm_low - hand - thigh - shin - foot - headw
    sh_j = {S: J[f'upperarm01.{S}____head'] for S in 'RL'}
    dsh = np.minimum(np.linalg.norm(Q - sh_j['R'], axis=1), np.linalg.norm(Q - sh_j['L'], axis=1))

    R = np.zeros(len(P), dtype=int)
    rid = {n: i for i, n in enumerate(REGIONS)}

    def put(name, mask):
        R[mask & (R == 0)] = rid[name]

    delt = (dsh < 1.05) & (y > 4.35) & (arm_up + g('clavicleR') + g('clavicleL') > 0.35) & (ax > 1.2)
    put('frontDelt', delt & (nz > 0.42))
    put('rearDelt', delt & (nz < -0.38))
    put('sideDelt', delt)
    put('traps', (y > 5.1) & (y < 6.4) & (ax < 1.65) & (nz < 0.25) & (ax > 0.1 - 0.0) & ~((nz > 0) & (y < 5.6)))
    put('traps', (y > 3.6) & (y <= 5.1) & (ax < 0.95) & (nz < -0.45))
    put('chest', (torso > 0.4) & (nz > 0.25) & (y > 3.75) & (y < 5.35) & (ax > 0.12) & (ax < 1.6))
    put('abs', (torso > 0.4) & (nz > 0.35) & (y > 0.9) & (y <= 3.75) & (ax < 0.78))
    put('abs', (torso > 0.4) & (nz > -0.1) & (side_out > 0.2) & (y > 0.9) & (y < 3.3) & (ax >= 0.78))
    put('lats', (torso > 0.4) & (nz < 0.15) & (y > 2.2) & (y < 4.6) & (ax > 0.55))
    put('lowerBack', (torso > 0.3) & (nz < -0.35) & (y > 0.75) & (y <= 2.6) & (ax < 0.85))
    put('biceps', (arm_up > 0.55) & (dsh > 0.7) & (nz > 0.25))
    put('triceps', (arm_up > 0.55) & (dsh > 0.7) & (nz < -0.15))
    put('forearm', (arm_low > 0.5))
    put('glutes', (nz < -0.15) & (y > -1.3) & (y < 0.9) & (ax > 0.08) & (thigh + torso > 0.6) & (ax < 1.9))
    put('abductors', (side_out > 0.55) & (y > -1.2) & (y < 0.9) & (nz > -0.4))
    put('adductors', (thigh > 0.5) & (side_out < -0.45) & (y > -3.2))
    put('quads', (thigh > 0.5) & (nz > 0.05) & (y > -5.0))
    put('hamstrings', (thigh > 0.5) & (nz < -0.25) & (y < -0.6))
    put('calves', (shin > 0.5) & (nz < -0.05) & (y > -6.9))

    # weiche Ränder: Zugehörigkeit über Nachbarn glätten
    nbr = [[] for _ in range(len(P))]
    for a, b, c in T:
        nbr[a] += [b, c]
        nbr[b] += [a, c]
        nbr[c] += [a, b]
    nbr = [np.unique(n) for n in nbr]
    # Einzelne Ausreißer entfernen: Mehrheit der Nachbarn (mehrfach)
    for _ in range(4):
        R = np.array([np.bincount(np.append(R[n], R[i]), minlength=len(REGIONS)).argmax() for i, n in enumerate(nbr)])
    M = np.zeros((len(P), len(REGIONS)))
    M[np.arange(len(P)), R] = 1
    for _ in range(3):
        M = np.array([0.4 * M[i] + 0.6 * M[n].mean(0) for i, n in enumerate(nbr)])
    best = M[:, 1:].argmax(1) + 1
    strength = M[np.arange(len(P)), best]
    strength = np.clip((strength - 0.15) / 0.55, 0, 1)
    best[strength == 0] = 0

    # ---------- Muskelgrenzen (Trennfugen) ----------
    # nur Grenzen zwischen zwei Muskeln (Anteil der Nachbarn mit anderem Muskel)
    edge = np.array([((R[n] != R[i]) & (R[n] > 0)).mean() * 2 if R[i] else 0.0 for i, n in enumerate(nbr)])
    # Bauch: Mittellinie (Linea alba) und Querzüge des Sixpacks
    absm = R == rid['abs']
    rect = absm & (ax < 0.78)
    edge[rect] = np.maximum(edge[rect], np.clip(1 - ax[rect] / 0.06, 0, 1) * 0.8)
    for level in (2.05, 2.85, 3.45):
        edge[rect] = np.maximum(edge[rect], np.clip(1 - np.abs(y[rect] - level) / 0.1, 0, 1))
    edge = np.clip(edge, 0, 1)

    # ---------- Faserrichtung ----------
    # Pro Vertex ein Winkel (als cos/sin, damit nichts springt); der Shader zeichnet Linien bei festen Winkeln.
    # Gliedmaßen: Winkel um die Segmentachse → Linien laufen entlang des Muskels.
    # Flächige Muskeln: Abstand senkrecht zur Faserrichtung (25 rad pro Meter ≈ 5 mm Linienabstand).
    reg_f = np.where(best > 0, best, R)
    ang = np.zeros(len(P))
    has = np.zeros(len(P), dtype=bool)
    def limb(mask, a_name, b_name):
        for S in 'RL':
            m = mask & ((x < 0) if S == 'R' else (x >= 0))
            a, b2 = J[a_name.format(S=S)], J[b_name.format(S=S)]
            d = (b2 - a) / np.linalg.norm(b2 - a)
            ref = np.cross(d, [0, 0, 1.0]); ref /= np.linalg.norm(ref)
            ref2 = np.cross(d, ref)
            q = Q[m] - a
            ang[m] = np.arctan2(q @ ref2, q @ ref)
            has[m] = True
    def plane(mask, fx, fy):
        for sgn in (-1, 1):
            m = mask & (np.sign(x) == sgn) if sgn == 1 else mask & (x < 0)
            f = np.array([sgn * fx, fy, 0.0]); f /= np.linalg.norm(f)
            perp = np.array([f[1], -f[0], 0.0])
            ang[m] = (P[m] @ perp) * 25
            has[m] = True
    rg = lambda *names: np.isin(reg_f, [rid[n] for n in names])
    limb(rg('frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'triceps'), 'upperarm01.{S}____head', 'lowerarm01.{S}____head')
    limb(rg('forearm'), 'lowerarm01.{S}____head', 'wrist.{S}____head')
    limb(rg('quads', 'hamstrings', 'adductors', 'abductors'), 'upperleg01.{S}____head', 'lowerleg01.{S}____head')
    limb(rg('calves'), 'lowerleg01.{S}____head', 'foot.{S}____head')
    plane(rg('chest'), 1, 0.3)
    plane(rg('traps'), 1, -0.55)
    plane(rg('lats'), 0.7, 1)
    plane(rg('lowerBack'), 0, 1)
    plane(rg('abs') & (ax < 0.78), 0, 1)
    plane(rg('abs') & (ax >= 0.78), -0.7, -1)
    plane(rg('glutes'), 1, -0.8)
    fib = np.zeros((len(P), 2))
    fib[has, 0], fib[has, 1] = np.cos(ang[has]), np.sin(ang[has])

    # Gelenke (Meter) + Ende jedes Segments + Griffpunkt und Augen
    joints = []
    for jn, parent, pivot, _ in JOINTS:
        e = SEGMENT_END.get(jn)
        joints.append({'name': jn, 'parent': parent, 'pos': [round(v, 5) for v in to_m(J[pivot])],
                       **({'end': [round(v, 5) for v in to_m(J[e])]} if e else {})})
    extra = {}
    for S in 'RL':
        w0, f = J[f'wrist.{S}____head'], J[f'finger3-1.{S}____head']
        extra[f'grip{S}'] = [round(v, 5) for v in to_m(w0 + 0.75 * (f - w0))]
        idx_k, pinky_k = J[f'finger2-1.{S}____head'], J[f'finger5-1.{S}____head']
        extra[f'knuckleAxis{S}'] = [round(float(v), 5) for v in (idx_k - pinky_k) / np.linalg.norm(idx_k - pinky_k)]
        extra[f'tip{S}'] = [round(v, 5) for v in to_m(J[f'finger3-3.{S}____tail'])]
        extra[f'eye{S}'] = [round(v, 5) for v in to_m(J[f'eye.{S}____head'])]

    out_dir = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')
    os.makedirs(out_dir, exist_ok=True)
    pos = P.astype('<f4')
    ind = T.astype('<u2')
    si = idx.astype('u1')
    sw = wq.astype('u1')
    reg = best.astype('u1')
    stg = np.round(strength * 255).astype('u1')
    with open(os.path.join(out_dir, 'human.bin'), 'wb') as fh:
        edg = np.round(edge * 255).astype('u1')
        fbq = np.round(fib * 32767).astype('<i2')
        for arr in (pos, ind, si, sw, reg, stg, edg, fbq):
            fh.write(arr.tobytes())
            fh.write(b'\0' * ((-arr.nbytes) % 4))
    meta = {
        'source': 'MakeHuman base mesh, default rig and weights (CC0 1.0), makehumancommunity/makehuman',
        'vertices': len(P), 'triangles': len(T), 'joints': joints, 'regions': REGIONS, **extra,
    }
    json.dump(meta, open(os.path.join(out_dir, 'human.json'), 'w'), indent=1)
    print('Vertices', len(P), 'Dreiecke', len(T), 'Größe', round(P[:, 1].max(), 3), 'm')
    for i, n in enumerate(REGIONS):
        print(f'  {n:11s} {(best == i).sum()}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.mh-cache')
