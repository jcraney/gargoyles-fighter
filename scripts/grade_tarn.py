"""Shift Tarn's skin to the roster's slate violet and take the wet shine off, keeping the cel-shaded drawing as it is.

  python scripts/grade_tarn.py assets/models-src/tarn/parts_new assets/models-src/tarn/parts_graded
  python scripts/grade_tarn.py assets/models-src/tarn/full2 assets/models-src/tarn/full2/graded light

Run it on the light copies; cut_tarn.py takes the result.
"""
import sys, os, io, json, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, OUT = sys.argv[1:3]; PARTS = sys.argv[3:] or ['body', 'wing', 'tail']
SKIN, WING = (102, 86, 128), (112, 98, 138)          # body and tail; the wing skin is a little lighter

def lin(c): c = c/255; return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)*255
M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); WP = np.array([.9505, 1, 1.089])
def to_lab(rgb):
    x = lin(rgb) @ M.T/WP; f = np.where(x > .008856, np.cbrt(x), 7.787*x+16/116); return np.stack([116*f[..., 1]-16, 500*(f[..., 0]-f[..., 1]), 200*(f[..., 1]-f[..., 2])], -1)
def to_rgb(lab):
    fy = (lab[..., 0]+16)/116; f = np.stack([fy+lab[..., 1]/500, fy, fy-lab[..., 2]/200], -1); x = np.where(f > .2069, f**3, (f-16/116)/7.787)*WP; return srgb(x @ np.linalg.inv(M).T)
ramp = lambda x, a, b: np.clip((x-a)/(b-a), 0, 1)

os.makedirs(OUT, exist_ok=True)
for part in PARTS:
    b = open(f'{SRC}/{part}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); data = bytearray(b[28+n:])
    mt = j['materials'][0]; pbr = mt['pbrMetallicRoughness']
    def img(t):
        x = j['textures'][t['index']]; return x.get('source', x.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
    def read(i): v = j['bufferViews'][j['images'][i]['bufferView']]; s = v.get('byteOffset', 0); return np.asarray(Image.open(io.BytesIO(bytes(data[s:s+v['byteLength']]))).convert('RGB')).astype(float)
    def write(i, a, q):
        f = io.BytesIO(); Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f, 'WEBP', quality=q, method=6); d = f.getvalue()
        while len(data) % 4: data.append(0)
        j['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(d))); data.extend(d); j['images'][i].update(bufferView=len(j['bufferViews'])-1, mimeType='image/webp')
    ci, ri = img(pbr['baseColorTexture']), img(pbr['metallicRoughnessTexture'])
    lab = to_lab(read(ci))
    if part not in ('body', 'wing', 'tail'):                    # one-piece model: lift ink lines and black shadows that were painted onto bare skin
        prim = j['meshes'][0]['primitives'][0]
        def acc(i, kind, k):
            c = j['accessors'][i]; v = j['bufferViews'][c['bufferView']]; o = v.get('byteOffset', 0)+c.get('byteOffset', 0); st = v.get('byteStride', 0); d = np.dtype(kind)
            return np.ndarray((c['count'], k), d, bytes(data), o, (st or d.itemsize*k, d.itemsize)).copy()
        P = acc(prim['attributes']['POSITION'], '<f4', 3); UV = acc(prim['attributes']['TEXCOORD_0'], '<f4', 2); I = acc(prim['indices'], {5123: '<u2', 5125: '<u4'}[j['accessors'][prim['indices']]['componentType']], 1).reshape(-1, 3)
        P = P*(1/.9421); P[:, 2] -= .1671/.9421; C = P[I].mean(1); x, z, y = np.abs(C[:, 0]), C[:, 1], -C[:, 2]          # glTF: y up, z to his front
        back = -(P[I].mean(1)[:, 2])
        tail = (back > .078) & (z < .50); wings = (back > .035) & (x > .10) & ((z > .83) | (x > .15) & (back > .10) | (x > .17) & (z < .70))
        bare = ((z < .32) & (z > .065) & ~((z > .085) & (z < .15) & (back > .065)) | (z > .645) & (z < .845) & ~((x < .075) & (z > .78)) | (x > .11) & (z > .8)) & ~((x > .36) & (z < .75) & (back < .1)) | tail | wings
        size = lab.shape[0]; m = Image.new('L', (size, size)); dr = ImageDraw.Draw(m)
        for f in np.nonzero(bare)[0]: dr.polygon([tuple(q) for q in UV[I[f]]*size], fill=255, outline=255)
        m = m.filter(ImageFilter.MaxFilter(5)); k = np.asarray(m)/255.; base = np.median(lab[(lab[..., 1] > 8) & (lab[..., 2] < -5)], axis=0)
        low = np.clip((base[0]*.86-lab[..., 0])/(base[0]*.35), 0, 1)*k*(lab[..., 2] < 12)                     # how far too dark, gold left alone
        soft = lab.copy(); soft[..., 0] = np.where(low > 0, base[0]*(.86-.22*low), lab[..., 0]); soft[..., 1:] = base[1:]
        w = np.clip(low*2.5, 0, 1)[..., None]; lab = lab*(1-w)+soft*w; print('[grade] lifted %.1f%% of the picture' % ((low > .1).mean()*100))
    L, A, B = lab[..., 0], lab[..., 1], lab[..., 2]
    skin = ramp(A, 3, 8)*ramp(-B, 0, 5) if part not in ('wing', 'tail') else np.ones_like(L)
    solid = (skin > .9) & (L > 25); med = np.median(lab[solid], axis=0); T = to_lab(np.array([[WING if part == 'wing' else SKIN]], float))[0, 0]
    new = np.stack([L*(T[0]/med[0]), T[1]+(A-med[1])*.6, T[2]+(B-med[2])*.6], -1); ink = ramp(L, 8, 24)[..., None]
    new[..., 1:] = new[..., 1:]*ink+lab[..., 1:]*(1-ink); k = skin[..., None]; write(ci, to_rgb(lab*(1-k)+new*k), 92)
    orm = read(ri)
    if orm.shape[:2] != skin.shape: skin = np.asarray(Image.fromarray((skin*255).astype(np.uint8)).resize(orm.shape[1::-1]))/255.
    r0 = np.median(orm[..., 1]); orm[..., 1] = np.maximum(orm[..., 1], np.where(skin > .3, 165, 140)); orm[..., 2] *= 1-skin; write(ri, orm, 90)
    while len(data) % 4: data.append(0)
    j['buffers'][0]['byteLength'] = len(data); js = json.dumps(j).encode(); js += b' '*(-len(js) % 4)
    open(f'{OUT}/{part}.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(js)+len(data))+struct.pack('<I4s', len(js), b'JSON')+js+struct.pack('<I4s', len(data), b'BIN\0')+bytes(data))
    print('[grade]', part, 'skin was', to_rgb(med[None])[0].round(), 'share %.2f' % solid.mean(), 'median roughness was', r0/255)
