"""Cut the whole-body Tarn sheet (wings and tail attached) into four Tripo tiles at one scale.
The right view is the left one mirrored: the sheet's own right view has the tail curling the wrong way.
Run from the project folder: python scripts/cut_tarn_full.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = 'assets/turnarounds/tarn/'
sheet = Image.open(HERE + 'Gemini_Generated_Image_c5838b27ff591b85.jpeg').convert('RGB')
solid = Image.fromarray(((np.asarray(sheet).min(-1) < 225) * 255).astype('uint8'))
SIZE, SCALE = 2048, 1.88
TOP, FEET = 205, 1200                       # shared by every view, so heights stay matched
for name, seed in {'front': (460, 520), 'left': (1200, 520), 'back': (2520, 520)}.items():
    m = solid.copy()
    ImageDraw.floodfill(m, seed, 128)       # this figure only, not its neighbour or the title
    m = m.point(lambda v: 255 if v == 128 else 0)
    x0, y0, x1, y1 = m.getbbox()
    print(name, (x0, y0, x1, y1))
    m = m.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1))
    one = Image.composite(sheet, Image.new('RGB', sheet.size, 'white'), m)
    one = one.crop((x0 - 6, TOP, x1 + 6, FEET))
    one = one.resize((round(one.width * SCALE), round(one.height * SCALE)), Image.LANCZOS)
    tile = Image.new('RGB', (SIZE, SIZE), 'white')
    tile.paste(one, ((SIZE - one.width) // 2, (SIZE - one.height) // 2))
    tile.save(HERE + f'full_v2_tiles/tarn_{name}.png')
    if name == 'left':
        tile.transpose(Image.FLIP_LEFT_RIGHT).save(HERE + 'full_v2_tiles/tarn_right.png')
