"""Warlord: the bearing of commander.py in a gargoyle's body, for those who lead. Stands to his full height, chest open, claws low, and never hurries.
Few blows, each one meant: an open hand that shoves, a backhand, a hammer fist, a stamp of the foot that sends them flying, and one hand round the throat.
Run inside rig_tarn.py after movement.py.
"""
use('gargoyle')
REGAL = dict(pole=(.75, .5, -.3), f=(-.15, -.75, .3), n=(-.6, -.2, -.7))
L = dict(pt=(0, 0), hp=(0, .02, -.045), hr=(4, 0, -20), cr=(5, 0, -26), dr=(4, 0, -2), fl=.35, fr=.5, la=la('w', (.19, -.19, .575), **REGAL), ra=ra('w', (.22, -.05, .54), **REGAL), lf=ft('w', (.115, -.13, .025), (12, 0, 6)), rf=ft('w', (-.12, .11, .025), (18, 0, -34)))
def l_(**k): return {**L, **k}
def lordly(u):
    b, s_ = cos(2*u), sin(u)
    return l_(hp=(.006*s_, .02, -.045-.005*b), cr=(5-1.5*b, 1.5*s_, -26+2*s_), dr=(4, 0, -2+4*sin(u-.1)), la=la('w', (.19, -.19+.008*b, .575+.010*sin(u+.1)), **REGAL), ra=ra('w', (.22, -.05, .54+.010*sin(u+.4)), **REGAL))
LL = lordly(0)
def march(sign):
    w = walk(sign)
    def fn(u): q = w(u); r = lordly(u); return {**r, 'hp': (.008*sin(u), .0, q['hp'][2]+.012), 'hr': (4, 1.5*sin(u), -16+5*sin(u)), 'cr': (5, 0, -20-5*sin(u)), 'dr': (3, 0, -2), 'lf': q['lf'], 'rf': q['rf']}
    return fn
