from motion import *

SECONDS = 5

# Traced from the art in 720 x 480 pixels: the point where the rays leave the prism, the incoming
# beam, and each exit ray from the right edge back to where it fades into the fan.
EXIT = (178, 242)
BEAM = [(-120, 222), (178, 242)]
RAYS = [
    [(711, 10), (681, 33), (651, 56), (621, 79), (591, 102), (561, 122)],
    [(711, 61), (681, 78), (651, 95), (621, 111), (591, 126), (561, 139), (531, 152), (501, 163)],
    [(711, 107), (681, 118), (651, 129), (621, 139), (591, 150), (561, 159), (531, 169), (501, 177)],
    [(711, 146), (681, 153), (651, 160), (621, 167), (591, 174), (561, 180), (531, 187), (501, 194)],
    [(711, 182), (681, 186), (651, 190), (621, 194), (591, 199), (561, 203), (531, 207), (501, 211)],
    [(711, 218), (681, 219), (651, 221), (621, 223), (591, 225), (561, 226), (531, 228), (501, 230), (471, 233)],
    [(711, 256), (681, 255), (651, 254), (621, 253), (591, 252), (561, 252), (531, 251), (501, 251), (471, 251)],
    [(711, 295), (681, 291), (651, 287), (621, 283), (591, 280), (561, 277), (531, 274), (501, 271)],
    [(711, 337), (681, 328), (651, 320), (621, 313), (591, 306), (561, 300), (531, 295)],
]
PRISM = [(100, 128), (226, 336), (-30, 352)]


def ray_curve(points):
    # y for every column from the exit point rightwards: a Hermite join from the exit point to the
    # traced part (matching its slope), the traced part, then a straight run past the right edge.
    pts = np.array(points[::-1], np.float32)
    (x1, y1), (x2, y2) = pts[0], pts[1]
    end_slope = (y2 - y1) / (x2 - x1)
    x0, y0 = EXIT
    start_slope = (y1 - y0) / (x1 - x0)
    u = np.linspace(0, 1, 40)
    h = x1 - x0
    join_x = x0 + h * u
    join_y = ((2 * u**3 - 3 * u**2 + 1) * y0 + (u**3 - 2 * u**2 + u) * h * start_slope
              + (-2 * u**3 + 3 * u**2) * y1 + (u**3 - u**2) * h * end_slope)
    last = (pts[-1, 1] - pts[-2, 1]) / (pts[-1, 0] - pts[-2, 0])
    xs = np.concatenate([join_x, pts[1:, 0], [pts[-1, 0] + 200]])
    ys = np.concatenate([join_y, pts[1:, 1], [pts[-1, 1] + 200 * last]])
    cols = np.arange(W, dtype=np.float32)
    y = np.interp(cols, xs, ys)
    slope = np.gradient(y)
    return y, slope


CURVES = [ray_curve(r) for r in RAYS]
PX, PY = X * W, Y * H
PRISM_MASK = cv2.GaussianBlur(patch([(x / W, y / H) for x, y in PRISM]), (0, 0), 6)


def packet(px, along, across, width, length):
    # A soft bright packet centred `px` columns along a line, `across` pixels away from it.
    return np.exp(-((along - px) / length)**2) * (np.exp(-(across / width)**2) + .35 * np.exp(-(across / (width * 4))**2))


def prism(im, t):
    # The prism and rays stay still. One pulse of light travels in along the beam, glints across
    # the prism, then fans out along every ray, slightly staggered.
    p = t / TAU
    out = im.copy()
    glow = np.zeros_like(im)
    # Incoming beam: from off the left edge to the exit point over the first quarter.
    (bx0, by0), (bx1, by1) = BEAM
    beam_y = by0 + (PX - bx0) * (by1 - by0) / (bx1 - bx0)
    head = bx0 + (bx1 - bx0) * ramp(0, .28, p) * 1.0
    fade = 1 - ramp(.26, .32, p)
    glow += 150 * fade * packet(head, PX, PY - beam_y, 2.2, 26) * (1 - ramp(EXIT[0] - 12, EXIT[0] + 8, PX))
    # The prism edges catch light while the pulse crosses it.
    flash = np.exp(-((p - .27) / .055)**2)
    near = np.exp(-(((PX - head) / 110)**2 + ((PY - 240) / 140)**2))
    out += im * PRISM_MASK * .75 * flash * near * (im / 255)
    # Exit rays: each packet runs from the exit point past the right edge, staggered per ray.
    for index, (y, slope) in enumerate(CURVES):
        q = p - .27 - .035 * abs(index - 4.5)
        head = EXIT[0] + 640 * ramp(0, .5, q) if q > 0 else -200
        ry, rs = y[None, :], slope[None, :]
        across = (PY - ry) / np.sqrt(1 + rs * rs)
        grow = ramp(0, .06, q) * (1 - ramp(.42, .5, q))
        glow += 150 * grow * packet(head, PX, across, 1.8, 34) * ramp(EXIT[0] - 8, EXIT[0] + 12, PX)
    out += glow + .6 * im * np.minimum(1, glow / 120)
    return np.minimum(out, 255)
