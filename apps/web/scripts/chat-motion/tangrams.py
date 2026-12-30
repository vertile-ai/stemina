from motion import *
from limbs import limb_maps, warp

SECONDS = 4

CRANE = patch([(0, 0), (.29, 0), (.29, .38), (.10, .51), (.023, .52), (0, .46)])
# The raised wing, and the fold line where it meets the body (pixels).
CRANE_WING = cv2.dilate(patch([(.010, .045), (.143, .212), (.178, .29), (.105, .334), (.038, .247)]), np.ones((7, 7)))
WING_HINGE = np.array([.105 * W, .334 * H]), np.array([.178 * W, .29 * H])


def _hare_mask():
    # The hare is the bright paper inside a loose outline that leaves out the trunk, rock and grass.
    img = cv2.imread(str(ASSETS / "chat-tangrams.webp"), cv2.IMREAD_GRAYSCALE)
    art = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    loose = patch([(.74, .70), (.79, .60), (.85, .47), (.94, .52), (.90, .63), (.95, .66), (.958, .75),
                   (.968, .772), (.985, .75), (.995, .755), (.995, .80), (.97, .87), (.915, .898), (.82, .896),
                   (.775, .885), (.78, .82), (.74, .73)])
    paper = ((art > 18) & (loose > .5)).astype(np.uint8)
    paper = cv2.morphologyEx(paper, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    return cv2.GaussianBlur(cv2.dilate(paper, np.ones((3, 3), np.uint8)).astype(np.float32), (3, 3), 0)


HARE = _hare_mask()
# Grass tufts in front of the hare's feet.
HARE_GRASS = patch([(.70, .82), (.79, .82), (.79, .95), (.70, .95)]) + patch([(.87, .86), (1, .84), (1, .96), (.87, .96)])
# The tree trunk on the right never moves.
TRUNK = patch([(.958, .22), (1, .2), (1, .87), (.948, .87), (.952, .6), (.948, .45), (.953, .3)])

# Gumnut branch (right), small plant and grass (bottom-left, by the hare):
# attachment, tip, swing (rad), phase, reach (px), bend[, travel, freq].
TANGRAM_PARTS = [
    ((.965, .21), (.78, .22), .016, 0.0, 60, 1.0),      # upper twig
    ((.86, .155), (.775, .24), .05, 1.4, 14, .6),       # its long leaf
    ((.845, .17), (.815, .30), .05, 2.9, 14, .6),       # its hanging leaf
    ((.87, .165), (.84, .26), .05, 4.3, 12, .6),        # its back leaf
    ((.90, .14), (.885, .10), .08, 5.6, 14, .5),        # its blossom
    ((.92, .16), (.915, .20), .08, 3.6, 14, .5),        # its gumnuts
    ((.97, .12), (.90, .04), .04, 2.2, 18, .6),         # top leaves
    ((.965, .36), (.80, .36), .016, 1.9, 50, 1.0),      # lower twig
    ((.885, .335), (.79, .34), .05, 3.2, 14, .6),       # its leaf
    ((.87, .35), (.82, .43), .05, 4.8, 14, .6),         # its hanging leaf
    ((.93, .32), (.915, .28), .08, .4, 14, .5),         # its blossom
    ((.945, .33), (.94, .37), .08, 5.9, 14, .5),        # its gumnuts
    ((.005, .80), (.04, .56), .022, .9, 40, 1.2),       # bottom-left plant stem
    ((.05, .64), (.16, .745), .05, 2.3, 14, .6),        # its long leaf
    ((.06, .67), (.09, .79), .05, 3.7, 12, .6),         # its hanging leaf
    ((.06, .665), (.065, .71), .09, 5.1, 10, .5),       # its gumnut
    ((.035, .61), (.07, .585), .07, .1, 16, .5),        # its blossom
    ((.02, .57), (.09, .525), .05, 4.4, 12, .6),        # its upper leaf
    ((.02, .88), (.03, .79), .035, 0.0, 10, 1.4, 1.2, 2),   # grass, bottom-left
    ((.04, .88), (.08, .80), .035, 2.1, 10, 1.4, 1.2, 2),
    ((.05, .88), (.10, .84), .035, 4.2, 10, 1.4, 1.2, 2),
    ((.765, .92), (.74, .85), .04, 1.0, 10, 1.4, 1.2, 2),   # grass by the hare
    ((.775, .92), (.785, .84), .04, 3.1, 10, 1.4, 1.2, 2),
    ((.93, .93), (.90, .87), .04, 5.2, 10, 1.4, 1.2, 2),
    ((.955, .93), (.975, .87), .04, .6, 10, 1.4, 1.2, 2),
    ((.99, .93), (1.0, .86), .04, 2.7, 10, 1.4, 1.2, 2),
]


def tangrams(im, t):
    # Plants sway from their stems. The crane's wing folds about its hinge with the body; the hare
    # makes a small hop, with what was behind it filled in and the grass kept in front.
    still = np.maximum.reduce([CRANE, HARE, TRUNK])
    mx, my = limb_maps(t, TANGRAM_PARTS)
    plants = warp(im, (mx + (X - mx) * still, my + (Y - my) * still))

    flap = (1 - np.cos(t)) / 2
    (ax, ay), (bx, by) = WING_HINGE
    nx, ny = -(by - ay), bx - ax
    norm = math.hypot(nx, ny)
    nx, ny = nx / norm, ny / norm
    if nx > 0:  # Point the normal into the wing (up and to the left).
        nx, ny = -nx, -ny
    depth = np.maximum((X * W - ax) * nx + (Y * H - ay) * ny, 0)
    fold = 1 / (1 - .24 * flap) - 1
    wing = sample(im * CRANE_WING, X + nx * depth * fold / W, Y + ny * depth * fold / H)
    origami = np.maximum(im * CRANE * (1 - CRANE_WING), wing)
    lift = .008 * flap
    out = plants * (1 - CRANE) + sample(origami, X, Y + lift)

    hop = max(0, np.sin(t))**2
    behind = cv2.inpaint(np.clip(out, 0, 255).astype(np.uint8), (HARE > .01).astype(np.uint8), 5,
                         cv2.INPAINT_TELEA).astype(np.float32)
    # Only the rock under the paws and the trunk behind the tail are filled in; the rest is sky.
    behind *= np.maximum(ramp(.895, .915, Y), ramp(.95, .96, X))
    out = out * (1 - HARE) + behind * HARE
    hare = rotate(im * HARE, .86, .88, -.05 * hop)
    hare = sample(hare, X, Y + .026 * hop)
    mask = sample(HARE, X, Y + .026 * hop)
    out = out * (1 - mask) + hare
    return np.maximum(out, plants * HARE_GRASS * (1 - HARE))
