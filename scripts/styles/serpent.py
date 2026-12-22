"""Serpent: small, quick, never where he was. Sways low like a cobra, darts out along the ground at full stretch and is coiled again before it hurts.
Fingertip strikes, sweeps, spinning heels, and glides just above the floor.
Run inside rig_tarn.py after movement.py.
"""
use('gargoyle')
HOOD = dict(pole=(.8, .4, -.6), f=(-.05, -.9, .35), n=(0, -.35, -1)); COVERQ = dict(pole=(.7, -.3, -.8), f=(-.3, -.1, 1), n=(0, 1, 0))
Q_ = dict(pt=(0, 0), hp=(0, .06, -.17), hr=(26, 0, -16), cr=(34, 0, -20), dr=(-6, 0, 0), fl=.1, fr=.1, la=la('w', (.09, -.36, .60), **HOOD), ra=ra('w', (.15, -.22, .50), **HOOD), lf=ft('w', (.13, -.17, .025), (22, 0, 12), (.4, -1, 0)), rf=ft('w', (-.14, .15, .025), (34, 0, -36), (-.4, -1, 0)))
def q_(**k): return {**Q_, **k}
def weave(u):
    """A slow figure of eight: hips one way, chest the other, the head always level on its prey."""
    a, d = sin(u), sin(2*u); c_ = sin(u-.13)
    return q_(hp=(.050*a, .06+.018*d, -.17-.014*cos(2*u)), hr=(26, 9*a, -16+9*a), cr=(34+3*d, -13*c_, -20-13*c_), dr=(-6, 9*c_, 8*c_), la=la('w', (.09+.03*sin(u-.2), -.36+.02*d, .60+.035*sin(u-.05)), **HOOD), ra=ra('w', (.15-.03*sin(u-.2), -.22-.02*d, .50-.03*sin(u-.05)), **HOOD))
QQ = weave(0)
def slither(sign):
    k = walk(sign)
    def fn(u): q = k(u); m = weave(u); return {**m, 'hp': (.035*sin(u), .02, -.17-.010*cos(2*u-.3)), 'lf': (*q['lf'][:3], (.4, -1, 0)), 'rf': (*q['rf'][:3], (-.4, -1, 0))}
    return fn
