"""Operative: close-quarters fighting after Filipino Kali and Jeet Kune Do. Stands as if nothing could touch him, then ends it at arm's length:
one hand always traps or checks while the other strikes, elbows and knees instead of big swings, every blow short, straight and followed by the next.
Run inside rig_tarn.py after movement.py. Timing follows MOVES in src/app/game/fighter.ts.
"""
OPEN_ = dict(pole=(.5, .3, -1), f=(-.1, -.85, .55), n=(-1, 0, -.1)); VERT = dict(pole=(.3, .2, -1), f=FWD, n=(-1, 0, 0)); PRESS = dict(pole=(.7, .1, -.6), f=(-.7, -.6, .1), n=(0, -.3, -1))
U_ = dict(pt=(0, 0), hp=(0, .005, -.022), hr=(0, 0, -30), cr=(0, 0, -36), dr=(0, 0, -2), fl=.15, fr=.25, la=la('w', (.05, -.31, .73), **OPEN_), ra=ra('w', (.045, -.19, .69), **OPEN_), lf=ft('w', (.07, -.12, .025), (2, 0, -8)), rf=ft('w', (-.08, .09, .025), (10, 0, -46)))
use('upright')
def ready(u):
    a, b = sin(u), cos(2*u)
    return tall(hp=(.003*a, .005, -.022-.004*b), la=la('w', (.05, -.31+.014*a, .73+.010*sin(u+.2)), **OPEN_), ra=ra('w', (.045, -.19-.014*sin(u+.3), .69+.010*a), **OPEN_))