PALMF = dict(pole=(.6, .1, -.9), f=(0, -.35, 1), n=FWD); FRONT = dict(lf=ft('w', (.10, -.21, .025), (6, 0, 4)))
# l1 the open hand; l2 the rear fist straight through; l4 the backhand, across and up; l5 a hammer fist from above; l3 taken by the throat and lifted
OH = l_(hp=(0, -.05, -.05), hr=(4, 0, -38), cr=(5, 0, -60), dr=(2, 0, 0), fl=-.1, la=la('w', (.0, -.46, .80), **PALMF), **FRONT)
RS0 = l_(hp=(0, -.02, -.055), hr=(4, 0, -32), cr=(6, 0, -52), fr=1, ra=ra('w', (.17, -.02, .76), pole=(.8, .6, -.4), f=(-.1, -.9, .3), n=(-1, 0, -.2)), **FRONT)
RS1 = l_(hp=(0, -.095, -.055), hr=(6, 0, 24), cr=(8, 0, 52), dr=(2, 0, 2), fr=1, ra=ra('w', (-.01, -.47, .80), pole=(.6, .1, -.9), f=FWD, n=(-1, 0, 0)), lf=FRONT['lf'], rf=ft('w', (-.11, .06, .025), (48, 0, -4)))
BH0 = l_(hp=(.0, -.05, -.06), hr=(6, 0, 20), cr=(10, 0, 44), fl=.2, la=la('w', (-.12, -.20, .66), pole=(.8, -.4, -.2), f=(-1, -.1, .2), n=(-.2, .9, .2)), **FRONT)
BH1 = l_(hp=(0, -.08, -.04), hr=(2, 0, -34), cr=(0, 0, -58), dr=(0, 0, 6), fl=0, la=la('w', (.12, -.44, .86), pole=(.7, .4, -.3), f=(.4, -.9, .3), n=(-.6, .2, .1)), **FRONT)
HF0 = l_(hp=(0, -.03, -.03), hr=(-2, 0, -26), cr=(-10, 0, -46), dr=(6, 0, 0), fr=1, ra=ra('w', (.13, .02, 1.05), pole=(.9, .1, .3), f=(-.1, .2, 1), n=(-1, 0, 0)), **FRONT)
HF1 = l_(hp=(0, -.10, -.10), hr=(16, 0, 14), cr=(30, 0, 34), dr=(6, 0, 0), fr=1, ra=ra('w', (.0, -.41, .72), pole=(.9, -.1, .2), f=(-.1, -.95, -.1), n=(-1, 0, 0)), lf=FRONT['lf'], rf=ft('w', (-.11, .06, .025), (46, 0, -8)))
THROAT = dict(pole=(.6, .2, -.8), n=DN)
TH0 = l_(hp=(0, -.06, -.11), hr=(10, 0, 4), cr=(14, 0, 22), dr=(-6, 0, 0), fr=.1, ra=ra('w', (.0, -.45, .74), f=(0, -1, .3), **THROAT), **FRONT)
TH1 = l_(hp=(0, -.07, .02), hr=(-4, 0, 16), cr=(-12, 0, 32), dr=(-12, 0, -4), fr=.55, ra=ra('w', (.0, -.36, 1.05), f=(0, -.7, .8), **THROAT), la=la('w', (.24, .02, .60), **REGAL), lf=ft('w', (.10, -.20, .025), (24, 0, 6)), rf=ft('w', (-.12, .04, .025), (44, 0, -12)))
# the special: a charge, the throat, up, and down into the stone
DOWNTH = l_(hp=(0, -.10, -.21), hr=(36, 0, 8), cr=(64, 0, 20), dr=(14, 0, 0), fr=.5, ra=ra('w', (.02, -.40, .28), pole=(.9, .2, .1), f=(-.1, -.7, -.8), n=(0, .6, -.8)), la=la('w', (.24, .04, .56), **REGAL))
KEEP_ = dict(pole=(.8, -.3, -.7), f=(-.6, -.1, .9), n=(.1, 1, 0))
GL_ = l_(hp=(0, .04, -.07), hr=(6, 0, -14), cr=(14, 0, -14), dr=(12, 0, 0), fl=.7, fr=.7, la=la('w', (.0, -.27, .84), **KEEP_), ra=ra('w', (.02, -.22, .80), **KEEP_))
# taunt: arms folded, a slow look down at them, one hand turned over: come, then. Won: arms and wings thrown open, chin up
FOLD = dict(fl=.5, fr=.5, la=la('c', (-.05, -.175, .70), pole=(1, .2, -.4), f=(-1, -.1, .1), n=(0, .9, -.3)), ra=ra('c', (-.04, -.20, .665), pole=(1, .2, -.4), f=(-1, -.1, .1), n=(0, .9, -.3)))
TALL_ = dict(lf=ft('w', (.13, -.07, .025), (8, 0, 14)), rf=ft('w', (-.13, .03, .025), (10, 0, -22)))
A0 = {**l_(hp=(0, .01, -.02), hr=(-1, 0, -6), cr=(-6, 0, -6), dr=(-4, 0, 0)), **FOLD, **TALL_}
A1 = {**A0, 'dr': (12, -5, -8), 'cr': (-7, 0, -4)}
A2 = {**l_(hp=(0, .0, -.025), hr=(0, 0, -10), cr=(-2, 0, -20), dr=(2, 0, 8), fl=-.1), 'la': la('w', (.05, -.36, .66), pole=(.6, .4, -.9), f=(-.1, -1, .1), n=(0, -.2, 1)), **TALL_}
A3 = {**A2, 'fl': .55, 'la': la('w', (.05, -.32, .70), pole=(.6, .4, -.9), f=(-.1, -.6, .8), n=(0, .5, .9))}
OPENC = dict(pole=(.6, .5, -.4), f=(.5, -.5, .4), n=(-.2, -.5, .9))
O0 = {**l_(hp=(0, .03, -.09), hr=(12, 0, 0), cr=(22, 0, 0), dr=(24, 0, 0), fl=1, fr=1), 'la': la('c', (.10, -.18, .66), pole=(.8, .3, -.4), f=(-.5, -.4, .5), n=(-.3, .9, 0)), 'ra': ra('c', (.10, -.16, .64), pole=(.8, .3, -.4), f=(-.5, -.4, .5), n=(-.3, .9, 0)), **TALL_}
O1 = {**O0, 'hp': (0, -.02, -.02), 'hr': (-6, 0, 0), 'cr': (-18, 0, 0), 'dr': (-22, 0, 0), 'fl': .1, 'fr': .1, 'la': la('c', (.34, .0, .74), **OPENC), 'ra': ra('c', (.34, .0, .74), **OPENC)}
rebase(SS, LL)
def turn_(sg): return [(0, LL, 's'), (.10, l_(hp=(sg*.05, .02, -.075), hr=(6, sg*7, -20)), 's'), (.2, LL, 's')]
CLIPS.update({
    'stance': (3.0, True, lordly), 'walk_fwd': (.74, True, march(1)), 'walk_back': (.80, True, march(-1)), 'step_l': (.2, False, turn_(1)), 'step_r': (.2, False, turn_(-1)),
    'l1': (.32, False, [(0, LL, 's'), (.08, OH, 'i'), (.15, {**OH, 'cr': (6, 0, -66)}, 's'), (.32, LL, 's')]),
    'l2': (.34, False, hand_clip(LL, RS0, RS1, .085, .34)),
    'l3': (.5, False, [(0, LL, 's'), (.07, TH0, 's'), (.13, {**TH1, 'ra': ra('w', (.0, -.42, .90), f=(0, -.9, .5), **THROAT)}, 's'), (.22, TH1, 's'), (.30, {**TH1, 'cr': (-14, 0, 36)}, 's'), (.5, LL, 's')]),
    'rush': (1.1, False, [(0, LL, 's'), (.10, F0, 's'), (.17, F1, 's'), (.24, F2, 's'), (.33, TH0, 's'), (.46, TH1, 's'), (.60, {**TH1, 'cr': (-16, 0, 36)}, 's'), (.72, DOWNTH, 'i'), (.86, {**DOWNTH, 'hp': (0, -.10, -.225)}, 's'), (1.1, LL, 's')]),
    'block': (.1, False, [(0, LL, 's'), (.1, GL_, 's')]),
    'emote': (3.8, False, [(0, LL, 's'), (.5, O0, 's'), (.95, O1, 's'), (1.7, {**O1, 'cr': (-21, 2, 4), 'dr': (-24, 3, 6)}, 's'), (2.5, {**O1, 'cr': (-19, -2, -4), 'dr': (-20, -3, -8)}, 's'), (3.2, A0, 's'), (3.8, LL, 's')]),
    'taunt': (4.2, False, [(0, LL, 's'), (.55, A0, 's'), (1.1, A1, 's'), (1.9, {**A1, 'dr': (13, 5, 8)}, 's'), (2.4, A2, 's'), (2.65, A3, 's'), (2.9, A2, 's'), (3.15, A3, 's'), (3.5, A2, 's'), (4.2, LL, 's')]),
})
shots(LL)
strings(LL, k1=push_kick(LL, .36, heel=True), k2=round_kick(LL, .60, 2), heavy=push_kick(LL, .66, heel=True), l4=(BH0, BH1), l5=(HF0, HF1))
SHOTS.update({'stance': (0,), 'walk_fwd': (.1, .4), 'l1': (.09,), 'l2': (.04, .1), 'l3': (.07, .24), 'heavy': (.09, .17, .26, .45), 'rush': (.34, .5, .76), 'block': (.1,), 'emote': (1.2,), 'taunt': (1.4, 2.4, 2.65)})
