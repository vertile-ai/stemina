"""Native limb motion: each part turns about its own attachment (shared by the plant scenes)."""
import math
import cv2
import numpy as np
from motion import W, H, X, Y, sample


def limb_maps(t, stems, floor=.02):
    # Like motion.sway, but per stem: (base, tip, amp, lag[, width_px, bend, travel, freq]).
    # width_px sets how far the stem's own motion reaches sideways (narrow for close leaves),
    # bend < 1 keeps a leaf nearly rigid about its petiole, travel phase-shifts the swing along it,
    # freq (an integer, so the loop stays seamless) speeds up flutter.
    total = np.full((H, W), floor, np.float32)
    sx, sy = floor * X, floor * Y
    for stem in stems:
        (bx, by), (tx, ty), amp, lag = stem[:4]
        width = stem[4] if len(stem) > 4 and stem[4] else None
        bend = stem[5] if len(stem) > 5 else 1.4
        travel = stem[6] if len(stem) > 6 else 1.2
        freq = stem[7] if len(stem) > 7 else 1
        ux, uy = (tx - bx) * W, (ty - by) * H
        length = math.hypot(ux, uy)
        dx, dy = (X - bx) * W, (Y - by) * H
        along = np.clip((dx * ux + dy * uy) / length**2, 0, 1)
        gap = np.hypot(dx - along * ux, dy - along * uy)
        reach = width if width else .35 * length
        weight = np.exp(-(gap / reach)**2) * (1 - np.clip((np.hypot(dx, dy) - 1.15 * length) / (.2 * length), 0, 1))
        angle = amp * np.clip(np.hypot(dx, dy) / length, 0, 1.2)**bend * np.sin(freq * t - lag - travel * along)
        c, s = np.cos(angle), np.sin(angle)
        total += weight
        sx = sx + weight * (bx + (c * dx + s * dy) / W)
        sy = sy + weight * (by + (-s * dx + c * dy) / H)
    return (sx / total).astype(np.float32), (sy / total).astype(np.float32)


def rigid_maps(cx, cy, angle):
    # Source coordinates for a rigid rotation about (cx, cy); angle may be a per-pixel array.
    dx, dy = X - cx, Y - cy
    c, s = np.cos(angle), np.sin(angle)
    return ((cx + c * dx + s * dy * H / W).astype(np.float32),
            (cy - s * dx * W / H + c * dy).astype(np.float32))


def compose(outer, inner):
    # The output looks up `outer` first, then the art through `inner`: inner(outer(p)).
    mx, my = outer[0] * W, outer[1] * H
    return tuple(cv2.remap(m, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for m in inner)


def blend_maps(a, b, w):
    return a[0] * (1 - w) + b[0] * w, a[1] * (1 - w) + b[1] * w


def warp(im, maps):
    # Clamp to the frame so parts cut by an edge keep their edge pixels instead of pulling in black.
    return sample(im, np.clip(maps[0], 0, 1 - 1 / W), np.clip(maps[1], 0, 1 - 1 / H))


def chain_maps(t, chains, floor=.02):
    # Each chain is a jointed limb: (points, amp, lag, step, reach_px). Joint k turns by
    # amp * sin(t - lag - k * step) on top of the joints below it, so segments stay connected and
    # the bend travels up the limb. Points are normalized; work happens in pixels.
    total = np.full((H, W), 1, np.float32) * floor
    px, py = X * W, Y * H
    sx, sy = floor * px, floor * py
    for points, amp, lag, step, reach in chains:
        pts = [np.array([x * W, y * H]) for x, y in points]
        turn, joint = 0.0, pts[0]
        for k in range(len(pts) - 1):
            turn += amp * math.sin(t - lag - k * step)
            c, s = math.cos(turn), math.sin(turn)
            seg = pts[k + 1] - pts[k]
            end = joint + np.array([c * seg[0] - s * seg[1], s * seg[0] + c * seg[1]])
            # Distance to the moved segment.
            u = end - joint
            dx, dy = px - joint[0], py - joint[1]
            along = np.clip((dx * u[0] + dy * u[1]) / (u @ u), 0, 1)
            weight = np.exp(-(np.hypot(dx - along * u[0], dy - along * u[1]) / reach)**2)
            # Inverse transform: rotate back about the moved joint, then return it to its rest place.
            total += weight
            sx = sx + weight * (pts[k][0] + c * dx + s * dy)
            sy = sy + weight * (pts[k][1] - s * dx + c * dy)
            joint = end
    return (sx / total / W).astype(np.float32), (sy / total / H).astype(np.float32)


def chain_pose(t, chain, k):
    # Where segment k of a chain has moved to: (turn, rest joint px, moved joint px), so a rider
    # (a butterfly on a stalk) can follow it rigidly.
    points, amp, lag, step, _ = chain
    pts = [np.array([x * W, y * H]) for x, y in points]
    turn, joint = 0.0, pts[0]
    for j in range(k + 1):
        turn += amp * math.sin(t - lag - j * step)
        if j == k:
            break
        c, s = math.cos(turn), math.sin(turn)
        seg = pts[j + 1] - pts[j]
        joint = joint + np.array([c * seg[0] - s * seg[1], s * seg[0] + c * seg[1]])
    return turn, pts[k], joint


def ride_maps(turn, rest, moved):
    # Inverse of: rotate by turn about rest, then move rest to moved.
    c, s = math.cos(turn), math.sin(turn)
    dx, dy = X * W - moved[0], Y * H - moved[1]
    return ((rest[0] + c * dx + s * dy) / W).astype(np.float32), ((rest[1] - s * dx + c * dy) / H).astype(np.float32)
