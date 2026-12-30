from motion import *

SECONDS = 6

# Crystal tips in normalized coordinates, with a twinkle phase offset each.
TIPS = [(.132, .028, 0), (.200, .385, .37), (.035, .38, .71),
        (.851, .200, .18), (.890, .042, .55), (.770, .50, .86)]


def star(cx, cy, size):
    dx, dy = (X - cx) * W, (Y - cy) * H
    arms = np.exp(-(dx / (size * .1))**2 - (dy / size)**2) + np.exp(-(dy / (size * .1))**2 - (dx / size)**2)
    halo = np.exp(-(dx * dx + dy * dy) / (size * .45)**2)
    return np.minimum(1, arms + .6 * halo)


def crystals(im, t):
    # The crystals stay still. A narrow specular glint sweeps across each cluster's facets in turn,
    # brighter where the facets already catch light, and small sparkles twinkle at a few tips.
    lit = (im / 255) ** 1.6
    out = im.copy()
    for left, offset in [(True, 0), (False, .5)]:
        p = (t / TAU + offset) % 1
        side = ramp(.46, .54, X) if not left else 1 - ramp(.46, .54, X)
        # A diagonal band coordinate in pixels, running from about -150 to +700 across a cluster.
        u = (X * W if left else (1 - X) * W) * .8 + Y * H * .6
        pos = -120 + 700 * ramp(0, .55, p)
        band = np.exp(-((u - pos) / 14)**2) + .35 * np.exp(-((u - pos + 34) / 8)**2)
        out += 170 * band * lit * side
    for cx, cy, offset in TIPS:
        p = (t / TAU + offset) % 1
        pulse = np.sin(np.pi * ramp(0, .22, p)) ** 2
        if pulse > .01:
            out = np.maximum(out, out + 220 * pulse * star(cx, cy, 9 + 9 * pulse))
    return np.minimum(out, 255)
