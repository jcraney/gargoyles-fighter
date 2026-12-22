"""Vixen: a champion of the cage. Light on her feet, hands low because nobody can hit her; jabs to measure, elbows and body shots inside, and kicks that come from anywhere.
Confidence is the style: she smiles, drops her hands, offers her chin, and beckons.
Run inside rig_tarn.py after movement.py.
"""
use('mma')
EASY = dict(f=(-.12, -.6, .8), n=(-1, .1, -.1)); LINE = dict(pole=(.5, .1, -1), f=FWD, n=DN)
N_ = dict(pt=(0, 0), hp=(.004, .0, -.045), hr=(4, 2, -34), cr=(9, -2, -40), dr=(8, 3, -2), fl=.9, fr=1, la=la('w', (.09, -.31, .66), **EASY), ra=ra('w', (.055, -.155, .74), **EASY), lf=ft('w', (.06, -.15, .025), (12, 0, -8)), rf=ft('w', (-.085, .13, .025), (28, 0, -48)))
def n_(**k): return {**N_, **k}
def bounce(u):
    """Two light hops a round, hips first and the hands floating after them."""
    a, h_ = sin(u), .5-.5*cos(2*u)
    return n_(hp=(.004+.020*a, -.004+.008*sin(2*u), -.055+.020*h_), hr=(4, 2+4*a, -34+4*a), cr=(9, -2-3*a, -40+4*sin(u-.1)), dr=(8, 3-3*a, -2), la=la('w', (.09+.01*a, -.31+.014*sin(2*u-.1), .66+.022*sin(2*u-.25)), **EASY), ra=ra('w', (.055, -.155, .74+.012*sin(2*u-.35)), **EASY), lf=ft('w', (.06, -.15, .025+.010*h_), (12+10*h_, 0, -8)), rf=ft('w', (-.085, .13, .025+.006*h_), (28+8*h_, 0, -48)))
NN = bounce(0)
def glide_(sign):
    f_ = walk(sign)
    def fn(u): q = f_(u); b = bounce(u); return {**b, 'hp': (b['hp'][0]*.5, -.015*sign, b['hp'][2]-.004), 'lf': q['lf'], 'rf': q['rf']}
    return fn
STP = dict(lf=ft('w', (.06, -.23, .025), (4, 0, -8))); DRV = ft('w', (-.085, .07, .025), (52, 0, 2)); COV = ra('w', (.05, -.13, .80), **EASY)
JV = n_(hp=(0, -.06, -.048), hr=(4, 0, -50), cr=(7, 2, -74), la=la('w', (.0, -.46, .82), **LINE), ra=COV, **STP)
CV0 = n_(hp=(0, -.03, -.055), hr=(4, 0, -36), cr=(8, 2, -56), ra=COV, **STP)
CV = n_(hp=(.005, -.10, -.052), hr=(6, 0, 28), cr=(10, -3, 56), ra=ra('w', (-.01, -.47, .81), **LINE), la=la('w', (.07, -.15, .80), **EASY), lf=STP['lf'], rf=DRV)
EV0 = n_(hp=(0, -.05, -.05), cr=(6, -4, -50), ra=ra('w', (.13, -.05, .84), pole=(1, .3, .1), f=(-.3, -.9, .2), n=DN), **STP)
EV = n_(hp=(.01, -.11, -.045), hr=(5, 0, 40), cr=(8, -5, 70), ra=ra('w', (-.02, -.18, .85), pole=(0, -1, .1), f=(-.95, .3, .1), n=DN), la=la('w', (.09, -.14, .80), **EASY), lf=STP['lf'], rf=DRV)
SHELLV = dict(pole=(.6, -.3, -1), f=(-.2, .1, 1), n=(-.2, 1, 0))
SHV = n_(hp=(0, .04, -.08), hr=(4, -4, -24), cr=(20, -6, -26), dr=(22, -4, 0), la=la('w', (.05, -.20, .86), **SHELLV), ra=ra('w', (.05, -.17, .86), **SHELLV))
# taunt: hands down and wide, shoulders loose, a finger on the chin, a shake of the head, then: come here
ST_ = dict(lf=ft('w', (.075, -.12, .025), (6, 0, 8)), rf=ft('w', (-.075, .05, .025), (10, 0, -30))); LOOSEV = dict(pole=(.6, .8, -.1), f=(.2, -.5, -.8), n=(-.3, -.8, .3))
T_0 = {**n_(hp=(-.03, .0, -.025), hr=(0, -6, -14), cr=(-3, 6, -14), dr=(-2, 5, 2), la=la('c', (.23, -.12, .60), **LOOSEV), ra=ra('c', (.23, -.10, .60), **LOOSEV), **ST_), 'fl': .15, 'fr': .15}
def sway_(s_): return {**T_0, 'hp': (.034*s_, 0, -.03), 'hr': (0, 7*s_, -14+4*s_), 'cr': (-3, -9*s_, -14-6*s_), 'dr': (-2, 7*s_, 5*s_)}
T_1 = {**T_0, 'hp': (0, -.05, -.035), 'hr': (8, 0, -10), 'cr': (16, 4, -14), 'dr': (-14, 8, 6), 'fr': .75, 'ra': ra('w', (.045, -.215, .845), pole=(.9, .2, -.6), f=(-.7, .3, .6), n=(-.3, .9, 0)), 'la': la('w', (.15, .02, .55), pole=(1, .7, 0), f=(-.6, -.5, -.4), n=(-.7, .3, .2))}
def no_(s_): return {**T_1, 'dr': (-12, 6, 6+15*s_)}
T_2 = {**T_0, 'cr': (0, 3, -26), 'dr': (2, 5, 8), 'la': la('w', (.07, -.40, .72), pole=(.7, .3, -.8), f=(0, -1, .1), n=(0, .2, 1)), 'fl': .1}
T_3 = {**T_2, 'fl': .75, 'la': la('w', (.07, -.35, .77), pole=(.7, .3, -.8), f=(0, -.4, 1), n=(0, .8, .5))}
# won: a spin on the ball of the foot with the arms out like a folk dancer's, and a bow
DNC = dict(pole=(.3, 1, -.3), f=(.9, -.2, .4), n=(0, -.6, -.8))
E_0 = {**n_(hp=(0, 0, -.01), hr=(-2, 0, 0), cr=(-6, 0, 0), dr=(-6, 0, 0), la=la('c', (.33, -.05, .90), **DNC), ra=ra('c', (.33, -.05, .90), **DNC), lf=ft('w', (.05, -.05, .025), (34, 0, 10)), rf=ft('w', (-.05, .02, .025), (34, 0, -10))), 'fl': .1, 'fr': .1}
def about(p, a):
    """The whole pose, feet and all, turned about the spot."""
    s_, c_ = math.sin(math.radians(a)), math.cos(math.radians(a)); t = lambda v: (v[0]*c_-v[1]*s_, v[0]*s_+v[1]*c_, v[2])
    return {**p, **{n: (p[n][0], p[n][1], p[n][2]+a) for n in ('hr', 'cr', 'dr')}, 'hp': t(p['hp']), **{n: (p[n][0], t(p[n][1]), (p[n][2][0], p[n][2][1], p[n][2][2]+a), t(p[n][3])) for n in ('lf', 'rf')}}
