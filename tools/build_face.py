"""Turns a 3x2 expression sheet into the assets the face needs.

    python tools/build_face.py "Expression Sheet.png" assets

Needs Python 3.12 or older with mediapipe==0.10.21, scipy and pillow. Panels, left to
right and top to bottom: neutral, big smile, speaking, raised brows, worried, soft smile.
"""
import json, sys
from pathlib import Path
import mediapipe as mp
import numpy as np
from PIL import Image, ImageFilter
from scipy.spatial import Delaunay

SIZE = 512
NAMES = ['neutral', 'smile', 'talk', 'raised', 'worried', 'soft']
LIP_UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LIP_LOW = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
# corner, upper lid, corner / lower lid / crease above the lid / centre of the iris
EYES = [
    ([33, 246, 161, 160, 159, 158, 157, 173, 133], [33, 7, 163, 144, 145, 153, 154, 155, 133], [247, 30, 29, 27, 28, 56, 190], 468),
    ([362, 398, 384, 385, 386, 387, 388, 466, 263], [362, 382, 381, 380, 374, 373, 390, 249, 263], [414, 286, 258, 257, 259, 260, 467], 473),
]
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
STEADY = [33, 133, 362, 263, 168, 6, 197, 195, 5, 4, 127, 356, 234, 454]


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


def main(sheet, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    im = Image.open(sheet).convert('RGB')
    w, h = im.width / 3, im.height / 2
    panels = [im.crop((round(c*w), round(r*h), round((c+1)*w), round((r+1)*h))).resize((SIZE, SIZE), Image.LANCZOS)
              for r in range(2) for c in range(3)]

    marks, depth = [], None
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, max_num_faces=1) as mesh:
        for name, p in zip(NAMES, panels):
            big = p.resize((1024, 1024), Image.LANCZOS)
            found = mesh.process(np.asarray(big)).multi_face_landmarks
            if not found:
                sys.exit(f'No face found in the {name} panel')
            pts = np.array([[q.x, q.y, q.z] for q in found[0].landmark]) * SIZE
            # The found lid lines sit inside the eye. Push them out to the lashes, or
            # slivers of iris and wet lid show when he blinks.
            for up, low, _, _ in EYES:
                pts[up[1:-1], 1] -= 1.5
                pts[low[1:-1], 1] += 1.2
            marks.append(pts[:, :2])
            depth = pts[:, 2] if depth is None else depth

    # Lay every panel's head on the neutral one, so only the expression differs.
    to_base = [similarity(m[STEADY], marks[0][STEADY]) for m in marks]
    shapes = [move(t, m) for t, m in zip(to_base, marks)]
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

    # Skin and hair near the edge of the face follow it, fading with distance.
    dist = np.linalg.norm(grid[:, None] - oval[None], axis=2)
    near = 1 / (dist + 1)**3; near /= near.sum(1, keepdims=True)
    fade = np.exp(-(np.maximum(0, outside(grid)) / 38)**2)[:, None]
    def full(delta):
        return np.vstack([delta, near @ delta[OVAL] * fade])
    deltas = {n: full(s[:468] - face) for n, s in zip(NAMES[1:], shapes[1:])}

    for side, (up, low, crease, _) in zip('LR', EYES):
        d = np.zeros((468, 2))
        lx, ly = face[low].T
        # The lids meet a little above the lower lid.
        for i in up[1:-1]:
            d[i, 1] = np.interp(face[i, 0], lx, ly) - face[i, 1] - .4
        for i, j in zip(crease, up[1:-1]):
            d[i, 1] = d[j, 1] * .45
        deltas['blink' + side] = full(d)

    # uv of each vertex in each panel; points outside the face use the head alignment.
    uv = []
    for t, m in zip(to_base, marks):
        inv = np.linalg.inv(np.vstack([t, [0, 0, 1]]))[:2]
        uv.append(np.vstack([m[:468], move(inv, grid)]) / SIZE)
    back = np.linalg.inv(np.vstack([to_base[3], [0, 0, 1]]))[:2]

    holes = [set(LIP_UP + LIP_LOW)] + [set(e[0] + e[1]) for e in EYES]
    tri = [t for t in Delaunay(base + deltas['talk']).simplices.tolist() if not any(set(t) <= s for s in holes)]

    # Lower-face weight: 0 at the eyes, 1 from the nostrils down.
    lower = smooth(face[[145, 374], 1].mean() + 8, face[2, 1] - 4, base[:, 1])
    inner = np.ones(len(base)); inner[OVAL] = 0; inner[468:] = 0
    chin = face[152, 1]
    head = 1 - smooth(chin - 12, chin + 85, base[:, 1])
    head *= 1 - smooth(45, 120, np.maximum(0, outside(base)))
    z = np.concatenate([depth[:468], near @ depth[OVAL]])

    r = lambda a, n=2: np.round(np.asarray(a, float), n).tolist()
    (out / 'face.json').write_text(json.dumps({
        'size': SIZE, 'panels': NAMES, 'base': r(base), 'uv': [r(u, 5) for u in uv], 'deltas': {k: r(v) for k, v in deltas.items()},
        'tri': tri, 'lower': r(lower, 3), 'inner': r(inner, 0), 'head': r(head, 3), 'z': r(z),
        'lipUp': LIP_UP, 'lipLow': LIP_LOW,
        'eyes': [{'up': u, 'low': l, 'iris': r(shapes[3][i]), 'irisR': round(float(np.linalg.norm(shapes[3][i+1] - shapes[3][i+3]) / 2), 2)} for u, l, _, i in EYES],
        'eyeShape': r(shapes[3][:468]), 'eyeUv': r(back, 6),
        'chin': r(face[152]), 'mouth': r((face[13] + face[14]) / 2), 'pivot': r([oval[:, 0].mean(), chin + 10]),
    }, separators=(',', ':')))

    skin = [4, 50, 280, 151, 101, 330]
    ref = None
    for name, p, m in zip(NAMES, panels, marks):
        a = np.asarray(p).astype(np.float32)
        tone = np.mean([a[int(y)-4:int(y)+5, int(x)-4:int(x)+5].mean((0, 1)) for x, y in m[skin]], axis=0)
        ref = tone if ref is None else ref
        print(f'{name:8} skin {tone.round()} head shift {np.linalg.norm(m[168] - marks[0][168]):.1f}px')
        a = np.clip(a * (1 + (ref/tone - 1)*.8), 0, 255).astype(np.uint8)
        Image.fromarray(a).resize((1024, 1024), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 60, 2)).save(out / f'{name}.jpg', quality=88)


if __name__ == '__main__':
    main(*sys.argv[1:3])
