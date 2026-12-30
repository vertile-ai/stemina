from motion import *
from limbs import limb_maps, rigid_maps, compose, warp

SECONDS = 3

# Gum-blossom branch (top-left) and flower sprig (right), in each branch's rest frame:
# attachment, tip, swing (rad), phase, reach (px), bend.
RIPPLES_PARTS = [
    ((.05, .08), (.19, .19), .05, 0.0, 18, .6),        # top leaf
    ((.025, .12), (.01, .42), .03, 1.6, 20, .7),       # leaf at the left edge
    ((.05, .24), (.12, .46), .045, 3.2, 18, .6),       # hanging leaf
    ((.045, .30), (.01, .55), .035, 4.6, 16, .7),      # lower left leaf
    ((.13, .27), (.195, .41), .05, 2.2, 16, .6),       # right leaf
    ((.10, .17), (.13, .19), .08, 5.4, 16, .5),        # big blossom
    ((.07, .19), (.09, .235), .08, 1.0, 16, .5),       # left blossom
    ((.12, .22), (.15, .25), .08, 3.9, 14, .5),        # right blossom
    ((.11, .25), (.12, .29), .10, .5, 12, .5),         # buds
    ((.97, .34), (.92, .20), .04, .8, 30, .5),         # flower head
    ((.96, .36), (.83, .30), .045, 2.4, 16, .6),       # upper leaf
    ((.97, .385), (.86, .45), .045, 4.0, 16, .6),      # middle leaf
    ((.99, .42), (.90, .50), .04, 5.5, 16, .6),        # lower leaf
]

def ripple_water(im, t):
    # A falling bead, a collapsing crown and successive expanding elliptical wavefronts.
    out = im.copy()
    for cx, drop_y, water_y, span, offset in [(.12, .51, .745, .30, 0), (.89, .595, .77, .20, .43)]:
        phase = (t / TAU + offset) % 1
        side = X < .5 if cx < .5 else X >= .5
        water = side & (Y > water_y - .015)
        out[water] = 0
        drop = (radius(cx, drop_y, .024, .058) < 1.15) & side  # whole bead, rim included
        bead = im * drop
        out[drop] = 0
        fall = min(1, phase / .47)
        out = np.maximum(out, sample(bead, X, Y - (water_y - drop_y - .05) * fall**2) *
                         ramp(0, .14, phase) * (1 - ramp(.38, .47, phase)))
        crown = side & (Y > drop_y + .056) & (Y < water_y)
        crown_art = im * crown
        out[crown] = 0
        rise = .34 + .70 * np.exp(-((phase - .58) / .13)**2)
        out = np.maximum(out, sample(crown_art, X, water_y + (Y - water_y) / rise))
        r = radius(cx, water_y, span, span * .48)
        for index in range(3):
            age = (phase - .44 - index * .075) % 1
            progress = min(1, age / .78)
            ring = np.exp(-((r - .10 - progress) / (.017 + progress * .012))**2)
            out = np.maximum(out, ring * 225 * (1 - progress)**.65 * ramp(0, .07, progress) * side)
    return out


def ripples(im, t):
    # The branches sway from their bases (above the water only), then the drop falls as before.
    left = X < .5
    angle = np.where(left, .010 * np.sin(t), .014 * np.sin(t - 1.2))
    branch = rigid_maps(np.where(left, -.01, 1.0), np.where(left, .03, .45), angle)
    maps = compose(branch, limb_maps(t, [s + (.4,) for s in RIPPLES_PARTS]))
    dry = 1 - ramp(.47, .52, Y)
    plants = warp(im, (X + (maps[0] - X) * dry, Y + (maps[1] - Y) * dry))
    return ripple_water(plants, t)
