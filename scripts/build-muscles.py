#!/usr/bin/env python3
"""
Erzeugt src/assets/muscles.bin + muscles.json: echte Muskelkörper aus BodyParts3D, eingepasst in das
MakeHuman-Modell (src/assets/human.*, siehe build-human.py) und mit dessen Skelett verbunden.

Quelle: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan
        (laut aktueller Lizenzseite CC BY 4.0), https://dbarchive.biosciencedbc.jp/en/bodyparts3d/
        Spiegel mit STL-Dateien: https://github.com/Kevin-Mattheus-Moerman/BodyParts3D (assets/BodyParts3D_data/stl)
        Mitsuhashi N. et al. (2009) Nucleic Acids Res. 37:D782–D785, doi:10.1093/nar/gkn613

Aufruf:  python3 scripts/build-muscles.py <ordner-mit-FMA*.stl>
Fehlende Dateien werden geladen. Abhängigkeiten: numpy, scipy, trimesh, fast-simplification.

Ablauf
 1. Rechte Körperseite laden (mm, z oben, vorne = −y) → Meter, y oben, vorne = +z; Netze vereinfachen
 2. Gelenke aus den Knochen bestimmen (Humeruskopf, Ellenbogen, Handgelenk, Femurkopf, Knie, Sprunggelenk)
 3. Segmentweise Abbildung auf MakeHuman (Rumpf, Oberarm, Unterarm, Oberschenkel, Unterschenkel):
    Länge entlang der Segmentachse, Querschnitt polar so skaliert, dass die äußerste Muskelschicht knapp
    unter der MakeHuman-Haut liegt; an Gelenken weich zwischen den Segmenten überblendet
 4. Linke Seite durch Spiegeln; Skinning-Gewichte vom nächsten Hautpunkt übernehmen
 5. Pro Muskel: Faserrichtung (Hauptachse), Sehnen an den Enden, Region für die Hervorhebung
"""
import json
import os
import sys
import urllib.request

import fast_simplification
import numpy as np
import trimesh
from scipy.spatial import cKDTree

SRC = 'https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/main/assets/BodyParts3D_data/stl/'
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'src', 'assets')

