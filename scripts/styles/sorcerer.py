"""Sorcerer: hardly touches the ground, or the enemy. Weightless on pointed toes, wide sweeping hands; the magic does the hitting.
Run inside rig_tarn.py after movement.py.
"""
SOFT = dict(pole=(.7, .7, -.2), f=(.25, -.7, .5), n=(-.1, -.6, -.8)); PUSH = dict(pole=(.8, 0, -.6), f=(-.1, -.4, 1), n=FWD)
def air_feet(u): return dict(pt=(.8, .9), lf=ft('h', (.05, -.03, .115+.006*sin(u)), (45, 0, 4)), rf=ft('h', (-.055, .06, .165-.006*sin(u)), (60, 0, -6)))
E0 = dict(hp=(0, .0, .05), hr=(2, 0, -12), cr=(-2, 0, -16), dr=(4, 0, -2), fl=.1, fr=.1, la=la('w', (.21, -.24, .62), **SOFT), ra=ra('w', (.25, -.10, .56), **SOFT), **air_feet(0))
def e(**k): return {**E0, **k}
def float_(u):
    a, b = sin(u), sin(u-.15)
    return e(hp=(.008*sin(u+.25), 0, .05+.014*a), cr=(-2+2*b, 1.5*a, -16), dr=(4-2*b, 3*b, -2), la=la('w', (.21+.02*b, -.24, .62+.03*b), **SOFT), ra=ra('w', (.25+.02*sin(u-.3), -.10, .56+.03*sin(u-.3)), **SOFT), **air_feet(u))
