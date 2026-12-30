# Stemina subject badges

The enamel core identifies the subject. The metal frame records the learner's level. Place the frame above the core at the same origin, width and height. The four rows of [the contact sheet](sheet.png) show every pairing on `#131418` at 180 px and 64 px.

## Promotion route

1. **Bronze** begins with a narrow turned copper-bronze ring and a polished inner lip.
2. **Silver** adds a pair of small swept silver leaves near the base of the bezel.
3. **Gold** grows those leaves into gold branches that meet at six o'clock.
4. **Aether** opens the branches into silver wings with ice-blue facets and a diamond-shaped keystone.
5. **Sovereign** carries the wing motif into ruby and gold, with a three-point crown above the opening.

Maths uses a blue sine graph, physics a violet pendulum and its path, chemistry a teal Erlenmeyer flask, and biology a green double helix with a leaf.

## Registration and exports

| Measurement | PNG master | WebP |
| --- | ---: | ---: |
| Square canvas | 512 px | 384 px |
| Centre (x, y) | (256, 256) | (192, 192) |
| Core diameter | 280 px | 210 px |
| Frame opening diameter | 264 px | 198 px |
| Radial overlap | 8 px | 6 px |

Coordinates are measured from the top-left canvas edge, with pixel centres at half-integers. The core alpha is zero at and beyond its radius. Frame alpha is zero at and inside the hole radius. The narrow antialiased transitions run into the material. Each ornament belongs to the frame, including the crown.

Play and Landing use the same `badge-core-<subject>.webp` and `badge-frame-<level>.webp` exports in their respective `public/assets/` directories. [badges.json](badges.json) records the order and frame filenames.

## Rebuild from the paintings

Use Python 3 with Pillow 11.3 or newer (with WebP support), NumPy and OpenCV. From the repository root, run:

```sh
rtk proxy python3 -B design/shared/assets/badges/build.py
```

The nine RGB paintings in `sources/` are the original inputs for this build. The script reads their chroma keys, locates the painted disc or aperture contour, and samples around that contour to register the measured opening to a perfect circle. It removes mixed backdrop pixels at the metal edges, then samples the art at 3× master size before reducing it. The level-specific radial scales in `build.py` set the thickness of the metal and keep the wing and crown tips within the canvas.

The build writes the nine masters, nine lossy quality-90 WebPs with alpha, the manifest and the contact sheet. It reopens both export formats to check dimensions, alpha limits, overlap coverage and canvas clearance. It also checks that every WebP is below 60,000 bytes and every assembled master is opaque across the seam.

<details>
<summary>Image generation art direction and references</summary>

The paintings were made with the built-in image generation tool. Reference filenames below are relative to `apps/web/public/assets/`. Each call used one reference. For cores, the common direction was a single circular, rimless domed enamel face, straight on, with a bold raised symbol, a soft upper-left reflection and a rich lower-right shade. The backdrop was solid magenta for maths, chemistry and biology, and solid green for physics. Frames used a solid green backdrop through the opening and around the silhouette, a continuous stepped metal bezel, upper-left specular edges and sculpted shading confined to the metal. Each painting was generated independently.

- **core-maths** · `world-maths.png` — Cobalt blue and ultramarine enamel, a bold ice-white cyan sine wave crosses horizontal and vertical axes, one crest on left and one trough on right. A few fine low contrast graph lines in the blue form a square grid.
- **core-physics** · `world-physics.png` — Amethyst violet enamel with a single pendulum: a small silver pivot at 12 o'clock, slender pale lavender rod tilted to the lower right, large polished luminous pearl pendulum bob near lower right of center, two dim violet ghost positions on either side and a single shallow luminous arc tracing its swing behind it. Keep a clear physical connection between pivot, rod, bob. This is a swinging pendulum, not an atom.
- **core-chemistry** · `world-chemistry.png` — Deep petrol teal/turquoise enamel with a bold pale aqua raised Erlenmeyer flask, broad triangular base with round corners, short straight neck, bright lip, and three molecular bubbles in the liquid.
- **core-biology** · `world-biology.png` — Vibrant chlorophyll-green and deep forest-green enamel. A thick pale chartreuse DNA double helix with three separated horizontal rungs rises vertically, and at its bottom right one curled pointed young leaf grows from the base of the helix.
- **frame-1** · `rank-bronze.png` — Bronze starter setting. Completely plain, slim and unadorned round ring of polished aged copper-bronze with rich amber bevel, dark bronze edge and one narrow lathed inset groove. The circle itself is the silhouette. No fins nor leaves nor inscriptions. Bezel radial thickness about 9% of hole diameter.
- **frame-2** · `rank-silver.png` — Silver. A slim bright platinum-silver metal ring with gunmetal bevel shadows. On the lower-left and lower-right quadrants, a single short silver spear-shaped laurel leaf each hugs the outer rim and lifts out very slightly like two tiny fins. Rest of ring is plain. Subtle first ornament, compact silhouette. Bezel radial thickness about 8% of hole diameter.
- **frame-3** · `rank-gold.png` — Gold. Warm honey-gold slim metal ring with two mirrored short ascending laurel branches growing from a compact V-shaped mount at six o'clock. Exactly three large separated burnished gold sculpted leaves per side hug the lower half of the rim, with outermost tips rising to 9 and 3 o'clock. Victory-wreath silhouette; no wings, no jewels, no crown. Aperture is spacious.
- **frame-4** · `rank-diamond.png` — Aether. A slender moon-silver bezel accented with pale champagne gold bordering, with a pair of compact swept-up wings evolved from laurel leaves; precisely THREE stepped overlapping feather blades per side, luminous faceted ice-blue crystal inlaid within each blade, thick silver bevel. Small diamond-shaped aquamarine keystone at 6 o'clock. Wings are broad and bold, climb the sides, tips stop just below the ring's top. Open top, no crown. Aperture stays wide open.
- **frame-5** · `rank-challenger.png` — Sovereign. A rich gold slender round bezel enclosed by a majestic matched pair of swept-up three-blade gold wings. Ruby-red enamel embedded within the feather blades. A bold elegant sculpted three-point golden crown with a ruby lozenge rises above the ring at twelve o'clock; at six o'clock one large matching ruby keystone in a gold setting. Bilateral, tightly integrated jewelry, commanding regal silhouette designed to read even at 64px. Entire crown sits above the hole. No pink glow, no sparks.

</details>
