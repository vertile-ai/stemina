"""Render two alternating steps from the equipped companions' existing idle artwork."""
from pathlib import Path
import math

import cv2
import numpy as np
from PIL import Image

assets = Path(__file__).resolve().parents[1] / "public" / "assets"
# Hip height, gap between the feet, stride and lift on each 320px idle frame.
poses = {
    "koala": (206, 153, 18, 10), "platypus": (235, 157, 18, 9),
    "quokka": (220, 160, 18, 11), "echidna": (209, 158, 15, 9),
    "penguin": (248, 160, 12, 8), "wombat": (208, 159, 16, 9),
    "dingo": (176, 148, 18, 10), "kangaroo": (218, 154, 13, 8),
    "cockatoo": (231, 151, 11, 8), "kookaburra": (248, 162, 11, 8),
    "possum": (210, 163, 18, 10), "axolotl": (210, 155, 16, 9),
}
for species, (hip, split, stride, lift) in poses.items():
    art = np.array(Image.open(assets / f"comp-{species}-idle.webp").convert("RGBA").convert("RGBa"))
    y, x = np.indices(art.shape[:2], dtype=np.float32)
    leg = np.clip((y - hip) / (295 - hip), 0, 1)
    foot = np.tanh((x - split) / 9)
    frames = []
    for n in range(20):
        phase = 2 * math.pi * n / 20
        dx = leg * foot * stride * math.sin(phase)
        dy = leg * lift * np.maximum(0, foot * math.cos(phase))**2
        dy += (1 - leg) * 3 * math.sin(phase)**2
        frame = cv2.remap(art, x - dx, y + dy, cv2.INTER_LINEAR)
        frames.append(Image.frombytes("RGBa", (320, 320), frame.tobytes()).convert("RGBA"))
    frames[0].save(assets / f"comp-{species}-walk.webp", save_all=True,
                   append_images=frames[1:], duration=48, loop=0, quality=87)
