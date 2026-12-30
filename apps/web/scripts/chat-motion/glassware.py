from motion import *
from limbs import limb_maps, warp

SECONDS = 4

# Leaves behind the flasks (left) and behind the test-tube rack (right): petiole, tip, swing, phase, reach, bend.
GLASSWARE_LEAVES = [
    ((.07, .37), (.03, .24), .045, 0.0, 22, .6),       # big leaf behind the flasks
    ((.08, .40), (.115, .32), .06, 2.1, 14, .6),       # small right leaf
    ((.055, .40), (.01, .37), .05, 3.9, 14, .6),       # left leaf
    ((.06, .45), (.02, .49), .05, 5.2, 12, .6),        # lower leaves
    ((.92, .49), (.965, .36), .05, 1.0, 20, .6),       # big leaf behind the rack
    ((.90, .48), (.87, .42), .07, 3.4, 12, .6),        # small leaf behind the rack
]
# Glass in front of the leaves never moves.
GLASSWARE_GLASS = np.maximum.reduce([
    patch([(.04, .42), (.145, .42), (.145, .47), (.125, .48), (.125, .55), (.2, .6), (.2, .9), (0, .9),
           (0, .6), (.055, .55), (.055, .48), (.04, .47)]),
    patch([(.13, .2), (.22, .2), (.22, .3), (.3, .6), (.12, .6)]),
    patch([(.83, .465), (.885, .465), (.89, .50), (.87, .62), (.83, .62)]),
    patch([(.885, .495), (.92, .48), (.975, .495), (.975, .56), (.885, .56)]),
    ramp(.50, .52, Y) * (X > .6),                     # tubes and rack below the leaves
])

def glassware_liquid(im, t):
    # The meniscus oscillates inside the front flask; bubbles stay inside the glass.
    cx, cy = .108, .69
    inside = 1 - ramp(.80, 1, radius(cx, cy, .093, .095))
    out = im * (1 - inside) + inside * sample(im, X, Y + .018 * np.sin(t + 21 * X))
    for x, base, travel, offset in [(.084, .785, .14, 0), (.115, .77, .13, .41), (.90, .706, .11, .2), (.851, .714, .10, .7)]:
        p = (t / TAU + offset) % 1
        r = radius(x + .003 * np.sin(TAU * p), base - travel * p, .007, .0105)
        bubble = 230 * np.exp(-((r - .78) / .21)**2) * np.sin(np.pi * p)
        out = np.maximum(out, bubble)
    return out


def glassware(im, t):
    # Leaves sway from their stems behind the glass; then the meniscus and bubbles move as before.
    mx, my = limb_maps(t, GLASSWARE_LEAVES)
    leaves = warp(im, (mx + (X - mx) * GLASSWARE_GLASS, my + (Y - my) * GLASSWARE_GLASS))
    return glassware_liquid(leaves, t)
