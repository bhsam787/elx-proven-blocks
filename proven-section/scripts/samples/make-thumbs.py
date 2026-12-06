"""Small copies of the preview photos for library/home thumbnails.

public/samples/**/x.jpg  ->  public/samples/_t/**/x.jpg  (max 640 px wide, JPEG q72)
Run after adding or changing sample photos:  python3 scripts/samples/make-thumbs.py
"""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2] / "public" / "samples"
out = root / "_t"
made = 0
for src in root.rglob("*"):
    if out in src.parents or src.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
        continue
    dst = out / src.relative_to(root)
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        continue
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src)
    if im.width > 640:
        im = im.resize((640, round(im.height * 640 / im.width)), Image.LANCZOS)
    if src.suffix.lower() in {".jpg", ".jpeg"}:
        im.convert("RGB").save(dst, quality=72, optimize=True, progressive=True)
    else:
        im.save(dst, optimize=True)
    made += 1
print(f"{made} thumbnails written to {out}")
