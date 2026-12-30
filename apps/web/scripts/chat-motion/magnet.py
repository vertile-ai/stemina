from motion import *

SECONDS = 4

# Arrowheads on the six field arcs (pixels in the 720 x 480 artwork), each pointing left at the arc's apex.
ARROWS = {'t1': (88.3, 68.6), 't2': (81.4, 105.1), 't3': (81.4, 142.1),
          'b1': (85.0, 424.8), 'b2': (85.0, 387.8), 'b3': (85.0, 354.7)}
OFFSET = {'t1': 0, 't2': .33, 't3': .67, 'b1': .17, 'b2': .5, 'b3': .83}
# Compass: the needle turns about the hub; the dial face is a disc seen slightly from below (squashed vertically).
HUB = (622.2, 254.4)
HUB_R = 11.5
SQUASH = .9
TAIL, TIP = (583.5, 293.0), (666.2, 214.6)
WINGS = [(646.0, 223.7), (656.0, 233.7)]
SWAY = 7.0   # degrees

_magnet_cache = {}
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def _magnet_blurred_value(g, x, y):
    return cv2.getRectSubPix(g, (1, 1), (float(x), float(y)))[0, 0]


def _magnet_trace(g, p, d, stop):
    # Follow the bright ridge of a drawn line from p in direction d.
    pts = [np.array(p, float)]
    d = np.array(d, float) / np.linalg.norm(d)
    for _ in range(400):
        q = pts[-1] + 2 * d
        n = np.array([-d[1], d[0]])
        cands = [q + n * o for o in np.arange(-2, 2.01, .25)]
        vals = [_magnet_blurred_value(g, *c) if 1 < c[0] < W - 2 and 1 < c[1] < H - 2 else -1 for c in cands]
        best = cands[int(np.argmax(vals))]
        if max(vals) < 55 or stop(best):
            break
        nd = (best - pts[-1]) / np.linalg.norm(best - pts[-1])
        d = .6 * d + .4 * nd
        d /= np.linalg.norm(d)
        pts.append(best)
    return np.array(pts)


def _magnet_arc_path(g, key):
    # The arc from its right end, over the arrowhead, to its left end, resampled every pixel.
    ax, ay = ARROWS[key]
    stop = (lambda b: b[1] > .37 * H) if key[0] == 't' else (lambda b: b[1] < .655 * H)

    def snap(x):
        ys = np.arange(ay - 6, ay + 6, .25)
        return np.array([x, ys[int(np.argmax([_magnet_blurred_value(g, x, y) for y in ys]))]])

    right = _magnet_trace(g, snap(ax + 14), (1, 0), stop)[::-1]
    left = _magnet_trace(g, snap(ax - 14), (-1, 0), stop)
    # Bridge under the arrowhead with a parabola fitted to the line on both sides.
    near = np.vstack([right[-12:], left[:12]])
    poly = np.polyfit(near[:, 0], near[:, 1], 2)
    gx = np.arange(right[-1, 0] - 1, left[0, 0], -1.0)
    path = np.vstack([right, np.stack([gx, np.polyval(poly, gx)], 1), left])
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    s = np.arange(0, seg[-1], 1.0)
    return np.stack([np.interp(s, seg, path[:, 0]), np.interp(s, seg, path[:, 1])], 1), poly


def _magnet_to_circle(angle_deg):
    # Rotation of the tilted dial: unsquash, rotate, squash again (2 x 3 affine about the hub).
    a = math.radians(angle_deg)
    cx, cy = HUB
    s = np.diag([1, SQUASH])
    r = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    m = s @ r @ np.linalg.inv(s)
    return np.hstack([m, (np.array([cx, cy]) - m @ np.array([cx, cy]))[:, None]]).astype(np.float32)


