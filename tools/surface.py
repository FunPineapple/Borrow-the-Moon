"""Encode straight RGBA material data with Pillow 13.0.0 and libwebp 1.6.0."""
from io import BytesIO
import sys

from PIL import Image

width, height = map(int, sys.argv[1:])
pixels = sys.stdin.buffer.read()
if len(pixels) != 4 * width * height:
    raise ValueError("Unexpected RGBA byte count")
image = Image.frombytes("RGBA", (width, height), pixels)
stream = BytesIO()
# Alpha is a material channel. Keep RGB even when alpha is zero.
image.save(stream, "WEBP", lossless=True, exact=True, method=6, quality=100)
encoded = stream.getvalue()
with Image.open(BytesIO(encoded)) as decoded:
    if decoded.size != image.size or decoded.convert("RGBA").tobytes() != pixels:
        raise ValueError("WebP changed the material data")
sys.stdout.buffer.write(encoded)
