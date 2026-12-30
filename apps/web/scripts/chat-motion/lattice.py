from motion import *

SECONDS = 4

# Atom centres and radii in output pixels (720 x 480), read off the artwork.
ATOMS = [
    (20, 42, 30), (83, 62, 17), (146, 93, 42), (2, 88, 12), (82, 120, 19), (4, 157, 40),
    (155, 185, 18), (82, 225, 42), (8, 250, 13), (148, 285, 40), (85, 318, 19), (6, 352, 45),
    (651, 197, 34), (706, 167, 14), (710, 218, 14), (646, 268, 14), (712, 281, 31),
    (651, 345, 34), (710, 357, 14), (722, 138, 14),
]


ANCHORS = [(-250, -250), (360, -250), (970, -250), (-250, 730), (360, 730), (970, 730), (360, 240)]


def _mesh():
    # Triangulate the atom centres (plus still anchors far outside the frame) and store, for every
    # pixel, its triangle's three vertices and barycentric weights. Interpolating linearly across
    # triangles keeps each rod, which runs along a triangle edge, straight while it stretches.
    points = [(x, y) for x, y, _ in ATOMS] + ANCHORS
    div = cv2.Subdiv2D((-300, -300, 1400, 1100))
    for x, y in points:
        div.insert((float(x), float(y)))
    index = {p: i for i, p in enumerate(points)}
    verts = np.zeros((H, W, 3), np.int32)
    bary = np.zeros((H, W, 3), np.float32)
    px, py = X * W, Y * H
    for tri in div.getTriangleList():
        corners = [(round(tri[k]), round(tri[k + 1])) for k in (0, 2, 4)]
        if not all(c in index for c in corners):
            continue
        mask = np.zeros((H, W), np.uint8)
        cv2.fillPoly(mask, [np.array(corners, np.int32)], 1)
        (x1, y1), (x2, y2), (x3, y3) = corners
        det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3)
        l1 = ((y2 - y3) * (px - x3) + (x3 - x2) * (py - y3)) / det
        l2 = ((y3 - y1) * (px - x3) + (x1 - x3) * (py - y3)) / det
        inside = mask > 0
        verts[inside] = [index[c] for c in corners]
        bary[inside] = np.stack([l1, l2, 1 - l1 - l2], -1)[inside]
    return verts, bary


VERTS, BARY = _mesh()


def lattice(im, t):
    # Thermal vibration: every atom jitters rigidly about its lattice site on its own two-harmonic
    # path, lighter atoms further. Inside each sphere the shift is the atom's own; between atoms it
    # is interpolated across the triangulation, so rods and panes stretch but stay straight.
    px, py = X * W, Y * H
    rng = np.random.default_rng(7)
    shift = np.zeros((len(ATOMS) + len(ANCHORS), 2), np.float32)
    for k, (cx, cy, r) in enumerate(ATOMS):
        a = 3.2 if r < 25 else 2.0
        p = rng.uniform(0, TAU, 4)
        shift[k] = (a * (.75 * np.sin(t + p[0]) + .35 * np.sin(2 * t + p[1])),
                    a * (.75 * np.sin(t + p[2]) + .35 * np.sin(2 * t + p[3])))
    d = (shift[VERTS] * BARY[..., None]).sum(2)
    for k, (cx, cy, r) in enumerate(ATOMS):
        own = 1 - ramp(r + 3, r + 16, np.hypot(px - cx, py - cy))
        d = d * (1 - own[..., None]) + shift[k] * own[..., None]
    return cv2.remap(im, (px - d[..., 0]).astype(np.float32), (py - d[..., 1]).astype(np.float32),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