def _magnet_segment_distance(a, b):
    (ax, ay), (bx, by) = a, b
    vx, vy = bx - ax, by - ay
    u = np.clip(((XX - ax) * vx + (YY - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    return np.hypot(XX - ax - u * vx, YY - ay - u * vy)


def _magnet_prepare(im):
    g = cv2.GaussianBlur(im, (0, 0), 1.0)
    hole = np.zeros((H, W), np.uint8)
    lines = np.zeros((H, W), np.float32)
    arrows = {}
    for key, (ax, ay) in ARROWS.items():
        path, poly = _magnet_arc_path(g, key)
        d = np.hypot(XX - ax, YY - ay)
        hole |= (d < 13).astype(np.uint8)
        s = 14
        x0, y0 = int(round(ax)) - s, int(round(ay)) - s
        crop = im[y0:y0 + 2 * s + 1, x0:x0 + 2 * s + 1].copy()
        alpha = np.clip(12 - d[y0:y0 + 2 * s + 1, x0:x0 + 2 * s + 1], 0, 1)
        i = int(np.argmin(np.hypot(path[:, 0] - ax, path[:, 1] - (np.polyval(poly, ax)))))
        dx, dy = path[min(i + 3, len(path) - 1)] - path[max(i - 3, 0)]
        # Where along the line the arrow sits, and the arrow's offset from the line.
        arrows[key] = dict(path=path, crop=crop * alpha, centre=(ax - x0, ay - y0), rest=math.atan2(dy, dx),
                           home=i / len(path), off=np.array([ax, ay]) - path[i])
        # Redraw the line under the arrow at its own tone.
        canvas = np.zeros((H, W), np.uint8)
        part = path[max(i - 20, 0):i + 20]
        cv2.polylines(canvas, [np.round(part * 16).astype(np.int32)], False, 255, 1, cv2.LINE_AA, 4)
        canvas = cv2.GaussianBlur(canvas.astype(np.float32), (0, 0), .9)
        ring = (d > 14) & (d < 22) & (canvas > 0)
        tone = float(np.percentile(im[ring], 97))
        lines = np.maximum(lines, canvas / canvas.max() * tone * (d < 15))
    back = cv2.inpaint(cv2.morphologyEx(im.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)), hole, 4,
                       cv2.INPAINT_TELEA).astype(np.float32)
    soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.0) * hole
    field = im * (1 - soft) + np.maximum(back, lines) * soft
    # Compass needle: shaft, arrowhead and tail ring. The rose beneath it is rebuilt from the rose
    # turned a quarter turn, which carries the uncovered diagonal points into the covered ones.
    shaft = _magnet_segment_distance(TAIL, TIP) < 4.0
    head = np.zeros((H, W), np.uint8)
    cv2.fillPoly(head, [np.round(np.array([TIP, WINGS[0], WINGS[1]]) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
    head = cv2.dilate(head, np.ones((5, 5), np.uint8)) > 0
    tail = np.hypot(XX - TAIL[0], YY - TAIL[1]) < 9
    needle = (shaft | head | tail).astype(np.uint8)
    # Its soft drop shadow falls below and to the right; it travels with the needle.
    needle = np.maximum(needle, np.roll(np.roll(needle, 5, 0), 3, 1)).astype(np.float32)
    hub = np.clip(HUB_R + .5 - np.hypot(XX - HUB[0], (YY - HUB[1]) / SQUASH), 0, 1)
    needle_alpha = cv2.GaussianBlur(needle, (0, 0), .7) * (1 - hub)
    cover = cv2.dilate(needle.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    cover = cv2.GaussianBlur(cover, (0, 0), 1.0) * (1 - hub)
    rose = cv2.warpAffine(im, _magnet_to_circle(90), (W, H), flags=cv2.INTER_LINEAR)
    # Beyond the rose's diagonal points the face is plain; fill it from its surroundings instead.
    plain = cv2.inpaint(np.clip(field, 0, 255).astype(np.uint8), (cover > .02).astype(np.uint8), 5,
                        cv2.INPAINT_TELEA).astype(np.float32)
    reach = 1 - ramp(40, 48, np.hypot(XX - HUB[0], (YY - HUB[1]) / SQUASH))
    face = field * (1 - cover) + (rose * reach + plain * (1 - reach)) * cover
    _magnet_cache.update(field=face, arrows=arrows, needle=im * needle_alpha, needle_alpha=needle_alpha,
                  hub=hub, hub_px=im * hub)


def _magnet_place(arrow, u):
    path = arrow['path']
    n = len(path)
    i = min(int(u * n), n - 1)
    dx, dy = path[min(i + 3, n - 1)] - path[max(i - 3, 0)]
    turn = math.atan2(dy, dx) - arrow['rest']
    c, s = math.cos(turn), math.sin(turn)
    off = np.array([[c, -s], [s, c]]) @ arrow['off']
    px, py = path[i] + off
    cx, cy = arrow['centre']
    m = np.float32([[c, -s, px - (c * cx - s * cy)], [s, c, py - (s * cx + c * cy)]])
    return cv2.warpAffine(arrow['crop'], m, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)


def magnet(im, t):
    # The magnet and its field lines stay still; each arrowhead glides along its own arc in the
    # direction it points, fading in where the arc leaves the pole and out where it passes behind
    # the magnet. The compass needle swings gently to either side of its heading; the case is still.
    if 'field' not in _magnet_cache:
        _magnet_prepare(im)
    c = _magnet_cache
    out = c['field'].copy()
    p = t / TAU
    for key, arrow in c['arrows'].items():
        u = (arrow['home'] + p + OFFSET[key]) % 1
        fade = float(ramp(0, .12, u) * (1 - ramp(.86, .98, u)))
        out = np.maximum(out, _magnet_place(arrow, u) * fade)
    m = _magnet_to_circle(SWAY * math.sin(t))
    a = cv2.warpAffine(c['needle_alpha'], m, (W, H), flags=cv2.INTER_LINEAR)
    out = out * (1 - a) + cv2.warpAffine(c['needle'], m, (W, H), flags=cv2.INTER_LINEAR)
    return out * (1 - c['hub']) + c['hub_px']
