from motion import *

SECONDS = 5


def _project(x, y, z, cam):
    # A camera D px away looks at the ground origin from elevation e; the origin lands on screen
    # point (cx, cy). x runs across the view, y into it, z up; units are pixels at the origin.
    cx, cy, D, e, _ = cam
    c, s = np.cos(e), np.sin(e)
    depth = D + y * c - z * s
    return cx + D * x / depth, cy - D * (y * s + z * c) / depth


def _surface(canvas, height, us, vs, cam, tone, t, width=1, steps=150):
    # Draw the mesh of z = height(x, y, t). Its grid lines run along u and v, turned by the
    # camera's azimuth a, so they cross the view diagonally. Lines are added one at a time, so
    # where the surface folds away from view they bunch into a bright crest; faces seen edge-on are
    # rim-lit, and tone() sets each line's brightness.
    k = 16
    D, e, a = cam[2], cam[3], cam[4]
    layer = np.zeros_like(canvas)
    eps = .5

    def run(u, v):
        x, y = u * np.cos(a) - v * np.sin(a), u * np.sin(a) + v * np.cos(a)
        z = height(x, y, t)
        zx = (height(x + eps, y, t) - z) / eps
        zy = (height(x, y + eps, t) - z) / eps
        view = np.stack([x, y + D * np.cos(e), z - D * np.sin(e)])
        rim = 1 - np.abs(-zx * view[0] - zy * view[1] + view[2]) / np.sqrt(zx ** 2 + zy ** 2 + 1) / np.linalg.norm(view, axis=0)
        sx, sy = _project(x, y, z, cam)
        shade = tone(x, y, sx, sy) * (.55 + .5 * rim ** 2)
        layer[:] = 0
        pts = np.round(np.stack([sx, sy], -1) * k).astype(np.int32)
        for i in range(len(u) - 1):
            cv2.line(layer, tuple(pts[i]), tuple(pts[i + 1]), float((shade[i] + shade[i + 1]) / 2), width, cv2.LINE_AA, 4)
        np.add(canvas, layer, out=canvas)

    for u0 in us:
        v = np.linspace(vs[0], vs[-1], steps)
        run(np.full_like(v, u0), v)
    for v0 in vs:
        u = np.linspace(us[0], us[-1], steps)
        run(u, np.full_like(u, v0))


LEFT_CAM = (120, 262, 900, .3, .55)


def _left_height(x, y, t):
    peak = 170 * np.exp(-((x + 20) ** 2 / np.where(x > -20, 60, 80) ** 2 + (y - 300) ** 2 / 110 ** 2))
    d = (y + 95 + 1.3 * (x + 100) + .0016 * (x + 100) ** 2) / 1.64
    crest = 60 * np.exp(-(d / 70) ** 2) - 40 * ramp(0, 250, -d)
    wave = 8 * np.sin(TAU * (.6 * x + .8 * y) / 260 - t)
    foot = 22 * np.exp(-((y + 45) / 35) ** 2) * ramp(-110, -30, x)
    return peak + crest + foot - .24 * x + wave


def _left_tone(x, y, sx, sy):
    return 120 * (1 - ramp(250, 400, y))


# The right group: wave sheets spanned between fold curves traced off the artwork (output px).
# Each sheet's mesh rows bunch towards both folds, where the surface turns away from view.
TOP = [(532, 212), (552, 165), (580, 112), (612, 72), (650, 52), (690, 52), (725, 66)]
UPPER = [(530, 215), (560, 185), (600, 155), (640, 138), (680, 125), (725, 118)]
MIDDLE = [(535, 214), (580, 218), (620, 230), (660, 238), (725, 243)]
CREST = [(470, 322), (520, 306), (560, 300), (590, 290), (612, 268), (632, 232), (652, 195), (672, 160),
         (695, 135), (725, 120)]
LOWER = [(470, 362), (540, 346), (600, 330), (650, 342), (700, 358), (725, 364)]
FRONT = [(470, 445), (520, 418), (565, 392), (610, 372), (660, 366), (725, 374)]
BOTTOM = [(470, 520), (560, 490), (640, 470), (725, 480)]
SHEETS = [  # (fold, fold, brightness, rows, columns, slant, bow)
    (TOP, UPPER, 52, 11, 20, 0, 0),
    (UPPER, MIDDLE, 58, 9, 18, -.08, -10),
    (MIDDLE, CREST, 50, 9, 18, .12, 14),
    (CREST, LOWER, 80, 12, 26, -.12, -14),
    (LOWER, FRONT, 74, 10, 24, .1, 12),
    (FRONT, BOTTOM, 70, 8, 24, -.1, -10),
]
FOLDS = [(TOP, 80), (UPPER, 160), (MIDDLE, 140), (CREST, 210), (LOWER, 115), (FRONT, 130)]