FANG = dict(pole=(.5, .4, -1), f=(0, -1, -.05), n=DN); LONG = dict(lf=ft('w', (.10, -.30, .025), (8, 0, 4)), rf=ft('w', (-.11, .20, .025), (58, 0, -14))); TRAIL = dict(pole=(.6, 1, 0), f=(.3, .3, -.4), n=(-.5, 0, -.6))
# the dart: from the coil to full length in one line, hand to heel
E1 = q_(hp=(0, -.10, -.19), hr=(34, 0, -34), cr=(38, 0, -60), dr=(-10, 0, 0), fl=0, la=la('w', (.0, -.56, .70), **FANG), ra=ra('w', (.22, .06, .56), **TRAIL), **LONG)
E2_ = q_(hp=(0, -.13, -.19), hr=(34, 0, 22), cr=(38, 0, 52), dr=(-10, 0, 0), fr=0, ra=ra('w', (.0, -.56, .66), **FANG), la=la('w', (.22, .04, .56), **TRAIL), **LONG)
# under the arm and up: both hands sting from below
C_0 = q_(hp=(.05, .0, -.24), hr=(36, 10, 6), cr=(52, 12, 20), la=la('w', (.12, -.20, .32), **HOOD), ra=ra('w', (.12, -.18, .30), **HOOD))
STING = dict(pole=(.5, .3, -1), f=(-.1, -.8, .6), n=(0, .5, .8))
C_1 = q_(hp=(-.01, -.10, -.09), hr=(8, -4, -10), cr=(4, -6, -20), dr=(-12, 0, 0), fl=0, fr=0, la=la('w', (.02, -.44, .84), **STING), ra=ra('w', (.03, -.41, .76), **STING), **LONG)
# launcher: down on both hands, and the heels go up over his head
FLOORH = dict(pole=(.8, .5, 0), f=(.1, -1, -.2), n=(0, .2, -1)); LEAN = q_(hp=(0, -.02, -.24), hr=(50, 0, 0), cr=(74, 0, 0), dr=(-20, 0, 0), fl=0, fr=0, la=la('w', (.15, -.34, .12), **FLOORH), ra=ra('w', (.15, -.34, .12), **FLOORH))
K_1 = {**LEAN, 'hp': (0, -.02, -.10), 'hr': (84, 0, 0), 'cr': (98, 0, 0), 'dr': (10, 0, 0), 'lf': ft('w', (.07, .02, .025), (50, 0, 0)), 'rf': ft('k', (-.04, .34, .86), (120, 0, 0), (0, -1, .4))}
# sweep: weight on the hands, the leg comes round flat over the ground
S_0 = q_(hp=(.03, -.01, -.27), hr=(40, 0, 40), cr=(60, 0, 50), dr=(-20, 0, -10), la=la('w', (.18, -.14, .16), pole=(.8, .5, 0), f=(.2, -.6, -.8), n=(0, .5, -.8)), lf=ft('w', (.07, -.10, .025), (40, 0, 50), (.6, -1, 0)), rf=ft('w', (-.30, .06, .04), (20, 0, 10), (-.6, -.6, .5)))
S_1 = {**S_0, 'hr': (34, 6, 100), 'cr': (54, 6, 108), 'dr': (-14, 0, -30), 'lf': ft('w', (.07, -.10, .025), (44, 0, 110), (1, 0, 0)), 'rf': ft('k', (-.06, -.52, .09), (10, 40, 40), (-.2, -.4, 1))}
S_2 = {**S_1, 'hr': (32, 6, 136), 'cr': (50, 6, 142), 'rf': ft('k', (.26, -.40, .10), (10, 40, 90), (0, -.4, 1))}
# the long glide, a hand's breadth over the stone, turning about himself
SPEAR = dict(pole=(.8, 0, .2), f=(0, -.2, 1), n=(0, -1, 0))
GL0 = {**FLY, 'hp': (0, -.06, -.18), 'hr': (66, 0, 0), 'cr': (70, 0, 0), 'dr': (-44, 0, 0), 'la': la('c', (.05, -.10, 1.10), **SPEAR), 'ra': ra('c', (.05, -.10, 1.10), **SPEAR), 'lf': ft('h', (.05, .10, .06), (70, 0, 0)), 'rf': ft('h', (-.05, .12, .07), (72, 0, 0))}
def spun(p, a):
    """Lying on the air, turned by `a` degrees about his own spine. rot() turns about the spine last of all, so the angles are worked out again."""
    q = dict(p)
    for n in ('hr', 'cr', 'dr'):
        m = Matrix.Rotation(R(p[n][0]), 3, 'X') @ Matrix.Rotation(R(a), 3, 'Z')                                     # = Z(z) X(x) Y(y)
        z = math.degrees(math.atan2(-m[0][1], m[1][1])); z += 360*round((a-z)/360)
        q[n] = (math.degrees(math.asin(max(-1, min(1, m[2][1])))), math.degrees(math.atan2(-m[2][0], m[2][2])), z)
    return q
