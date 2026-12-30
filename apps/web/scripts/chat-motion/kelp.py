from motion import *
from limbs import chain_maps, compose, warp

SECONDS = 6

# Rocks and corals on the seabed stay put.
KELP_STILL = np.maximum(ramp(.90, .96, Y), np.maximum(
    1 - ramp(.8, 1.3, radius(.10, .86, .08, .07)), 1 - ramp(.8, 1.3, radius(.84, .94, .06, .05))))

# Stipes: the kelp's main stalks, from holdfast up. Their reach carries every blade on that side.
KELP_STIPES = [
    ([(.02, .97), (.02, .75), (.025, .52), (.03, .30), (.03, .05)], .010, 0, .7, 220),
    ([(.92, .97), (.925, .75), (.935, .50), (.94, .25), (.93, .02)], .010, 1.9, .7, 200),
]
# Blades in their stipe's rest frame: (points from attachment to tip, joint swing, phase, lag per joint, reach).
KELP_BLADES = [
    ([(.03, .22), (.10, .08), (.19, .02), (.24, .0)], .016, .6, .8, 22),
    ([(.04, .27), (.12, .17), (.20, .11), (.25, .10)], .018, 2.2, .8, 22),
    ([(.02, .42), (.10, .33), (.18, .29), (.22, .34), (.24, .41)], .014, 3.6, .7, 22),
    ([(.04, .48), (.12, .44), (.20, .45)], .016, 5.0, .8, 18),
    ([(.03, .60), (.10, .52), (.18, .50), (.23, .53)], .018, 1.2, .8, 20),
    ([(.05, .79), (.12, .72), (.18, .68), (.21, .75)], .018, 4.2, .8, 18),
    ([(.95, .75), (.96, .45), (.93, .25), (.86, .17), (.78, .13)], .012, .4, .8, 18),
    ([(.95, .82), (.93, .55), (.88, .38), (.83, .28), (.79, .22)], .013, 2.8, .8, 18),
    ([(.94, .85), (.965, .50), (.965, .25), (.93, .08), (.86, .04)], .010, 4.6, .8, 18),
    ([(.90, .85), (.87, .62), (.84, .53), (.79, .56), (.77, .63)], .016, 1.6, .8, 16),
]
KELP_BUBBLES = [(.06, .95, .30, 0), (.16, .90, .55, .37), (.27, .86, .35, .71), (.80, .90, .45, .18), (.88, .80, .30, .62)]


def kelp(im, t):
    # Stipes bend from their holdfasts with the bend travelling up them; each blade swings on its
    # stipe with its own lag. Seabed and corals stay still; a few bubbles rise.
    stipes = chain_maps(t, KELP_STIPES)
    blades = chain_maps(t, KELP_BLADES)
    maps = compose(stipes, blades)
    maps = (maps[0] * (1 - KELP_STILL) + X * KELP_STILL, maps[1] * (1 - KELP_STILL) + Y * KELP_STILL)
    # Plants cut by the frame keep their cut edge in place rather than smearing the edge column.
    edge = ramp(0, .025, X) * ramp(0, .025, 1 - X)
    out = warp(im, (X + (maps[0] - X) * edge, maps[1]))
    for x, base, travel, offset in KELP_BUBBLES:
        p = (t / TAU + offset) % 1
        r = radius(x + .004 * np.sin(3 * TAU * p), base - travel * p, .0065, .0098)
        out = np.maximum(out, 200 * np.exp(-((r - .78) / .22)**2) * np.sin(np.pi * p))
    return out
