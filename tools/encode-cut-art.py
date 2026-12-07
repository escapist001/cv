"""Готовит адаптивные постеры из кадров Cycles, сохраняя прозрачность."""
from pathlib import Path
import shutil
import sys
from PIL import Image

source, media, archive = map(Path, sys.argv[1:4])

def encode(name, sizes):
    original = source / f"cut-{name}.png"
    if not original.is_file():
        return
    with Image.open(original) as image:
        assert image.mode == "RGBA" and min(image.size) >= max(sizes)
        image.save(archive / f"cut-{name}.webp", quality=94, method=5)
        for size in sizes:
            scaled = image.resize((size, size), Image.Resampling.LANCZOS)
            scaled.save(media / f"{name}-{size}.webp", quality=90, method=5)

encode("rest", (384, 768, 1152))
encode("open", (768,))
shutil.copyfile(source / "cut.blend", archive / "cut.blend")
