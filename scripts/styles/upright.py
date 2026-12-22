"""Shared by the armoured fighters: tall, chest up, chin level, never hunched, whether they walk, strike, block or fire.
Run by operative.py and commander.py. `relax` is the pose between exchanges, `stance` the guard.
"""
HANG = dict(pole=(.45, .9, .1), f=(-.05, -.18, -1), n=(-1, .1, 0))
def tall(**k): return {**U_, **k}
def relaxed(u):
    """Standing at ease: arms down, weight settled on one leg, only the breath moving."""
    b, s = sin(2*u), sin(u)
    return dict(pt=(0, 0), hp=(.010+.004*s, .005, -.012-.002*b), hr=(0, 1.5, -6), cr=(-3-1.2*b, -1.5, -8+1.5*s), dr=(-5+.8*b, -2, -4+5*sin(u-.15)), fl=.4, fr=.4,
                la=la('w', (.165, -.035, .475+.004*b), **HANG), ra=ra('w', (.165, -.025, .475+.004*b), **HANG), lf=ft('w', (.085, -.055, .025), (0, 0, 12)), rf=ft('w', (-.085, .035, .025), (0, 0, -16)))
RX = relaxed(0)
def stride(sign, arms):
    """A level, unhurried walk: straight back, long step, no bounce."""
    k = walk(sign)
    def fn(u):
        q = k(u); s = sin(u)
        return {**arms(u), 'hp': (.006*s, -.005, -.028-.006*cos(2*u-.3)), 'hr': (2*sign, 0, -14+5*s), 'cr': (1+sign, 0, -20-3*s), 'dr': (-1, 0, -2), 'lf': q['lf'], 'rf': q['rf']}
    return fn
def upright_run(u):
    q = run(u); return {**q, 'hp': (0, -.02, -.035+.018*cos(2*u+.55)), 'hr': (9, 0, q['hr'][2]), 'cr': (10, 0, q['cr'][2]), 'dr': (0, 0, 0)}
