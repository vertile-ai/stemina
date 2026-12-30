from motion import *

SECONDS = 3

# Pixel geometry of the 720 x 480 artwork. Cradle balls: centre and radius; pivots are the rings on the bar.
BALLS = [(30.4, 288.9, 24.5), (79.9, 289.1, 22.4), (99.6, 285.9, 19.4), (117.1, 284.9, 20.2), (131.9, 284.1, 19.0)]
PIVOT1, PIVOT5 = (61.6, 103.2), (132.7, 140.0)
CAP1, CAP5 = (32.0, 258.0), (132.8, 262.5)   # the small hanger on top of each ball
SWING = 8.3        # degrees between the drawn, raised first ball and its resting place against ball two
BIG_PIVOT = (711.0, 0.0)                      # where the big pendulum's cord leaves the top edge
BIG_BALL = (642.5, 279.5, 63.2)
BIG_SWING = 8.0    # degrees each side of the drawn pose

_pendulums_cache = {}
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def _pendulums_disc(cx, cy, r):
    return np.clip(r + .5 - np.hypot(XX - cx, YY - cy), 0, 1).astype(np.float32)


def _pendulums_strip(a, b, half):
    # A soft band around the segment a-b.
    (ax, ay), (bx, by) = a, b
    vx, vy = bx - ax, by - ay
    u = np.clip(((XX - ax) * vx + (YY - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    d = np.hypot(XX - ax - u * vx, YY - ay - u * vy)
    return np.clip(half + .5 - d, 0, 1).astype(np.float32)


def _pendulums_fill_columns(im, hole):
    # Fill each column of the hole by blending linearly between the pixels just above and below it.
    out = im.copy()
    for x in np.where(hole.any(0))[0]:
        ys = np.where(hole[:, x])[0]
        for run in np.split(ys, np.where(np.diff(ys) > 1)[0] + 1):
            top, bot = max(run[0] - 1, 0), min(run[-1] + 1, H - 1)
            w = (run - top) / max(bot - top, 1)
            out[run, x] = im[top, x] * (1 - w) + im[bot, x] * w
    return out


def _pendulums_dilate(mask, n):
    return cv2.dilate((mask > 0).astype(np.uint8), np.ones((n, n), np.uint8)) > 0


def _pendulums_turn(layer, pivot, degrees):
    m = cv2.getRotationMatrix2D(pivot, degrees, 1.0)
    return cv2.warpAffine(layer, m, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)


def _pendulums_prepare(im):
    b1, b2, b5, b4 = BALLS[0], BALLS[1], BALLS[4], BALLS[3]
    # First ball: body, hanger and string, all rigid about its ring.
    # Strings and hangers are keyed by brightness so their dark surroundings never cover the frame.
    key = np.clip((im - 25) / 90, 0, 1)
    a1 = np.maximum(_pendulums_disc(*b1[:2], b1[2] + 1), key * np.maximum(_pendulums_disc(*CAP1, 6), _pendulums_strip((PIVOT1[0], PIVOT1[1] + 7), CAP1, 1.8)))
    # Last ball: its left side hides behind ball four, so complete it from ball two (the same ball, nearer).
    k = b5[2] / b2[2]
    m = np.float32([[k, 0, b5[0] - k * b2[0]], [0, k, b5[1] - k * b2[1]]])
    twin = cv2.warpAffine(im, m, (W, H), flags=cv2.INTER_LINEAR)
    body5 = _pendulums_disc(*b5[:2], b5[2] + .5)
    hidden = _pendulums_disc(*b4[:2], b4[2] + 1.5)
    ball5 = im * (1 - hidden) + twin * hidden
    a5 = np.maximum(body5, key * np.maximum(_pendulums_disc(*CAP5, 6), _pendulums_strip((PIVOT5[0], PIVOT5[1] + 9), CAP5, 1.6)))
    # Strings are filled across (from their sides), ball bodies from above and below.
    strings = _pendulums_strip((PIVOT1[0], PIVOT1[1] + 7), CAP1, 1.8) + _pendulums_strip((PIVOT5[0], PIVOT5[1] + 9), CAP5, 1.6)
    bodies = _pendulums_disc(*b1[:2], b1[2] + 1) + _pendulums_disc(*CAP1, 6) + body5 + _pendulums_disc(*CAP5, 6)
    back = _pendulums_fill_columns(im.T.copy(), _pendulums_dilate(strings, 5).T).T
    back = _pendulums_fill_columns(back, _pendulums_dilate(bodies, 5))
    back[:, 330:] = 0
    front4 = _pendulums_disc(*b4[:2], b4[2] + .8) * (XX < 160)
    # Big pendulum: cord, ring and ball rotate together; the drawn speed lines ride along beneath it.
    right = im * (XX > 330)
    lines = right * (YY > 300) * (np.hypot(XX - BIG_BALL[0], YY - BIG_BALL[1]) > BIG_BALL[2] + 2)
    _pendulums_cache.update(back=back, ball1=im * a1, a1=a1, ball5=ball5 * a5, a5=a5, front4=front4,
                  big=right - lines, lines=lines)


def pendulums(im, t):
    # Newton's cradle: the raised end ball falls, strikes, and the far ball leaps out and back,
    # each swinging rigidly about its own ring; the middle balls stay put. Small-angle pendulum
    # timing, so balls slow at the top and are fastest at impact. The big pendulum swings about
    # the point where its cord leaves the frame.
    if 'back' not in _pendulums_cache:
        _pendulums_prepare(im)
    c = _pendulums_cache
    out1, out5 = max(0.0, math.cos(t)), max(0.0, -math.cos(t))
    out = c['back'].copy()
    r1 = SWING * (1 - out1)
    a5 = _pendulums_turn(c['a5'], PIVOT5, SWING * out5)
    out = out * (1 - a5) + _pendulums_turn(c['ball5'], PIVOT5, SWING * out5)
    out = out * (1 - c['front4']) + im * c['front4']
    a1 = _pendulums_turn(c['a1'], PIVOT1, r1)
    out = out * (1 - a1) + _pendulums_turn(c['ball1'], PIVOT1, r1)
    angle = BIG_SWING * math.sin(t)
    out = np.maximum(out, _pendulums_turn(c['big'], BIG_PIVOT, angle))
    out = np.maximum(out, _pendulums_turn(c['lines'], BIG_PIVOT, angle) * max(0.0, math.cos(t)))
    return out
