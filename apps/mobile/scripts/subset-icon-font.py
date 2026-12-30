# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.60.1", "brotli==1.1.0", "uharfbuzz==0.51.1"]
# ///
"""Static TTF of Material Symbols Rounded for the native app: the listed icons only, FILL 1, wght 600, opsz 24,
GRAD 0, with ligatures ("home" typed as text becomes the filled house). Called by scripts/icon-font.mjs.

React Native cannot set variation axes, so the filled outline is baked in: each ligature is pointed at the icon's
".fill" glyph before the axes are pinned.
"""
import io
import sys
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PIN = {"FILL": 1, "GRAD": 0, "opsz": 24, "wght": 600}

src, list_file, out = sys.argv[1:4]
names = sorted({n for n in open(list_file).read().split() if n})
font = TTFont(src)
order = set(font.getGlyphOrder())
glyph_char = {g: chr(c) for c, g in font.getBestCmap().items() if c < 0x80}

lig = {}
for lookup in font["GSUB"].table.LookupList.Lookup:
    for st in lookup.SubTable:
        st = getattr(st, "ExtSubTable", st)
        for first, ligs in getattr(st, "ligatures", {}).items():
            for l in ligs:
                text = "".join(glyph_char.get(g, "\0") for g in [first, *l.Component])
                lig.setdefault(text, l.LigGlyph)
                if l.LigGlyph + ".fill" in order:
                    l.LigGlyph += ".fill"

missing = [n for n in names if n not in lig]
if missing:
    sys.exit(f"not in the font: {', '.join(missing)}")
want = {lig[n] + ".fill" if lig[n] + ".fill" in order else lig[n] for n in names}

opts = subset.Options()
opts.layout_closure = False
opts.layout_features = ["rlig", "liga"]
opts.name_IDs = ["*"]
opts.notdef_outline = True
sub = subset.Subsetter(opts)
sub.populate(glyphs=sorted(want), text="abcdefghijklmnopqrstuvwxyz0123456789_ ")
sub.subset(font)
font = instancer.instantiateVariableFont(font, PIN)
# One family name the app loads it by.
for rec in font["name"].names:
    if rec.nameID in (1, 4, 6, 16):
        rec.string = "MaterialSymbolsRounded"
# The icon fills its em exactly (0 to 1em above the baseline). The font's own metrics are taller (1.1 and -0.1), which made
# iOS draw icons a few points above the text beside them.
em = font["head"].unitsPerEm
font["hhea"].ascent = font["OS/2"].sTypoAscender = font["OS/2"].usWinAscent = em
font["hhea"].descent = font["OS/2"].sTypoDescender = font["OS/2"].usWinDescent = 0
font.flavor = None
font.recalcTimestamp = False
font.save(out)

shipped = TTFont(out)
gorder = shipped.getGlyphOrder()
face = hb.Face(open(out, "rb").read())
hbfont = hb.Font(face)
bad = []
for n in names:
    buf = hb.Buffer()
    buf.add_str(n)
    buf.guess_segment_properties()
    hb.shape(hbfont, buf)
    if len(buf.glyph_infos) != 1 or buf.glyph_infos[0].codepoint == 0:
        bad.append(n)
if bad:
    sys.exit(f"do not shape to one icon: {', '.join(bad)}")
print(f"{len(names)} icons -> {out}")