EE = float_(0)
def drift(sign): return lambda u: {**float_(u), 'hr': (16*sign, 0, -12), 'cr': (12*sign, 2*sin(u), -14), 'dr': (-4*sign, 0, 0)}
PALM = e(hp=(0, -.05, .05), hr=(6, 0, -30), cr=(6, 0, -56), la=la('w', (.0, -.44, .80), **PUSH), fl=-.1)
SWP0 = e(hr=(0, 0, 24), cr=(-4, 0, 50), la=la('w', (-.14, -.20, .84), pole=(.8, -.2, 0), f=(-.7, -.2, .4), n=(.2, .8, -.4)))
SWP1 = e(hp=(0, -.05, .05), hr=(4, 0, -34), cr=(2, 0, -60), la=la('w', (.22, -.40, .80), pole=(.5, .5, -.6), f=(.7, -.6, .3), n=(.3, -.8, -.4)))
SCP = dict(pole=(.8, .6, -.2), f=(-.1, -.9, -.1), n=(0, -.3, 1)); RAI = dict(pole=(.9, .1, -.3), f=(.1, -.2, 1), n=(0, -.4, 1)); CLP = dict(pole=(.9, 0, -.2), f=(-.2, -.9, .4), n=(-1, 0, 0))
RI0 = e(hp=(0, .0, .0), hr=(8, 0, 0), cr=(20, 0, 0), dr=(14, 0, 0), la=la('w', (.13, -.26, .44), **SCP), ra=ra('w', (.13, -.26, .44), **SCP))
RI1 = e(hp=(0, -.03, .12), hr=(-6, 0, 0), cr=(-16, 0, 0), dr=(-6, 0, 0), la=la('w', (.17, -.28, 1.05), **RAI), ra=ra('w', (.17, -.28, 1.05), **RAI))
CP0 = e(hp=(0, .02, .10), cr=(-20, 0, 0), dr=(-10, 0, 0), la=la('c', (.33, .0, .98), **SPREAD), ra=ra('c', (.33, .0, .98), **SPREAD))
CP1 = e(hp=(0, -.06, .04), hr=(12, 0, 0), cr=(24, 0, 0), dr=(6, 0, 0), la=la('w', (.03, -.42, .78), **CLP), ra=ra('w', (.03, -.42, .78), **CLP))
SWOOP = e(hp=(0, -.10, .05), hr=(44, 0, 0), cr=(50, 0, 0), dr=(0, 0, 0), la=la('c', (.30, .12, .70), **TRAIL), ra=ra('c', (.30, .12, .70), **TRAIL))
AWAY = e(hp=(0, .03, .05), hr=(-6, 0, -20), cr=(-10, 0, -34), dr=(10, 0, 0), la=la('w', (.03, -.38, .78), **PUSH), ra=ra('w', (.24, .02, .74), **SOFT))
PRESS = dict(pole=(.8, .2, .2), f=(-.1, -1, .1), n=DN); DW = {**AIR, 'cr': (30, 0, 0), 'fl': -.1, 'fr': -.1, 'la': la('c', (.06, -.36, .70), **PRESS), 'ra': ra('c', (.06, -.36, .70), **PRESS)}
SKY = dict(pole=(.4, 1, -.5), f=(.7, -.1, .7), n=(-.2, -.4, .9)); TRI = e(hp=(0, 0, .13), cr=(-14, 0, 0), dr=(-14, 0, 0), la=la('c', (.30, -.06, .96), **SKY), ra=ra('c', (.30, -.06, .96), **SKY))
BOW = e(hp=(0, .03, .03), hr=(30, 0, 0), cr=(52, 0, 0), dr=(40, 0, 0), la=la('w', (.02, -.16, .60), pole=(.9, .2, 0), f=(-1, -.2, 0), n=(0, .9, -.3)), ra=ra('w', (.30, .06, .66), pole=(.6, .8, 0), f=(.8, .2, .2), n=(0, -.6, -.6)))
def surge(u): return {**SWOOP, 'hp': (0, -.06, .06+.01*sin(u))}
def step(sg): return [(0, EE, 's'), (.09, e(hp=(sg*.05, 0, .07), hr=(2, sg*18, -12), cr=(-2, sg*14, -16)), 'o'), (.2, EE, 's')]
CLIPS.update({
    'stance': (3.4, True, float_), 'walk_fwd': (2.0, True, drift(1)), 'walk_back': (2.0, True, drift(-1)), 'run': (2.0, True, surge), 'step_l': (.2, False, step(1)), 'step_r': (.2, False, step(-1)), 'dash': (.18, False, [(0, EE, 's'), (.07, SWOOP, 'o'), (.18, SWOOP, 's')]),
    'l1': (.32, False, [(0, EE, 's'), (.07, PALM, 'i'), (.14, PALM, 's'), (.32, EE, 's')]), 'l2': (.34, False, [(0, EE, 's'), (.035, SWP0, 's'), (.09, SWP1, 'i'), (.17, SWP1, 's'), (.34, EE, 's')]),
    'l3': (.5, False, [(0, EE, 's'), (.06, RI0, 'o'), (.13, RI1, 'i'), (.26, RI1, 's'), (.5, EE, 's')]), 'heavy': (.7, False, [(0, EE, 's'), (.17, CP0, 's'), (.25, CP1, 'i'), (.38, CP1, 's'), (.7, EE, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.09, DW, 'o'), (.32, DW, 's'), (.44, AIR, 's')]), 'rush': (1.1, False, [(0, EE, 's'), (.18, CP0, 's'), (.30, SWOOP, 'o'), (.50, SWOOP, 's'), (.62, CP1, 'i'), (.80, CP1, 's'), (1.1, EE, 's')]),
    'block': (.1, False, [(0, EE, 's'), (.1, AWAY, 'o')]), 'hit': (.4, False, [(0, EE, 's'), (.06, HIT, 'o'), (.16, HIT, 's'), (.4, EE, 's')]), 'getup': (.45, False, [(0, DOWN, 's'), (.24, {**E0, 'hr': (-30, 0, 0), 'cr': (-20, 0, 0), 'hp': (0, 0, -.12)}, 's'), (.45, EE, 's')]),
    'emote': (4.2, False, [(0, EE, 's'), (.6, BOW, 's'), (1.3, BOW, 's'), (2.0, TRI, 's'), (3.4, {**TRI, 'hp': (0, 0, .15)}, 's'), (4.2, EE, 's')]),
})
shots(EE)
CLIPS['cast'] = (.62, False, [(0, EE, 's'), (.13, {**CP0, 'hp': (0, .02, .07)}, 's'), (.2, {**CP1, 'la': la('w', (.06, -.42, .80), **PUSH), 'ra': ra('w', (.06, -.42, .80), **PUSH)}, 'i'), (.40, {**CP1, 'la': la('w', (.06, -.42, .80), **PUSH), 'ra': ra('w', (.06, -.42, .80), **PUSH)}, 's'), (.62, EE, 's')])
SHOTS.update({'l1': (.09,), 'l2': (.035, .12), 'l3': (.06, .2), 'heavy': (.17, .3), 'air_attack': (.2,), 'rush': (.4, .7), 'block': (.1,), 'emote': (.9, 2.6), 'run': (0,), 'walk_fwd': (.1,)})
strings(CLIPS['l1'][2][0][1])
