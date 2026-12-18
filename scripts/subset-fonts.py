"""Optional asset preparation. Run from the repository root with fonttools and brotli installed."""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

folder = Path(__file__).resolve().parents[1] / "site/assets/fonts"
# Keep these in sync with the extra @font-face rules. Remaining scripts still use the full files.
letters = "ĄąĆćĘęĞğİŁłŃńŚśŞşŹźŻż"
for path in folder.glob("*-latin-ext-*.woff2"):
    font = TTFont(path)
    missing = set(map(ord, letters)) - font.getBestCmap().keys()
    if missing:
        raise ValueError(f"{path.name}: missing {missing}")
    options = subset.Options()
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=letters)
    subsetter.subset(font)
    dest = path.with_name(path.name.split("-latin-ext-")[0] + "-tr-pl.woff2")
    font.save(dest)
    print(path.name, path.stat().st_size, dest.stat().st_size)
