"""Turns a character's original photos into the assets the face needs.

    python tools/build_face.py originals public/assets
    python tools/build_face.py originals/female-character public/assets/her her

The first is Chief, whose photos are listed below. The second is her: see her.py beside this file.

Needs Python 3.12 or older with mediapipe==0.10.21, scipy and pillow. To swap a photo, replace
it in originals/ under the same name. Photos need the same framing, but need not match exactly:
each head is laid on the neutral one.
"""
import importlib, json, sys
from pathlib import Path
import mediapipe as mp
import numpy as np
from PIL import Image
from scipy.spatial import Delaunay

SIZE = 512             # the page's units: a photo is this wide, whatever its pixels
# Name on the page: file. Faces are blended whole, mouths only from the nose down.
FACES = {
    'neutral': '01-neutral', 'smile': '02-welcoming-smile', 'laugh': '03-delighted-smile', 'listen': '04-attentive-listening',
    'focused': '05-focused', 'worried': '06-empathy', 'soft': '07-reassuring', 'think': '08-thinking', 'amused': '09-amused',
    'surprised': '10-surprised', 'closed': '11-blink-closed', 'question': '13-questioning', 'serious': '14-serious',
}
MOUTHS = {
    'mbp': '15-viseme-MBP', 'ah': '16-viseme-AH', 'eh': '17-viseme-EH', 'ee': '18-viseme-EE', 'oh': '19-viseme-OH', 'oo': '20-viseme-OO',
    'fv': '21-viseme-FV', 'th': '22-viseme-TH', 'sz': '23-viseme-SZ', 'sh': '24-viseme-SHCHJ', 'l': '25-viseme-L', 'tdn': '26-viseme-TDN',
    'r': '27-viseme-R', 'kg': '28-viseme-KGQ', 'gut': '29-viseme-GUTTURAL', 'w': '30-viseme-W',
}
EXTRA = 'larger-mouths-and-turns/'
# The same sounds said with force.
MOUTHS |= {'mm': EXTRA + '01-mm', 'ff': EXTRA + '02-ff', 'eee': EXTRA + '03-ee', 'ooo': EXTRA + '04-oo', 'aaa': EXTRA + '05-aa'}
# Six more from one sheet, by column and row. They are closer or further away than the rest, so each
# is first brought to the neutral photo's framing. The bottom row shares one framing, the middle one's.
SHEET = 'Arab Man Six-Pose Expression Reference Sheet'
POSES = {'joy': (0, 0), 'shock': (1, 0), 'ponder': (2, 0)}
# How far to shift the turned ones so his neck stays where it is.
NECK = {'wideL': -18, 'wideR': 7}
WIDE = {'wideL': (0, 1), 'wide': (1, 1), 'wideR': (2, 1)}
FACES |= {n: None for n in POSES}
# Him turned a little: the same five faces to each side. The bottom row of the sheet only says where to put them.
ASIDE = {
    'R': {'calm': 'Calm bearded man in gray sweater-1', 'aa': 'Open-mouthed studio portrait of a man-3', 'closed': 'Calm Blink Studio Portrait-4', 'mm': 'Man with pressed lips in studio-8', 'smile': 'Warm smile studio portrait-10'},
    'L': {'calm': 'Closed-lip studio portrait in gray sweater-2', 'aa': 'Open-mouthed studio portrait-5', 'closed': 'Calm Blink Studio Portrait-6', 'mm': 'Studio portrait with pressed lips-7', 'smile': 'Warm smile studio portrait-9'},
}
# A photo can show its sound softer, or between two: name: (photo whose shape it moves towards, how far). HELPERS are
# photos only used for that. He needs none.
MIX, HELPERS = {}, {}
HEAD = (45, 120)        # how far outside the face things still move with the head
SIDES = None
LIDS = ()              # photos of the lids on their way down, if there are any
LINE_UP = TURNS = None      # Chief's heads are laid on each other by their features, and his turns are measured
LIP_UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LIP_LOW = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
# corner, upper lid, corner / lower lid / crease above the lid / centre of the iris
EYES = [
    ([33, 246, 161, 160, 159, 158, 157, 173, 133], [33, 7, 163, 144, 145, 153, 154, 155, 133], [247, 30, 29, 27, 28, 56, 190], 468),
    ([362, 398, 384, 385, 386, 387, 388, 466, 263], [362, 382, 381, 380, 374, 373, 390, 249, 263], [414, 286, 258, 257, 259, 260, 467], 473),
]
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
STEADY = [33, 133, 362, 263, 168, 6, 197, 195, 5, 4, 127, 356, 234, 454]


