"""Repaint Tarn: flat, clean colour in the roster's style, plus the baked normal, occlusion and roughness maps.

  python scripts/paint_tarn.py assets/models-src/tarn/parts assets/models-src/tarn/maps assets/models-src/tarn/parts_hd

Tripo painted light and shadow into his colour texture. Here the soft shading is taken out (the lights in the game and the baked maps do that
job now), the skin moves to SKIN, and every surface gets its own shine. Run scripts/detail_tarn.py first; assemble_tarn.py takes the result.
"""
import sys, os, io, json, struct
import numpy as np
from PIL import Image

SRC, MAPS, OUT = sys.argv[1:4]
SKIN = (90, 80, 115)                      # dusky slate violet
SIZE = {'body': 2048, 'wing': 2048, 'tail': 1024}
KEEP_SOFT, KEEP_FINE = .16, .8            # how much of the painted light and of the fine drawing stays

def lin(c): c = c/255; return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)*255
M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); WP = np.array([.9505, 1, 1.089])
def to_lab(rgb):
    x = lin(rgb) @ M.T/WP; f = np.where(x > .008856, np.cbrt(x), 7.787*x+16/116); return np.stack([116*f[..., 1]-16, 500*(f[..., 0]-f[..., 1]), 200*(f[..., 1]-f[..., 2])], -1)
def to_rgb(lab):
    fy = (lab[..., 0]+16)/116; f = np.stack([fy+lab[..., 1]/500, fy, fy-lab[..., 2]/200], -1); x = np.where(f > .2069, f**3, (f-16/116)/7.787)*WP; return srgb(x @ np.linalg.inv(M).T)
