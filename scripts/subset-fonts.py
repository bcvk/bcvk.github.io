"""Optional asset preparation. Run from the repository root with fonttools and brotli installed."""
from pathlib import Path
import json
from fontTools import subset
from fontTools.ttLib import TTFont

folder = Path(__file__).resolve().parents[1] / "site/assets/fonts"
# Keep these in sync with the extra @font-face rules. Remaining scripts still use the full files.
def save_subset(path, font, letters, suffix):
    font.recalcTimestamp = False
    options = subset.Options()
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=letters)
    subsetter.subset(font)
    dest = path.with_name(path.name.split("-latin-")[0] + suffix + ".woff2")
    font.save(dest)
    print(path.name, path.stat().st_size, dest.stat().st_size)
    return dest


for path in folder.glob("*-latin-ext-*.woff2"):
    font = TTFont(path)
    letters = "ĄąĆćĘęĞğİŁłŃńŚśŞşŹźŻż"
    missing = set(map(ord, letters)) - font.getBestCmap().keys()
    if missing:
        raise ValueError(f"{path.name}: missing {missing}")
    save_subset(path, font, letters, "-tr-pl")

# Preserve the variable axes, layout features and outlines. Other symbols
# and accents still resolve to the original font through the CSS ranges.
core = ''.join(map(chr, range(32, 127))) + "\u00a0¡©°·¿ÀÁÂÃÄÇÈÉÊËÍÑÓÔÖÚÜßàáâãäçèéêëìíîñòóôõöùúûüıŒœ–—‘’“”…↑↓−"
def ranges(codes):
    spans = []
    for code in sorted(codes):
        if spans and code == spans[-1][1] + 1:
            spans[-1][1] = code
        else:
            spans.append([code, code])
    return ",".join(f"U+{a:04X}" + (f"-{b:04X}" if a != b else "") for a, b in spans)


manifest = {}
for path in sorted(folder.glob("*-latin-*.woff2")):
    if "-latin-ext-" not in path.name:
        original = TTFont(path)
        codes = set(original.getBestCmap())
        dest = save_subset(path, original, core, "-core")
        included = set(TTFont(dest).getBestCmap())
        manifest[path.name] = dict(file=dest.name, primary=ranges(included), fallback=ranges(codes - included))
Path(__file__).with_name("home-fonts.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")
