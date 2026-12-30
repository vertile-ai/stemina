from motion import *

SECONDS = 6


# Spiral walls traced by eye and snapped to the brightest ridge, in 720 x 480 pixels, each from
# its outer end inwards to the eye of its shell.
SPIRALS = [
    [(4, 105), (19, 95), (37, 86), (56, 80), (76, 76), (96, 76), (116, 80), (135, 86), (152, 96), (168, 109), (181, 125), (190, 143), (194, 163), (193, 184), (185, 203), (172, 218), (152, 226), (133, 222), (123, 207), (123, 195), (129, 188), (139, 187), (144, 194), (140, 197)],
    [(234, 406), (217, 402), (197, 396), (178, 389), (159, 380), (141, 369), (126, 356), (110, 343), (97, 327), (85, 310), (75, 291), (68, 271), (65, 249), (67, 228), (73, 214), (84, 201), (96, 189)],
    [(718, 144), (700, 141), (679, 141), (659, 145), (639, 148), (620, 154), (600, 161), (581, 169), (565, 182), (550, 195), (536, 212), (527, 230), (520, 250), (517, 270), (519, 291), (526, 310), (540, 327), (558, 336), (579, 338), (597, 328), (605, 312), (607, 300), (603, 292), (597, 289), (589, 294), (590, 299)],
    [(513, 479), (529, 471), (548, 463), (565, 452), (581, 440), (595, 427), (609, 412), (619, 395), (629, 377), (635, 359), (639, 339), (640, 320), (634, 303), (624, 289), (616, 282), (607, 279), (599, 278)],
]
EYES = [(139, 196), (139, 196), (591, 298), (591, 298)]
# Node dots on the construction arcs, in the order they light up.
NODES = [(40, 6), (80, 5), (120, 17), (150, 32), (147, 284), (127, 356), (219, 370), (120, 476),
         (31, 438), (82, 381), (97, 253), (81, 222),
         (590, 72), (606, 135), (517, 202), (541, 394), (596, 389), (674, 324), (712, 367),
         (711, 107), (682, 106), (680, 37), (708, 27)]


def resample(points):
    # A smooth polyline sampled every pixel along its length.
    pts = np.array(points, np.float32)
    dense = []
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0)))
        u = np.arange(n, dtype=np.float32)[:, None] / n
        dense.append(np.array([x0, y0]) + np.array([x1 - x0, y1 - y0]) * u)
    dense = np.concatenate(dense + [pts[-1:]])
    k = np.ones(9) / 9
    pad = lambda a: np.convolve(np.concatenate([np.full(4, a[0]), a, np.full(4, a[-1])]), k, 'valid')
    return np.stack([pad(dense[:, 0]), pad(dense[:, 1])], 1)


PATHS = [resample(s) for s in SPIRALS]
PX, PY = X * W, Y * H


def glow(cx, cy, size):
    d2 = (PX - cx)**2 + (PY - cy)**2
    return np.exp(-d2 / size**2) + .3 * np.exp(-d2 / (3 * size)**2)


def spirals(im, t):
    # The shells stay still. Points of light travel along each spiral wall into its eye, and the
    # node dots on the construction arcs pulse softly in sequence.
    p = t / TAU
    light = np.zeros_like(im)
    for index, (path, (ex, ey)) in enumerate(zip(PATHS, EYES)):
        for k in range(2):
            q = (p + index * .23 + k * .5) % 1
            # Ease along the path so the point slows as the whorls tighten.
            i = int((len(path) - 1) * (1 - (1 - q)**1.6))
            cx, cy = path[i]
            near = math.hypot(cx - ex, cy - ey)
            size = 2.2 + min(near, 120) * .02
            fade = ramp(0, .12, q) * (1 - ramp(.8, 1, q))
            light += 190 * fade * glow(cx, cy, size)
    for index, (nx, ny) in enumerate(NODES):
        side = index < 12
        n = 12 if side else len(NODES) - 12
        offset = (index if side else index - 12) / n + (0 if side else .5)
        gap = (p - offset + .5) % 1 - .5
        pulse = np.exp(-(gap / .07)**2)
        light += 130 * pulse * glow(nx, ny, 3.2)
    return np.minimum(255, im + light + .5 * im * np.minimum(1, light / 100))
