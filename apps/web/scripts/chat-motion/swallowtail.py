from motion import *
from limbs import chain_maps, chain_pose, ride_maps, limb_maps, compose, warp

SECONDS = 3

# The grass stalk the small butterfly perches on, from its base at the left edge to the seed head.
STALK = ([(0, .78), (.012, .62), (.03, .53), (.06, .475), (.095, .44), (.15, .42), (.22, .43)], .006, 0, .5, 9)
PERCH = 4  # The stalk segment under the butterfly's feet.
# Other grass blades: base, tip, swing, phase, reach, bend.
GRASS = [
    ((0, .70), (.14, .65), .03, 1.6, 12, 1.2),
    ((0, .92), (.12, .86), .03, 3.4, 12, 1.2),
    ((0, .80), (.06, .79), .03, 4.6, 10, 1.2),
    ((0, .60), (.035, .50), .03, 2.5, 8, 1.2),
]


def _small_butterfly():
    img = cv2.imread(str(ASSETS / "chat-swallowtail.webp"), cv2.IMREAD_GRAYSCALE)
    art = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    loose = patch([(.01, .41), (.05, .27), (.10, .27), (.125, .33), (.165, .325), (.165, .36), (.135, .397),
                   (.12, .407), (.06, .418), (.02, .428)])
    body = cv2.dilate(((art > 12) & (loose > .5)).astype(np.uint8), np.ones((5, 5), np.uint8))
    return cv2.GaussianBlur(body.astype(np.float32), (3, 3), 0)


SMALL = _small_butterfly()
SMALL_AXIS = .392  # The small butterfly's body line, seen side on with its wings raised above it.
BIG_AXIS = 1.03    # The big butterfly's body, just past the right edge.


def swallowtail(im, t):
    # Both butterflies beat their wings about their bodies. The stalk under the small one sways
    # from its base, carrying the butterfly with it; the other blades sway on their own.
    beat = (.5 + .5 * np.cos(t))**1.5
    big = sample(im, BIG_AXIS + (X - BIG_AXIS) / (.69 + .31 * beat), Y + .029 * (1 - beat) * (1 - Y))

    rest = im * (1 - SMALL)
    grass = warp(rest, compose(chain_maps(t, [STALK]), limb_maps(t, GRASS)))
    # Only the raised wings foreshorten; the head, legs and body under them keep their shape.
    wing = (Y < SMALL_AXIS) * (1 - ramp(.104, .118, X))
    wings = sample(im * SMALL, X, SMALL_AXIS + (Y - SMALL_AXIS) / (1 - .4 * (1 - beat) * wing))
    rider = ride_maps(*chain_pose(t, STALK, PERCH))
    butterfly = sample(wings, *rider)
    left = np.maximum(grass, butterfly)
    return np.where(X < .5, left, big)