def box(a, r):
    for ax in (0, 1):
        p = np.concatenate([np.zeros_like(np.take(a, [0], ax)), np.cumsum(np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'), ax)], ax)
        n = a.shape[ax]; a = (np.take(p, np.arange(n)+2*r+1, ax)-np.take(p, np.arange(n), ax))/(2*r+1)
    return a
def blur(a, r): return box(box(box(a, r), r), r)
def masked(a, m, r): return blur(a*m, r)/np.maximum(blur(m, r), 1e-4)       # so one material never bleeds into the next
ramp = lambda x, a, b: np.clip((x-a)/(b-a), 0, 1)

for part, n in SIZE.items():
    b = open(f'{SRC}/{part}.glb', 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+jl]); data = bytearray(b[28+jl:])
    v = j['bufferViews'][j['images'][0]['bufferView']]; s = v.get('byteOffset', 0)
    rgb = np.asarray(Image.open(io.BytesIO(data[s:s+v['byteLength']])).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float64)
    lab = to_lab(rgb); L, A, B = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.hypot(A, B); purple = np.maximum(ramp(A, 3, 9)*ramp(-B, 1, 6)*ramp(L, 2, 6), ramp(A, 6, 11)*ramp(-B, -6, -1)*ramp(26-L, 0, 6)*ramp(L, 2, 6))                # skin, down into its painted shadows
    veins = ramp(B-masked(B, purple+.02, n//120), 7, 16)*(purple < .9)*blur(purple, n//200)*ramp(L, 30, 45)*ramp(blur(purple, n//60), .5, .8)
    skin = np.clip(blur(purple, 1), 0, 1); gold = ramp(B, 14, 26)*ramp(A, 2, 8)*(1-skin); denim = ramp(L, 28, 42)*ramp(8-A, 2, 6)*ramp(-B+3, 0, 4)*(1-skin)
    r = n//40; fine = n//400 or 1
    # skin: one colour, with a hint of the old shading and all of the fine drawing
    m = skin+1e-3; soft = masked(L, m, r); small = masked(L, m, fine*3); T = to_lab(np.array([[SKIN]], float))[0, 0]
    Ls = T[0]+KEEP_SOFT*(small-soft)+KEEP_SOFT*.5*(soft-np.average(L, weights=skin))+KEEP_FINE*np.clip(L-small, -9, 7)
    wa = (A-masked(A, m, r))*.25; wb = (B-masked(B, m, r))*.25
    out = lab.copy(); new = np.stack([Ls, T[1]+wa, T[2]+wb], -1); out = out*(1-skin[..., None])+new*skin[..., None]
    # everything else: halve the big soft shadows, keep the drawing
    o = np.clip(1-skin, 0, 1)*denim+1e-3; ds = masked(L, o, r); mean = np.average(L, weights=o)
    out[..., 0] = np.where(denim*(1-skin) > .02, out[..., 0]+(denim*(1-skin))*(mean-ds)*.6, out[..., 0])
    d = denim*(1-skin); out[..., 0] -= 5*d; out[..., 1] += d*(1-out[..., 1])*.6; out[..., 2] += d*(-25-out[..., 2])*.7        # proper blue denim
    glow = np.stack([np.full_like(L, 72), np.full_like(L, 12), np.full_like(L, 42)], -1); k = (veins*.75)[..., None]; out = out*(1-k)+glow*k
    ao = np.asarray(Image.open(f'{MAPS}/{part}_ao.png').convert('L').resize((n, n), Image.LANCZOS)).astype(float)/255
    ao = np.where(ao < .02, masked(ao, (ao >= .02)*1., 12), ao)                                  # carry it past the edges of each patch
    ao = np.clip(ao/np.percentile(ao[ao > .05], 90), 0, 1); out[..., 0] *= 1-.22*(1-ao)
    col = np.clip(to_rgb(out), 0, 255).astype(np.uint8)
    fineL = np.clip((L-small)/12, -1, 1); dark = ramp(22-L, 0, 10)*(1-skin)                       # claws, horn, hair, leather straps
    rough = .52*skin+(1-skin)*(.88*denim+(1-denim)*(.42*dark+.62*(1-dark))); rough = np.clip(rough-.10*fineL*skin-.25*gold, .25, 1); metal = .55*gold*ramp(chroma, 22, 40)*(part == 'body')
    orm = (np.stack([ao, rough, metal], -1)*255).clip(0, 255).astype(np.uint8)
    nm = np.asarray(Image.open(f'{MAPS}/{part}_normal.png').convert('RGB')).copy(); nm[nm[..., 2] < 165] = (128, 128, 255)      # rays that hit the wrong side
    nrm = Image.fromarray(nm).resize((n, n), Image.LANCZOS)
    j['images'] = []; j['textures'] = []; j.setdefault('samplers', [{}])
    def add(img, name, fmt):
        f = io.BytesIO(); img.save(f, 'PNG' if fmt == 'png' else 'JPEG', **({} if fmt == 'png' else dict(quality=95, subsampling=0))); d = f.getvalue()
        while len(data) % 4: data.append(0)
        j['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(d))); data.extend(d)
        j['images'].append(dict(name=name, mimeType='image/png' if fmt == 'png' else 'image/jpeg', bufferView=len(j['bufferViews'])-1)); j['textures'].append(dict(source=len(j['images'])-1, sampler=0)); return len(j['textures'])-1
    c, o_, nn = add(Image.fromarray(col), f'tarn_{part}_basecolor', 'jpg'), add(Image.fromarray(orm), f'tarn_{part}_orm', 'png'), add(nrm, f'tarn_{part}_normal', 'png')
    for mt in j['materials']:
        mt['pbrMetallicRoughness'] = dict(baseColorTexture=dict(index=c), metallicRoughnessTexture=dict(index=o_), metallicFactor=1, roughnessFactor=1); mt['normalTexture'] = dict(index=nn); mt['occlusionTexture'] = dict(index=o_); mt['name'] = f'tarn_{part}'
    while len(data) % 4: data.append(0)
    j['buffers'][0]['byteLength'] = len(data); js = json.dumps(j).encode(); js += b' '*(-len(js) % 4); os.makedirs(OUT, exist_ok=True)
    open(f'{OUT}/{part}.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(js)+len(data))+struct.pack('<I4s', len(js), b'JSON')+js+struct.pack('<I4s', len(data), b'BIN\0')+bytes(data))
    Image.fromarray(col).save(f'{MAPS}/{part}_colour_preview.jpg'); print('[paint]', part, 'skin share %.2f' % skin.mean(), 'veins %.3f' % veins.mean())
