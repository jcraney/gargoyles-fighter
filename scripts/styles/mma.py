"""MMA, Brazilian jiu-jitsu and Krav Maga: low and always coming forward, short brutal strikes, a groin kick, a double-leg takedown.
Run inside rig_tarn.py after movement.py. Timing follows MOVES in src/app/game/fighter.ts. `flurry` holds STRIKES hits, evenly spaced (fighter.ts counts them).
"""
SHELL = dict(f=(-.12, -.55, .85), n=(-1, .1, -.1)); FIST = dict(f=FWD, n=DN)
M = dict(pt=(0, 0), hp=(0, -.005, -.085), hr=(12, 0, -28), cr=(26, 0, -34), dr=(20, 0, -4), fl=1, fr=1,
         la=la('w', (.065, -.265, .75), **SHELL), ra=ra('w', (.06, -.165, .755), **SHELL), lf=ft('w', (.09, -.16, .025), (4, 0, 0)), rf=ft('w', (-.11, .14, .025), (26, 0, -42)))
def m(**k): return {**M, **k}
def bob(u):
    s1, s2 = sin(u), sin(2*u)                                                       # head never still: small weave, pulsing hands
    return m(hp=(.014*s1, -.005-.006*s2, -.085-.010*cos(2*u)), hr=(12, 2*s1, -28), cr=(26+2*s2, 5*s1, -34+3*s1), dr=(20, 5*sin(u+.08), -4), la=la('w', (.065, -.265-.016*s2, .75+.01*cos(2*u)), **SHELL), ra=ra('w', (.06, -.165-.006*s2, .755+.008*cos(2*u+.3)), **SHELL))
MM = bob(0)
def advance(sign):
    """Step and slide: the lead foot never crosses the rear one."""
    def fn(u):
        def f(x0, y0, e, yaw, ph):
            x = ph % 1; x = x if sign > 0 else 1-x
            if x < .7: return ft('w', (x0, y0-.07+.14*x/.7, .025), (e, 0, yaw))
            t = (x-.7)/.3; return ft('w', (x0, y0+.07-.14*ease(t), .025+.03*math.sin(math.pi*t)), (e+14*math.sin(math.pi*t), 0, yaw))
        k = bob(u); return {**k, 'hp': (0, -.02*sign, -.095-.010*cos(2*u)), 'cr': (28+2*sign, 3*sin(u), -34), 'lf': f(.09, -.15, 4, 0, u), 'rf': f(-.11, .13, 26, -42, u+.45)}
    return fn