UU = ready(0)
def arms(u): return ready(u)
LEAD = dict(lf=ft('w', (.07, -.19, .025), (0, 0, -6)), rf=ft('w', (-.08, .06, .025), (30, 0, -30)))
CHECK = la('w', (.02, -.30, .68), **PRESS); GUARDR = ra('w', (.05, -.13, .74), **OPEN_); GUARDL = la('w', (.05, -.14, .74), **OPEN_)
# straight lead to the throat, thumb up
SL = tall(hp=(0, -.05, -.025), hr=(1, 0, -44), cr=(2, 0, -66), la=la('w', (-.01, -.46, .84), **VERT), ra=GUARDR, fl=1, fr=.3, **LEAD)
# the lead hand slaps the guard down and the rear elbow cuts over it
EO0 = tall(hp=(0, -.02, -.028), hr=(1, 0, -28), cr=(1, 0, -46), la=CHECK, ra=ra('w', (.13, -.05, .82), pole=(1, .3, .1), f=(-.3, -.9, .2), n=DN), fr=1, **LEAD)
EO = tall(hp=(0, -.075, -.025), hr=(2, 0, 34), cr=(3, 0, 64), la=la('w', (.05, -.24, .64), **PRESS), ra=ra('w', (-.02, -.18, .84), pole=(0, -1, .1), f=(-.95, .3, .1), n=DN), fr=1, lf=LEAD['lf'], rf=ft('w', (-.08, .05, .025), (42, 0, 0)))
# lead elbow straight back along the same line
EB = tall(hp=(0, -.07, -.025), hr=(2, 0, -34), cr=(3, 0, -62), dr=(0, 0, 4), la=la('w', (-.03, -.19, .85), pole=(0, -1, .1), f=(-.95, .3, .1), n=DN), ra=ra('w', (.06, -.20, .70), **OPEN_), fl=1, **LEAD)
# under the chin with the heel of the hand, the other hand holding the wrist down
PC0 = tall(hp=(0, -.02, -.05), hr=(3, 0, -24), cr=(5, 0, -40), la=CHECK, ra=ra('w', (.08, -.14, .56), pole=(.5, 1, -.4), f=(0, -.9, .4), n=(0, -.3, -1)), **LEAD)
PC1 = tall(hp=(0, -.09, .0), hr=(-3, 0, 20), cr=(-5, 0, 42), dr=(-4, 0, 0), la=la('w', (.05, -.24, .60), **PRESS), ra=ra('w', (.0, -.38, .97), pole=(.4, .1, -1), f=(0, -.1, 1), n=FWD), fr=-.15, lf=LEAD['lf'], rf=ft('w', (-.08, .04, .025), (48, 0, 0)))
# trap, turn the back for an instant, and the far elbow arrives with the whole turn behind it
SE0 = tall(hp=(0, -.03, -.03), hr=(1, 0, 24), cr=(2, 0, 44), dr=(0, 0, 20), la=CHECK, ra=ra('w', (.04, -.24, .76), **PRESS), lf=ft('w', (.06, -.15, .025), (12, 0, 40)), rf=ft('w', (-.08, .06, .025), (24, 0, 10)))
TUCK = dict(la=la('c', (.07, -.13, .76), pole=(1, .1, -.1), f=(-.9, -.3, 0), n=DN), ra=ra('c', (.07, -.12, .74), pole=(1, .2, -.1), f=(-.9, -.3, 0), n=DN))
SE1 = tall(hp=(0, -.04, -.03), hr=(1, 0, 150), cr=(2, 0, 176), dr=(0, 0, 210), fl=1, fr=1, lf=ft('w', (.04, -.13, .025), (26, 0, 150)), rf=ft('w', (.02, -.05, .05), (30, 0, 160)), **TUCK)
SE2 = tall(hp=(0, -.08, -.025), hr=(1, 0, 262), cr=(2, 0, 290), dr=(0, 0, 350), fl=1, fr=1, la=la('c', (.10, -.02, .83), pole=(1, .5, .2), f=(-.9, -.2, 0), n=DN), ra=ra('c', (.07, -.16, .70), **OPEN_), lf=ft('w', (.05, -.14, .025), (22, 0, 300)), rf=ft('w', (-.05, .02, .025), (14, 0, 300)))
SE3 = {**UU, 'hr': (0, 0, 330), 'cr': (0, 0, 324), 'dr': (0, 0, 358), 'lf': ft('w', (.07, -.12, .025), (2, 0, 352)), 'rf': ft('w', (-.08, .09, .025), (10, 0, 314))}
# knee up the middle with the head held
NK = dict(la=la('w', (.05, -.32, .90), f=(-.1, -.8, .3), n=DN), ra=ra('w', (.05, -.31, .90), f=(-.1, -.8, .3), n=DN), fl=.4, fr=.4)
KU0 = tall(hp=(0, -.03, -.025), hr=(2, 0, -10), cr=(3, 0, -10), lf=ft('w', (.05, -.13, .025), (4, 0, 6)), rf=ft('k', (-.08, .06, .26), (60, 0, 0)), **NK)
KU1 = tall(pt=(0, .9), hp=(0, -.09, .012), hr=(-8, 0, 18), cr=(-2, 0, 12), dr=(4, 0, 0), lf=ft('w', (.05, -.13, .025), (24, 0, 12)), rf=ft('k', (-.03, -.22, .46), (66, 0, 6), (0, -1, 1)), fl=.6, fr=.6, la=la('w', (.06, -.25, .74), f=(0, -.8, -.3), n=DN), ra=ra('w', (.06, -.24, .74), f=(0, -.8, -.3), n=DN))
# straight blast and hammer hand, for the long string
SR = tall(hp=(0, -.06, -.025), hr=(2, 0, 16), cr=(3, 0, 40), ra=ra('w', (-.01, -.46, .83), **VERT), la=la('w', (.03, -.24, .74), **VERT), fl=1, fr=1, lf=LEAD['lf'], rf=ft('w', (-.08, .05, .025), (40, 0, -6)))
HC0 = tall(hp=(0, -.03, -.02), cr=(-2, 0, -46), la=CHECK, ra=ra('w', (.09, -.06, 1.0), pole=(.9, -.1, .2), f=(-.1, .1, 1), n=(-1, 0, 0)), fr=1, **LEAD)
HC1 = tall(hp=(0, -.07, -.03), hr=(3, 0, 10), cr=(6, 0, 28), la=la('w', (.05, -.24, .62), **PRESS), ra=ra('w', (.02, -.38, .78), pole=(.9, -.1, .2), f=(-.1, -.9, .3), n=(-1, 0, 0)), fr=1, **LEAD)
FK = {**AIR, 'pt': (.6, .9), 'hp': (0, -.05, 0), 'hr': (-4, 0, 16), 'cr': (0, 0, 10), 'dr': (2, 0, 0), 'rf': ft('h', (-.05, -.18, .40), (64, 0, 0), (0, -1, 1)), 'lf': ft('h', (.075, .10, .14), (66, 0, 0)), 'la': la('c', (.05, -.24, .82), **OPEN_), 'ra': ra('c', (.09, -.10, .70), **OPEN_), 'fl': .6, 'fr': .6}
# both forearms turn the blow aside; he hardly moves
PA = tall(hp=(0, .02, -.025), hr=(0, 0, -40), cr=(0, 0, -50), dr=(2, 0, 2), la=la('w', (.0, -.30, .86), pole=(.7, -.3, -1), f=(-.2, -.1, 1), n=(-.3, -.9, 0)), ra=ra('w', (.03, -.22, .74), pole=(.6, 0, -1), f=(-.4, -.4, .8), n=(-.8, .3, 0)))
# the watch: up it comes, a look, a tap on the glass, a look at you, and a slow shake of the head
FACE = dict(pole=(1, -.05, -.45), f=(-1, -.15, .05), n=(0, -.25, -1))
WA = {**RX, 'hr': (0, 2, -4), 'cr': (-1, 0, 2), 'dr': (24, 0, 10), 'fl': .8, 'la': la('w', (.02, -.20, .735), **FACE)}
def tap(z): return {**WA, 'dr': (26, 2, 10), 'fr': .7, 'ra': ra('w', (-.04, -.25, z-.02), pole=(.8, .1, -.7), f=(-.6, -.5, -.6), n=(0, .3, -1))}
UP_ = {**WA, 'dr': (-6, -5, -4), 'cr': (-4, 0, -4)}
SHRUG_ = {**RX, 'dr': (-6, -6, 0), 'cr': (-4, 0, -4), 'fl': 0, 'fr': 0, 'la': la('w', (.24, -.20, .62), pole=(.6, .8, -.5), f=(.5, -.8, .2), n=(0, .3, 1)), 'ra': ra('w', (.24, -.18, .62), pole=(.6, .8, -.5), f=(.5, -.8, .2), n=(0, .3, 1))}
WATCH = [(0, RX, 's'), (.45, WA, 's'), (1.15, WA, 's'), (1.4, tap(.83), 's'), (1.52, tap(.80), 'i'), (1.64, tap(.83), 's'), (1.76, tap(.80), 'i'), (1.95, tap(.83), 's'), (2.3, UP_, 's'), (2.7, UP_, 's'), (3.05, SHRUG_, 's'), (3.35, {**SHRUG_, 'dr': (-4, -4, 14)}, 's'), (3.65, {**SHRUG_, 'dr': (-4, -4, -14)}, 's'), (3.9, SHRUG_, 's'), (4.5, RX, 's')]
# won: brushes his shoulder off, then stands there
BR = {**RX, 'cr': (-2, 0, 6), 'dr': (10, 6, 34), 'fr': .1, 'ra': ra('w', (-.10, -.16, .84), pole=(.8, -.2, -.6), f=(-.9, .1, .3), n=(0, .1, -1))}
WONU = [(0, RX, 's'), (.5, BR, 's'), (.66, {**BR, 'ra': ra('w', (-.17, -.13, .80), pole=(.8, -.2, -.6), f=(-.9, .1, 0), n=(0, .1, -1))}, 'o'), (.86, BR, 's'), (1.02, {**BR, 'ra': ra('w', (-.17, -.13, .80), pole=(.8, -.2, -.6), f=(-.9, .1, 0), n=(0, .1, -1))}, 'o'), (1.5, RX, 's'), (2.2, {**RX, 'dr': (-10, 4, 6), 'cr': (-6, 0, -4)}, 's'), (3.2, {**RX, 'dr': (-10, 4, 6), 'cr': (-6, 0, -4)}, 's'), (3.8, RX, 's')]
upright_clips(UU, arms)
SPAN = .85
FLURRY = round_of([(SL, None), (SR, None), (EO, EO0), (EB, None), (HC1, HC0), (KU1, KU0), (SL, None), (SR, None), (PC1, PC0), (EB, None)], SPAN)
CLIPS.update({
    'stance': (2.4, True, ready), 'watch': (4.5, False, WATCH), 'emote': (3.8, False, WONU),
    'l1': (.32, False, [(0, UU, 's'), (.065, SL, 'i'), (.12, SL, 's'), (.32, UU, 's')]),
    'l2': (.34, False, [(0, UU, 's'), (.04, EO0, 's'), (.09, EO, 'i'), (.16, EO, 's'), (.34, UU, 's')]),
    'l3': (.5, False, [(0, UU, 's'), (.06, PC0, 'o'), (.12, PC1, 'i'), (.25, PC1, 's'), (.5, UU, 's')]),
    'heavy': (.7, False, [(0, UU, 's'), (.09, SE0, 's'), (.18, SE1, 's'), (.26, SE2, 'i'), (.37, SE2, 's'), (.7, SE3, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.09, FK, 'o'), (.32, FK, 's'), (.44, AIR, 's')]),
    'rush': (1.1, False, [(0, UU, 's'), (.12, EO0, 's'), (.26, EO0, 's'), (.33, EO, 'i'), (.41, EB, 's'), (.49, SR, 's'), (.56, KU0, 's'), (.63, KU1, 'i'), (.70, PC0, 's'), (.77, PC1, 'i'), (.88, PC1, 's'), (1.1, UU, 's')]),
    'block': (.1, False, [(0, UU, 's'), (.1, PA, 'o')]), 'flurry': (SPAN, True, FLURRY),
})
SHOTS.update({'stance': (0,), 'relax': (0,), 'watch': (.8, 1.52, 2.5, 3.35), 'emote': (.6, 2.5), 'l1': (.09,), 'l2': (.045, .12), 'l3': (.06, .16), 'heavy': (.09, .18, .3), 'air_attack': (.2,), 'rush': (.35, .5), 'block': (.1,), 'walk_fwd': (.1, .4), 'run': (.13,), 'dash': (.1,), 'fire_arm': (.18,), 'palm': (.2,), 'toss': (.14, .42, .95), 'flurry': (.425, .51)})
strings(UU, k1=side_kick(UU, .34), k2=side_kick(UU, .56), l4=(EO0, EO), l5=(HC0, HC1))
