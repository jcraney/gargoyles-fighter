"""Animal: the claws of gargoyle.py on a wingless, twitchier body. Fingers near the floor, head snapping about, quick double slashes, a leaping pounce.
Run inside rig_tarn.py.
"""
use('gargoyle')
KN = dict(pole=(.9, .5, -.2), f=(-.1, -.7, -.6), n=(-.2, .3, -.9))
S = s(hp=(0, .06, -.20), hr=(30, 0, -12), cr=(58, 0, -16), dr=(8, 0, -2), fl=.15, fr=.15, la=la('w', (.17, -.30, .46), **KN), ra=ra('w', (.21, -.14, .64), **LOW), lf=ft('w', (.13, -.13, .025), (22, 0, 14), (.6, -1, 0)), rf=ft('w', (-.14, .12, .025), (34, 0, -34), (-.5, -1, 0)))
def prowling(u):
    b, w = sin(2*u), sin(u); jerk = max(0, sin(u+.1))**8-max(0, sin(u+.55))**10           # the head snaps to one side, then the other
    return s(hp=(.022*w, .06, -.20-.010*b), hr=(30, 4*w, -12+3*w), cr=(58+3*b, -5*w, -16+6*w), dr=(8-3*b, 26*jerk, -2+10*jerk), fl=.15+.15*sin(4*u), fr=.15+.15*sin(4*u+.4),
             la=la('w', (.17, -.30+.02*b, .46+.02*w), **KN), ra=ra('w', (.21, -.14+.02*sin(2*u+.3), .64+.025*sin(2*u+.5)), **LOW))
OLD, SS = SS, prowling(0)
def lope(sign): return lambda u: {**crawl(u if sign > 0 else 1-u), 'dr': (4, 8*sin(u), 6*sin(u))}
B0 = s(hp=(0, -.02, -.13), cr=(30, 6, 40), la=la('w', (.30, .02, .86), pole=(.8, .6, 0), f=(.2, 0, 1), n=(0, -1, .1)), ra=ra('w', (-.02, -.26, .52), **RAKE))
B1 = s(hp=(0, -.09, -.13), hr=(22, 0, -26), cr=(40, -6, -48), dr=(10, 0, 0), la=la('w', (-.01, -.40, .66), **RAKE), ra=ra('w', (.24, -.04, .58), **LOW), lf=ft('w', (.11, -.22, .025), (6, 0, 0)))
# cackle: rocking on the heels, head thrown back
WRAP = dict(pole=(.8, .4, -.4), f=(-.5, -.4, -.3), n=(-.3, .9, 0))
CK0 = s(hp=(0, .07, -.23), hr=(26, 0, 0), cr=(60, 0, 0), dr=(40, 0, 0), la=la('c', (.10, -.17, .62), **WRAP), ra=ra('c', (.10, -.17, .60), **WRAP), **STOMP)
CK1 = {**CK0, 'hp': (0, .02, -.14), 'hr': (2, 0, 0), 'cr': (-6, 5, 6), 'dr': (-34, 8, 6)}; CK2 = {**CK1, 'cr': (2, -5, -4), 'dr': (-20, -8, -4)}
for n in ('l3', 'dash', 'block', 'hit', 'rush', 'getup', 'slam'):                       # the rest is the same, out of the lower stance
    d, lp, k = CLIPS[n]; CLIPS[n] = (d, lp, [(t, SS if p is OLD else p, e) for t, p, e in k])
CLIPS.update({
    'stance': (2.0, True, prowling), 'walk_fwd': (.8, True, lope(1)), 'walk_back': (.8, True, lope(-1)), 'run': CLIPS['run4'], 'step_l': (.2, False, step(1)), 'step_r': (.2, False, step(-1)),
    'l1': (.32, False, [(0, SS, 's'), (.03, C0, 's'), (.075, C1, 'i'), (.14, C2, 'o'), (.32, SS, 's')]), 'l2': (.34, False, [(0, C2, 's'), (.03, B0, 's'), (.08, B1, 'i'), (.15, B1, 's'), (.34, SS, 's')]),
    'heavy': (.7, False, [(0, SS, 's'), (.12, {**CK0, 'dr': (0, 0, 0)}, 's'), (.24, M0, 'o'), (.34, {**M0, 'hp': (0, -.10, .0)}, 's'), (.42, P1, 'i'), (.52, crawl(0), 's'), (.7, SS, 's')]),
    'emote': (3.6, False, [(0, SS, 's'), (.35, CK0, 's'), (.6, CK1, 'o')]+[(.6+.12*(i+1), CK2 if i % 2 == 0 else CK1, 's') for i in range(16)]+[(2.9, CK0, 's'), (3.6, SS, 's')]),
})
shots(SS)
SHOTS.update({'heavy': (.12, .28, .42), 'l2': (.03, .1), 'emote': (.35, .72)})
_crouch = CLIPS['l1'][2][0][1]
strings(_crouch, k1=round_kick(_crouch, .26), k2=round_kick(_crouch, .54))