STEP = dict(lf=ft('w', (.09, -.23, .025), (0, 0, -4)))
JB = m(hp=(0, -.07, -.09), hr=(12, 0, -44), cr=(22, 4, -70), dr=(18, 0, -4), la=la('w', (.0, -.43, .79), **FIST), **STEP)
CX = m(hp=(.01, -.10, -.10), hr=(12, 0, 24), cr=(24, -6, 52), dr=(20, 0, 2), ra=ra('w', (-.01, -.45, .77), **FIST), la=la('w', (.08, -.14, .80), **SHELL), lf=STEP['lf'], rf=ft('w', (-.10, .08, .025), (52, 0, 6)))
CX0 = m(hp=(0, -.05, -.10), hr=(14, 0, -30), cr=(26, 4, -48))
# the Krav Maga groin kick: no wind-up, straight up the middle off the rear leg
GK0 = m(hp=(0, -.05, -.06), hr=(0, 0, -6), cr=(14, 0, -8), rf=ft('k', (-.06, -.02, .28), (70, 0, 0)), **STEP); GK0['lf'] = ft('w', (.05, -.10, .025), (6, 0, 10))
GK1 = m(pt=(0, .8), hp=(0, -.10, -.02), hr=(-22, 0, 14), cr=(4, 0, 10), dr=(22, 0, 0), rf=ft('k', (-.01, -.50, .47), (30, 0, 0), (0, -.6, 1)), lf=ft('w', (.05, -.10, .025), (14, 0, 16)))
# double leg: drop under the punch, shoulder in, scoop both legs and stand up through them
SCOOP = dict(pole=(.9, .2, .1), f=(-.4, -.8, .1), n=(-.6, 0, .8)); HOIST = dict(pole=(.8, .3, -.4), f=(-.3, -.3, .9), n=(-.3, .8, .4))
DL0 = m(hp=(0, -.08, -.235), hr=(38, 0, -10), cr=(54, 0, -10), dr=(4, 0, 0), fl=.3, fr=.3, la=la('w', (.13, -.32, .56), pole=(.8, .4, -.2), f=(-.1, -1, 0), n=(-1, 0, 0)), ra=ra('w', (.13, -.28, .54), pole=(.8, .4, -.2), f=(-.1, -1, 0), n=(-1, 0, 0)), lf=ft('w', (.10, -.24, .025), (8, 0, 0)), rf=ft('w', (-.12, .16, .025), (50, 0, -20)))
DL1 = {**DL0, 'hp': (0, -.15, -.21), 'cr': (62, 0, 0), 'dr': (-6, 0, -14), 'fl': .5, 'fr': .5, 'la': la('w', (.05, -.42, .46), **SCOOP), 'ra': ra('w', (.05, -.42, .46), **SCOOP), 'rf': ft('w', (-.12, .0, .025), (46, 0, -10))}
DL2 = m(hp=(0, -.11, -.02), hr=(-8, 0, 6), cr=(-16, 0, 14), dr=(0, 0, -6), fl=.6, fr=.6, la=la('w', (.10, -.30, .98), **HOIST), ra=ra('w', (.10, -.28, .96), **HOIST), lf=ft('w', (.12, -.18, .025), (10, 0, 6)), rf=ft('w', (-.13, .02, .025), (24, 0, -24)))
DL3 = {**DL2, 'hr': (18, 0, 16), 'cr': (44, 0, 34), 'dr': (24, 0, 0), 'hp': (0, -.08, -.12), 'la': la('w', (-.06, -.34, .58), **SCOOP), 'ra': ra('w', (.12, -.30, .62), **SCOOP)}
# short range
EL0 = m(hp=(0, -.05, -.08), cr=(18, -4, -46), ra=ra('w', (.13, -.06, .80), pole=(1, .3, .1), f=(-.3, -.9, .2), n=DN), **STEP)
EL = m(hp=(.01, -.11, -.08), hr=(12, 0, 36), cr=(16, -6, 66), dr=(16, 0, 6), ra=ra('w', (-.02, -.18, .82), pole=(0, -1, .1), f=(-.95, .3, .1), n=DN), la=la('w', (.09, -.14, .80), **SHELL), lf=STEP['lf'], rf=ft('w', (-.10, .06, .025), (50, 0, 8)))
HK = m(hp=(0, -.08, -.09), hr=(12, 0, 10), cr=(18, 6, 26), dr=(16, 0, 0), la=la('w', (-.08, -.33, .82), pole=(1, -.2, .2), f=(-1, -.2, 0), n=DN), **STEP)
HK0 = m(hp=(.01, -.05, -.10), hr=(12, 0, -36), cr=(22, 6, -64), la=la('w', (.20, -.18, .74), pole=(1, .3, -.1), f=(-.5, -.8, 0), n=DN), **STEP)
HM = dict(pole=(.9, -.1, .2)); HM0 = m(hp=(0, -.05, -.045), hr=(4, 0, -20), cr=(0, 0, -40), dr=(18, 0, 0), ra=ra('w', (.10, -.04, 1.05), f=(-.1, .1, 1), n=(-1, 0, 0), **HM), **STEP)
HM1 = m(hp=(0, -.10, -.14), hr=(26, 0, 14), cr=(48, 0, 30), dr=(20, 0, 0), ra=ra('w', (.02, -.38, .70), f=(-.1, -.9, .3), n=(-1, 0, 0), **HM), **STEP)
CLINCH = dict(fl=.4, fr=.4, la=la('w', (.05, -.34, .84), f=(-.1, -.8, .3), n=DN), ra=ra('w', (.05, -.33, .84), f=(-.1, -.8, .3), n=DN))
KN0 = m(hp=(0, -.05, -.08), hr=(12, 0, -8), cr=(26, 0, -8), dr=(10, 0, 0), lf=ft('w', (.05, -.15, .025), (6, 0, 6)), rf=ft('k', (-.09, .10, .24), (62, 0, 0)), **CLINCH)
KN = m(pt=(0, .9), hp=(0, -.13, .0), hr=(-14, 0, 22), cr=(0, 0, 14), dr=(18, 0, 0), lf=ft('w', (.05, -.15, .025), (30, 0, 14)), rf=ft('k', (-.03, -.22, .44), (66, 0, 6), (0, -1, 1)), fl=.6, fr=.6, la=la('w', (.06, -.24, .66), f=(0, -.8, -.3), n=DN), ra=ra('w', (.06, -.23, .66), f=(0, -.8, -.3), n=DN))
UC0 = m(hp=(0, -.05, -.16), hr=(18, 0, -26), cr=(38, -6, -44), ra=ra('w', (.13, -.12, .50), pole=(.5, 1, -.4), f=(0, -.9, .3), n=(0, .3, 1)), **STEP)
UC = m(hp=(0, -.10, -.04), hr=(2, 0, 22), cr=(2, 0, 44), dr=(10, 0, 0), ra=ra('w', (.0, -.36, .87), pole=(.3, .1, -1), f=(0, -.2, 1), n=(0, 1, .1)), lf=STEP['lf'], rf=ft('w', (-.10, .06, .025), (52, 0, 6)))
# flying: superman punch
SP0 = {**AIR, 'cr': (8, 0, -30), 'fl': 1, 'fr': 1, 'la': la('c', (.07, -.20, .80), **SHELL), 'ra': ra('c', (.15, -.02, .80), **SHELL), 'rf': ft('h', (-.07, -.14, .34), (50, 0, 0), (0, -1, .8))}
SP1 = {**SP0, 'hp': (0, -.05, 0), 'hr': (22, 0, 18), 'cr': (32, 0, 48), 'dr': (4, 0, 0), 'ra': ra('c', (.05, -.40, .86), **FIST), 'rf': ft('h', (-.07, .26, .20), (80, 0, 0)), 'lf': ft('h', (.08, -.04, .14), (40, 0, 0))}
COVER = dict(pole=(.55, -.6, -1), f=(-.2, .15, 1), n=(-.2, 1, 0))
SHUTIN = m(hp=(0, .02, -.13), hr=(14, 0, -20), cr=(36, 0, -20), dr=(30, 0, 0), la=la('w', (.055, -.205, .86), **COVER), ra=ra('w', (.055, -.175, .86), **COVER))
def step(sg): return [(0, MM, 's'), (.09, m(hp=(sg*.05, 0, -.14), cr=(30, sg*12, -34), lf=ft('w', (.09+sg*.05, -.15, .025+(.025 if sg > 0 else 0)), (10, 0, 0)), rf=ft('w', (-.11+sg*.05, .13, .025+(.025 if sg < 0 else 0)), (32, 0, -42))), 'o'), (.2, MM, 's')]

