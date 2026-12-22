"""Cut Tarn's LEFT wing out of the wings-and-tail sheet into Tripo tiles.
Drops the tail, softens the black ink so it isn't baked in as grooves, and gives all views one height.
Run from the project folder: python scripts/cut_tarn_wing.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = 'assets/turnarounds/tarn/'
SHEET = Image.open(HERE + 'Gemini_Generated_Image_5a22304826322008.jpeg').convert('RGB')
OUT, SIZE, TALL = HERE + 'wing_v2_tiles/', 2048, 1860
# side view: the wing crosses the tail, so its lower half is traced (2x pixels from 1200,190)
SIDE = [(0, 0), (460, 0), (460, 700), (376, 880), (361, 1120), (339, 1290), (321, 1385), (290, 1520), (250, 1640),
        (210, 1780), (164, 1906), (155, 1906), (208, 1690), (246, 1450), (257, 1370), (272, 1265), (285, 1130),
        (292, 1050), (255, 1100), (240, 1090), (190, 900), (100, 700), (0, 700)]
# view: crop box, a point inside the wing, outline
VIEWS = {
    'front': ((485, 190, 880, 1210), (700, 500), None),
    'back': ((2120, 190, 2490, 1210), (2300, 500), None),
    'left': ((1200, 190, 1430, 1160), (1345, 600), [(1200 + x / 2, 190 + y / 2) for x, y in SIDE]),
}

def near(mask, r):
    return np.asarray(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(2 * r + 1))) > 0

def spread(rgb, w, r):
    def blur(v):
        for ax in (0, 1):
            pad = [(0, 0), (0, 0)]; pad[ax] = (r + 1, r)
            c = np.cumsum(np.pad(v, pad), ax)
            v = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
        return v
    d = blur(w)
    return np.stack([blur(rgb[..., i] * w) for i in range(3)], -1) / np.maximum(d, 1e-6)[..., None], d

for name, (box, seed, outline) in VIEWS.items():
    im = SHEET
    keep = Image.new('L', im.size, 0 if outline else 255)
    if outline: ImageDraw.Draw(keep).polygon(outline, fill=255)
    a = np.asarray(im).astype(float)
    solid = (a.min(-1) < 200) & (np.asarray(keep) > 0)
    m = Image.fromarray((solid * 255).astype('uint8')).crop(box)
    ImageDraw.floodfill(m, (seed[0] - box[0], seed[1] - box[1]), 128)      # only the piece holding the seed
    m = np.asarray(m) == 128
    a = a[box[1]:box[3], box[0]:box[2]]
    ink = (a.max(-1) < 78) & m
    ink = near(ink, 1) & m
    fill, d = spread(a, (m & ~ink & ~near(~m, 2)).astype(float), 5)
    wide, d14 = spread(a, (m & ~ink & ~near(~m, 2)).astype(float), 14)
    wide = np.where((d14 > 1e-4)[..., None], wide, (118, 90, 128))      # thin tips are all ink
    fill = np.where((d > .02)[..., None], fill, wide)
    edge = near(~m, 6)
    a = np.where((m & (ink | near(~m, 2)))[..., None], fill * np.where(edge, 1, .72)[..., None], a)
    ys, xs = np.where(m); cut = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    print(name, 'box', cut, 'area', m.sum())
    # colour is carried past the silhouette so resizing leaves no dark or white fringe
    past, d2 = spread(a, m.astype(float), 6)
    a = np.where(m[..., None], a, np.where((d2 > 1e-4)[..., None], past, 255))
    size = (round((cut[2] - cut[0]) * TALL / 975), TALL)      # 975 = wing height in the front view
    c = Image.fromarray(a.clip(0, 255).astype('uint8')).crop(cut).resize(size, Image.LANCZOS)
    s = Image.fromarray((m * 255).astype('uint8')).crop(cut).resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.5))
    tile = Image.new('RGB', (SIZE, SIZE), (236, 236, 236))
    tile.paste(c, ((SIZE - size[0]) // 2, (SIZE - TALL) // 2), s)
    tile.save(OUT + f'wing_{name}.png')