def evened(d, tri, times=6):
    """Neighbours travel together as the head turns. Where they didn't, the edge of the jaw and the ear came out ragged."""
    near = np.zeros((len(d), len(d)))
    for a, b, c in tri: near[[a, b, b, c, c, a], [b, a, c, b, a, c]] = 1
    many = near.sum(1, keepdims=True); d = np.asarray(d, float)
    for _ in range(times): d = np.where(many > 0, .4*d + .6*(near @ d)/np.maximum(many, 1), d)
    return d


def similarity(a, b):
    """Rotation, scale and shift that best lay points a on points b, as a 2x3 matrix."""
    za, zb = a[:, 0] + 1j*a[:, 1], b[:, 0] + 1j*b[:, 1]
    ma, mb = za.mean(), zb.mean()
    r = np.vdot(za - ma, zb - mb) / np.vdot(za - ma, za - ma)
    t = mb - r*ma
    return np.array([[r.real, -r.imag, t.real], [r.imag, r.real, t.imag]])


def move(m, p):
    return p @ m[:, :2].T + m[:, 2]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t*t*(3 - 2*t)


def flatten(base, tri, deltas, names):
    """An expression and a turn together can fold the skin over itself along the jaw. Ease the expression there until it lies flat."""
    def area(p):
        a, b, c = (p[tri[:, i]] for i in range(3))
        return (b[:, 0] - a[:, 0])*(c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1])*(c[:, 0] - a[:, 0])
    flat = area(base)
    busy = {i for i in range(len(base)) if np.linalg.norm(base[LIP_UP + LIP_LOW] - base[i], axis=1).min() < 24} | {i for e in EYES for i in e[0] + e[1]}
    watch = np.array([abs(f) > 12 and not busy & set(t) for f, t in zip(flat, tri.tolist())])      # lips and lids fold on purpose
    links = [set() for _ in base]
    for t in tri.tolist():
        for i in t: links[i] |= set(t) - {i}
    def turns(d, name): return [d*.35] if name.startswith('turn') else [d*1.15 + t for t in (0, deltas['turnL']*.35, deltas['turnR']*.35)]
    for name in ['turnL', 'turnR', *names]:         # the turns first, so that nothing else has to make up for them
        d, least = deltas[name], .22 if name.startswith('turn') else .1
        for step in range(12):
            bad = set()
            for p in turns(d, name): bad |= set(tri[watch & (area(base + p)/flat < least)].ravel().tolist())
            if not bad: break
            d = d.copy()
            for i in bad: d[i] = d[i]*.6 + d[list(links[i])].mean(0)*.4
        if step: print(f'{name} eased along the jaw, {step} steps')
        deltas[name] = d


