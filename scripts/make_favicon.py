"""Wraps the generated 32px PNG icon into a real multi-size .ico file."""
from PIL import Image

img = Image.open("public/icon-32.png").convert("RGBA")
img.save("public/favicon.ico", format="ICO", sizes=[(16, 16), (32, 32)])
print("wrote public/favicon.ico")
