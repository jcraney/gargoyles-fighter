"""Bruiser: a gargoyle who fights with his weight. Rolls from foot to foot, swings from the hips, leads with the belly, and laughs about it.
Run inside rig_tarn.py after movement.py.
"""
use('gargoyle')
MITT = dict(pole=(.9, .4, -.4), f=(-.3, -.75, .55), n=(-.8, -.1, -.3))
R_ = dict(pt=(0, 0), hp=(0, .03, -.11), hr=(8, 0, -8), cr=(20, 0, -10), dr=(12, 0, 0), fl=.8, fr=.8, la=la('w', (.17, -.215, .70), **MITT), ra=ra('w', (.18, -.185, .69), **MITT), lf=ft('w', (.15, -.12, .025), (14, 0, 14), (.35, -1, 0)), rf=ft('w', (-.15, .08, .025), (18, 0, -28), (-.35, -1, 0)))
def b_(**k): return {**R_, **k}
def roll_(u):
    a, d = sin(u), sin(2*u)
    return b_(hp=(.030*a, .03, -.11-.012*cos(2*u)), hr=(8, 5*a, -8), cr=(20+3*d, -4*a, -10+6*a), dr=(12, 3*a, 2*a), la=la('w', (.17+.01*d, -.215-.03*a, .70+.025*sin(u+.1)), **MITT), ra=ra('w', (.18+.01*d, -.185+.03*a, .69-.025*sin(u+.1)), **MITT))
BB = roll_(0)
def lumber(sign):
    k = walk(sign)
    def fn(u): q = k(u); m = roll_(u); return {**q, 'hp': (.026*sin(u), .01, q['hp'][2]-.035), 'hr': (9, 6*sin(u), -8+8*sin(u)), 'cr': (20, -5*sin(u), -8-9*sin(u)), 'dr': (10, 0, 0), 'fl': .8, 'fr': .8, 'la': m['la'], 'ra': m['ra']}
    return fn
