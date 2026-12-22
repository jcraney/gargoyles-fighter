"""Valkyrie: how the clan's women fight. Tall and balanced on the balls of the feet, hips and shoulders turning like a dancer's, claws that slash on the way past, long legs that do the talking.
Pride in every line: the taunts borrow from the ring, where a champion makes the whole hall wait for her.
Run inside rig_tarn.py after movement.py.
"""
use('gargoyle')
CLAWF = dict(pole=(.7, .5, -.6), f=(-.15, -.8, .5), n=(-.5, -.2, -.8))
Y_ = dict(pt=(0, 0), hp=(.012, .01, -.055), hr=(4, 3, -30), cr=(8, -4, -36), dr=(6, 2, 0), fl=.2, fr=.3, la=la('w', (.10, -.255, .69), **CLAWF), ra=ra('w', (.13, -.13, .72), **CLAWF), lf=ft('w', (.05, -.16, .025), (24, 0, -6)), rf=ft('w', (-.075, .12, .025), (22, 0, -48)))
def v_(**k): return {**Y_, **k}
def prowess(u):
    a, d = sin(u), cos(2*u)
    return v_(hp=(.012+.014*a, .01, -.055-.007*d), hr=(4, 3+3*a, -30+3*a), cr=(8, -4-3*a, -36+3*sin(u-.1)), dr=(6, 2+2*a, 0), la=la('w', (.10+.012*a, -.255+.012*sin(2*u), .69+.016*sin(u+.15)), **CLAWF), ra=ra('w', (.13, -.13, .72+.014*sin(u+.45)), **CLAWF), lf=ft('w', (.05, -.16, .025), (26-4*d, 0, -6)))
VV = prowess(0)
def stalking(sign):
    """One foot in front of the other, the hips carrying it, the shoulders calm."""
    k = walk(sign)
    def line(f, x): return (f[0], (x, f[1][1], f[1][2]), f[2], f[3])
    def fn(u):
        q = k(u); m = prowess(u); s_ = sin(u)
        return {**m, 'hp': (.018*s_, -.0, q['hp'][2]+.010), 'hr': (4, 6*s_, -20+8*s_), 'cr': (7, -4*s_, -26-6*s_), 'lf': line(q['lf'], .035), 'rf': line(q['rf'], -.04)}
    return fn
