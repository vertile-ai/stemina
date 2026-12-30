from motion import *

SECONDS = 6

# Orbits fitted to the drawn lines (cv2 ellipse form, 720 x 480 pixels).
ORBIT2 = ((701.94, 178.23), (99.04, 339.88), 65.71)
ORBIT3 = ((684.98, 187.38), (157.8, 455.52), 64.0)
# Drawn moons: centre and radius in pixels.
MOONS = {'a': (613.8, 179.5, 6.6), 'b': (583.2, 305.3, 10.8), 'c': (612.0, 74.4, 8.0), 'd': (619.2, 388.8, 7.5)}
# The two outer moons ride long open arcs that leave the frame: quadratic y(x) fitted to the drawn line.
ARC_C = np.polyfit(*np.array([(.715, .285), (.75, .248), (.80, .196), (.85, .155), (.90, .112), (.95, .085), (.995, .063)]).T * np.array([[W], [H]]), 2)
ARC_D = [0.0012387111057131205, -2.410522686353357, 1407.8082468374073]

_physics_cache = {}


def _physics_ellipse_point(e, phi):
    (cx, cy), (w, h), ang = e
    a = math.radians(ang)
    u, v = w / 2 * math.cos(phi), h / 2 * math.sin(phi)
    return cx + u * math.cos(a) - v * math.sin(a), cy + u * math.sin(a) + v * math.cos(a)


def _physics_nearest_phi(e, x, y):
    ph = np.linspace(0, TAU, 3600, endpoint=False)
    d = [(_physics_ellipse_point(e, p)[0] - x) ** 2 + (_physics_ellipse_point(e, p)[1] - y) ** 2 for p in ph]
    return float(ph[int(np.argmin(d))])


def _physics_curve_mask(key):
    # The drawn line passing under a moon, rendered anti-aliased on a blank canvas.
    canvas = np.zeros((H, W), np.float32)
    if key in ('a', 'b'):
        e = ORBIT2 if key == 'a' else ORBIT3
        pts = np.array([_physics_ellipse_point(e, p) for p in np.linspace(0, TAU, 720)])
        cv2.polylines(canvas, [np.round(pts * 16).astype(np.int32)], True, 1.0, 1, cv2.LINE_AA, 4)
    else:
        xs = np.arange(400, 730, 2.0)
        pts = np.stack([xs, np.polyval(ARC_C if key == 'c' else ARC_D, xs)], 1)
        cv2.polylines(canvas, [np.round(pts * 16).astype(np.int32)], False, 1.0, 1, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(canvas, (0, 0), .6)


def _physics_prepare(im):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    hole = np.zeros((H, W), np.uint8)
    sprites = {}
    lines = np.zeros((H, W), np.float32)
    opened = cv2.morphologyEx(im.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    tophat = im - opened
    for k, (mx, my, r) in MOONS.items():
        d = np.hypot(xx - mx, yy - my)
        gap = r + (9 if k == 'b' else 6)
        hole |= (d < gap).astype(np.uint8)
        s = int(r + 5)
        x0, y0 = int(round(mx)) - s, int(round(my)) - s
        crop = im[y0:y0 + 2 * s + 1, x0:x0 + 2 * s + 1].copy()
        alpha = np.clip(r + 1.2 - d[y0:y0 + 2 * s + 1, x0:x0 + 2 * s + 1], 0, 1).astype(np.float32)
        sprites[k] = (crop, alpha, mx - x0, my - y0)
        # Bridge the line through the hole: fit it locally just outside, then draw it across.
        near = cv2.dilate((_physics_curve_mask(k) > .2).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        ring = near & (d > gap + 1) & (d < gap + 22) & (tophat > 30)
        ys, xs = np.where(ring)
        poly = np.polyfit(xs, ys, 2, w=tophat[ring])
        px = np.arange(mx - gap - 4, mx + gap + 4, .5)
        canvas = np.zeros((H, W), np.uint8)
        pts = np.stack([px, np.polyval(poly, px)], 1)
        cv2.polylines(canvas, [np.round(pts * 16).astype(np.int32)], False, 255, 1, cv2.LINE_AA, 4)
        canvas = cv2.GaussianBlur(canvas.astype(np.float32), (0, 0), .6)
        tone = float(np.percentile(im[ring], 90))
        lines = np.maximum(lines, canvas / canvas.max() * tone)
    back = cv2.inpaint(opened, hole, 4, cv2.INPAINT_TELEA).astype(np.float32)
    soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.0) * hole
    filled = im * (1 - soft) + np.maximum(back, lines) * soft
    _physics_cache.update(filled=filled, sprites=sprites)


def _physics_paste(out, sprite, x, y, scale=1.0, fade=1.0):
    crop, alpha, ox, oy = sprite
    m = np.float32([[scale, 0, x - ox * scale], [0, scale, y - oy * scale]])
    c = cv2.warpAffine(crop, m, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
    a = cv2.warpAffine(alpha, m, (W, H), flags=cv2.INTER_LINEAR, borderValue=0) * fade
    return out * (1 - a) + c * a


def physics(im, t):
    # Field lines on the left stay still. On the right the drawn moons are lifted out and travel
    # their own orbits: the inner one twice per loop, the outer once, near side moving right.
    if 'filled' not in _physics_cache:
        _physics_prepare(im)
    out = _physics_cache['filled'].copy()
    spr = _physics_cache['sprites']
    for key, e, laps in (('a', ORBIT2, 2), ('b', ORBIT3, 1)):
        mx, my, r = MOONS[key]
        p0 = _physics_nearest_phi(e, mx, my)
        phi = p0 - laps * t
        x, y = _physics_ellipse_point(e, phi)
        scale = (1 + .1 * math.cos(phi)) / (1 + .1 * math.cos(p0))
        out = _physics_paste(out, spr[key], x, y, scale)
    # Outer moons cross the frame along their arcs and spend the rest of the lap out of view.
    p = (t / TAU) % 1
    # c: far side, moving left from beyond the right edge until its arc fades out.
    for key, arc, x_from, x_to, start, length in (('c', ARC_C, 740, 470, .10, .62), ('d', ARC_D, 520, 740, .55, .55)):
        q = ((p - start) % 1) / length
        if q >= 1:
            continue
        x = x_from + (x_to - x_from) * q
        y = float(np.polyval(arc, x))
        fade = float(ramp(525, 585, x)) if key == 'c' else 1.0
        out = _physics_paste(out, spr[key], x, y, 1.0, fade)
    return out
