from motion import *

SECONDS = 6

# The hanging ornament, in output pixels: the cord leaves the top edge at HOOK, and the triangle's
# cord leaves the octahedron's lower tip at KNOT. The octahedron's right tip is 4 px past the edge.
HOOK = (637, -6)
KNOT = (649, 262)


def _ornament(im):
    # Everything right of x = 520 is the ornament. Pad 12 columns so the clipped right tip can
    # swing into view: continue the tip's taper into the missing columns.
    art = np.zeros((H, W + 12), np.float32)
    art[:, :W] = im * (np.arange(W) > 520)
    profile = im[148:176, 716]
    for k in range(4):
        scale = (5 - 2 * k) / 13
        rows = 161.5 + (np.arange(148, 176) - 161.5) / scale
        art[148:176, W + k] = np.interp(rows, np.arange(148, 176), profile, left=0, right=0)
    return art


def _turn(art, px, py, angle):
    # Rigid rotation about (px, py), sampled from the (possibly padded) source in pixel space.
    xs, ys = X * W - px, Y * H - py
    c, s = np.cos(angle), np.sin(angle)
    return cv2.remap(art, (px + c * xs + s * ys).astype(np.float32), (py - s * xs + c * ys).astype(np.float32),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def polyhedra(im, t):
    # The ornament swings rigidly from its hook; the triangle hangs from the octahedron's lower tip
    # and lags it a little, like a double pendulum. The big crystal stays put while a band of
    # light sweeps across its facets once per loop.
    art = _ornament(im)
    upper = art.copy()
    upper[KNOT[1]:] = 0
    lower = art.copy()
    lower[:KNOT[1]] = 0
    swing = .028 * np.sin(t)
    lag = .022 * np.sin(t - 1.1)
    pad = np.zeros_like(art)
    pad[:, :W] = _turn(lower, *KNOT, lag - swing)
    hanging = np.maximum(upper, pad)
    ornament = _turn(hanging, *HOOK, swing)

    crystal = im * (X < .5)
    phase = t / TAU
    s = X * W * .7 + Y * H * .72
    centre = -120 + 760 * phase / .6
    band = np.exp(-((s - centre) / 28) ** 2) * (phase < .7)
    lit = crystal + band * (255 - crystal) * .55 * ramp(25, 150, crystal)
    return np.maximum(np.minimum(255, lit), ornament)