FRONTV = dict(lf=ft('w', (.05, -.24, .025), (10, 0, -6))); BACKF_ = ft('w', (-.08, .06, .025), (50, 0, 4))
# claws: across and back, one hand pulling the other round
A_0 = v_(hp=(0, -.02, -.06), hr=(4, 0, 6), cr=(8, 0, 24), la=la('w', (-.12, -.22, .86), pole=(.8, -.3, 0), f=(-.8, -.2, .6), n=(-.2, .9, .2)), **FRONTV)
A_1 = v_(hp=(0, -.07, -.05), hr=(4, 0, -40), cr=(6, 0, -66), dr=(4, 0, 6), fl=.1, la=la('w', (.10, -.46, .82), pole=(.7, .4, -.4), f=(.5, -.9, 0), n=(-.2, .1, -1)), **FRONTV)
A_2 = {**A_1, 'cr': (6, 0, -76), 'la': la('w', (.24, -.38, .78), pole=(.7, .4, -.4), f=(.8, -.6, 0), n=(-.2, .1, -1))}
B_0 = v_(hp=(0, -.03, -.05), hr=(3, 0, -34), cr=(4, -6, -58), fr=.05, ra=ra('w', (.28, .04, .94), pole=(.9, .5, .1), f=(.2, -.2, 1), n=(0, -1, .1)), **FRONTV)
B_1 = v_(hp=(0, -.10, -.07), hr=(8, 0, 26), cr=(16, 5, 48), fr=.1, ra=ra('w', (.0, -.43, .74), pole=(.8, .2, .2), f=(-.4, -.9, -.2), n=(-.7, -.1, -.6)), la=la('w', (.20, -.04, .62), **CLAWF), lf=FRONTV['lf'], rf=BACKF_)
B_2 = {**B_1, 'cr': (24, 7, 66), 'ra': ra('w', (-.15, -.27, .48), pole=(.8, .2, .2), f=(-.4, -.9, -.4), n=(-.7, -.1, -.6))}
# a rising claw with the lead hand
CU0 = v_(hp=(.02, -.03, -.12), hr=(12, 6, 10), cr=(24, 8, 30), la=la('w', (.10, -.12, .44), pole=(.7, 1, -.2), f=(-.1, -.8, -.4), n=(0, -.3, -.9)), **FRONTV)
CU1 = v_(hp=(0, -.08, -.02), hr=(-2, -4, -20), cr=(-6, -6, -34), dr=(-2, 0, 4), fl=.1, la=la('w', (.02, -.40, .96), pole=(.7, .2, -.6), f=(0, -.4, .9), n=(0, .9, .3)), **FRONTV)
COVERV = dict(pole=(.7, -.3, -.8), f=(-.3, -.1, 1), n=(0, 1, 0))
GDV = v_(hp=(0, .05, -.07), hr=(2, 0, -26), cr=(10, 0, -30), dr=(14, 0, 0), fl=.4, fr=.4, la=la('w', (.02, -.26, .84), **COVERV), ra=ra('w', (.04, -.20, .78), **COVERV))
# taunt: hand on the hip, chin up, the other arm slowly wide to the crowd; a stamp and a roar; one finger: you. Won: both fists up, a full slow turn, hands on hips
HIPH = dict(pole=(1, .5, 0), f=(-.7, -.5, -.4), n=(-.6, .3, .3)); ON_HIP = la('w', (.14, -.02, .56), **HIPH); ON_HIPR = ra('w', (.14, -.02, .56), **HIPH)
PLUMB = dict(lf=ft('w', (.085, -.09, .025), (18, 0, 14)), rf=ft('w', (-.06, .03, .025), (14, 0, -22)))
P_0 = {**v_(hp=(-.045, .0, -.03), hr=(0, -8, -8), cr=(-6, 8, -6), dr=(-8, 4, 0), fl=.3, fr=.2), 'la': ON_HIP, 'ra': ra('c', (.18, -.05, .60), pole=(.5, .9, 0), f=(0, -.4, -1), n=(-1, 0, 0)), **PLUMB}
P_1 = {**P_0, 'cr': (-10, 6, 10), 'dr': (-12, 0, 30), 'fr': 0, 'ra': ra('c', (.36, -.06, .84), pole=(.3, .9, -.4), f=(1, -.3, .2), n=(0, -.6, 1))}
TIGHT = dict(pole=(.8, .3, -.4), f=(-.5, -.4, .5), n=(-.3, .9, 0)); ROAR = dict(pole=(.6, .5, -.4), f=(.5, -.5, .4), n=(-.2, -.5, .9)); FISTV = dict(pole=(1, .2, -.1), f=(-.1, .1, 1), n=(-1, 0, 0))
P_2 = {**P_0, 'pt': (0, .3), 'hp': (.02, .02, -.04), 'hr': (4, 4, 0), 'cr': (10, 0, 0), 'dr': (10, 0, 0), 'fl': 1, 'fr': 1, 'la': la('c', (.14, -.14, .72), **TIGHT), 'ra': ra('c', (.14, -.12, .70), **TIGHT), 'rf': ft('k', (-.09, -.14, .34), (40, 0, -10), (-.2, -1, .4))}
P_3 = {**P_0, 'hp': (0, -.03, -.10), 'hr': (6, 0, 0), 'cr': (4, 0, 0), 'dr': (-6, 0, 0), 'fl': 0, 'fr': 0, 'la': la('c', (.30, -.02, .60), **ROAR), 'ra': ra('c', (.30, -.02, .60), **ROAR), 'lf': ft('w', (.13, -.08, .025), (12, 0, 14)), 'rf': ft('w', (-.12, -.06, .025), (6, 0, -14))}
P_4 = {**P_0, 'cr': (0, 4, 14), 'dr': (2, -4, -4), 'fr': .75, 'ra': ra('w', (.03, -.45, .82), pole=(.6, .3, -.7), f=FWD, n=DN)}
W_0 = {**P_0, 'hp': (0, 0, -.02), 'hr': (-4, 0, 0), 'cr': (-12, 0, 0), 'dr': (-14, 0, 0), 'fl': 1, 'fr': 1, 'la': la('c', (.20, -.03, 1.05), **FISTV), 'ra': ra('c', (.20, -.03, 1.05), **FISTV)}
W_1 = {**P_0, 'la': ON_HIP, 'ra': ON_HIPR, 'cr': (-6, 4, -4), 'dr': (-8, 6, 10)}
def turned(p, a):
    """The whole pose, feet and all, turned about the spot."""
    s_, c_ = math.sin(math.radians(a)), math.cos(math.radians(a)); t = lambda v: (v[0]*c_-v[1]*s_, v[0]*s_+v[1]*c_, v[2])
    return {**p, **{n: (p[n][0], p[n][1], p[n][2]+a) for n in ('hr', 'cr', 'dr')}, 'hp': t(p['hp']), **{n: (p[n][0], t(p[n][1]), (p[n][2][0], p[n][2][1], p[n][2][2]+a), t(p[n][3])) for n in ('lf', 'rf')}}
