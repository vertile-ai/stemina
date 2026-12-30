"""Shared grid and helpers for the hero scene loops. Scenes import everything from here.

All positions are normalized in the source illustration, before the responsive CSS crop.
"""
import math
from pathlib import Path

import cv2
import numpy as np

ASSETS = Path(__file__).resolve().parents[2] / "public" / "assets"
W, H = 720, 480
FPS = 16
TAU = math.tau
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
X /= W
Y /= H


def ramp(a, b, v):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def patch(polygon):
    mask = np.zeros((H, W), np.uint8)
    cv2.fillPoly(mask, [np.round(np.array(polygon) * [W, H]).astype(np.int32)], 255)
    return cv2.GaussianBlur(mask, (3, 3), 0).astype(np.float32) / 255


def sample(image, x, y):
    return cv2.remap(image, np.asarray(x * W, np.float32), np.asarray(y * H, np.float32),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def rotate(image, cx, cy, angle):
    # Rotate in pixel space so a rigid bob retains its shape.
    dx, dy = X - cx, Y - cy
    c, s = np.cos(angle), np.sin(angle)
    return sample(image, cx + c * dx + s * dy * H / W, cy - s * dx * W / H + c * dy)


def radius(cx, cy, rx, ry):
    return np.hypot((X - cx) / rx, (Y - cy) / ry)


def sway(im, t, stems):
    # Each frond turns about its own base, bending more towards the tip. Weights near each stem
    # blend the rotations into one smooth field, so leaflets keep their shape instead of rippling.
    total, sx, sy = np.full((H, W), .02, np.float32), .02 * X, .02 * Y
    for (bx, by), (tx, ty), amp, lag in stems:
        dx, dy = (X - bx) * W, (Y - by) * H
        length = math.hypot((tx - bx) * W, (ty - by) * H)
        along = np.clip((dx * (tx - bx) * W + dy * (ty - by) * H) / length**2, 0, 1)
        gap = np.hypot(dx - along * (tx - bx) * W, dy - along * (ty - by) * H) / length
        weight = np.exp(-(gap / .35)**2) * (np.hypot(dx, dy) < 1.25 * length)
        angle = amp * np.clip(np.hypot(dx, dy) / length, 0, 1.2)**1.4 * np.sin(t - lag - 1.2 * along)
        c, s = np.cos(angle), np.sin(angle)
        total += weight
        sx += weight * (bx + (c * dx + s * dy) / W)
        sy += weight * (by + (-s * dx + c * dy) / H)
    return sample(im, sx / total, sy / total)
