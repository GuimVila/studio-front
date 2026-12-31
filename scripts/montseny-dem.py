"""Rebuild the game's relief from the ICGC Terrain RGB service (CC BY 4.0).
Run with python3 scripts/montseny-dem.py CACHE_DIRECTORY after installing
numpy and Pillow. No terrain requests are made by the game.
"""
import base64
import gzip
import json
import math
from pathlib import Path
import sys
import urllib.request

import numpy as np
from PIL import Image

URL = "https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts"
CREDIT = "Institut Cartogràfic i Geològic de Catalunya (ICGC), CC BY 4.0"
STEP = 4
ZOOM = 11
cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)


def tile(x, y):
    path = cache / f"{x}-{y}.png"
    if not path.exists():
        with urllib.request.urlopen(f"{URL}/{ZOOM}/{x}/{y}.png", timeout=60) as response:
            payload = response.read()
        if payload.startswith(b"\x1f\x8b"):
            payload = gzip.decompress(payload)
        path.write_bytes(payload)
    # Mapbox terrain RGB encodes decimetres above -10,000 m, big endian.
    data = np.asarray(Image.open(path))
    assert data.shape[:2] == (512, 512) and data.shape[2] >= 3, path
    return (data[:, :, :3].astype(np.int32) @ [65536, 256, 1]) / 10 - 10000


lon = 2.48 + np.arange(-1300, 1301, STEP) / 3752
lat = 41.7525 - np.arange(-1000, 1001, STEP) / 5022
n = 2**ZOOM
u = (lon / 360 + .5) * n
v = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) * n / 2
left, top = math.floor(min(u)), math.floor(min(v))
grid = np.block([[tile(i, j) for i in range(left, math.ceil(max(u)))]
                 for j in range(top, math.ceil(max(v)))])
# Filter the source cells before downsampling. Treat sea nodata as sea level.
grid = np.clip(grid, 0, 1800)
for axis in [0, 1]:
    grid = (np.roll(grid, 1, axis) + 2 * grid + np.roll(grid, -1, axis)) * .25
x = (u - left) * 512 - .5
z = (v - top)[:, None] * 512 - .5
i, j = np.floor(x).astype(int), np.floor(z).astype(int)
def sample(y):
    return grid[y, i] * (1-(x-i)) + grid[y, i+1] * (x-i)

elevation = np.rint(sample(j) * (1-(z-j)) + sample(j+1) * (z-j)).astype("<u2")
assert 1640 < elevation.max() < 1740 and elevation.shape == (501, 651)
meta = dict(credit=CREDIT, source=URL, zoom=ZOOM, step=STEP, width=len(x), height=len(z),
            metres=base64.b64encode(elevation.tobytes()).decode("ascii"))
file = Path(__file__).resolve().parents[1] / "app/lib/game/montseny.json"
file.write_text(json.dumps(meta, indent=2) + "\n")
