from motion import *

SECONDS = 5

STRIPS = [(17, 61), (77, 119)]     # paper strip columns in the 720 x 480 artwork
PAPER_TOP, ORIGIN = 192, 384       # strip top below the rod; solvent surface where the spots started
RISE = .045                        # fraction of each spot's height above the origin gained per loop
TIP = (575.0, 231.5)               # bottom of the dropper tip
DROP = (557, 234, 594, 292)        # box around the drawn falling drop

_chromatography_cache = {}
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def _chromatography_prepare(im):
    # Paper without spots: a tall vertical closing fills each dark spot from the paper above and below.
    strip = np.zeros((H, W), np.float32)
    for a, b in STRIPS:
        strip[PAPER_TOP:ORIGIN, a:b] = 1
    strip = cv2.GaussianBlur(strip, (0, 0), 1.0)
    paper = cv2.morphologyEx(im, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 71)))
    paper = cv2.GaussianBlur(paper, (0, 0), 1.5)
    ink = np.clip(paper - im, 0, 255) * strip
    n, labels = cv2.connectedComponents((cv2.GaussianBlur(ink, (0, 0), 2) > 6).astype(np.uint8))
    spots = []
    for i in range(1, n):
        part = cv2.dilate((labels == i).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(np.float32) * ink
        if part.sum() < 300:
            continue
        cy = float((part.sum(1) * np.arange(H)).sum() / part.sum())
        if cy < 212:   # the shadows under the clips, not ink
            continue
        spots.append((part, ORIGIN - cy))
    clean = im + sum(p for p, _ in spots)
    # The drawn drop, cut from the black background, with its top at the tip.
    x0, y0, x1, y1 = DROP
    drop = im[y0:y1, x0:x1].copy()
    clean[y0:y1, x0:x1] = 0
    _chromatography_cache.update(clean=clean, spots=spots, drop=drop, top=(TIP[0] - x0, 236.0 - y0))


def _chromatography_develop(c, rise):
    out = c['clean'].copy()
    for part, height in c['spots']:
        m = np.float32([[1, 0, 0], [0, 1, -rise * height]])
        out -= cv2.warpAffine(part, m, (W, H), flags=cv2.INTER_LINEAR)
    return out


def chromatography(im, t):
    # Spots climb the paper, each in proportion to its height above the solvent (its Rf), then ease
    # back to the start so the loop closes without a cut. A drop swells at the dropper tip, lets go and falls.
    if 'clean' not in _chromatography_cache:
        _chromatography_prepare(im)
    c = _chromatography_cache
    p = t / TAU
    climb = RISE * float(ramp(0, .72, p) * (1 - ramp(.72, 1, p)))
    out = _chromatography_develop(c, climb)
    # Drop: swells quickly at first, then more slowly; hangs briefly; falls under gravity.
    grow = min(1.0, p / .84) ** .5
    fall = max(0.0, p - .9) * SECONDS
    dy = .5 * 2600 * fall * fall
    if grow > .02:
        tx, ty = c['top']
        m = np.float32([[grow, 0, TIP[0] - grow * tx], [0, grow, TIP[1] - grow * ty + dy]])
        out = np.maximum(out, cv2.warpAffine(c['drop'], m, (W, H), flags=cv2.INTER_LINEAR, borderValue=0))
    return out
