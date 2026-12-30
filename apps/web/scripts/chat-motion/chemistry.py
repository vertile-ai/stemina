from motion import *

SECONDS = 4

# The two sharp foreground molecules, in output pixels: atoms (x, y, r) and bonds (x1, y1, x2, y2,
# half-width). Everything else is the blurred background.
LEFT_ATOMS = [(38, 62, 23), (66, 157, 37), (135, 94, 21), (130, 268, 34), (205, 232, 22), (22, 361, 47),
              (105, 472, 38), (86, 12, 18), (4, 28, 17)]
LEFT_BONDS = [(80, 20, 46, 52, 6), (10, 34, 30, 52, 6), (36, 84, 52, 128, 8), (90, 140, 125, 102, 6),
              (-5, 180, 40, 168, 9), (85, 188, 118, 242, 8), (155, 262, 192, 240, 6), (105, 290, 55, 340, 7),
              (42, 392, 88, 450, 10), (18, 53, -5, 54, 8), (-5, 316, 10, 330, 8)]
RIGHT_ATOMS = [(520, 243, 19), (585, 280, 31), (566, 355, 17), (650, 200, 30), (620, 130, 17), (580, 142, 14),
               (713, 135, 22), (660, 350, 25)]
RIGHT_BONDS = [(535, 252, 565, 268, 6), (578, 305, 570, 340, 6), (600, 258, 638, 222, 7), (642, 172, 626, 145, 6),
               (596, 140, 606, 136, 5), (672, 184, 708, 155, 6), (606, 300, 645, 338, 7), (680, 348, 725, 345, 8),
               (705, 112, 700, 96, 6), (705, 158, 725, 165, 7)]


def _mask(atoms, bonds, pad=4):
    m = np.zeros((H, W), np.uint8)
    for x, y, r in atoms:
        cv2.circle(m, (x, y), r + pad, 255, -1, cv2.LINE_AA)
    for x1, y1, x2, y2, w in bonds:
        cv2.line(m, (x1, y1), (x2, y2), 255, 2 * (w + pad), cv2.LINE_AA)
    return m


LEFT = _mask(LEFT_ATOMS, LEFT_BONDS)
RIGHT = _mask(RIGHT_ATOMS, RIGHT_BONDS)


def _move(image, px, py, angle, ox, oy):
    # Rigid rotation about (px, py) plus a shift. Edges reflect, so a sphere or bond clipped by the
    # frame continues plausibly for the few pixels it moves inwards.
    xs, ys = X * W - px - ox, Y * H - py - oy
    c, s = np.cos(angle), np.sin(angle)
    return cv2.remap(image, (px + c * xs + s * ys).astype(np.float32), (py - s * xs + c * ys).astype(np.float32),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def chemistry(im, t):
    # The two sharp molecules tumble gently as rigid bodies about their centres and float a little;
    # the blurred molecules behind drift as one layer on another phase. The holes the foreground
    # leaves in the background are inpainted so nothing ghosts as they move.
    # The artwork darkens its top three rows and right three columns; extend the art over them so
    # that dark border does not travel inwards with the moving layers.
    im = im.copy()
    im[:, -3:] = im[:, -4:-3]
    im[:3] = im[3:4]
    hole = cv2.dilate(np.maximum(LEFT, RIGHT), np.ones((5, 5), np.uint8))
    back = cv2.inpaint(im.astype(np.uint8), hole, 7, cv2.INPAINT_TELEA).astype(np.float32)
    out = _move(back, 360, 240, 0, 3.5 * np.sin(t + 2.2), 2.5 * np.sin(t + .6))
    for mask, pivot, swing, phase in [(LEFT, (100, 250), .055, 0), (RIGHT, (622, 245), .05, 2.4)]:
        alpha = cv2.GaussianBlur(mask, (0, 0), 1.2).astype(np.float32) / 255
        angle = swing * np.sin(t + phase)
        ox, oy = 1.5 * np.sin(t + phase + 1.3), 2.5 * np.cos(t + phase)
        a = _move(alpha, *pivot, angle, ox, oy)
        out = out * (1 - a) + _move(im * alpha, *pivot, angle, ox, oy)
    return out