# FMA-ID: (Muskel, Region für die Hervorhebung, Segment)
T, UA, FA, TH, SH = 'torso', 'ua', 'fa', 'th', 'sh'
PARTS = {
    'FMA34690': ('pectoralis major (clavicular)', 'chest', T),
    'FMA79979': ('pectoralis major (sternocostal)', 'chest', T),
    'FMA45874': ('pectoralis major (abdominal)', 'chest', T),
    'FMA34680': ('deltoid (anterior)', 'frontDelt', UA),
    'FMA34682': ('deltoid (lateral)', 'sideDelt', UA),
    'FMA34684': ('deltoid (posterior)', 'rearDelt', UA),
    'FMA33586': ('trapezius (descending)', 'traps', T),
    'FMA33584': ('trapezius (transverse)', 'traps', T),
    'FMA33581': ('trapezius (ascending)', 'traps', T),
    'FMA13381': ('rhomboid major', 'traps', T),
    'FMA13358': ('latissimus dorsi', 'lats', T),
    'FMA32551': ('teres major', 'lats', T),
    'FMA32547': ('infraspinatus', 'rearDelt', T),
    'FMA13377': ('rectus abdominis', 'abs', T),
    'FMA13336': ('external oblique', 'abs', T),
    'FMA13398': ('serratus anterior', 'none', T),
    'FMA13408': ('sternocleidomastoid', 'none', T),
    'FMA22740': ('iliocostalis lumborum', 'lowerBack', T),
    'FMA22751': ('longissimus thoracis', 'lowerBack', T),
    'FMA37684': ('biceps brachii (short head)', 'biceps', UA),
    'FMA37686': ('biceps brachii (long head)', 'biceps', UA),
    'FMA37668': ('brachialis', 'biceps', UA),
    'FMA37695': ('triceps (medial head)', 'triceps', UA),
    'FMA37697': ('triceps (lateral head)', 'triceps', UA),
    'FMA37699': ('triceps (long head)', 'triceps', UA),
    'FMA38486': ('brachioradialis', 'forearm', FA),
    'FMA38495': ('extensor carpi radialis longus', 'forearm', FA),
    'FMA38498': ('extensor carpi radialis brevis', 'forearm', FA),
    'FMA38501': ('extensor digitorum', 'forearm', FA),
    'FMA38507': ('extensor carpi ulnaris', 'forearm', FA),
    'FMA38460': ('flexor carpi radialis', 'forearm', FA),
    'FMA38463': ('palmaris longus', 'forearm', FA),
    'FMA38617': ('flexor carpi ulnaris (humeral)', 'forearm', FA),
    'FMA38619': ('flexor carpi ulnaris (ulnar)', 'forearm', FA),
    'FMA38560': ('pronator teres (humeral)', 'forearm', FA),
    'FMA38562': ('pronator teres (ulnar)', 'forearm', FA),
    'FMA38638': ('flexor digitorum superficialis (humeroulnar)', 'forearm', FA),
    'FMA38640': ('flexor digitorum superficialis (radial)', 'forearm', FA),
    'FMA22328': ('gluteus maximus', 'glutes', T),
    'FMA22330': ('gluteus medius', 'abductors', T),
    'FMA22425': ('tensor fasciae latae', 'abductors', TH),
    'FMA38928': ('rectus femoris', 'quads', TH),
    'FMA38930': ('vastus lateralis', 'quads', TH),
    'FMA38932': ('vastus medialis', 'quads', TH),
    'FMA22354': ('sartorius', 'none', TH),
    'FMA22456': ('adductor longus', 'adductors', TH),
    'FMA22459': ('adductor magnus', 'adductors', TH),
    'FMA43883': ('gracilis', 'adductors', TH),
    'FMA22450': ('pectineus', 'adductors', TH),
    'FMA45888': ('biceps femoris (long head)', 'hamstrings', TH),
    'FMA45891': ('biceps femoris (short head)', 'hamstrings', TH),
    'FMA22358': ('semitendinosus', 'hamstrings', TH),
    'FMA22448': ('semimembranosus', 'hamstrings', TH),
    'FMA45957': ('gastrocnemius (medial)', 'calves', SH),
    'FMA45960': ('gastrocnemius (lateral)', 'calves', SH),
    'FMA22558': ('soleus', 'calves', SH),
    'FMA22544': ('tibialis anterior', 'none', SH),
    'FMA22552': ('fibularis longus', 'none', SH),
    'FMA22548': ('extensor digitorum longus', 'none', SH),
}
BONES = {'humerus': 'FMA23130', 'radius': 'FMA23464', 'femur': 'FMA24474', 'tibia': 'FMA24477'}
# Muskeln am Rumpf, die am Oberarm bzw. Oberschenkel ansetzen (Ansatz folgt dem Arm/Bein)
INSERT_ARM = {'FMA34690', 'FMA79979', 'FMA45874', 'FMA13358', 'FMA32551', 'FMA32547'}
INSERT_LEG = {'FMA22328', 'FMA22330'}
TARGET_FACES = 26000  # rechte Seite


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    for fma in list(PARTS) + list(BONES.values()):
        p = os.path.join(folder, f'{fma}.stl')
        if not os.path.exists(p):
            print('lade', fma)
            urllib.request.urlretrieve(f'{SRC}{fma}.stl', p)


def conv(v):
    """BodyParts3D (mm, z oben, vorne −y) → Meter, y oben, vorne +z"""
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]] / 1000.0


def load(folder, fma):
    m = trimesh.load(os.path.join(folder, f'{fma}.stl'), force='mesh')
    return conv(np.asarray(m.vertices)), np.asarray(m.faces)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def frame(a, b):
    u = (b - a) / np.linalg.norm(b - a)
    v = np.array([0, 0, 1.0]) - u * u[2]
    v /= np.linalg.norm(v)
    return u, v, np.cross(u, v)


