"""Pose the head and shoulders of each companion over planted feet for the thinking loop."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

assets = Path(__file__).resolve().parents[1] / "public" / "assets"
# Neck pivot in the 320px idle frame, and the direction the character looks.
necks = {
    "koala": (155, 143, 1), "platypus": (152, 141, 1), "quokka": (160, 152, 1),
    "echidna": (155, 150, 1), "penguin": (156, 163, -1), "wombat": (155, 145, 1),
    "possum": (164, 147, 1), "axolotl": (154, 148, 1), "dingo": (145, 128, 1),
    "kangaroo": (162, 135, 1), "cockatoo": (175, 144, 1), "kookaburra": (148, 136, 1),
}
for species, (cx, cy, facing) in necks.items():
    art = np.asarray(Image.open(assets / f"comp-{species}-idle.webp").convert("RGBA").convert("RGBa"))
    y, x = np.indices(art.shape[:2], dtype=np.float32)
    neck = np.clip((cy + 42 - y) / 56, 0, 1)
    shoulders = np.clip((284 - y) / (284 - cy), 0, 1)
    frames = []
    for i in range(40):
        t = i * 2 * np.pi / 40
        # Lift and tip the head, hold the pose briefly, then nod as the shoulders settle.
        look = (1 - np.cos(t)) / 2
        angle = facing * (.14 * look - .045 * np.sin(2 * t)) * neck
        dx, dy = x - cx, y - cy
        sx = cx + np.cos(angle) * dx - np.sin(angle) * dy - facing * 5 * look * shoulders
        sy = cy + np.sin(angle) * dx + np.cos(angle) * dy + (4 * look + 2 * np.sin(2 * t)) * shoulders
        frame = cv2.remap(art, sx.astype('float32'), sy.astype('float32'), cv2.INTER_LINEAR)
        frames.append(Image.frombytes("RGBa", (320, 320), frame.tobytes()).convert("RGBA"))
    frames[0].save(assets / f"comp-{species}-think.webp", save_all=True,
                   append_images=frames[1:], duration=80, loop=0, quality=82)
