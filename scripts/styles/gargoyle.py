"""The gargoyle way of fighting: hunched and wide, open claws, raking swipes, a double hammer fist swung up from the ground, a charge on all fours.
Run inside rig_tarn.py after movement.py. Timing follows MOVES in src/app/game/fighter.ts.
"""
LOW = dict(pole=(.9, .5, -.5), f=(-.22, -.62, .75), n=(-.35, -.75, -.5))
S = dict(pt=(0, 0), hp=(0, .035, -.115), hr=(16, 0, -14), cr=(38, 0, -18), dr=(12, 0, -2), fl=.22, fr=.22,
         la=la('w', (.225, -.30, .70), **LOW), ra=ra('w', (.25, -.19, .66), **LOW), lf=ft('w', (.115, -.14, .025), (14, 0, 6), (.3, -1, 0)), rf=ft('w', (-.125, .12, .025), (24, 0, -34), (-.2, -1, 0)))
def s(**k): return {**S, **k}
def prowling(u):
    b, w = sin(2*u), sin(u)
    return s(hp=(.012*w, .035, -.115-.008*b), hr=(16, 2*w, -14+2*w), cr=(38+2.5*b, -3*w, -18+4*w), dr=(12-2*b, 6*w, -2-4*w), fl=.22+.14*sin(2*u+.2), fr=.22+.14*sin(2*u+.6),
             la=la('w', (.225+.01*w, -.30+.015*b, .70+.018*sin(u+.1)), **LOW), ra=ra('w', (.25, -.19+.015*sin(2*u+.3), .66+.018*sin(u+.5)), **LOW))
SS = prowling(0)
def stalk(sign):
    w = walk(sign)
    def fn(u):
        k = w(u); a = .05*sin(u)
        return {**k, 'hp': (k['hp'][0], .02, k['hp'][2]-.05), 'hr': (16, *k['hr'][1:]), 'cr': (36, 3*sin(u), k['cr'][2]*.5), 'dr': (12, 0, 0), 'fl': .2, 'fr': .2, 'la': la('w', (.23, -.27-a, .68), **LOW), 'ra': ra('w', (.23, -.25+a, .68), **LOW)}
    return fn