def main(src, out, who=sys.modules[__name__]):
    FACES, MOUTHS, HELPERS, MIX, POSES, WIDE, ASIDE = who.FACES, who.MOUTHS, who.HELPERS, who.MIX, who.POSES, who.WIDE, who.ASIDE
    NAMES = [*FACES, *MOUTHS]
    src, out = Path(src), Path(out); out.mkdir(parents=True, exist_ok=True)
    photos = {n: Image.open(src / f'{f}.png').convert('RGB') for n, f in (FACES | MOUTHS | HELPERS).items() if f}
    sheet = Image.open(src / f'{who.SHEET}.png').convert('RGB') if POSES or WIDE else None
    panels = {n: sheet.crop((c*512, r*512, c*512 + 512, r*512 + 512)).resize((1254, 1254), Image.BICUBIC) for n, (c, r) in (POSES | WIDE).items()}

    found = {}
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, max_num_faces=1) as mesh:
        def find(p):
            return np.array([[q.x*SIZE, q.y*SIZE] for q in mesh.process(np.asarray(p.resize((1024, 1024), Image.LANCZOS))).multi_face_landmarks[0].landmark])
        goal = find(photos['neutral'])
        for name, p in panels.items():
            to = similarity(find(panels['wide'] if name in WIDE else p)[STEADY], goal[STEADY])
            to[0, 2] += who.NECK.get(name, 0)
            back = np.linalg.inv(np.vstack([to, [0, 0, 1]]))[:2]
            back[:, 2] *= 1254/SIZE
            photos[name] = p.transform((1254, 1254), Image.AFFINE, back.ravel().tolist(), Image.BICUBIC)
        for side, files in ASIDE.items():
            raws = {k: Image.open(src / 'turned' / f'{f}.png').convert('RGB') for k, f in files.items()}
            calm = find(raws['calm']); place = similarity(calm[STEADY], find(photos['wide' + side])[STEADY])
            for k, p in raws.items():
                own = similarity(find(p)[STEADY], calm[STEADY])
                print(f'{side} {k:6} scale {np.hypot(*own[:, 0]):.3f} tilt {np.degrees(np.arctan2(own[1, 0], own[0, 0])):.1f} shift {np.linalg.norm(move(own, calm[4:5]) - calm[4:5]):.1f}')
                to = np.vstack([place, [0, 0, 1]]) @ np.vstack([own, [0, 0, 1]])
                back = np.linalg.inv(to)[:2]; back[:, 2] *= 1254/SIZE
                photos[side + '-' + k] = p.transform((1254, 1254), Image.AFFINE, back.ravel().tolist(), Image.BICUBIC)
            print(f'{side} scaled by {np.hypot(*place[:, 0]):.2f}')
        for name, p in photos.items():
            faces = mesh.process(np.asarray(p.resize((1024, 1024), Image.LANCZOS))).multi_face_landmarks
            if not faces:
                sys.exit(f'No face found in {name}')
            pts = np.array([[q.x, q.y, q.z] for q in faces[0].landmark]) * SIZE
            for up, low, _, _ in EYES:
                if name.endswith('closed'):
                    # Both lids meet just under the lashes, so the lashes belong to the upper one.
                    pts[up[1:-1], :2] = pts[low[1:-1], :2] = (pts[up[1:-1], :2] + pts[low[1:-1], :2]) / 2 + [0, 2]
                elif name in who.LIDS:
                    pts[up[1:-1], 1] += 1       # below the lashes' roots, so the dark line they make comes along with the lid
                    pts[low[1:-1], 1] += 1.2
                else:
                    # The found lid lines sit inside the eye. Push them out to the lashes, or
                    # slivers of iris and wet lid show when he blinks.
                    pts[up[1:-1], 1] -= 1.5
                    pts[low[1:-1], 1] += 1.2
            found[name] = pts
    names = [*NAMES, *HELPERS]
    marks = [found[n][:, :2] for n in names]
    depth = found['neutral'][:, 2]

    # Lay every panel's head on the neutral one, so only the expression differs.
    to_base = who.LINE_UP([photos[n] for n in names]) if who.LINE_UP else [similarity(m[STEADY], marks[0][STEADY]) for m in marks]
    shapes = [move(t, m) for t, m in zip(to_base, marks)]
    shapes = [s + (shapes[names.index(MIX[n][0])] - s)*MIX[n][1] if n in MIX else s for n, s in zip(names, shapes)]
    face = shapes[0][:468]
    oval = face[OVAL]
    ring = oval - oval.mean(0)
    angle = np.arctan2(ring[:, 1], ring[:, 0]); radius = np.hypot(*ring.T)
    order = np.argsort(angle)

    def outside(p):
        d = p - oval.mean(0)
        return np.hypot(*d.T) - np.interp(np.arctan2(d[:, 1], d[:, 0]), angle[order], radius[order], period=2*np.pi)

    gx, gy = np.meshgrid(np.linspace(0, SIZE, 23), np.linspace(0, SIZE, 23))
    grid = np.stack([gx.ravel(), gy.ravel()], 1)
    grid = grid[outside(grid) > 9]
    base = np.vstack([face, grid])
    x, y = ((face - face.mean(0)) / 100).T; zz = depth[:468] / 50
    basis = np.stack([np.ones(468), x, y, zz, x*x, y*y, x*y, x*zz, y*zz, zz*zz], 1)

    # He looks up with his head turned. The page turns his head itself, so keep only the expression.
    if 'ponder' in POSES:
        k = NAMES.index('ponder'); raw = shapes[k][:468] - face
        shapes[k] = shapes[k].copy(); shapes[k][:468] -= basis @ np.linalg.lstsq(basis, raw, rcond=None)[0]

    # Skin and hair near the edge of the face follow it, fading with distance.
    dist = np.linalg.norm(grid[:, None] - oval[None], axis=2)
    near = 1 / (dist + 1)**3; near /= near.sum(1, keepdims=True)
    fade = np.exp(-(np.maximum(0, outside(grid)) / 38)**2)[:, None]
    def full(delta):
        return np.vstack([delta, near @ delta[OVAL] * fade])
    deltas = {n: full(s[:468] - face) for n, s in zip(NAMES[1:], shapes[1:len(NAMES)])}

    # A blink closes each eye the way the closed photo does, fading out around it.
    lids = np.zeros((len(base), 2))
    closed = shapes[NAMES.index('closed')][:468] - face
    for k, (side, (up, low, crease, _)) in enumerate(zip('LR', EYES)):
        eye = face[up + low]; mid = (eye.min(0) + eye.max(0)) / 2; half = np.ptp(eye, axis=0) / 2
        d = (face - mid) / [half[0] + 11, half[1] + 13]
        lids[:468, k] = 1 - smooth(.72, 1.15, np.hypot(*d.T))
        lids[up + low, k] = 1
        # Below the eye the closed photo shows only lashes, which must not appear before the lid gets
        # there. A minus sign tells the page so.
        under = face[:, 1] > np.interp(face[:, 0], face[low, 0], face[low, 1]) - .5
        under[up[1:-1]] = False
        shut = closed * lids[:468, k:k+1]
        lx, ly = face[low].T
        # The lids meet a little above the lower lid.
        for i in up[1:-1]:
            shut[i] = [0, np.interp(face[i, 0], lx, ly) - face[i, 1] - .4]
        shut[low] = 0
        deltas['blink' + side] = full(shut)
        lids[:468, k][under] *= -1

    # How features travel when he turns his head: measured on his calm turned photos, then
    # smoothed, since only depth and place should decide it.
    for name in [f'{side}-calm' for side in sorted(ASIDE)]:
        raw = found[name][:468, :2] - face
        even = basis @ np.linalg.lstsq(basis, raw, rcond=None)[0]
        print(f'{name:9} nose {even[1].round(1)} ears {even[234].round(1)} {even[454].round(1)} left over {np.abs(raw - even).mean():.2f}px')
        spread = np.exp(-(np.maximum(0, outside(grid)) / 120)**2)[:, None]
        deltas['turnR' if even[1, 0] > 0 else 'turnL'] = np.vstack([even, near @ even[OVAL] * spread])
    if who.TURNS:
        # Far from the face things go where both ears go, since the whole head shifts as it turns.
        spread = np.exp(-(np.maximum(0, outside(grid)) / 120)**2)[:, None]
        deltas |= {n: np.vstack([d, near @ d[OVAL] * spread + d[[234, 454]].mean(0) * (1 - spread)]) for n, d in who.TURNS(basis).items()}

    for side, files in ASIDE.items():
        for k in files: photos[f'{side}-{k}'].save(out / f'turned{side}-{k}.png')      # tools/turns.py finishes these

    # Only the neutral photo is kept whole. The rest are cut to the square that gets blended.
    mid, chin_y = oval[:, 0].mean(), max(s[152, 1] for s in shapes[:len(NAMES)])
    boxes = [np.array([0, 0, SIZE])] + [np.array([mid - 205, max(0, chin_y + 16 - 410), 410]) if n in FACES else np.array([mid - 150, chin_y + 16 - 300, 300]) for n in NAMES[1:]]
    # Where each vertex falls in each picture. Beyond the face only the neutral one shows.
    uv = [((base if i == 0 else m[:468]) - box[:2]) / box[2] for i, (m, box) in enumerate(zip(marks[:len(NAMES)], boxes))]
    wide = NAMES.index('listen')           # the eyeballs come from the photo with the widest eyes
    back = np.linalg.inv(np.vstack([to_base[wide], [0, 0, 1]]))[:2]
    back[:, 2] -= boxes[wide][:2]
    back /= boxes[wide][2]

    holes = [set(LIP_UP + LIP_LOW)] + [set(e[0] + e[1]) for e in EYES]
    tri = [t for t in Delaunay(base + deltas['ah']).simplices.tolist() if not any(set(t) <= s for s in holes)]
    if who.TURNS: deltas |= {n: evened(deltas[n], tri) for n in ('turnL', 'turnR')}

    if who.TURNS:
        flatten(base, np.array(tri), deltas, NAMES[1:])

    # Lower-face weight: 0 at the eyes, 1 from the nostrils down.
    lower = smooth(face[[145, 374], 1].mean() + 8, face[2, 1] - 4, base[:, 1])
    inner = np.ones(len(base)); inner[OVAL] = 0; inner[468:] = 0
    # Blending stops one step inside any triangle that reaches beyond the face.
    for t in tri:
        if max(t) >= 468:
            inner[t] = 0
    chin = face[152, 1]
    head = 1 - smooth(chin - 12, chin + 85, base[:, 1])
    head *= 1 - smooth(*who.HEAD, np.maximum(0, outside(base)))
    if who.SIDES:           # let go gently towards the photo's sides, or the wall behind the head creases
        head *= 1 - smooth(*who.SIDES, np.maximum(face[:, 0].min() - base[:, 0], base[:, 0] - face[:, 0].max()))
    z = np.concatenate([depth[:468], near @ depth[OVAL]])

    r = lambda a, n=2: np.round(np.asarray(a, float), n).tolist()
    (out / 'face.json').write_text(json.dumps({
        'size': SIZE, 'panels': NAMES, 'mouths': [*MOUTHS], 'base': r(base), 'uv': [r(u, 4) for u in uv], 'deltas': {k: r(v, 1) for k, v in deltas.items()},
        'tri': tri, 'lower': r(lower, 3), 'inner': r(inner, 0), 'lids': r(lids, 2), 'head': r(head, 3), 'z': r(z),
        'aside': {s: {k: r(found[f'{s}-{k}'][:468, :2], 1) for k in f} for s, f in ASIDE.items()},
        'lipUp': LIP_UP, 'lipLow': LIP_LOW,
        'eyes': [{'up': u, 'low': l, 'iris': r(shapes[wide][i]), 'irisR': round(float(np.linalg.norm(shapes[wide][i+1] - shapes[wide][i+3]) / 2), 2)} for u, l, _, i in EYES],
        'eyeShape': r(shapes[wide][:468]), 'eyeUv': r(back, 7), 'eyeBox': float(boxes[wide][2]),
        'chin': r(face[152]), 'mouth': r((face[13] + face[14]) / 2), 'pivot': r([oval[:, 0].mean(), chin + 10]),
    }, separators=(',', ':')))

    skin = [4, 50, 280, 151, 101, 330]
    ref = None
    for name, m, box in zip(NAMES, marks, boxes):
        k = photos[name].width / SIZE
        a = np.asarray(photos[name]).astype(np.float32)
        tone = np.mean([a[int(y)-9:int(y)+10, int(x)-9:int(x)+10].mean((0, 1)) for x, y in m[skin]*k], axis=0)
        ref = tone if ref is None else ref
        print(f'{name:9} skin {tone.round()} head shift {np.linalg.norm(m[168] - marks[0][168]):.1f}px')
        a = Image.fromarray(np.clip(a * (1 + (ref/tone - 1)*.8), 0, 255).astype(np.uint8))
        if name != 'neutral':
            x, y, side = box*k
            px = 832 if name in FACES else 640
            a = a.resize((px, px), Image.LANCZOS, box=(x, y, x + side, y + side))
        a.save(out / f'{name}.webp', quality=86 if name == 'neutral' else 80, method=6)


if __name__ == '__main__':
    main(*sys.argv[1:3], *[importlib.import_module(n) for n in sys.argv[3:4]])
