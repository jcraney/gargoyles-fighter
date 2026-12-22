"""Police: what every officer learns, done well. Bladed stance with open hands, palm heel, forearm, knee, the kick that opens doors, and an arm-lock to the ground.
The taunt is the badge in one hand and the sidearm in the other (the game puts both there).
Run inside rig_tarn.py after movement.py.
"""
use('tactical')
OPENP = dict(pole=(.45, .35, -1), f=(-.1, -.6, .8), n=(-.5, -.8, -.1))
D_ = dict(pt=(0, 0), hp=(0, .01, -.035), hr=(1, 0, -32), cr=(3, 0, -36), dr=(4, 0, -2), fl=.1, fr=.15, la=la('w', (.07, -.26, .69), **OPENP), ra=ra('w', (.06, -.18, .70), **OPENP), lf=ft('w', (.075, -.13, .025), (2, 0, -6)), rf=ft('w', (-.08, .11, .025), (8, 0, -48)))
def d_(**k): return {**D_, **k}
def watchful(u):
    b = cos(2*u); return d_(hp=(.006*sin(u), .01, -.035-.006*b), la=la('w', (.07, -.26, .69+.008*sin(u+.1)), **OPENP), ra=ra('w', (.06, -.18, .70+.007*sin(u+.4)), **OPENP), rf=ft('w', (-.08, .11, .025), (10-3*b, 0, -48)))
DD = watchful(0)
def shuffle(sign):
    k = walk(sign)
    def fn(u): q = k(u); return {**watchful(u), 'hp': (0, 0, -.042-.007*cos(2*u)), 'hr': (2, 0, -28+4*sin(u)), 'lf': q['lf'], 'rf': q['rf']}
    return fn