_SMOOTH = {}


def _curve(points, u):
    # The traced polyline, densified and smoothed so folds have no corners, resampled by arc
    # length at parameters u in [0, 1].
    key = tuple(points)
    if key not in _SMOOTH:
        p = np.array(points, np.float32)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        dense = np.stack([np.interp(np.linspace(0, s[-1], 400), s, p[:, i]) for i in (0, 1)], -1)
        pad = np.concatenate([2 * dense[:1] - dense[60:0:-1], dense, 2 * dense[-1:] - dense[-2:-62:-1]])
        smooth = cv2.GaussianBlur(pad[:, None, :], (1, 0), sigmaX=0, sigmaY=18)[60:-60, 0]
        d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(smooth, axis=0).T))])
        _SMOOTH[key] = (d / d[-1], smooth)
    d, smooth = _SMOOTH[key]
    return np.interp(u, d, smooth[:, 0]), np.interp(u, d, smooth[:, 1])


def _sheet(canvas, a, b, tone, rows, cols, slant, bow, t):
    layer = np.zeros_like(canvas)
    k = 16

    def point(u, v):
        ax, ay = _curve(a, np.clip(u, 0, 1))
        bx, by = _curve(b, np.clip(u + slant * v, 0, 1))
        g = (1 - np.cos(np.pi * v)) / 2
        x, y = ax + (bx - ax) * g + bow * np.sin(np.pi * v), ay + (by - ay) * g
        # One height wave for the whole group, so sheets that share a fold move together.
        return x, y - 6 * np.sin(TAU * (x / 230 + y / 190) - t)

    def draw(u, v):
        x, y = point(u, v)
        shade = tone * (.45 + .55 * np.abs(np.cos(np.pi * v))) * ramp(0, .3, u) * ramp(0, .08, 1 - u) * ramp(575 - .3 * y, 715 - .3 * y, x) * ramp(10, 70, y)
        layer[:] = 0
        pts = np.round(np.stack([x, y], -1) * k).astype(np.int32)
        for i in range(len(u) - 1):
            cv2.line(layer, tuple(pts[i]), tuple(pts[i + 1]), float((shade[i] + shade[i + 1]) / 2), 1, cv2.LINE_AA, 4)
        np.add(canvas, layer, out=canvas)

    fine = np.linspace(0, 1, 120)
    for v in np.linspace(0, 1, rows):
        draw(fine, np.full_like(fine, v))
    for u in np.linspace(0, 1, cols):
        draw(np.full_like(fine, u), fine)


def maths(im, t):
    # The drawn surfaces are replaced outright: the left one by a projected 3D mesh, the right group
    # by sheets spanned between its traced fold curves. A height wave travels across each once per
    # loop, so the grid lines bend as the surface does. Folds glow softly under a brightness cap.
    canvas = np.zeros((H, W), np.float32)
    _surface(canvas, _left_height, np.linspace(-500, 500, 58), np.linspace(-500, 500, 58), LEFT_CAM, _left_tone, t)
    canvas *= 1 - ramp(170, 270, X * W)
    for a, b, tone, rows, cols, slant, bow in SHEETS:
        _sheet(canvas, a, b, tone, rows, cols, slant, bow, t)
    folds = np.zeros((H, W), np.float32)
    for fold, tone in FOLDS:
        _sheet(folds, fold, fold, tone, 1, 0, 0, 0, t)
    canvas += .8 * folds + 2.2 * cv2.GaussianBlur(folds, (0, 0), 4)
    canvas *= 1 - .55 * ramp(400, 480, Y * H)
    canvas = cv2.GaussianBlur(canvas, (0, 0), .7)
    # Soft-cap the accumulated lines so folds glow instead of burning out.
    canvas = 205 * (1 - np.exp(-canvas / 160))
    return np.minimum(255, canvas + .45 * cv2.GaussianBlur(canvas, (0, 0), 7))