SPN = {**E_0, 'dr': (-6, 0, 20), 'lf': ft('w', (.02, -.02, .025), (40, 0, 10)), 'rf': ft('k', (-.06, .05, .30), (50, 0, 0), (-.3, -1, .4))}
BOW = {**E_0, 'hp': (0, .06, -.05), 'hr': (30, 0, 0), 'cr': (52, 0, 0), 'dr': (54, 0, 0), 'la': la('w', (.24, .06, .62), pole=(.4, 1, 0), f=(.8, .3, .2), n=(0, -.4, -.9)), 'ra': ra('w', (-.02, -.19, .64), pole=(1, .2, -.4), f=(-.9, -.2, 0), n=(0, .9, -.3)), 'lf': ft('w', (.06, -.13, .025), (0, 0, 4)), 'rf': ft('w', (-.06, .08, .025), (20, 0, -20))}
FIN = about(T_0, 360)
rebase(MM, NN)
def off_(sg): return [(0, NN, 's'), (.10, n_(hp=(sg*.055, 0, -.085), hr=(6, sg*9, -34), cr=(12, -sg*5, -40)), 's'), (.2, NN, 's')]
CLIPS.update({
    'stance': (1.3, True, bounce), 'walk_fwd': (.54, True, glide_(1)), 'walk_back': (.58, True, glide_(-1)), 'step_l': (.2, False, off_(1)), 'step_r': (.2, False, off_(-1)),
    'l1': (.32, False, [(0, NN, 's'), (.075, JV, 'i'), (.13, {**JV, 'cr': (7, 2, -79)}, 's'), (.32, NN, 's')]), 'l2': (.34, False, hand_clip(NN, CV0, CV, .085, .34)),
    'l3': (.5, False, [(t*.5/.49, p, e) for t, p, e in kick_clip(NN, push_kick(NN, .84), .13, .49, .05)]),
    'block': (.1, False, [(0, NN, 's'), (.1, SHV, 's')]),
    'taunt': (4.6, False, [(0, NN, 's'), (.4, T_0, 's'), (.75, sway_(1), 's'), (1.1, sway_(-1), 's'), (1.45, sway_(1), 's'), (1.95, T_1, 's'), (2.25, no_(1), 's'), (2.5, no_(-1), 's'), (2.75, no_(1), 's'), (3.1, T_2, 's'), (3.35, T_3, 's'), (3.6, T_2, 's'), (3.85, T_3, 's'), (4.6, NN, 's')]),
    'emote': (4.4, False, [(0, NN, 's'), (.35, {**E_0, 'hp': (0, 0, -.07)}, 's')]+[(.7+.3*i, about(SPN, 120*i), 's') for i in range(4)]+[(2.0, about(E_0, 360), 's'), (2.5, about(BOW, 360), 's'), (3.0, about({**BOW, 'dr': (56, 0, 0)}, 360), 's'), (3.6, FIN, 's'), (4.4, FIN, 's')]),
})
shots(NN)
strings(NN, k1=round_kick(NN, .26), k2=round_kick(NN, .72, 8), heavy=heel_kick(NN, .84), l4=body_hook(NN), l5=(EV0, EV))
SHOTS.update({'stance': (0, .3), 'walk_fwd': (.1,), 'l1': (.08,), 'l2': (.04, .1), 'l3': (.09, .14), 'heavy': (.1, .18, .25, .36), 'block': (.1,), 'taunt': (.75, 1.95, 3.1, 3.35), 'emote': (.7, 1.0, 2.7)})
