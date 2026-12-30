from motion import *

SECONDS = 5

# Ribbon centrelines in 720 x 480 pixels, traced by eye as closed loops. Each point carries how
# much of the ribbon is visible there: 0 where that strand passes behind the other at the waist.
LEFT = [(45, 120, 1), (75, 88, 1), (120, 80, 1), (160, 93, 1), (178, 125, 1), (170, 160, 1),
        (140, 190, 1), (105, 215, .2), (65, 240, .2), (30, 270, 1), (17, 305, 1), (25, 345, 1),
        (55, 375, 1), (100, 390, 1), (145, 380, 1), (170, 350, 1), (165, 310, 1), (140, 275, 1),
        (105, 245, 1), (70, 220, 1), (35, 190, 1), (22, 155, 1)]
RIGHT = [(550, 87, 1), (557, 63, 1), (577, 53, 1), (600, 60, 1), (620, 77, 1), (643, 100, .2),
         (667, 120, 1), (690, 123, 1), (705, 110, 1), (700, 87, 1), (680, 77, 1), (653, 83, 1),
         (627, 97, 1), (600, 110, 1), (577, 117, 1), (553, 107, 1)]
# Four-point sparkles: centre and radius, in pixels.
SPARKLES = [(34, 37, 20), (23, 68, 9), (27, 434, 20), (46, 454, 9), (689, 34, 17), (671, 52, 8)]
FLOAT = patch([(.72, 0), (1, 0), (1, .40), (.72, .40)])


def path(points):
    # A closed centreline resampled every pixel: positions, unit tangents, visibility, length.
    pts = np.array(points + points[:1], np.float32)
    dense, vis = [], []
    for (x0, y0, v0), (x1, y1, v1) in zip(pts[:-1], pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0)))
        u = np.arange(n, dtype=np.float32) / n
        dense.append(np.stack([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u], 1))
        vis.append(v0 + (v1 - v0) * u)
    dense, vis = np.concatenate(dense), np.concatenate(vis)
    # Smooth the corners of the polyline and the visibility steps.
    k = np.ones(25) / 25
    wrap = lambda a: np.convolve(np.concatenate([a[-12:], a, a[:12]]), k, 'valid')
    dense = np.stack([wrap(dense[:, 0]), wrap(dense[:, 1])], 1)
    vis = wrap(vis)
    tangent = np.roll(dense, -3, 0) - np.roll(dense, 3, 0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    return dense, tangent, vis


RIBBONS = [path(LEFT) + (44, 26), path(RIGHT) + (26, 14)]


def twinkle(image, out, cx, cy, size, pulse):
    # Scale a sparkle about its own centre and brighten it, over where it was.
    r = radius(cx / W, cy / H, size * 1.3 / W, size * 1.3 / H)
    spot = image * (1 - ramp(.8, 1, r))
    scale = .82 + .3 * pulse
    grown = sample(spot, cx / W + (X - cx / W) / scale, cy / H + (Y - cy / H) / scale) * (.75 + .4 * pulse)
    return np.maximum(out * (1 - spot / 255 * (1 - ramp(.8, 1, r))), grown)


def mobius(im, t):
    # The ribbons keep their shape. A band of reflected light travels round each ribbon's length,
    # the small ribbon floats gently, and the sparkles twinkle in turn.
    out = im.copy()
    for index, (dense, tangent, vis, length, width) in enumerate(RIBBONS):
        # An elongated soft spot of light, centred on the moving centreline point.
        i = int(len(dense) * ((t / TAU + .37 * index) % 1))
        (cx, cy), (tx, ty) = dense[i], tangent[i]
        dx, dy = X * W - cx, Y * H - cy
        a, c = dx * tx + dy * ty, -dx * ty + dy * tx
        band = vis[i] * np.exp(-(a / length)**2 - (c / width)**2) * ramp(15, 60, im)
        lit = out * (.8 + .2 * band)
        out = np.where(FLOAT > .5, lit, out) if index else np.where(FLOAT > .5, out, lit)
        out = out + band * (255 - out) * .45
    for index, (cx, cy, size) in enumerate(SPARKLES):
        pulse = .5 + .5 * np.sin(t + index * 2.2)
        out = twinkle(im, out, cx, cy, size, pulse)
    bob = 3.5 * np.sin(t) / H
    floated = sample(out * FLOAT, X, Y - bob)
    return np.minimum(255, out * (1 - FLOAT) + floated)
