# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.60.1", "brotli==1.1.0", "uharfbuzz==0.51.1"]
# ///
"""Cut Material Symbols Rounded down to the listed icons. Called by scripts/icon-font.mjs --write.

Keeps each icon's ligature ("home" typed as text becomes the house) and its filled glyph (FILL axis). .ms in
theme.css draws FILL 0/1, wght 600, opsz 24, GRAD 0, so GRAD and opsz are pinned and wght is cut to 400..700. All
three stay at the font's own defaults (GRAD 0, opsz 24, wght 400): pinning wght at 600 instead would bake rounded
outlines and shift edges by a pixel, while this way the icons draw pixel for pixel as from the full font. A new
weight outside 400..700 or another optical size in theme.css means changing PIN below and rebuilding.
"""
import io
import sys
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PIN = {"GRAD": 0, "opsz": 24, "wght": (400, 700)}

src, list_file, out = sys.argv[1:4]
names = [n for n in open(list_file).read().split() if n]
font = TTFont(src)
char_glyph = font.getBestCmap()
glyph_char = {g: chr(c) for c, g in char_glyph.items() if c < 0x80}

# Ligature text -> icon glyph, read from GSUB (a name and its glyph can differ, e.g. aliases).
lig = {}
for lookup in font["GSUB"].table.LookupList.Lookup:
    for st in lookup.SubTable:
        st = getattr(st, "ExtSubTable", st)
        for first, ligs in getattr(st, "ligatures", {}).items():
            for l in ligs:
                text = "".join(glyph_char.get(g, "\0") for g in [first, *l.Component])
                lig.setdefault(text, l.LigGlyph)

missing = [n for n in names if n not in lig]
if missing:
    sys.exit(f"not in the font: {', '.join(missing)}")
order = set(font.getGlyphOrder())
glyphs = {lig[n] for n in names}
glyphs |= {g + ".fill" for g in glyphs if g + ".fill" in order}

opts = subset.Options()
opts.layout_closure = False  # only the icons asked for, not every ligature the letters could form
opts.layout_features = ["rclt", "rlig", "liga"]
opts.name_IDs = ["*"]
opts.notdef_outline = True
sub = subset.Subsetter(opts)
sub.populate(glyphs=sorted(glyphs), text="abcdefghijklmnopqrstuvwxyz0123456789_ ")
sub.subset(font)
font = instancer.instantiateVariableFont(font, PIN)
font.flavor = "woff2"
font.recalcTimestamp = False  # same input, same bytes: a rebuild with no new icon is no diff
font.save(out)

# Every icon must shape to one glyph, outlined and filled, from the file we ship.
shipped = TTFont(out)
shipped.flavor = None  # HarfBuzz reads TTF, not WOFF2
raw = io.BytesIO()
shipped.save(raw)
face = hb.Face(raw.getvalue())
hbfont = hb.Font(face)
has_fill = {n for n in names if lig[n] + ".fill" in order}
bad = []
for n in names:
    ids = []
    for fill in (0, 1):
        hbfont.set_variations({"FILL": fill})
        buf = hb.Buffer()
        buf.add_str(n)
        buf.guess_segment_properties()
        hb.shape(hbfont, buf)
        if len(buf.glyph_infos) != 1 or buf.glyph_infos[0].codepoint == 0:
            bad.append(f"{n} (FILL {fill})")
        ids.append(buf.glyph_infos[0].codepoint)
    if n in has_fill and ids[0] == ids[1]:
        bad.append(f"{n} (no filled glyph)")
if bad:
    sys.exit(f"do not shape to one icon: {', '.join(bad)}")
print(f"{len(names)} icons ({len(has_fill)} with a filled form) -> {out}")