# the laser: one straight arm, the other hand resting under it, looking down the barrel from full height
AIMU = dict(pt=(0, 0), hp=(0, .005, -.02), hr=(0, 0, 30), cr=(-1, 0, 56), dr=(0, 0, 2), fl=.7, fr=1, ra=ra('w', (.02, -.46, .815), pole=(.6, .1, -.9), f=FWD, n=DN), la=la('w', (.12, -.02, .50), **HANG), lf=ft('w', (.075, -.10, .025), (0, 0, 14)), rf=ft('w', (-.085, .07, .025), (4, 0, -30)))
AIMK = {**AIMU, 'hp': (0, .014, -.022), 'cr': (-4, 0, 53), 'ra': ra('w', (.02, -.41, .855), pole=(.6, .1, -.9), f=(0, -1, .2), n=DN)}
# the palm strike, driven from the back foot with the spine straight
PU0 = dict(pt=(0, 0), hp=(0, .015, -.03), hr=(0, 0, -34), cr=(0, 0, -56), dr=(2, 0, 0), fl=.3, fr=-.1, ra=ra('w', (.12, -.03, .72), pole=(.7, .8, -.2), f=(.1, -.5, .8), n=FWD), la=la('w', (.04, -.32, .76), pole=(.5, .1, -1), f=(-.3, -.8, .4), n=(-1, 0, 0)), lf=ft('w', (.075, -.12, .025), (2, 0, 0)), rf=ft('w', (-.09, .10, .025), (8, 0, -40)))
PU1 = {**PU0, 'hp': (0, -.075, -.035), 'hr': (3, 0, 20), 'cr': (4, 0, 46), 'dr': (1, 0, 0), 'ra': ra('w', (-.01, -.47, .80), pole=(.7, .1, -.8), f=(0, -.35, 1), n=FWD), 'la': la('w', (.10, -.12, .70), pole=(.6, .6, -.6), f=(-.2, -.8, .4), n=(-1, 0, 0)), 'lf': ft('w', (.075, -.20, .025), (0, 0, 0)), 'rf': ft('w', (-.09, .07, .025), (38, 0, -12))}
# seize them, swing them round (the game turns the body), let go
SEIZE = dict(pole=(.6, .3, -.8), f=(-.15, -1, .1), n=(-.8, 0, -.4))
TO0 = dict(pt=(0, 0), hp=(0, -.05, -.03), hr=(5, 0, 0), cr=(7, 0, 0), dr=(0, 0, 0), fl=.1, fr=.1, la=la('w', (.10, -.42, .82), **SEIZE), ra=ra('w', (.10, -.42, .82), **SEIZE), lf=ft('w', (.09, -.16, .025), (0, 0, 6)), rf=ft('w', (-.10, .08, .025), (24, 0, -20)))
TO1 = {**TO0, 'hp': (0, .02, -.055), 'hr': (-5, 0, 0), 'cr': (-10, 0, 0), 'dr': (-2, 0, 0), 'fl': 1, 'fr': 1, 'la': la('w', (.09, -.36, .80), **SEIZE), 'ra': ra('w', (.09, -.36, .80), **SEIZE), 'lf': ft('w', (.12, -.08, .025), (6, 0, 20)), 'rf': ft('w', (-.12, .04, .025), (12, 0, -30))}
TO2 = {**TO1, 'hp': (0, .02, -.05), 'lf': ft('w', (.11, -.05, .07), (22, 0, 34)), 'rf': ft('w', (-.11, -.01, .025), (10, 0, -8))}
TO3 = {**TO1, 'hp': (0, .02, -.05), 'lf': ft('w', (.11, -.02, .025), (10, 0, 8)), 'rf': ft('w', (-.11, .03, .07), (22, 0, -36))}
TO4 = {**TO1, 'hp': (0, -.07, -.025), 'hr': (6, 0, 14), 'cr': (8, 0, 34), 'dr': (0, 0, 0), 'fl': -.1, 'fr': -.1, 'la': la('w', (.16, -.32, .78), pole=(.7, .3, -.6), f=(0, -1, .3), n=DN), 'ra': ra('w', (.02, -.46, .86), pole=(.6, .1, -.8), f=(0, -1, .3), n=DN), 'lf': ft('w', (.10, -.18, .025), (0, 0, 4)), 'rf': ft('w', (-.10, .07, .025), (40, 0, -14))}
def upright_clips(rest, arms):
    SD = {**rest, 'hp': (0, -.04, -.045), 'hr': (9, 0, -14), 'cr': (11, 0, -22), 'dr': (0, 0, 0), 'lf': ft('w', (.075, -.20, .03), (0, 0, 0)), 'rf': ft('w', (-.08, .20, .025), (46, 0, -10))}
    def side(sg): return [(0, rest, 's'), (.09, {**rest, 'hp': (sg*.05, 0, -.045), 'hr': (0, sg*5, rest['hr'][2])}, 'o'), (.2, rest, 's')]
    CLIPS.update({
        'relax': (5.0, True, relaxed), 'walk_fwd': (.68, True, stride(1, arms)), 'walk_back': (.72, True, stride(-1, arms)), 'run': (.52, True, upright_run),
        'dash': (.18, False, [(0, rest, 's'), (.07, SD, 'o'), (.18, SD, 's')]), 'step_l': (.2, False, side(1)), 'step_r': (.2, False, side(-1)),
        'hit': (.4, False, [(0, rest, 's'), (.06, HIT, 'o'), (.16, HIT, 's'), (.4, rest, 's')]), 'getup': (.45, False, [(0, DOWN, 's'), (.22, RISE, 's'), (.45, rest, 's')]),
        'toss': (1.25, False, [(0, rest, 's'), (.14, TO0, 'o'), (.28, TO1, 's'), (.42, TO2, 's'), (.56, TO1, 's'), (.70, TO3, 's'), (.82, TO1, 's'), (.92, TO4, 'i'), (1.06, TO4, 's'), (1.25, rest, 's')]),
    })
    shots(rest)
    CLIPS.update({'fire_arm': (.54, False, fire(rest, AIMU, AIMK)), 'shoot': (.18, True, [(0, AIMU, 's'), (.04, AIMK, 'o'), (.18, AIMU, 's')]),
                  'palm': (.56, False, [(0, rest, 's'), (.10, PU0, 'o'), (.17, PU1, 'i'), (.36, PU1, 's'), (.56, rest, 's')])})
def round_of(seq, span):
    """Blows evenly spaced, for `flurry`: seq is [(hit, wind-up or None)]."""
    k = [(0, seq[-1][0], 's')]
    for i, (hit, wind) in enumerate(seq):
        t = span*(i+1)/len(seq)
        if wind: k.append((t-span/len(seq)*.5, wind, 's'))
        k.append((t, hit, 'i' if wind else 's'))
    return k