HAY = dict(pole=(1, .1, .3), f=(-.7, -.7, .1), n=(-.2, .1, -1)); BACKH = dict(pole=(.8, 1, 0), f=(.3, -.5, .3), n=(-.3, -.2, -.9)); STEPIN = dict(lf=ft('w', (.13, -.21, .025), (6, 0, 8)))
# haymakers from both sides
H0_ = b_(hp=(.035, .02, -.12), hr=(6, 6, 24), cr=(10, 8, 50), la=la('w', (.33, .06, .78), **BACKH), fl=1)
H1_ = b_(hp=(-.01, -.09, -.10), hr=(12, -3, -26), cr=(22, -6, -54), dr=(8, 0, 6), fl=1, la=la('w', (-.06, -.37, .80), **HAY), **STEPIN)
J0_ = b_(hp=(-.035, -.01, -.12), hr=(6, -6, -40), cr=(10, -8, -70), ra=ra('w', (.34, .05, .80), **BACKH), fr=1)
J1_ = b_(hp=(.01, -.11, -.10), hr=(12, 3, 26), cr=(22, 6, 56), dr=(8, 0, -6), fr=1, ra=ra('w', (-.06, -.38, .80), **HAY), lf=STEPIN['lf'], rf=ft('w', (-.13, .06, .025), (46, 0, -6)))
# headbutt with both hands on them, then the belly: he leans back and the whole of him bounces them away
HOLD_ = dict(pole=(.9, .2, -.4), f=(-.4, -.8, .2), n=(-1, 0, 0))
N0 = b_(hp=(0, .03, -.08), hr=(-6, 0, 0), cr=(-14, 0, 0), dr=(-20, 0, 0), la=la('w', (.12, -.33, .80), **HOLD_), ra=ra('w', (.12, -.33, .80), **HOLD_))
N1 = {**N0, 'hp': (0, -.11, -.09), 'hr': (22, 0, 0), 'cr': (42, 0, 0), 'dr': (50, 0, 0), 'la': la('w', (.14, -.25, .68), **HOLD_), 'ra': ra('w', (.14, -.25, .68), **HOLD_), **STEPIN}
OUT_ = dict(pole=(.7, .9, 0), f=(.6, -.3, .5), n=(0, -.6, -.6))
Y0 = b_(hp=(0, .07, -.16), hr=(20, 0, 0), cr=(40, 0, 0), dr=(4, 0, 0), la=la('w', (.26, .02, .56), **OUT_), ra=ra('w', (.26, .02, .56), **OUT_))
Y1 = b_(hp=(0, -.19, .0), hr=(-24, 0, 0), cr=(-34, 0, 0), dr=(16, 0, 0), la=la('w', (.36, .06, .78), **OUT_), ra=ra('w', (.36, .06, .78), **OUT_), lf=ft('w', (.13, -.20, .025), (26, 0, 8)), rf=ft('w', (-.14, .0, .025), (46, 0, -18)))
# both fists over the head and down
OVER = dict(pole=(1, .1, .3), f=(-.1, .4, 1), n=(-1, 0, 0)); UNDER = dict(pole=(1, .1, .2), f=(-.1, -.8, -.5), n=(-1, 0, 0))
Z0 = b_(hp=(0, .0, -.05), hr=(-8, 0, 0), cr=(-24, 0, 0), dr=(0, 0, 0), fl=1, fr=1, la=la('w', (.03, -.02, 1.12), **OVER), ra=ra('w', (.03, -.02, 1.12), **OVER))
Z1 = b_(hp=(0, -.11, -.18), hr=(26, 0, 0), cr=(52, 0, 0), dr=(12, 0, 0), fl=1, fr=1, la=la('w', (.03, -.42, .52), **UNDER), ra=ra('w', (.03, -.42, .52), **UNDER), **STEPIN)
WALLP = dict(pole=(.8, -.4, -.8), f=(-.4, -.1, 1), n=(.1, 1, 0))
WALLB = b_(hp=(0, .05, -.15), hr=(8, 0, 0), cr=(32, 0, 0), dr=(24, 0, 0), fl=1, fr=1, la=la('w', (.03, -.26, .84), **WALLP), ra=ra('w', (.04, -.23, .82), **WALLP))
# taunt: two slaps on the belly, then both hands: come on
SLAPO = dict(pole=(1, .4, -.2), f=(-.7, -.5, 0), n=(-.4, .9, 0)); WIDEF = dict(lf=ft('w', (.16, -.08, .025), (10, 0, 16)), rf=ft('w', (-.16, .04, .025), (12, 0, -26)))
Q0 = b_(hp=(0, -.03, -.06), hr=(-8, 0, 0), cr=(-6, 0, 0), dr=(8, 0, 0), fl=0, fr=0, la=la('c', (.24, -.18, .60), **SLAPO), ra=ra('c', (.24, -.18, .60), **SLAPO), **WIDEF)
Q1_ = {**Q0, 'hp': (0, -.045, -.07), 'cr': (-2, 0, 0), 'la': la('c', (.11, -.18, .56), **SLAPO), 'ra': ra('c', (.11, -.18, .56), **SLAPO)}
CMON = dict(pole=(.8, .5, -.7), n=(0, .3, 1))
Q2_ = b_(hp=(0, .0, -.08), hr=(2, 0, 0), cr=(4, 0, 0), dr=(4, 0, 0), fl=0, fr=0, la=la('c', (.20, -.32, .66), f=(-.1, -1, .2), **CMON), ra=ra('c', (.20, -.32, .66), f=(-.1, -1, .2), **CMON), **WIDEF)
Q3_ = {**Q2_, 'fl': .8, 'fr': .8, 'dr': (-6, 0, 0), 'la': la('c', (.18, -.24, .74), f=(-.1, -.3, 1), **CMON), 'ra': ra('c', (.18, -.24, .74), f=(-.1, -.3, 1), **CMON)}
FISTS = dict(pole=(1, .2, -.1), f=(-.1, .1, 1), n=(-1, 0, 0))
X_ = b_(hp=(.03, 0, -.05), hr=(-4, 5, 0), cr=(-10, 6, 0), dr=(-10, 4, 0), fl=1, fr=1, la=la('c', (.22, -.04, 1.02), **FISTS), ra=ra('c', (.22, -.04, 1.02), **FISTS), **WIDEF)
XX_ = {**X_, 'hp': (-.03, 0, -.10), 'hr': (0, -5, 0), 'cr': (-4, -6, 0), 'dr': (6, -4, 0)}
rebase(SS, BB)
def side_(sg): return [(0, BB, 's'), (.10, b_(hp=(sg*.06, .03, -.15), hr=(10, sg*10, -8)), 's'), (.2, BB, 's')]
CLIPS.update({
    'stance': (2.0, True, roll_), 'walk_fwd': (.74, True, lumber(1)), 'walk_back': (.82, True, lumber(-1)), 'step_l': (.2, False, side_(1)), 'step_r': (.2, False, side_(-1)),
    'l1': (.32, False, [(0, BB, 's'), (.04, H0_, 's'), (.09, H1_, 'i'), (.16, {**H1_, 'cr': (24, -6, -64)}, 's'), (.32, BB, 's')]),
    'l2': (.34, False, [(0, BB, 's'), (.04, J0_, 's'), (.09, J1_, 'i'), (.17, {**J1_, 'cr': (24, 6, 66)}, 's'), (.34, BB, 's')]),
    'l3': (.5, False, [(0, BB, 's'), (.06, Y0, 's'), (.13, Y1, 'i'), (.24, {**Y1, 'hp': (0, -.20, -.01)}, 's'), (.5, BB, 's')]),
    'heavy': (.7, False, [(0, BB, 's'), (.15, Z0, 's'), (.26, Z1, 'i'), (.42, {**Z1, 'hp': (0, -.11, -.195)}, 's'), (.7, BB, 's')]),
    'rush': (1.1, False, [(0, BB, 's'), (.10, F0, 's'), (.17, F1, 's'), (.24, F2, 's'), (.31, Y0, 's'), (.40, Y1, 's'), (.56, Z0, 's'), (.67, Z1, 'i'), (.84, {**Z1, 'hp': (0, -.11, -.195)}, 's'), (1.1, BB, 's')]),
    'block': (.1, False, [(0, BB, 's'), (.1, WALLB, 's')]),
    'emote': (3.9, False, [(0, BB, 's'), (.35, {**R_, 'hp': (0, .03, -.18), 'cr': (34, 0, 0)}, 's')]+[(.7+.32*i, X_ if i % 2 == 0 else XX_, 's') for i in range(8)]+[(3.3, Q0, 's'), (3.9, BB, 's')]),
    'taunt': (3.6, False, [(0, BB, 's'), (.4, Q0, 's'), (.58, Q1_, 's'), (.78, Q0, 's'), (.96, Q1_, 's'), (1.3, Q0, 's'), (1.7, Q2_, 's'), (1.95, Q3_, 's'), (2.2, Q2_, 's'), (2.45, Q3_, 's'), (2.8, Q2_, 's'), (3.6, BB, 's')]),
})
shots(BB); _slam = CLIPS['heavy']
strings(BB, k1=push_kick(BB, .34, heel=True), k2=push_kick(BB, .58, heel=True), l4=(N0, N1), l5=overhand(BB)); CLIPS['heavy'] = _slam
SHOTS.update({'stance': (0, .5), 'walk_fwd': (.1, .4), 'l1': (.04, .1), 'l2': (.04, .1), 'l3': (.06, .15), 'heavy': (.15, .27), 'rush': (.32, .42, .7), 'block': (.1,), 'emote': (1.0,), 'taunt': (.58, 1.7, 1.95)})
