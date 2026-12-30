"""Bake the 19 Play hero loops from their original luminance artwork.

Run with Python, numpy, opencv-python and Pillow. Optional arguments name individual scenes.
Each scene lives in chat-motion/<scene>.py: `<scene>(im, t)` returns one greyscale frame for t in
[0, TAU), and SECONDS is the loop length. Objects move as they really would (a helix turns, a leaf
swings from its stem); never warp the whole picture.
"""
import importlib
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent / "chat-motion"))
from motion import *  # noqa: E402,F403

SCENES = [
    "maths", "spirals", "polyhedra", "mobius", "tangrams",
    "physics", "prism", "pendulums", "magnet", "ripples",
    "chemistry", "crystals", "glassware", "lattice", "chromatography",
    "biology", "eucalyptus", "swallowtail", "kelp",
]


def render(name):
    scene = importlib.import_module(name)
    image = cv2.imread(str(ASSETS / f"chat-{name}.webp"), cv2.IMREAD_GRAYSCALE)
    art = cv2.resize(image, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32)
    count = scene.SECONDS * FPS
    frames = [Image.fromarray(np.clip(getattr(scene, name)(art.copy(), TAU * i / count), 0, 255).astype(np.uint8))
              for i in range(count)]
    path = ASSETS / f"chat-{name}-motion.webp"
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=[62, 63] * (count // 2),
                   loop=0, quality=72, method=4)
    print(f"{name}: {count} frames, {path.stat().st_size // 1024} KiB", flush=True)


if __name__ == "__main__":
    for name in SCENES:
        if not sys.argv[1:] or name in sys.argv[1:]:
            render(name)