def away(sg): return [(0, VV, 's'), (.10, v_(hp=(sg*.055, .01, -.085), hr=(6, sg*9, -30), cr=(10, -sg*6, -36)), 's'), (.2, VV, 's')]
rebase(SS, VV)
CLIPS.update({
    'stance': (2.2, True, prowess), 'walk_fwd': (.68, True, stalking(1)), 'walk_back': (.74, True, stalking(-1)), 'step_l': (.2, False, away(1)), 'step_r': (.2, False, away(-1)),
    'l1': (.32, False, [(0, VV, 's'), (.035, A_0, 's'), (.085, A_1, 'l'), (.15, A_2, 's'), (.32, VV, 's')]),
    'l2': (.34, False, [(0, VV, 's'), (.04, B_0, 's'), (.09, B_1, 'l'), (.16, B_2, 's'), (.34, VV, 's')]),
    'l3': (.5, False, [(t*.5/.49, p, e) for t, p, e in kick_clip(VV, push_kick(VV, .80), .13, .49, .05)]),
    'block': (.1, False, [(0, VV, 's'), (.1, GDV, 's')]),
    'taunt': (4.4, False, [(0, VV, 's'), (.45, P_0, 's'), (1.1, P_1, 's'), (1.6, {**P_1, 'dr': (-12, 0, 36)}, 's'), (1.95, P_2, 's'), (2.12, P_3, 'i'), (2.7, {**P_3, 'dr': (-10, 0, 0), 'hp': (0, -.03, -.09)}, 's'), (3.1, P_4, 's'), (3.7, {**P_4, 'dr': (4, -7, -6)}, 's'), (4.4, VV, 's')]),
    'emote': (4.4, False, [(0, VV, 's'), (.4, {**P_2, 'rf': PLUMB['rf'], 'pt': (0, 0)}, 's'), (.8, W_0, 's')]+[(.8+.4*i, turned({**W_0, 'hp': (0, 0, -.02-.012*(i % 2))}, 60*i), 's') for i in range(1, 7)]+[(3.7, turned(W_1, 360), 's'), (4.1, turned({**W_1, 'dr': (-8, 4, -4)}, 360), 's'), (4.4, turned(W_1, 360), 's')]),
})
shots(VV)
strings(VV, k1=side_kick(VV, .32), k2=round_kick(VV, .74, 8), heavy=heel_kick(VV, .84), l4=(CU0, CU1), l5=back_fist(VV, open_=True))
SHOTS.update({'stance': (0, .5), 'walk_fwd': (.1, .4), 'l1': (.035, .09, .15), 'l2': (.04, .1, .16), 'l3': (.09, .14), 'heavy': (.1, .18, .25, .36), 'rush': (.35, .63), 'block': (.1,), 'emote': (.9, 1.6, 4.1), 'taunt': (.5, 1.2, 1.95, 2.2, 3.2)})