HEEL = dict(pole=(.5, .1, -1), f=(0, -.25, 1), n=FWD); AHEAD = dict(lf=ft('w', (.075, -.20, .025), (0, 0, -6))); PUSH_ = ft('w', (-.08, .06, .025), (42, 0, -10))
PL = d_(hp=(0, -.05, -.038), hr=(2, 0, -42), cr=(4, 0, -62), la=la('w', (.0, -.45, .84), **HEEL), **AHEAD)
PR0 = d_(hp=(0, -.02, -.045), cr=(4, 0, -52), ra=ra('w', (.11, -.06, .74), **HEEL), **AHEAD)
PR1 = d_(hp=(0, -.085, -.036), hr=(4, 0, 20), cr=(6, 0, 46), ra=ra('w', (-.01, -.46, .84), **HEEL), la=la('w', (.07, -.18, .74), **OPENP), lf=AHEAD['lf'], rf=PUSH_)
FA0 = d_(hp=(0, -.03, -.05), hr=(3, 0, 6), cr=(6, 0, 26), fl=1, la=la('w', (-.06, -.14, .80), pole=(.2, -1, 0), f=(-1, 0, .2), n=(0, .2, -1)), **AHEAD)
FA1 = d_(hp=(0, -.09, -.035), hr=(3, 0, -30), cr=(5, 0, -46), fl=1, la=la('w', (.02, -.27, .84), pole=(.6, -1, -.2), f=(-1, -.3, .1), n=(0, .2, -1)), **AHEAD)
HM0_ = d_(hp=(0, -.02, -.035), cr=(-2, 0, -48), fr=1, ra=ra('w', (.13, -.02, .98), pole=(1, .2, .2), f=(-.2, .1, 1), n=(-1, 0, 0)), **AHEAD)
HM1_ = d_(hp=(0, -.09, -.06), hr=(8, 0, 16), cr=(14, 0, 38), fr=1, ra=ra('w', (-.02, -.40, .80), pole=(1, .1, .1), f=(-.4, -.9, .1), n=(-.8, .2, 0)), lf=AHEAD['lf'], rf=PUSH_)
# the arrest: catch the wrist, turn under it, bring them down over the straight arm
HAN = dict(fl=.7, fr=.7); GRABW = dict(pole=(.7, .2, -.7), f=(-.3, -.9, .1), n=(-.5, 0, -.8)); PIN = dict(pole=(.8, .3, .2), f=(-.2, -.8, -.6), n=(0, .4, -.9))
AR0 = {**d_(hp=(0, -.07, -.05), hr=(6, 0, 0), cr=(8, 0, 6), la=la('w', (.05, -.43, .80), **GRABW), ra=ra('w', (.05, -.40, .74), **GRABW), **AHEAD), **HAN}
AR1 = {**d_(hp=(0, -.03, -.09), hr=(12, 0, 60), cr=(18, 0, 80), dr=(14, 0, 10), la=la('w', (.10, -.36, .66), **GRABW), ra=ra('w', (.0, -.34, .74), **GRABW), lf=ft('w', (.08, -.18, .025), (6, 0, 40)), rf=ft('w', (-.10, -.02, .025), (20, 0, 40))), **HAN}
AR2 = {**d_(hp=(0, -.03, -.22), hr=(34, 0, 70), cr=(54, 0, 84), dr=(20, 0, 6), la=la('w', (.10, -.34, .30), **PIN), ra=ra('w', (.04, -.32, .38), **PIN), lf=ft('w', (.13, -.17, .025), (4, 0, 50)), rf=ft('w', (-.12, .06, .025), (56, 0, 40))), **HAN}
SHELL = dict(pole=(.6, -.3, -1), f=(-.3, .1, 1), n=(-.2, 1, 0))
GDP = {**d_(hp=(0, .03, -.06), cr=(10, 0, -30), dr=(12, 0, 0), la=la('w', (.02, -.24, .86), **SHELL), ra=ra('w', (.03, -.19, .82), **SHELL)), 'fl': .6, 'fr': .6}
# taunt: the badge held out at arm's length, the pistol drawn beside it. Won: everything put away, jacket straight, thumbs in the belt
EASYF = dict(lf=ft('w', (.09, -.10, .025), (0, 0, 6)), rf=ft('w', (-.09, .07, .025), (4, 0, -40)))
DR0 = {**d_(hp=(0, .01, -.02), hr=(0, 0, -20), cr=(0, 0, -28), la=la('w', (.10, -.12, .56), pole=(.8, .8, -.2), f=(-.4, -.6, -.4), n=(-.7, .3, .2)), ra=ra('w', (.17, .02, .50), pole=(.6, 1, 0), f=(0, -.3, -1), n=(-1, 0, 0)), **EASYF), 'fl': .5, 'fr': .7}
DR1 = {**d_(hp=(0, .0, -.028), hr=(0, 0, -6), cr=(1, 0, -4), dr=(2, 0, 0), la=la('w', (.10, -.40, .86), pole=(.7, .2, -.8), f=(0, -.1, 1), n=FWD), ra=ra('w', (.03, -.43, .77), pole=(.7, .2, -.8), f=(0, -1, .02), n=(-1, 0, 0)), **EASYF), 'fl': .55, 'fr': .85}
BELT = dict(pole=(1, .7, -.1), f=(-.5, -.7, -.4), n=(-.7, .4, .2)); LAPEL = dict(pole=(.9, .3, -.5), f=(-.3, -.3, .8), n=(-.4, .9, 0))
EZ = {**d_(hp=(-.02, .0, -.015), hr=(0, -4, -8), cr=(-4, 4, -8), dr=(0, 3, 6), la=la('w', (.13, -.06, .53), **BELT), ra=ra('w', (.13, -.06, .53), **BELT), **EASYF), 'fl': .6, 'fr': .6}
TUG = {**EZ, 'cr': (2, 0, -6), 'dr': (14, 0, 0), 'la': la('c', (.06, -.15, .72), **LAPEL), 'ra': ra('c', (.06, -.15, .72), **LAPEL)}
rebase(TT, DD)
def off(sg): return [(0, DD, 's'), (.10, d_(hp=(sg*.05, .01, -.07), hr=(3, sg*6, -32)), 's'), (.2, DD, 's')]
KN = knee(DD, .46)
CLIPS.update({
    'stance': (2.4, True, watchful), 'walk_fwd': (.62, True, shuffle(1)), 'walk_back': (.68, True, shuffle(-1)), 'step_l': (.2, False, off(1)), 'step_r': (.2, False, off(-1)),
    'l1': (.32, False, [(0, DD, 's'), (.08, PL, 'i'), (.14, {**PL, 'cr': (4, 0, -67)}, 's'), (.32, DD, 's')]), 'l2': (.34, False, hand_clip(DD, PR0, PR1, .085, .34)),
    'l3': (.5, False, [(0, DD, 's'), (.06, KN[0], 's'), (.125, KN[1], 'i'), (.22, KN[1], 's'), (.36, KN[0], 's'), (.5, DD, 's')]),
    'rush': (1.1, False, [(0, DD, 's'), (.32, AR0, 'i'), (.44, AR0, 's'), (.58, AR1, 's'), (.76, AR2, 'i'), (.90, {**AR2, 'hp': (0, -.03, -.235)}, 's'), (1.1, DD, 's')]),
    'block': (.1, False, [(0, DD, 's'), (.1, GDP, 's')]),
    'taunt': (4.0, False, [(0, DD, 's'), (.45, DR0, 's'), (.95, DR1, 's'), (1.7, {**DR1, 'dr': (2, -4, -3)}, 's'), (2.6, {**DR1, 'dr': (1, 3, 3), 'hp': (.004, 0, -.03)}, 's'), (3.1, DR1, 's'), (3.55, DR0, 's'), (4.0, DD, 's')]),
    'emote': (4.0, False, [(0, DD, 's'), (.5, TUG, 's'), (.75, {**TUG, 'cr': (-2, 0, -6), 'dr': (4, 0, 0)}, 's'), (1.3, EZ, 's'), (2.0, {**EZ, 'dr': (-2, 5, 20)}, 's'), (2.8, {**EZ, 'dr': (2, -4, -12)}, 's'), (3.4, {**EZ, 'dr': (8, 2, 0)}, 's'), (4.0, EZ, 's')]),
})
shots(DD)
strings(DD, k1=round_kick(DD, .32), k2=push_kick(DD, .54), heavy=push_kick(DD, .62, heel=True), l4=(FA0, FA1), l5=(HM0_, HM1_))
SHOTS.update({'stance': (0,), 'walk_fwd': (.1,), 'l1': (.09,), 'l2': (.04, .1), 'l3': (.06, .14), 'heavy': (.09, .17, .26, .45), 'rush': (.34, .58, .8), 'block': (.1,), 'taunt': (.45, 1.2), 'emote': (.5, 1.4)})
