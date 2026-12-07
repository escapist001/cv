"""Запекает фактуру шлифовки и эмали в две карты 4096 × 4096."""
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image

cv2.setNumThreads(2)
size = 4096
height = size // 2
rng = np.random.default_rng(814)


def grain(sigma_u, sigma_v):
    noise = rng.standard_normal((height, size), dtype=np.float32)
    result = cv2.GaussianBlur(noise, (0, 0), sigmaX=sigma_u, sigmaY=sigma_v)
    return result / result.std()


def scale(value):
    return np.clip(np.round(value), 0, 255).astype(np.uint8)


def roughness(sheet):
    if sheet == "metal":
        brush = grain(42, .62) * .53 + grain(6, .86) * .18
        scuffs = np.maximum(grain(125, 1.15) - 1.9, 0) * .24
        scan = brush + scuffs
        return scan, scale(86 + 8.5 * scan + 3.3 * grain(15, 23))
    orange_peel = .37 * grain(4.3, 5.2) + .17 * grain(1.35, 1.55)
    return orange_peel, scale(56 + 8.5 * orange_peel + 3.5 * grain(35, 32))


def normals(sheet):
    relief, rough = roughness(sheet)
    dx = cv2.Sobel(relief, cv2.CV_32F, 1, 0, ksize=3, scale=.21)
    dy = cv2.Sobel(relief, cv2.CV_32F, 0, 1, ksize=3, scale=.21)
    nz = 1 / np.sqrt(1 + dx * dx + dy * dy)
    normal = np.empty((height, size, 3), dtype=np.uint8)
    normal[:, :, 0] = scale(127.5 - dx * nz * 127.5)
    normal[:, :, 1] = scale(127.5 + dy * nz * 127.5)
    normal[:, :, 2] = scale(127.5 + nz * 127.5)
    return normal, rough


output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)
steel, steel_rough = normals("metal")
enamel, enamel_rough = normals("enamel")
atlas_normal = Image.fromarray(np.concatenate((steel, enamel)))
atlas_rough = Image.fromarray(np.concatenate((steel_rough, enamel_rough)))
for name, image, quality in (("normal", atlas_normal, 88), ("roughness", atlas_rough, 87)):
    for resolution in (1024, 4096):
        result = image if resolution == 4096 else image.resize((resolution, resolution), Image.Resampling.LANCZOS)
        path = output / f"cut-{name}-{resolution}.webp"
        result.save(path, "WEBP", quality=quality, method=5)
        print(f"{path.name}: {resolution}x{resolution}, {path.stat().st_size} bytes", flush=True)
