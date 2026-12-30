from motion import *

SECONDS = 5


# The biology helix, in the source's 768 x 512 pixels. Its axis runs through the strand crossings,
# and HELIX_TURN counts half-turns along it.
HELIX_Y = [-160, 35, 238, 425, 612]
HELIX_X = [855, 745, 628, 530, 432]
HELIX_TURN = [-1, 0, 1, 2, 3]
HELIX_REACH, HELIX_TILT = 54, 18
# The one leaf of the sprig that lies across the helix.
HELIX_FRONT = patch([(x / 768, y / 512) for x, y in [(618, 340), (640, 321), (672, 309), (704, 309), (728, 321), (708, 337), (672, 346), (640, 346)]])


def helix_point(s, theta, side):
    # A strand point at axis height s. Tilting the axis towards the viewer shifts the near side down it.
    x = np.interp(s, HELIX_Y, HELIX_X)
    slope = np.gradient(x) / np.gradient(s) if np.ndim(s) else (np.interp(s + 1, HELIX_Y, HELIX_X) - x)
    norm = np.hypot(slope, 1)
    depth = side * np.cos(theta)
    along = HELIX_TILT * depth
    return x + side * HELIX_REACH * np.sin(theta) + along * slope / norm, s + along / norm, depth


def draw_helix(phase):
    # A double helix turning about its own axis. The rungs keep their place on the axis and change
    # length; the strand crossings travel along it. Back portions are dimmer and drawn first.
    k = W / 768
    canvas = np.zeros((H, W), np.float32)
    s = np.arange(-60, 580, 2, dtype=np.float32)
    theta = np.pi * np.interp(s, HELIX_Y, HELIX_TURN) + phase
    strands = [helix_point(s, theta, side) for side in (1, -1)]

    def line(points, depth, width, shade):
        for i in range(len(points) - 1):
            a, b = (np.array(points[i:i + 2]) * k * 16).round().astype(np.int32)
            tone = shade * (.62 + .38 * (depth[i] + depth[i + 1]) / 2)
            cv2.line(canvas, tuple(a), tuple(b), float(tone), max(1, round(width * k)), cv2.LINE_AA, 4)

    def strands_where(front):
        for x, y, depth in strands:
            for run in np.split(np.arange(len(s)), np.where(np.diff(depth > 0))[0] + 1):
                if (depth[run[0]] > 0) == front and len(run) > 1:
                    points = list(zip(x[run], y[run]))
                    line(points, depth[run], 19, 215)
                    line(points, depth[run], 11, 135)
                    line([(px - 2, py - 1) for px, py in points], depth[run], 2, 240)

    strands_where(False)
    for rung in np.arange(-50, 580, 19, dtype=np.float32):
        angle = np.pi * np.interp(rung, HELIX_Y, HELIX_TURN) + phase
        if abs(np.sin(angle)) < .15:
            continue
        cx, cy = np.interp(rung, HELIX_Y, HELIX_X), rung
        for side in (1, -1):
            ex, ey, depth = helix_point(rung, angle, side)
            half = [(cx, cy), (ex, ey)]
            line(half, [depth / 3, depth], 6, 175)
            line(half, [depth / 3, depth], 2, 75)
    strands_where(True)
    canvas = cv2.GaussianBlur(canvas, (0, 0), .9)
    return np.minimum(255, canvas + .4 * cv2.GaussianBlur(canvas, (0, 0), 7))


def biology(im, t):
    # Erase the drawn helix (keeping the sprig that crosses in front of it), sway the fronds and
    # leaves about their bases, then draw a helix that turns half a revolution per loop.
    gap = np.abs(X * 768 - np.interp(Y * 512, HELIX_Y, HELIX_X)) / (HELIX_REACH + HELIX_TILT + 16)
    hole = (gap < 1) & (HELIX_FRONT < .5)
    filled = cv2.inpaint(im.astype(np.uint8), hole.astype(np.uint8), 9, cv2.INPAINT_TELEA).astype(np.float32)
    tube = (1 - ramp(.85, 1.15, gap)) * (1 - HELIX_FRONT)
    rest = im * (1 - tube) + np.minimum(im, filled) * tube
    leaves = sway(rest, t, BIOLOGY_STEMS)
    front = sway(im * HELIX_FRONT, t, BIOLOGY_STEMS)
    helix = draw_helix(t / 2)
    over = np.clip((front - 40) / 90, 0, 1)
    return np.maximum(leaves, helix) * (1 - over) + np.maximum(leaves, front) * over


BIOLOGY_STEMS = [
    ((0, .55), (.29, .11), .045, 0),       # upper fern
    ((0, .93), (.31, .82), .05, 1.3),      # lower fern
    ((0, .09), (.22, -.02), .04, 2.4),     # fern cut by the top edge
    ((.14, 1), (.33, .58), .035, .7),      # blurred ferns behind
    ((.99, .98), (.88, .45), .06, .4),     # sprig in front of the helix
    ((.85, .02), (.72, .17), .07, 1.9),    # leaf at the top
    ((1, .55), (.93, .18), .04, 2.8),      # blurred leaves behind the helix
]