class Segment:
    def __init__(self, a, b):
        self.a, self.b = a, b
        self.len = np.linalg.norm(b - a)
        self.u, self.v, self.w = frame(a, b)

    def polar(self, p):
        q = p - self.a
        t = q @ self.u / self.len
        r = q - np.outer(q @ self.u, self.u)
        return t, np.arctan2(r @ self.w, r @ self.v), np.linalg.norm(r, axis=1)


NT, NA = 16, 24
T0, T1 = -0.25, 1.35


def scale_map(seg_bp, seg_mh, pts_bp, pts_mh):
    """Polar-Skalierung (t, θ) so, dass der äußere Muskelrand knapp unter die Haut fällt"""
    def maxr(seg, p):
        t, a, r = seg.polar(p)
        ti = np.clip(((t - T0) / (T1 - T0) * NT).astype(int), 0, NT - 1)
        ai = ((a + np.pi) / (2 * np.pi) * NA).astype(int) % NA
        out = np.full((NT, NA), np.nan)
        for i, j, rr in zip(ti, ai, r):
            if np.isnan(out[i, j]) or rr > out[i, j]:
                out[i, j] = rr
        return out
    rb, rm = maxr(seg_bp, pts_bp), maxr(seg_mh, pts_mh)
    s = (rm - 0.003) / rb
    s[(rb < 0.01) | np.isnan(s)] = np.nan
    # Lücken auffüllen, dann glätten (θ ist zyklisch)
    for _ in range(40):
        if not np.isnan(s).any():
            break
        f = np.copy(s)
        for i in range(NT):
            for j in range(NA):
                if np.isnan(s[i, j]):
                    nb = [s[k, (j + d) % NA] for k in (i - 1, i, i + 1) for d in (-1, 0, 1) if 0 <= k < NT]
                    nb = [x for x in nb if not np.isnan(x)]
                    if nb:
                        f[i, j] = np.mean(nb)
        s = f
    s = np.nan_to_num(s, nan=1.0)
    s = np.clip(s, 0.55, 1.9)
    for _ in range(2):
        s = (s + np.roll(s, 1, 1) + np.roll(s, -1, 1) + np.vstack([s[:1], s[:-1]]) + np.vstack([s[1:], s[-1:]])) / 5
    return s


def apply(seg_bp, seg_mh, smap, p):
    t, a, r = seg_bp.polar(p)
    tf = np.clip((t - T0) / (T1 - T0) * NT - 0.5, 0, NT - 1.001)
    af = ((a + np.pi) / (2 * np.pi) * NA - 0.5) % NA
    i0, j0 = tf.astype(int), np.floor(af).astype(int) % NA
    di, dj = tf - i0, af - np.floor(af)
    i1, j1 = np.minimum(i0 + 1, NT - 1), (j0 + 1) % NA
    s = (smap[i0, j0] * (1 - di) * (1 - dj) + smap[i1, j0] * di * (1 - dj) + smap[i0, j1] * (1 - di) * dj + smap[i1, j1] * di * dj)
    rr = r * s
    return seg_mh.a + np.outer(t * seg_mh.len, seg_mh.u) + np.outer(rr * np.cos(a), seg_mh.v) + np.outer(rr * np.sin(a), seg_mh.w)


