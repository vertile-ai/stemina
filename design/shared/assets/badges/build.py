"""Rebuild the two-layer subject badges from their keyed ImageGen paintings."""

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[3] / "apps/landing/public/assets"
SUBJECTS = ["maths", "physics", "chemistry", "biology"]
LEVELS = ["Bronze", "Silver", "Gold", "Aether", "Sovereign"]
# Width of the sculpted metal outside the registered opening, in source proportions.
ORNAMENT_SCALE = [0.72, 0.90, 1.00, 1.00, 0.71]
SIZE = 512
CORE = 140
HOLE = 132


def pixel_grid(size):
    axis = (np.arange(size, dtype=np.float32) + 0.5) * SIZE / size - SIZE / 2
    x, y = np.meshgrid(axis, axis)
    return x, y, np.hypot(x, y)


def radius_profile(contour):
    # Register the painted opening, even when a jewel moves the silhouette's centre.
    (cx, cy), _, _ = cv2.fitEllipse(contour)
    x, y = contour[:, 0].T - np.array([[cx], [cy]])
    angle = np.arctan2(y, x)
    order = np.argsort(angle)
    angles = np.linspace(-np.pi, np.pi, 1440, endpoint=False)
    profile = np.interp(angles, angle[order], np.hypot(x, y)[order], period=2*np.pi)
    profile = np.mean([np.roll(profile, offset) for offset in range(-3, 4)], axis=0)
    return cx, cy, angles, profile


def render(stem, level=None):
    rgb = np.array(Image.open(HERE / "sources" / f"{stem}.png").convert("RGB"))
    red, green, blue = rgb.astype(np.int16).transpose(2, 0, 1)
    if level or stem == "core-physics":
        excess = green - np.maximum(red, blue)
    else:
        excess = np.minimum(red, blue) - green
    mask = (excess < 65).astype(np.uint8)
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)
    outer = max(range(len(contours)), key=lambda i: cv2.contourArea(contours[i]))
    if level:
        children = np.flatnonzero(hierarchy[0, :, 3] == outer)
        opening = max(children, key=lambda i: cv2.contourArea(contours[i]))
        boundary = contours[opening]
    else:
        boundary = contours[outer]
    cx, cy, angles, profile = radius_profile(boundary)

    x, y, radius = pixel_grid(SIZE * 3)
    angle = np.arctan2(y, x)
    edge = np.interp(angle, angles, profile, period=2*np.pi)
    if level:
        # Sample just inside the solid metal. Keep crown and wings outside the socket.
        sample_radius = edge + 4 + (radius - HOLE) * np.median(profile) / (
            HOLE * ORNAMENT_SCALE[level - 1]
        )
        silhouette = np.zeros_like(mask)
        cv2.drawContours(silhouette, contours, outer, 1, cv2.FILLED)
        mask &= silhouette
        # Discard the final mixed key-colour texels before resampling.
        mask = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    else:
        sample_radius = radius * (edge - 7) / CORE
    source_x = (cx + np.cos(angle) * sample_radius).astype(np.float32)
    source_y = (cy + np.sin(angle) * sample_radius).astype(np.float32)
    colors = cv2.remap(rgb, source_x, source_y, cv2.INTER_LINEAR)
    if level:
        alpha = cv2.remap(mask * 255, source_x, source_y, cv2.INTER_LINEAR)
        alpha[radius <= HOLE] = 0
    else:
        alpha = np.where(radius < CORE, 255, 0).astype(np.uint8)
    rgba = Image.fromarray(np.dstack((colors, alpha)))
    master = rgba.resize((SIZE, SIZE), Image.Resampling.BOX)
    return trim_alpha(master, level)


def trim_alpha(image, level):
    rgba = np.array(image)
    _, _, radius = pixel_grid(image.width)
    rgba[(radius <= HOLE) if level else (radius >= CORE), 3] = 0
    rgba[rgba[:, :, 3] == 0, :3] = 0
    return Image.fromarray(rgba)


def check(image, level):
    alpha = np.array(image.getchannel("A"))
    _, _, r = pixel_grid(image.width)
    assert np.all(alpha[r <= HOLE] == 0) if level else np.all(alpha[r >= CORE] == 0)
    assert np.all(alpha[(r > HOLE + 2) & (r < CORE + 1)] == 255) if level else np.all(alpha[r < CORE - 2] == 255)
    assert np.any((alpha > 0) & (alpha < 255))
    assert not any(border.any() for border in (alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]))


def export(stem, level=None):
    master = render(stem, level)
    path = HERE / f"{stem}.png"
    master.save(path, optimize=True)
    with Image.open(path) as png:
        assert png.size == (512, 512) and png.mode == "RGBA"
        check(png, level)
    web = master.resize((384, 384), Image.Resampling.LANCZOS)
    web.putalpha(master.getchannel("A").resize(web.size, Image.Resampling.BOX))
    web = trim_alpha(web, level)
    path = PUBLIC / f"badge-{stem}.webp"
    web.save(path, quality=90, method=6, alpha_quality=100)
    with Image.open(path) as decoded:
        assert decoded.size == (384, 384) and decoded.mode == "RGBA"
        check(decoded, level)
    assert path.stat().st_size < 60_000
    (HERE.parents[3] / "apps/web/public/assets" / path.name).write_bytes(path.read_bytes())
    print(f"{stem:16} {path.stat().st_size:6} bytes")
    return master


def contact_sheet(cores, frames):
    sheet = Image.new("RGB", (1152, 1244), "#131418")
    draw = ImageDraw.Draw(sheet)

    def label(x, y, string, size, color, anchor="lm"):
        draw.text((x, y), string, font=ImageFont.load_default(size=size),
                  fill=color, anchor=anchor)

    for size, top, stride, step, left in [(180, 104, 188, 192, 156), (64, 952, 68, 116, 346)]:
        small = size == 64
        label(36, top - 68, f"Subject badges  /  {size} px", 22, "#f3f2f6")
        for col, name in enumerate(LEVELS):
            label(left + step * col + size / 2, top - 19, name, 15, "#c9cad3", "mm")
        for row, (name, core) in enumerate(zip(SUBJECTS, cores)):
            y = top + row * stride
            label(left - 26, y + size / 2, name.title(), 15 if small else 19, "#dedee7", "rm")
            for col, frame in enumerate(frames):
                badge = Image.alpha_composite(core, frame)
                _, _, r = pixel_grid(SIZE)
                assert np.all(np.array(badge.getchannel("A"))[r <= CORE + 1] == 255)
                badge = badge.resize((size, size), Image.Resampling.LANCZOS)
                sheet.paste(badge, (left + step * col, y), badge)
    draw.line((36, 853, 1116, 853), fill="#383940")
    sheet.save(HERE / "sheet.png", optimize=True)


if __name__ == "__main__":
    cores = [export(f"core-{subject}") for subject in SUBJECTS]
    frames = [export(f"frame-{n}", n) for n in range(1, len(LEVELS) + 1)]
    contact_sheet(cores, frames)
    manifest = {"levels": [{"level": n, "name": name, "frame": f"badge-frame-{n}.webp"}
                           for n, name in enumerate(LEVELS, 1)], "subjects": SUBJECTS}
    (HERE / "badges.json").write_text(json.dumps(manifest, indent=2) + "\n")
