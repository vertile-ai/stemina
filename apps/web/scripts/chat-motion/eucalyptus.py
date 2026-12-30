from motion import *
from limbs import limb_maps, rigid_maps, compose, warp

SECONDS = 5

# Leaves and blossoms in the branch's rest frame: petiole, tip, swing (rad), phase, reach (px), bend.
EUCALYPTUS_LEAVES = [
    # Left branch, hanging from the top-left.
    ((.075, .30), (.15, .76), .030, 0.0, 34, .6),      # big front leaf
    ((.055, .45), (.13, .91), .034, 1.7, 30, .7),      # lower long leaf
    ((.06, .36), (.12, .66), .026, 3.1, 22, .7),       # dark leaves behind
    ((.035, .26), (.01, .62), .018, 4.4, 22, .8),      # leaf cut by the left edge
    ((.14, .12), (.21, .41), .042, 2.4, 20, .6),       # narrow leaf
    ((.18, .09), (.25, .24), .050, 5.0, 18, .6),       # leaf curling under the twig
    ((.10, .15), (.105, .24), .10, 3.8, 12, .5),       # gumnuts
    ((.09, .12), (.065, .0), .035, 1.0, 14, .8),       # upright leaves on the branch
    ((.22, .05), (.31, .08), .05, 2.0, 12, 1.0),       # twig tip
    # Right sprig, hanging from the top-right.
    ((.955, .11), (.87, .23), .045, 1.2, 18, .7),      # upper leaf
    ((.95, .22), (.89, .27), .07, 2.6, 26, .5),        # upper blossom
    ((.93, .33), (.865, .37), .08, 4.0, 20, .5),       # buds
    ((.955, .35), (.92, .40), .07, 5.3, 24, .5),       # lower blossom
    ((.935, .45), (.83, .68), .036, .3, 24, .6),       # left hanging leaf
    ((.94, .50), (.78, .90), .026, 2.2, 36, .6),       # big leaf
    ((.97, .43), (.96, .55), .05, 3.6, 12, .7),        # small right leaf
]


def eucalyptus(im, t):
    # Each branch sways rigidly from where it hangs; each leaf and blossom swings from its own
    # petiole on top of that, with its own phase.
    left = X < .5
    branch_angle = np.where(left, .012 * np.sin(t), .016 * np.sin(t - 1.4))
    branch = rigid_maps(np.where(left, -.02, .975), np.where(left, .16, -.02), branch_angle)
    leaves = limb_maps(t, [s + (.4,) for s in EUCALYPTUS_LEAVES])
    return warp(im, compose(branch, leaves))