def main(folder):
    fetch(folder)
    # ---------- MakeHuman (Ziel) ----------
    meta = json.load(open(os.path.join(ASSETS, 'human.json')))
    n, ntri = meta['vertices'], meta['triangles']
    buf = open(os.path.join(ASSETS, 'human.bin'), 'rb').read()
    pad = lambda x: x + (-x) % 4
    off = 0
    mh_pos = np.frombuffer(buf, '<f4', n * 3, off).reshape(-1, 3); off += pad(n * 12) + pad(ntri * 6)
    mh_si = np.frombuffer(buf, 'u1', n * 4, off).reshape(-1, 4); off += pad(n * 4)
    mh_sw = np.frombuffer(buf, 'u1', n * 4, off).reshape(-1, 4)
    jn = [j['name'] for j in meta['joints']]
    JP = {j['name']: np.array(j['pos']) for j in meta['joints']}
    mh_dom = np.array(jn)[mh_si[:, 0]]

    # ---------- BodyParts3D laden + vereinfachen ----------
    raw = {f: load(folder, f) for f in PARTS}
    total = sum(len(f) for _, f in raw.values())
    parts = []
    for fma, (v, f) in raw.items():
        target = max(160, int(TARGET_FACES * len(f) / total))
        if len(f) > target:
            v, f = fast_simplification.simplify(v, f, 1 - target / len(f))
        parts.append((fma, v.astype(float), f.astype(np.int64)))
    bones = {k: load(folder, f)[0] for k, f in BONES.items()}

    # ---------- Gelenke aus Knochen ----------
    hum, rad, fem, tib = bones['humerus'], bones['radius'], bones['femur'], bones['tibia']
    top = lambda b, h: b[b[:, 1] > b[:, 1].max() - h]
    bot = lambda b, h: b[b[:, 1] < b[:, 1].min() + h]
    head = top(hum, 0.045)
    bp = {
        'shoulder': head[head[:, 0] >= np.median(head[:, 0])].mean(0),  # medialer Teil = Humeruskopf
        'elbow': bot(hum, 0.03).mean(0),
        'wrist': bot(rad, 0.02).mean(0),
        'knee': bot(fem, 0.03).mean(0),
        'ankle': bot(tib, 0.03).mean(0),
    }
    fh = top(fem, 0.07)
    bp['hip'] = fh[fh[:, 0] >= np.percentile(fh[:, 0], 70)].mean(0)  # Femurkopf liegt medial
    mh = {'shoulder': JP['shoulderR'], 'elbow': JP['elbowR'], 'wrist': JP['wristR'], 'hip': JP['hipR'], 'knee': JP['kneeR'], 'ankle': JP['ankleR']}
    mid = lambda p: np.array([0, p[1], p[2]])
    mh_sh_mid = (JP['shoulderR'] + JP['shoulderL']) / 2
    mh_hip_mid = (JP['hipR'] + JP['hipL']) / 2
    segs_bp = {T: Segment(mid(bp['hip']), mid(bp['shoulder'])), UA: Segment(bp['shoulder'], bp['elbow']), FA: Segment(bp['elbow'], bp['wrist']),
               TH: Segment(bp['hip'], bp['knee']), SH: Segment(bp['knee'], bp['ankle'])}
    segs_mh = {T: Segment(mh_hip_mid, mh_sh_mid), UA: Segment(mh['shoulder'], mh['elbow']), FA: Segment(mh['elbow'], mh['wrist']),
               TH: Segment(mh['hip'], mh['knee']), SH: Segment(mh['knee'], mh['ankle'])}
    print('Gelenke BP3D', {k: np.round(v, 3).tolist() for k, v in bp.items()})

    # ---------- Segment-Gewichte pro Vertex ----------
    def seg_weights(fma, v):
        seg = PARTS[fma][2]
        W = {k: np.zeros(len(v)) for k in segs_bp}
        if seg == T:
            W[T][:] = 1
            if fma in INSERT_ARM:
                t, _, r = segs_bp[UA].polar(v)
                k = smoothstep(-0.02, 0.12, t) * smoothstep(0.38, 0.26, t) * smoothstep(0.06, 0.035, r)
                W[UA] += k; W[T] -= k
            if fma in INSERT_LEG:
                t, _, r = segs_bp[TH].polar(v)
                k = smoothstep(-0.02, 0.2, t) * (r < 0.1)
                W[TH] += k; W[T] -= k
        else:
            parent = {UA: T, FA: UA, TH: T, SH: TH}[seg]
            t, _, _ = segs_bp[seg].polar(v)
            k = smoothstep(-0.12, 0.1, t)
            W[seg] += k; W[parent] += 1 - k
        return W

    # ---------- Polar-Skalierung je Segment ----------
    mh_groups = {T: {'pelvis', 'spine', 'chest', 'clavicleR', 'neck'}, UA: {'shoulderR'}, FA: {'elbowR'}, TH: {'hipR'}, SH: {'kneeR'}}
    smaps = {}
    for s in segs_bp:
        pts_bp = np.vstack([v[seg_weights(f, v)[s] > 0.5] for f, v, _ in parts] + [np.zeros((0, 3))])
        sel = np.isin(mh_dom, list(mh_groups[s])) & (mh_pos[:, 0] <= 0.005)
        smaps[s] = scale_map(segs_bp[s], segs_mh[s], pts_bp, mh_pos[sel])
        print(f'Segment {s}: {len(pts_bp)} Muskelpunkte, Skalierung {np.round(np.percentile(smaps[s], [10, 50, 90]), 2)}')

    # ---------- Abbilden ----------
    out_v, out_f, out_part, out_seg, out_tua = [], [], [], [], []
    seg_names = list(segs_bp)
    for pi, (fma, v, f) in enumerate(parts):
        W = seg_weights(fma, v)
        p = sum(W[s][:, None] * apply(segs_bp[s], segs_mh[s], smaps[s], v) for s in segs_bp)
        if PARTS[fma][2] == FA:
            # Sehnen jenseits des Handgelenks weglassen (sonst „fransen“ sie über der Faust aus)
            t_fa = segs_bp[FA].polar(v)[0]
            f = f[(t_fa[f] < 0.93).all(1)]
        out_v.append(p); out_f.append(f); out_part.append(np.full(len(p), pi))
        out_seg.append(np.argmax(np.stack([W[s] for s in seg_names], 1), 1))
        out_tua.append(segs_bp[UA].polar(v)[0])

    # Spiegeln (linke Seite)
    R_v, R_f, R_p = out_v, out_f, out_part
    V, F, PID, SIDE, SEG, TUA, base = [], [], [], [], [], [], 0
    for side in (1, -1):
        for v, f, pid, sg, tu in zip(R_v, R_f, R_p, out_seg, out_tua):
            SEG.append(sg); TUA.append(tu)
            vv = v * np.array([side, 1, 1])
            ff = f if side == 1 else f[:, ::-1]
            V.append(vv); F.append(ff + base); PID.append(pid); SIDE.append(np.full(len(vv), side)); base += len(vv)
    V, F, PID, SIDE, SEG = np.vstack(V), np.vstack(F), np.concatenate(PID), np.concatenate(SIDE), np.concatenate(SEG)
    TUA = np.concatenate(TUA)

    # ---------- Skinning vom nächsten Hautpunkt ----------
    # Mittel über die nächsten Hautpunkte (gewichtet), damit benachbarte Muskelpunkte gleich mitgehen
    # nur Hautpunkte desselben Segments (+ angrenzende Gelenke) – sonst „kleben“ Rumpfmuskeln am Arm
    allowed = {T: {'pelvis', 'spine', 'chest', 'neck', 'head', 'clavicle'}, UA: {'clavicle', 'shoulder', 'elbow'},
               FA: {'shoulder', 'elbow', 'wrist'}, TH: {'pelvis', 'hip', 'knee'}, SH: {'hip', 'knee', 'ankle'}}
    base_name = np.array([j.rstrip('RL') if j not in ('pelvis', 'spine', 'chest', 'neck', 'head') else j for j in jn])
    side_of = np.array([(-1 if j.endswith('L') and j not in ('pelvis',) else 1) if j[-1] in 'RL' else 0 for j in jn])
    dist = np.zeros((len(V), 8)); nn = np.zeros((len(V), 8), dtype=int)
    for si_, sname in enumerate(seg_names):
        for side in (1, -1):
            sel_v = (SEG == si_) & (SIDE == side)
            if not sel_v.any():
                continue
            dj = mh_si[:, 0]
            ok = np.isin(base_name[dj], list(allowed[sname])) & ((side_of[dj] == 0) | (side_of[dj] == side))
            idx_ok = np.where(ok)[0]
            d_, n_ = cKDTree(mh_pos[idx_ok]).query(V[sel_v], k=8)
            dist[sel_v], nn[sel_v] = d_, idx_ok[n_]
    wk = 1 / (dist + 0.004)
    wk /= wk.sum(1, keepdims=True)
    acc = np.zeros((len(V), len(jn)))
    for k in range(nn.shape[1]):
        for c in range(4):
            np.add.at(acc, (np.arange(len(V)), mh_si[nn[:, k], c]), wk[:, k] * mh_sw[nn[:, k], c] / 255)
    si = np.argsort(-acc, 1)[:, :4]
    top = np.take_along_axis(acc, si, 1)
    top /= top.sum(1, keepdims=True)
    sw = np.round(top * 255).astype(int)
    sw[:, 0] += 255 - sw.sum(1)
    # Oberarmmuskeln: folgen dem Oberarm, nur der Ursprung (Schlüsselbein/Acromion) bleibt am Schultergürtel
    # (gilt für alle Oberarmmuskeln, damit die Schichtung beim Armheben erhalten bleibt)
    delt = np.isin(PID, [i for i, (f, _, _) in enumerate(parts) if PARTS[f][2] == UA])
    for side, S in ((1, 'R'), (-1, 'L')):
        m = delt & (SIDE == side)
        w_arm = smoothstep(-0.24, -0.02, TUA[m])
        si[m] = 0; sw[m] = 0
        si[m, 0], si[m, 1] = jn.index(f'shoulder{S}'), jn.index(f'clavicle{S}')
        sw[m, 0] = np.round(w_arm * 255).astype(int)
        sw[m, 1] = 255 - sw[m, 0]

    # ---------- Faserrichtung + Sehnen ----------
    fib = np.zeros((len(V), 2))
    tendon = np.zeros(len(V))
    for pi in range(len(parts)):
        for side in (1, -1):
            m = (PID == pi) & (SIDE == side)
            if m.sum() < 4:
                continue
            P = V[m]
            c = P.mean(0)
            _, _, vt = np.linalg.svd(P - c, full_matrices=False)
            ax = vt[0]
            t = (P - c) @ ax
            ref = vt[1]
            ref2 = np.cross(ax, ref)
            q = P - c - np.outer(t, ax)
            ang = np.arctan2(q @ ref2, q @ ref)
            fib[m] = np.c_[np.cos(ang), np.sin(ang)]
            tn = (t - t.min()) / (t.max() - t.min() + 1e-9)
            tendon[m] = np.maximum(smoothstep(0.08, 0.0, tn), smoothstep(0.92, 1.0, tn))

    regions = meta['regions']
    reg = np.array([regions.index(PARTS[parts[p][0]][1]) for p in PID])

    # ---------- Haut-Abdeckung (wo Muskeln liegen, wird die Haut nach innen versetzt) ----------
    d, _ = cKDTree(V).query(mh_pos)
    cover = np.clip((0.03 - d) / 0.015, 0, 1)

    with open(os.path.join(ASSETS, 'muscles.bin'), 'wb') as fh:
        for arr in (V.astype('<f4'), F.astype('<u2'), si.astype('u1'), sw.astype('u1'), reg.astype('u1'), PID.astype('u1'),
                    np.round(tendon * 255).astype('u1'), np.round(fib * 32767).astype('<i2'), np.round(cover * 255).astype('u1')):
            arr = np.ascontiguousarray(arr)
            fh.write(arr.tobytes())
            fh.write(b'\0' * ((-arr.nbytes) % 4))
    json.dump({
        'source': 'BodyParts3D, (c) The Database Center for Life Science, CC BY-SA 2.1 Japan / CC BY 4.0 – adapted (simplified, fitted to MakeHuman, mirrored)',
        'vertices': int(len(V)), 'triangles': int(len(F)), 'skinVertices': int(n),
        'parts': [{'fma': f, 'name': PARTS[f][0], 'region': PARTS[f][1]} for f, _, _ in parts],
    }, open(os.path.join(ASSETS, 'muscles.json'), 'w'), indent=1)
    print('Muskeln', len(parts), 'Vertices', len(V), 'Dreiecke', len(F), 'Datei', os.path.getsize(os.path.join(ASSETS, 'muscles.bin')) // 1024, 'kB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.bp3d-cache')