RAKE = dict(pole=(.8, .2, .2), f=(-.35, -.8, -.4), n=(-.8, -.1, -.5))
# a straight jab with stiff fingers, claws first
J = s(hp=(0, -.055, -.10), hr=(16, 0, -34), cr=(30, 2, -58), dr=(10, 0, -2), fl=.05, la=la('w', (.0, -.45, .77), pole=(.5, .3, -1), f=FWD, n=DN), ra=ra('w', (.17, -.10, .68), **LOW), lf=ft('w', (.09, -.22, .025), (4, 0, 0)))
# the rear claws tear across from high outside to low inside
C0 = s(hp=(-.01, -.01, -.10), hr=(10, 0, -34), cr=(16, -6, -56), dr=(8, 0, -6), fr=0, ra=ra('w', (.31, .06, .93), pole=(.8, .6, 0), f=(.2, 0, 1), n=(0, -1, .1)))
C1 = s(hp=(.01, -.08, -.115), hr=(18, 0, 22), cr=(34, 6, 40), dr=(12, 0, 4), fr=.1, ra=ra('w', (.03, -.38, .72), **RAKE), la=la('w', (.22, -.10, .60), **LOW), lf=ft('w', (.09, -.21, .025), (4, 0, 8)), rf=ft('w', (-.11, .06, .025), (44, 0, 0)))
C2 = {**C1, 'hr': (22, 0, 34), 'cr': (44, 8, 62), 'ra': ra('w', (-.15, -.24, .44), **RAKE)}
# both sets of claws, uncrossing: a scissor scratch that throws them back
XC = dict(pole=(.7, -.2, -.5), f=(-.6, -.6, .4), n=(-.2, .5, -.7)); XO = dict(pole=(.6, .6, 0), f=(.7, -.6, .3), n=(.4, -.5, -.7))
X0 = s(hp=(0, -.0, -.15), hr=(22, 0, 0), cr=(48, 0, 0), dr=(-6, 0, 0), fl=.05, fr=.05, la=la('w', (-.07, -.24, .60), **XC), ra=ra('w', (-.05, -.28, .54), **XC))
X1 = s(hp=(0, -.10, -.055), hr=(4, 0, 0), cr=(6, 0, 0), dr=(6, 0, 0), fl=0, fr=0, la=la('w', (.17, -.42, .86), **XO), ra=ra('w', (.17, -.42, .82), **XO), lf=ft('w', (.10, -.21, .025), (6, 0, 6)), rf=ft('w', (-.11, .02, .025), (48, 0, -8)))
X2 = {**X1, 'cr': (-8, 0, 0), 'la': la('w', (.36, -.20, .92), **XO), 'ra': ra('w', (.36, -.20, .88), **XO)}
# double hammer fist: hands locked low beside the knee, the whole body unfolds and swings them up under the jaw
LOCK = dict(pole=(.8, .1, -.3), f=(-.2, -.75, -.5), n=(-1, 0, 0)); LUP = dict(pole=(.9, -.2, .2), f=(-.2, -.45, .9), n=(-1, 0, 0))
D0 = s(hp=(-.02, .06, -.22), hr=(34, -6, -20), cr=(66, -10, -36), dr=(16, 0, -4), fl=1, fr=1, la=la('w', (-.06, -.12, .28), **LOCK), ra=ra('w', (.11, -.12, .28), **LOCK))
D1 = s(pt=(.3, .3), hp=(0, -.09, .01), hr=(-4, 0, 4), cr=(-6, 0, 8), dr=(-4, 0, 0), fl=1, fr=1, la=la('w', (.03, -.42, .80), **LUP), ra=ra('w', (.03, -.42, .80), **LUP), lf=ft('w', (.09, -.19, .025), (22, 0, 6)), rf=ft('w', (-.10, .0, .025), (52, 0, -6)))
D2 = {**D1, 'hp': (0, -.08, .035), 'hr': (-12, 0, 8), 'cr': (-28, 0, 14), 'dr': (-26, 0, 2), 'la': la('w', (.03, -.16, 1.16), **LUP), 'ra': ra('w', (.03, -.16, 1.16), **LUP), 'lf': ft('w', (.09, -.19, .025), (40, 0, 6))}
D3 = s(hp=(0, -.02, -.08), cr=(20, 0, -8), la=la('w', (.17, -.30, .78), **LOW), ra=ra('w', (.17, -.26, .74), **LOW))
# from the air: down onto them with both claws
P0 = {**AIR, 'hr': (0, 0, 0), 'cr': (-14, 0, 0), 'dr': (10, 0, 0), 'fl': 0, 'fr': 0, 'la': la('c', (.24, -.04, 1.04), **SPREAD), 'ra': ra('c', (.24, -.04, 1.04), **SPREAD), 'lf': ft('h', (.10, -.13, .36), (40, 0, 0), (.4, -1, .6)), 'rf': ft('h', (-.10, -.09, .33), (45, 0, 0), (-.4, -1, .6))}
P1 = {**P0, 'hp': (0, -.04, 0), 'hr': (26, 0, 0), 'cr': (48, 0, 0), 'dr': (14, 0, 0), 'la': la('c', (.04, -.30, .82), **RAKE), 'ra': ra('c', (.06, -.32, .76), **RAKE), 'lf': ft('h', (.10, -.24, .34), (10, 0, 0), (.4, -1, .6)), 'rf': ft('h', (-.10, -.20, .30), (15, 0, 0), (-.4, -1, .6))}
# the charge: drop to all fours, two bounds, then up into them claws first
F0, F1, F2 = run4(.62), run4(.1), run4(.5)
M0 = {**P1, 'pt': (.5, .5), 'hp': (0, -.08, .02), 'hr': (34, 0, 0), 'cr': (40, 0, 0), 'dr': (0, 0, 0), 'fl': 0, 'fr': 0, 'la': la('c', (.16, -.24, 1.02), pole=(.8, .3, .2), f=(0, -.6, .8), n=(0, -.8, -.6)), 'ra': ra('c', (.16, -.24, 1.02), pole=(.8, .3, .2), f=(0, -.6, .8), n=(0, -.8, -.6)), 'lf': ft('h', (.09, .10, .12), (60, 0, 0)), 'rf': ft('h', (-.09, .13, .12), (60, 0, 0))}
M1 = {**C2, 'hp': (0, -.08, -.09)}
SHIELD = dict(pole=(.7, -.5, -.8), f=(-.45, -.1, 1), n=(.2, .9, 0))
GUARD = s(hp=(0, .06, -.16), hr=(10, 0, -10), cr=(40, 0, -10), dr=(26, 0, 0), fl=.5, fr=.5, la=la('w', (-.02, -.25, .80), **SHIELD), ra=ra('w', (.0, -.21, .77), **SHIELD))
# victory: gather, then roar with the chest out and the claws wide
V0 = s(hp=(0, .05, -.20), hr=(30, 0, 0), cr=(64, 0, 0), dr=(40, 0, 0), fl=.8, fr=.8, la=la('c', (.08, -.18, .66), pole=(.8, .3, -.4), f=(-.5, -.4, .5), n=(-.3, .9, 0)), ra=ra('c', (.08, -.16, .63), pole=(.8, .3, -.4), f=(-.5, -.4, .5), n=(-.3, .9, 0)), **STOMP)
V1 = {**RS, 'hp': (0, -.02, -.09)}; V2 = {**RS2, 'hp': (0, -.025, -.105)}
ROAR = [(0, SS, 's'), (.45, V0, 's'), (.75, {**V0, 'hp': (0, .05, -.215)}, 's'), (.95, V1, 'o')]+[(.95+.14*(i+1), V2 if i % 2 == 0 else V1, 's') for i in range(12)]+[(3.1, V1, 's'), (3.8, SS, 's')]
def step(sg):
    return [(0, SS, 's'), (.09, s(hp=(sg*.05, .03, -.17), hr=(20, sg*10, -14), lf=ft('w', (.115+sg*.05, -.13, .025+(.03 if sg > 0 else 0)), (20, 0, 6), (.3, -1, 0)), rf=ft('w', (-.125+sg*.05, .11, .025+(.03 if sg < 0 else 0)), (28, 0, -34), (-.2, -1, 0))), 'o'), (.2, SS, 's')]