# the special: STRIKES hits per round of the clip, each landing on its beat
STRIKES, SPAN = 10, .85
SEQ = [(JB, None), (CX, None), (HK, HK0), (EL, EL0), (KN, KN0), (HM1, HM0), (JB, None), (UC, UC0), (HK, HK0), (CX, None)]
FLURRY = [(0, SEQ[-1][0], 's')]
for i, (hit, wind) in enumerate(SEQ):
    t = SPAN*(i+1)/STRIKES
    if wind: FLURRY.append((t-SPAN/STRIKES*.5, wind, 's'))
    FLURRY.append((t, hit, 'i' if wind else 's'))
# arrows from the wrist: arm out, the other hand steadies it; then the call to the sky
AIM = m(hp=(0, .0, -.075), hr=(4, 0, -56), cr=(4, 0, -74), dr=(6, 0, 2), fl=.95, fr=.5, la=la('w', (.02, -.46, .80), pole=(.7, .2, -.8), f=(0, -1, -.25), n=DN), ra=ra('w', (-.02, -.24, .745), pole=(.3, 0, -1), f=(-.6, -.6, .4), n=(0, -.2, 1)), rf=ft('w', (-.11, .17, .025), (10, 0, -62)), lf=ft('w', (.07, -.16, .025), (0, 0, -8)))
KICKB = {**AIM, 'hp': (0, .015, -.08), 'cr': (-2, 0, -72), 'la': la('w', (.02, -.40, .86), pole=(.7, .2, -.8), f=(0, -1, .1), n=DN)}
CALL = m(hp=(0, .01, -.03), hr=(-2, 0, -16), cr=(-8, 0, -20), dr=(-10, 0, 0), fl=.9, fr=.6, la=la('w', (.13, -.06, 1.14), pole=(.8, .1, 0), f=(0, -.1, 1), n=FWD), ra=ra('w', (.17, -.10, .55), pole=(.6, .8, -.3), f=(-.2, -.6, -.7), n=(-1, 0, 0)))
DROP = {**CALL, 'hp': (0, -.03, -.07), 'cr': (12, 0, -44), 'dr': (8, 0, -4), 'la': la('w', (.05, -.44, .84), pole=(.7, .2, -.7), f=FWD, n=DN), 'fl': .3}
SPR = run(.2)
BECKON = m(hp=(0, .01, -.03), hr=(0, 0, -20), cr=(2, 0, -26), dr=(-4, 0, 4), fl=.1, la=la('w', (.10, -.36, .72), pole=(.6, .1, -1), f=(0, -.9, .2), n=(0, .3, 1)), ra=ra('w', (.17, -.04, .50), pole=(.6, .8, -.3), f=(-.1, -.4, -1), n=(-1, 0, 0)))
BECKON2 = {**BECKON, 'fl': .8, 'la': la('w', (.09, -.30, .78), pole=(.6, .1, -1), f=(0, -.1, 1), n=(0, 1, .2))}
WON = [(0, MM, 's'), (.4, {**CALL, 'fl': 1, 'fr': 1}, 's'), (1.3, {**CALL, 'fl': 1, 'fr': 1, 'dr': (-16, 4, 6)}, 's'), (1.8, BECKON, 's'), (2.0, BECKON2, 's'), (2.2, BECKON, 's'), (2.4, BECKON2, 's'), (2.6, BECKON, 's'), (3.2, {**BECKON, 'dr': (2, 8, 0)}, 's'), (3.8, MM, 's')]
CLIPS.update({
    'stance': (1.5, True, bob), 'walk_fwd': (.56, True, advance(1)), 'walk_back': (.6, True, advance(-1)), 'emote': (3.8, False, WON),
    'dash': (.18, False, [(0, MM, 's'), (.07, {**DL0, 'hp': (0, -.06, -.16)}, 'o'), (.18, DL0, 's')]), 'step_l': (.2, False, step(1)), 'step_r': (.2, False, step(-1)),
    'l1': (.32, False, [(0, MM, 's'), (.07, JB, 'i'), (.13, JB, 's'), (.32, MM, 's')]),
    'l2': (.34, False, [(0, MM, 's'), (.03, CX0, 's'), (.08, CX, 'i'), (.15, CX, 's'), (.34, MM, 's')]),
    'l3': (.5, False, [(0, MM, 's'), (.05, GK0, 'o'), (.12, GK1, 'i'), (.22, GK1, 's'), (.34, GK0, 's'), (.5, MM, 's')]),
    'heavy': (.7, False, [(0, MM, 's'), (.11, DL0, 's'), (.21, DL1, 's'), (.31, DL2, 'o'), (.38, DL2, 's'), (.48, DL3, 's'), (.54, DL3, 's'), (.7, MM, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.04, SP0, 's'), (.10, SP1, 'i'), (.32, SP1, 's'), (.44, AIR, 's')]),
    'rush': (1.1, False, [(0, MM, 's'), (.14, SPR, 's'), (.26, KN0, 's'), (.32, KN, 'o'), (.40, EL0, 's'), (.46, EL, 'i'), (.53, HM0, 's'), (.60, HM1, 'i'), (.68, UC0, 's'), (.75, UC, 'i'), (.86, UC, 's'), (1.1, MM, 's')]),
    'block': (.1, False, [(0, MM, 's'), (.1, SHUTIN, 'o')]), 'hit': (.4, False, [(0, MM, 's'), (.06, HIT, 'o'), (.16, HIT, 's'), (.4, MM, 's')]), 'getup': (.45, False, [(0, DOWN, 's'), (.22, RISE, 's'), (.45, MM, 's')]),
    'flurry': (SPAN, True, FLURRY), 'shoot': (.18, True, [(0, AIM, 's'), (.04, KICKB, 'o'), (.18, AIM, 's')]), 'signal': (1.0, False, [(0, AIM, 's'), (.3, CALL, 's'), (.62, CALL, 's'), (.78, DROP, 'o'), (1.0, DROP, 's')]),
})
shots(MM)
SHOTS.update({'l1': (.09,), 'l2': (.1,), 'l3': (.05, .15), 'heavy': (.11, .21, .34, .5), 'air_attack': (.2,), 'rush': (.14, .34, .47, .61, .77), 'block': (.1,), 'emote': (.8, 2.2), 'walk_fwd': (.1, .4), 'flurry': (.255, .34, .425, .51, .68), 'shoot': (0,), 'signal': (.5, .9)})
strings(MM, k1=round_kick(MM, .30), k2=round_kick(MM, .62, 2), l4=body_hook(MM), l5=(EL0, EL))
