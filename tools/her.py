"""The female character's photos, for build_face.py. All of them are edits of her-01, so they line up by her hair and
ears, which never move. A crooked smile or one raised brow would fool a line-up by her features."""
import json
from pathlib import Path
import cv2
import numpy as np

# Chief's names for the same faces, since the page and visemes.js go by them.
FACES = {
    'neutral': 'her-01-neutral', 'smile': 'her-08-warm-smile', 'listen': 'her-05-listening', 'focused': 'her-11-focused', 'worried': 'her-14-caring',
    'soft': 'her-07-soft', 'amused': 'her-09-amused', 'surprised': 'her-12-surprise-small', 'closed': 'her-02-eyes-closed', 'question': 'her-16-questioning',
    'serious': 'her-17-serious', 'joy': 'her-04-big-laugh', 'shock': 'her-13-surprise-big', 'ponder': 'her-10-thinking',
    # Hers alone.
    'sad': 'her-15-sad', 'proud': 'her-18-proud', 'shy': 'her-19-shy', 'playful': 'her-20-playful', 'unimpressed': 'her-21-not-impressed',
    # Her lids on their way down.
    'half': 'her-43-lids-half', 'almost': 'her-44-lids-almost',
}
MOUTHS = {
    'mbp': 'her-01-neutral', 'ah': 'her-23-say-ah', 'eh': 'her-24-say-eh', 'ee': 'her-25-say-ee', 'oh': 'her-26-say-oh', 'oo': 'her-27-say-oo',
    'fv': 'her-28-say-f', 'th': 'her-29-say-th', 'sz': 'her-30-say-s', 'sh': 'her-31-say-sh', 'l': 'her-32-say-l', 'tdn': 'her-29-say-th',
    'r': 'her-34-say-r', 'kg': 'her-24-say-eh', 'gut': 'her-36-say-kh', 'w': 'her-37-say-w',
    'mm': 'her-38-loud-m', 'eee': 'her-25-say-ee', 'ooo': 'her-27-say-oo', 'aaa': 'her-03-mouth-aa-wide', 'smah': 'her-50-smile-ah',
}
HELPERS = {'grimace': 'her-40-loud-ee'}       # never shown itself
MIX = {
    'mbp': ('mm', .35), 'oo': ('w', .42), 'tdn': ('sz', .42), 'kg': ('neutral', .4), 'eee': ('grimace', .42),
    'l': ('neutral', .38), 'sh': ('neutral', .2), 'ah': ('neutral', .1),
}
# Her smooth hair must move as one with her face, up to the crown.
HEAD, SIDES = (125, 175), (45, 150)
LIDS = ('half', 'almost')
SHEET, POSES, WIDE, NECK, ASIDE = None, {}, {}, {}, {}


def LINE_UP(photos):
    """How each photo's hair, ears and forehead edge lie on the first one's, as 2x3 matrices in the page's units."""
    grey = [np.asarray(p.convert('L').resize((512, 512))).astype(np.float32) for p in photos]
    y, x = np.mgrid[0:512, 0:512]
    face = ((x - 260)/88)**2 + ((y - 265)/125)**2 < 1         # expressions happen in here
    mask = ((~face) & (y < 330)).astype(np.uint8)
    out = []
    for g in grey:
        m = np.eye(2, 3, dtype=np.float32)
        if g is not grey[0]:
            _, m = cv2.findTransformECC(grey[0], g, m, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), mask, 5)
        a = np.linalg.inv(np.vstack([m, [0, 0, 1]]))[:2]
        # Only turned, scaled and shifted: she is never stretched.
        p, q = (a[0, 0] + a[1, 1])/2, (a[1, 0] - a[0, 1])/2
        mid = np.array([260, 230]); at = a[:, :2] @ mid + a[:, 2]
        s = np.array([[p, -q], [q, p]])
        out.append(np.column_stack([s, at - s @ mid]))
        print(f'lined up: scale {np.hypot(p, q):.4f} tilt {np.degrees(np.arctan2(q, p)):.2f} shift {np.linalg.norm(at - mid):.1f}')
    return out


def TURNS(basis):
    """She has no turned photos. How features travel depends on place and depth alone, so Chief's turns fit her."""
    m = json.loads((Path(__file__).parent.parent / 'public/assets/face.json').read_text())
    face, z = np.array(m['base'])[:468], np.array(m['z'])[:468]/50
    x, y = ((face - face.mean(0))/100).T
    his = np.stack([np.ones(468), x, y, z, x*x, y*y, x*y, x*z, y*z, z*z], 1)
    return {n: basis @ np.linalg.lstsq(his, np.array(m['deltas'][n])[:468], rcond=None)[0] for n in ('turnL', 'turnR')}