CLIPS.update({
    'stance': (2.4, True, prowling), 'walk_fwd': (.66, True, stalk(1)), 'walk_back': (.74, True, stalk(-1)), 'emote': (3.8, False, ROAR),
    'dash': (.18, False, [(0, SS, 's'), (.07, F1, 'o'), (.18, F2, 's')]), 'step_l': (.2, False, step(1)), 'step_r': (.2, False, step(-1)),
    'l1': (.32, False, [(0, SS, 's'), (.07, J, 'i'), (.14, J, 's'), (.32, SS, 's')]),
    'l2': (.34, False, [(0, SS, 's'), (.04, C0, 's'), (.09, C1, 'i'), (.16, C2, 'o'), (.34, SS, 's')]),
    'l3': (.5, False, [(0, SS, 's'), (.07, X0, 'o'), (.13, X1, 'i'), (.21, X2, 'o'), (.28, X2, 's'), (.5, SS, 's')]),
    'heavy': (.7, False, [(0, SS, 's'), (.15, D0, 's'), (.19, D0, 's'), (.26, D1, 'i'), (.34, D2, 'o'), (.42, D2, 's'), (.54, D3, 's'), (.7, SS, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.05, P0, 's'), (.11, P1, 'i'), (.32, P1, 's'), (.44, AIR, 's')]),
    'rush': (1.1, False, [(0, SS, 's'), (.10, F0, 's'), (.17, F1, 's'), (.24, F2, 's'), (.32, M0, 'o'), (.48, M0, 's'), (.58, C0, 's'), (.65, C1, 'i'), (.74, M1, 'o'), (.84, M1, 's'), (1.1, SS, 's')]),
    'block': (.1, False, [(0, SS, 's'), (.1, GUARD, 'o')]), 'hit': (.4, False, [(0, SS, 's'), (.06, HIT, 'o'), (.16, HIT, 's'), (.4, SS, 's')]),
    'getup': (.45, False, [(0, DOWN, 's'), (.24, crawl(0), 's'), (.45, SS, 's')]), 'slam': (.6, False, [(0, SLAM, 's'), (.06, {**SLAM, 'cr': (80, 0, 0), 'dr': (42, 0, 0)}, 's'), (.26, SLAM, 's'), (.6, SS, 's')]),
})
shots(SS)
SHOTS.update({'l1': (.09,), 'l2': (.05, .1, .16), 'l3': (.07, .15, .24), 'heavy': (.17, .27, .38), 'air_attack': (.06, .2), 'rush': (.1, .24, .4, .74), 'block': (.1,), 'emote': (.6, 1.2), 'walk_fwd': (.1, .4)})
# the strings: claws from both sides, a raking overhand, legs used like a big cat's
strings(SS, k1=push_kick(SS, .40), k2=round_kick(SS, .58), l4=(mirror(C0), {**mirror(C1), 'lf': C1['lf'], 'rf': SS['rf']}), l5=overhand(SS))
