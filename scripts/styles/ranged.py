"""Shooting and casting, for whoever has a gun or magic (roster.ts `ranged`), whatever their style. The first shot leaves at .2 s, the next ones .16 s apart.
Run inside rig_tarn.py after movement.py.
"""
STANCE = dict(lf=ft('w', (.085, -.15, .025), (2, 0, -4)), rf=ft('w', (-.10, .12, .025), (14, 0, -46)))
# rifle in the shoulder, cheek on the stock; the right hand on the grip, the left under the barrel
RIF = g(hp=(0, .0, -.06), hr=(8, 0, -26), cr=(16, 0, -34), dr=(16, -8, 0), fl=.5, fr=.7, la=la('w', (.01, -.36, .76), pole=(.4, .1, -1), f=(-.35, -.8, .35), n=(0, -.2, 1)), ra=ra('w', (.045, -.17, .755), pole=(1, .3, -.5), f=(-.1, -1, .1), n=(-.9, 0, -.2)), **STANCE)
RIFK = {**RIF, 'hp': (0, .018, -.06), 'cr': (9, 0, -36), 'dr': (10, -8, 0), 'la': la('w', (.01, -.335, .785), pole=(.4, .1, -1), f=(-.35, -.8, .45), n=(0, -.2, 1)), 'ra': ra('w', (.045, -.145, .77), pole=(1, .3, -.5), f=(-.1, -1, .2), n=(-.9, 0, -.2))}
# pistol in both hands, arms out, square to the target
PIS = g(hp=(0, .0, -.055), hr=(6, 0, -8), cr=(14, 0, -6), dr=(8, 0, 0), fl=.8, fr=.8, la=la('w', (.0, -.40, .80), pole=(.8, .1, -.8), f=(-.25, -.95, .1), n=(-1, 0, 0)), ra=ra('w', (-.012, -.42, .805), pole=(.8, .1, -.8), f=(0, -1, .05), n=(-1, 0, 0)), **STANCE)
PISK = {**PIS, 'cr': (10, 0, -6), 'la': la('w', (.0, -.37, .845), pole=(.8, .1, -.8), f=(-.25, -.85, .45), n=(-1, 0, 0)), 'ra': ra('w', (-.012, -.39, .85), pole=(.8, .1, -.8), f=(0, -.9, .45), n=(-1, 0, 0))}
# a cannon worn on the right arm, the other hand bracing it
CAN = g(hp=(0, .0, -.075), hr=(8, 0, 20), cr=(14, 0, 42), dr=(10, 0, 0), fl=.4, fr=1, ra=ra('w', (.0, -.45, .79), pole=(.6, .1, -.9), f=FWD, n=DN), la=la('w', (.02, -.26, .73), pole=(.5, 0, -1), f=(-.8, -.5, .3), n=(0, -.1, 1)), lf=ft('w', (.10, -.17, .025), (2, 0, 6)), rf=ft('w', (-.10, .12, .025), (22, 0, -30)))
CANK = {**CAN, 'hp': (0, .025, -.08), 'cr': (4, 0, 38), 'ra': ra('w', (.0, -.39, .84), pole=(.6, .1, -.9), f=(0, -1, .25), n=DN)}
# magic: gathered between the palms at the hip, then thrown out through both hands
GATH = dict(pole=(.8, .6, -.3))
CS0 = g(hp=(-.02, .04, -.09), hr=(4, 0, -34), cr=(12, 0, -58), dr=(8, 0, 0), fl=.15, fr=.15, la=la('w', (-.13, -.12, .62), f=(-.6, -.2, .4), n=(0, .2, -1), **GATH), ra=ra('w', (.17, -.10, .50), f=(.2, -.8, -.1), n=(0, 0, 1), **GATH), **STANCE)
CS1 = g(hp=(0, -.05, -.06), hr=(8, 0, 0), cr=(14, 0, 6), dr=(4, 0, 0), fl=-.1, fr=-.1, la=la('w', (.055, -.40, .80), pole=(.8, 0, -.6), f=(-.1, -.4, 1), n=FWD), ra=ra('w', (.055, -.41, .76), pole=(.8, 0, -.6), f=(-.3, -.4, .8), n=FWD), lf=STANCE['lf'], rf=ft('w', (-.10, .10, .025), (40, 0, -30)))
# an open palm driven into the chest, the whole body behind it, and held there
PAL0 = g(hp=(.01, .03, -.08), hr=(10, 0, -40), cr=(16, 0, -62), dr=(10, 0, 0), fl=.6, fr=-.1, ra=ra('w', (.13, -.02, .70), pole=(.7, .8, -.2), f=(.1, -.5, .8), n=FWD), la=la('w', (.04, -.34, .76), pole=(.5, .1, -1), f=(-.3, -.8, .4), n=(-1, 0, 0)), **STANCE)
PAL1 = g(hp=(0, -.10, -.09), hr=(12, 0, 22), cr=(20, 0, 48), dr=(6, 0, 0), fl=.7, fr=-.15, ra=ra('w', (-.01, -.47, .76), pole=(.7, .1, -.8), f=(0, -.35, 1), n=FWD), la=la('w', (.11, -.10, .70), pole=(.6, .6, -.6), f=(-.2, -.8, .4), n=(-1, 0, 0)), lf=ft('w', (.085, -.23, .025), (0, 0, -4)), rf=ft('w', (-.10, .08, .025), (48, 0, -14)))
def fire(rest, aim, kick, shots=1):
    k = [(0, rest, 's'), (.15, aim, 'o'), (.2, aim, 's')]
    for i in range(shots): k += [(.225+.16*i, kick, 'o'), (.34+.16*i, aim, 's')]
    return k+[(k[-1][0]+.2, rest, 's')]
def shots(rest):
    """Out of a style's own stance and back into it."""
    CLIPS.update({'fire_rifle': (.86, False, fire(rest, RIF, RIFK, 3)), 'fire_pistol': (.70, False, fire(rest, PIS, PISK, 2)), 'fire_arm': (.54, False, fire(rest, CAN, CANK)),
                  'cast': (.62, False, [(0, rest, 's'), (.13, CS0, 's'), (.2, CS1, 'i'), (.40, CS1, 's'), (.62, rest, 's')]),
                  'palm': (.56, False, [(0, rest, 's'), (.10, PAL0, 'o'), (.17, PAL1, 'i'), (.36, PAL1, 's'), (.56, rest, 's')])})
shots(GG)
SHOTS.update({'fire_rifle': (.18, .225), 'fire_pistol': (.18, .225), 'fire_arm': (.18, .225), 'cast': (.13, .25), 'palm': (.10, .2)})