def rolled(p, a=360): return {**p, **{n: (p[n][0], p[n][1], p[n][2]+a) for n in ('hr', 'cr', 'dr')}}
DUCK = q_(hp=(-.05, .10, -.25), hr=(34, -16, -10), cr=(52, -22, -10), dr=(-4, 10, 0))
# taunt: rears up like a cobra, sways, flicks a hand out and is down again. Won: a spring, up tall, one fist
CB = dict(pole=(.9, .5, 0), f=(.1, -.5, .9), n=(-.1, -.9, -.4))
TA0 = q_(hp=(0, .0, -.03), hr=(0, 0, 0), cr=(-6, 0, 0), dr=(10, 0, 0), fl=-.1, fr=-.1, la=la('c', (.20, -.10, .93), **CB), ra=ra('c', (.20, -.10, .93), **CB), lf=ft('w', (.09, -.07, .025), (24, 0, 10)), rf=ft('w', (-.09, .03, .025), (26, 0, -20)))
def cobra(s_): return {**TA0, 'hp': (.05*s_, 0, -.045), 'hr': (0, 8*s_, 0), 'cr': (-4, -14*s_, -8*s_), 'dr': (12, 12*s_, 6*s_)}
HOPUP = {**TA0, 'hp': (0, 0, .14), 'cr': (-12, 0, 0), 'dr': (-10, 0, 0), 'lf': ft('h', (.08, .06, .16), (60, 0, 0)), 'rf': ft('h', (-.08, .10, .20), (66, 0, 0))}
rebase(SS, QQ)
def slip(sg): d = DUCK if sg < 0 else mirror(DUCK); return [(0, QQ, 's'), (.10, {**d, **{n: QQ[n] for n in ('lf', 'rf', 'la', 'ra')}}, 's'), (.2, QQ, 's')]
CLIPS.update({
    'stance': (2.2, True, weave), 'walk_fwd': (.60, True, slither(1)), 'walk_back': (.66, True, slither(-1)), 'step_l': (.2, False, slip(1)), 'step_r': (.2, False, slip(-1)),
    'dash': (.18, False, [(0, QQ, 's'), (.10, GL0, 's'), (.18, {**GL0, 'hp': (0, -.09, -.18)}, 's')]),
    'l1': (.32, False, [(0, QQ, 's'), (.025, {**QQ, 'hp': (0, .09, -.19)}, 's'), (.075, E1, 'i'), (.13, {**E1, 'hp': (0, -.11, -.19)}, 's'), (.32, QQ, 's')]),
    'l2': (.34, False, [(0, QQ, 's'), (.08, E2_, 'i'), (.14, {**E2_, 'hp': (0, -.14, -.19)}, 's'), (.34, QQ, 's')]),
    'rush': (1.1, False, [(0, QQ, 's'), (.20, {**QQ, 'hp': (0, .11, -.22), 'cr': (46, 0, -20)}, 's'), (.30, GL0, 's'), *[(.30+.05*i, spun(GL0, 45*i), 's') for i in range(1, 9)], (.80, rolled(E1), 's'), (1.1, rolled(QQ), 's')]),
    'block': (.1, False, [(0, QQ, 's'), (.1, {**DUCK, 'fl': .4, 'fr': .4, 'la': la('w', (.03, -.26, .66), **COVERQ), 'ra': ra('w', (.05, -.22, .62), **COVERQ)}, 's')]),
    'taunt': (3.7, False, [(0, QQ, 's'), (.5, TA0, 's'), (.9, cobra(1), 's'), (1.3, cobra(-1), 's'), (1.7, cobra(1), 's'), (2.1, cobra(-1), 's'), (2.45, {**TA0, 'hp': (0, .05, -.10)}, 's'), (2.6, {**E1, 'hp': (0, -.08, -.15)}, 'i'), (2.8, E1, 's'), (3.2, QQ, 's'), (3.7, QQ, 's')]),
    'emote': (3.6, False, [(0, QQ, 's'), (.35, {**QQ, 'hp': (0, .05, -.24)}, 's'), (.6, HOPUP, 's'), (.9, {**QQ, 'hp': (0, .04, -.22)}, 's'), (1.4, TA0, 's'), (2.0, cobra(1), 's'), (2.5, cobra(-1), 's'), (3.0, {**TA0, 'fr': 1, 'ra': ra('c', (.15, -.06, 1.02), pole=(1, .2, -.1), f=(-.1, .1, 1), n=(-1, 0, 0))}, 's'), (3.6, QQ, 's')]),
})
shots(QQ)
strings(QQ, k2=round_kick(QQ, .62, 4), heavy=heel_kick(QQ, .78), l4=(C_0, C_1), l5=back_fist(QQ, open_=True))
CLIPS['l3'] = (.5, False, [(0, QQ, 's'), (.055, LEAN, 's'), (.125, K_1, 's'), (.22, {**K_1, 'hr': (88, 0, 0)}, 's'), (.35, LEAN, 's'), (.5, QQ, 's')])
CLIPS['k1'] = (.41, False, [(0, QQ, 's'), (.06, S_0, 's'), (.12, S_1, 'l'), (.18, S_2, 's'), (.41, QQ, 's')])
SHOTS.update({'stance': (0, .55), 'walk_fwd': (.1, .4), 'dash': (.1,), 'l1': (.08,), 'l2': (.09,), 'l3': (.055, .14, .3), 'k1': (.06, .12, .18), 'heavy': (.1, .18, .25, .36, .5), 'rush': (.2, .4, .5, .6, .8), 'block': (.1,), 'taunt': (.9, 1.3, 2.65), 'emote': (.6,)})
