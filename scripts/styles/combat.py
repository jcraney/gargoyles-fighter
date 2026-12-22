"""The strikes that make up the strings, the kicks, and how a body takes a blow. Shared by every style; each one passes its own guard `B` and may replace any of it.
Run inside rig_tarn.py after movement.py. Everything is drawn for the right side; `mirror` makes the left one.
  l1 l2 l4 l5 l3   the punch button     k1 k2 heavy   the kick button     juggle spike chase   in the air after a launch
A kick is drawn in five poses: load (weight off the leg), chamber (knee first, heel folded), hit (hip turned over), through, and back to the chamber.
"""
flip = lambda v: (-v[0], *v[1:])
def mirror(p):
    q = dict(p)
    for a, b in (('la', 'ra'), ('lf', 'rf')):
        for x, y in ((a, b), (b, a)):
            s = p[y]; q[x] = (s[0], *map(flip, s[1:])) if a == 'la' else (s[0], flip(s[1]), (s[2][0], -s[2][1], -s[2][2]), flip(s[3]))
    q['fl'], q['fr'], q['pt'] = p['fr'], p['fl'], p['pt'][::-1]; q['hp'] = flip(p['hp'])
    for n in ('hr', 'cr', 'dr'): q[n] = (p[n][0], -p[n][1], -p[n][2])
    return q
def other(keys): return [(t, mirror(p) if 0 < i < len(keys)-1 else p, e) for i, (t, p, e) in enumerate(keys)]
CARRY = dict(pole=(.4, 1, 0), f=(.4, .2, -.9), n=(-.8, 0, 0)); TIGHT = dict(pole=(.5, .3, -1), f=(-.1, -.5, .85), n=(-1, -.1, 0))
def arms_up(z=.80): return dict(fl=1, fr=1, la=la('c', (.06, -.17, z), **TIGHT), ra=ra('c', (.09, -.12, z-.02), **TIGHT))
def swing_arms(z=.80): return dict(fl=1, fr=.8, la=la('c', (.05, -.18, z), **TIGHT), ra=ra('c', (.22, .02, .60), **CARRY))
def planted(yaw, up=20, x=.05, y=-.10): return ft('w', (x, y, .025), (up, 0, yaw))

def round_kick(B, h, back=0, guard=None):
    """Knee comes up first and points at him, the hip rolls over the turned-out standing foot, and the shin whips through."""
    k = min(1, max(0, (h-.3)/.45)); G_ = guard or arms_up(); S_ = guard or swing_arms(); z = B['hp'][2]*.45; roll = 16+34*k
    load = {**B, **G_, 'pt': (0, .5), 'hp': (.025, -.02, z-.01), 'hr': (6, 2, -2), 'cr': (9, 0, -16), 'dr': (6, 0, -4), 'lf': planted(30, 14), 'rf': ft('k', (-.10, .05, .20+.06*k), (58, 0, 4), (-.15, -1, .3))}
    chamber = {**load, **S_, 'pt': (0, .9), 'hp': (.03, -.05, z*.6), 'hr': (0-back*.4, roll*.55, 36), 'cr': (6-back*.3, roll*.30, 14), 'dr': (6, 4, 0), 'lf': planted(76, 22), 'rf': ft('k', (-.25, -.05, .30+.19*k), (38, 34+20*k, 34), (-.35, -1, .25+.45*k))}
    hit = {**chamber, 'pt': (0, 1), 'hp': (.03, -.085, z*.4+.006), 'hr': (-2-back, roll, 80), 'cr': (4-back*.7, roll*.62, 52), 'dr': (6, 10*k, 6), 'lf': planted(118, 30), 'rf': ft('k', (-.03, -.485+.05*k, h), (16+6*k, 62+16*k, 16), (.45, -.35, .35+.4*k))}
    through = {**hit, 'hr': (-1-back, roll, 96), 'cr': (5-back*.7, roll*.6, 68), 'lf': planted(130, 28), 'rf': ft('k', (.11, -.44+.04*k, h-.015), (18, 66+12*k, 34), (.45, -.35, .35+.4*k))}
    fold = {**load, 'pt': (0, .8), 'hp': (.03, -.045, z*.8), 'hr': (3, roll*.4, 44), 'cr': (8, roll*.2, 26), 'dr': (6, 0, 0), 'lf': planted(72, 16), 'rf': ft('k', (-.08, -.17, .27+.12*k), (52, 14, 30), (-.1, -1, .5))}
    return load, chamber, hit, through, fold
def push_kick(B, h=.58, side=0, heel=False):
    """Straight up the middle: knee to the chest, then the hips push the foot out and the back leans away."""
    G_ = arms_up(.76); z = B['hp'][2]*.4
    load = {**B, **G_, 'pt': (0, .4), 'hp': (.02, .0, z), 'hr': (2, 0, -6), 'cr': (6, 0, -12), 'dr': (5, 0, 0), 'lf': planted(14, 8), 'rf': ft('k', (-.07, .0, .28), (56, 0, 0), (0, -1, .4))}
    chamber = {**load, 'pt': (0, 0), 'hp': (.015, -.02, z*.7), 'hr': (-7, 0, 2), 'cr': (5, 0, -4), 'lf': planted(18, 12), 'rf': ft('k', (-.055, -.17, .47), (24, 0, 0), (0, -.8, 1))}
    hit = {**chamber, 'hp': (.01, -.105, z*.4), 'hr': (-20, 0, 18), 'cr': (-9, 0, 8), 'dr': (10, 0, 0), 'lf': planted(30, 26), 'la': la('c', (.13, -.15, .70), **TIGHT), 'ra': ra('c', (.20, -.01, .60), **CARRY), 'rf': ft('k', (-.015, -.53, h), (-34 if heel else -20, 0, 0), (0, -.5, 1))}
    through = {**hit, 'hp': (.01, -.12, z*.4), 'hr': (-22, 0, 22), 'cr': (-10, 0, 10), 'rf': ft('k', (-.01, -.555, h+.005), (-30 if heel else -14, 0, 0), (0, -.5, 1))}
    fold = {**chamber, 'hp': (.015, -.06, z*.8), 'hr': (-4, 0, 4), 'cr': (6, 0, 0), 'rf': ft('k', (-.06, -.19, .40), (36, 0, 0), (0, -1, .8))}
    return load, chamber, hit, through, fold
def side_kick(B, h=.58):
    """Sideways on: the knee crosses the body, the hip turns over, the heel drives straight out."""
    G_ = arms_up(.76); z = B['hp'][2]*.4
    load = {**B, **G_, 'pt': (0, 0), 'hp': (.02, -.01, z), 'hr': (3, 4, 28), 'cr': (6, 2, 20), 'dr': (4, 0, 0), 'lf': planted(60, 12), 'rf': ft('k', (-.05, -.02, .28), (36, 0, 20), (-.2, -1, .4))}
    chamber = {**load, 'hp': (.015, -.03, z*.6), 'hr': (0, 24, 78), 'cr': (4, 16, 66), 'dr': (4, 6, 10), 'lf': planted(104, 18), 'rf': ft('k', (-.03, -.18, .47), (0, 30, 74), (-.5, -.4, .8))}
    hit = {**chamber, 'hp': (.01, -.075, z*.3), 'hr': (0, 44, 92), 'cr': (0, 34, 84), 'dr': (4, 12, 14), 'lf': planted(132, 26), 'ra': ra('c', (.16, -.02, .60), **CARRY), 'rf': ft('k', (-.01, -.54, h), (0, 46, 86), (-.7, -.3, .7))}
    through = {**hit, 'hp': (.01, -.09, z*.3), 'rf': ft('k', (-.01, -.56, h+.005), (0, 48, 88), (-.7, -.3, .7))}
    fold = {**chamber, 'hr': (2, 16, 60), 'cr': (6, 10, 46), 'lf': planted(80, 14), 'rf': ft('k', (-.05, -.17, .38), (20, 20, 50), (-.3, -1, .6))}
    return load, chamber, hit, through, fold
def back_kick(B, h=.60):
    """Turns his back, looks over the shoulder, and the heel goes straight through; the turn carries on all the way round to the guard."""
    G_ = arms_up(.76); K = lambda **k: {**B, **G_, **k}; full = lambda v: (v[0], v[1], v[2]-360)
    a = K(hp=(0, -.03, -.05), hr=(8, 0, -118), cr=(12, 0, -140), dr=(4, 0, -112), lf=ft('w', (.02, -.12, .025), (16, 0, -112)), rf=ft('w', (.05, .05, .025), (32, 0, -130)))
    b = K(hp=(0, -.05, -.02), hr=(20, 0, -176), cr=(32, 0, -184), dr=(16, 0, -160), rf=ft('k', (.03, -.17, .40), (70, 0, -180), (0, .6, .2)), lf=ft('w', (.02, -.12, .025), (20, 0, -168)))
    c = K(hp=(0, -.06, .0), hr=(44, 0, -186), cr=(62, 0, -192), dr=(32, 0, -160), rf=ft('k', (.0, -.54, h), (-10, 0, -180), (0, .3, -1)), lf=ft('w', (.02, -.12, .025), (24, 0, -182)))
    d = K(hp=(0, -.03, -.05), hr=(10, 0, -276), cr=(14, 0, -290), dr=(6, 0, -290), rf=ft('k', (-.09, .04, .20), (42, 0, -270), (-.3, -1, 0)), lf=ft('w', (.03, -.13, .025), (20, 0, -290)))
    e = {**B, **{n: full(B[n]) for n in ('hr', 'cr', 'dr')}, 'lf': (*B['lf'][:2], full(B['lf'][2]), B['lf'][3]), 'rf': (*B['rf'][:2], full(B['rf'][2]), B['rf'][3])}
    return a, b, c, d, e
def heel_kick(B, h=.80):
    """Spinning heel kick: the same turn, but the leg comes round straight, like a gate."""
    a, b, c, d, e = back_kick(B); fl_ = dict(fl=.4, fr=.4, la=la('c', (.24, .02, .74), **CARRY), ra=ra('c', (.24, .02, .74), **CARRY))
    b = {**b, **fl_, 'hr': (14, -10, -170), 'cr': (22, -14, -196), 'rf': ft('k', (.20, .10, .40), (40, -20, -150), (.3, .5, .4))}
    c = {**c, **fl_, 'hr': (18, -46, -214), 'cr': (14, -40, -236), 'dr': (0, -14, -200), 'rf': ft('k', (.02, -.45, h), (0, -70, -215), (.5, .3, .8)), 'lf': ft('w', (.02, -.12, .025), (28, 0, -214))}
    f = {**c, 'hr': (12, -30, -252), 'cr': (10, -26, -272), 'rf': ft('k', (-.30, -.30, h-.18), (10, -50, -250), (0, -.5, .8)), 'lf': ft('w', (.02, -.12, .025), (22, 0, -250))}
    return a, b, c, f, {**d}, e
def knee(B, h=.44):
    """Both hands pull him down onto it."""
    P_ = dict(f=(-.1, -.8, .3), n=DN); z = B['hp'][2]*.5
    load = {**B, 'hp': (0, -.05, z-.02), 'hr': (10, 0, -10), 'cr': (15, 0, -8), 'dr': (5, 0, 0), 'fl': .4, 'fr': .4, 'la': la('w', (.05, -.34, .86), **P_), 'ra': ra('w', (.05, -.33, .86), **P_), 'lf': planted(6, 8, .05, -.15), 'rf': ft('k', (-.09, .08, .24), (62, 0, 0))}
    hit = {**load, 'pt': (0, .9), 'hp': (.01, -.135, .012), 'hr': (-15, 0, 26), 'cr': (-8, 0, 18), 'dr': (10, 0, 4), 'fl': .7, 'fr': .7, 'la': la('w', (.06, -.21, .66), f=(0, -.8, -.3), n=DN), 'ra': ra('w', (.07, -.19, .65), f=(0, -.8, -.3), n=DN), 'lf': planted(16, 34, .05, -.15), 'rf': ft('k', (-.03, -.21, h), (66, 0, 6), (0, -1, 1))}
    return load, hit

def kick_clip(B, parts, at, end, hold=.03):
    """Poses onto the clock: `at` is the moment it lands."""
    if len(parts) == 6: a, b, c, d, f, e = parts; return [(0, B, 's'), (at*.42, a, 's'), (at*.74, b, 's'), (at, c, 'l'), (at+hold+.04, d, 's'), (at+(end-at)*.62, f, 's'), (end, e, 's')]
    load, chamber, hit, through, fold = parts
    last = fold if fold['hr'][2] > -200 else None
    if last is None: return [(0, B, 's'), (at*.44, load, 's'), (at*.74, chamber, 's'), (at, hit, 'i'), (at+hold+.02, {**hit, 'cr': (hit['cr'][0]-6, *hit['cr'][1:])}, 's'), (at+(end-at)*.60, through, 's'), (end, fold, 's')]
    return [(0, B, 's'), (at*.36, load, 's'), (at*.70, chamber, 's'), (at, hit, 'l'), (at+hold, through, 's'), (at+hold+(end-at-hold)*.45, fold, 's'), (end, B, 's')]

# ---- hands: each is (wind-up, hit); `lead` step puts the front foot down where the blow lands
FST = dict(f=FWD, n=DN)
def body_of(B, hp, hr, cr, dr=None, step=True):
    d = {**B, 'hp': (hp[0], hp[1], B['hp'][2]+hp[2]), 'hr': (B['hr'][0]*.6+hr[0], hr[1], hr[2]), 'cr': (B['cr'][0]*.7+cr[0], cr[1], cr[2]), 'dr': dr or (B['dr'][0], 0, 0), 'fl': 1, 'fr': 1}
    if step: d['lf'] = ft('w', (B['lf'][1][0], B['lf'][1][1]-.07, .025), (B['lf'][2][0]*.4, 0, B['lf'][2][2]))
    return d
def drive(p, y=.06, yaw=0): return ft('w', (p['rf'][1][0], y, .025), (48, 0, yaw))
def body_hook(B):
    """Lead hand under the elbow, from a dip to the left."""
    a = {**body_of(B, (.03, -.04, -.05), (6, 6, -30), (10, 10, -52)), 'la': la('w', (.20, -.13, .56), pole=(.8, .7, -.3), f=(-.3, -.9, .1), n=DN)}
    b = {**body_of(B, (-.005, -.085, -.03), (3, 2, 14), (6, 4, 34)), 'la': la('w', (-.02, -.37, .62), pole=(1, .1, -.2), f=(-.75, -.7, .1), n=(0, .1, -1))}
    return a, {**b, 'rf': ft('w', (B['rf'][1][0], B['rf'][1][1], .025), (26, 0, -10))}
def overhand(B):
    """Rear hand over the top, all the weight behind it."""
    a = {**body_of(B, (-.02, -.02, -.02), (0, -4, -36), (2, -8, -62)), 'ra': ra('w', (.19, .02, .92), pole=(1, .5, .3), f=(-.2, -.6, .8), n=(-.6, -.5, -.6))}
    b = {**body_of(B, (.015, -.10, -.03), (8, 4, 24), (14, 6, 52)), 'ra': ra('w', (-.03, -.42, .80), pole=(1, -.1, .5), f=(-.2, -1, -.3), n=(-.3, .2, -1))}
    return a, {**b, 'rf': drive(B)}
def upper(B, left=False):
    a = {**body_of(B, (0, -.03, -.07), (6, 0, -26), (12, -5, -44)), 'ra': ra('w', (.12, -.11, .50), pole=(.5, 1, -.4), f=(0, -.9, .3), n=(0, .3, 1))}
    b = {**body_of(B, (0, -.09, .03), (-4, 0, 22), (-8, 0, 44), (-4, 0, 0)), 'ra': ra('w', (0, -.33, .95), pole=(.3, .1, -1), f=(0, -.2, 1), n=(0, 1, .1))}
    b['rf'] = drive(B); return (mirror(a), mirror(b)) if left else (a, b)
def hand_clip(B, a, b, at, end, hold=.07):
    past = {**b, 'cr': (b['cr'][0]+3, b['cr'][1], b['cr'][2]+(8 if b['cr'][2] > 0 else -8))}
    return [(0, B, 's'), (at*.5, a, 's'), (at, b, 'i'), (at+hold, past, 's'), (end, B, 's')]

# ---- in the air
def aerial(B, up=None, down=None):
    G_ = arms_up(.78); up0 = {**AIR, **G_, 'hp': (0, 0, 0), 'hr': (10, 0, -18), 'cr': (18, 0, -20), 'pt': (0, .8), 'rf': ft('h', (-.08, .16, .22), (70, 0, 0)), 'lf': ft('h', (.08, -.12, .30), (44, 0, 0), (.1, -1, .7))}
    up1 = {**up0, 'hr': (-26, 0, 22), 'cr': (-20, 0, 18), 'dr': (14, 0, 0), 'la': la('c', (.22, -.02, .70), **CARRY), 'ra': ra('c', (.24, .06, .66), **CARRY), 'rf': ft('h', (-.03, -.36, .56), (18, 0, 0), (0, -.4, 1)), 'lf': ft('h', (.08, .04, .14), (62, 0, 0))}
    LK = dict(pole=(.9, .1, .3), n=(-1, 0, 0))
    dn0 = {**AIR, 'fl': 1, 'fr': 1, 'hr': (-14, 0, 0), 'cr': (-30, 0, 0), 'dr': (4, 0, 0), 'la': la('c', (.025, .03, 1.13), f=(-.1, .5, 1), **LK), 'ra': ra('c', (.025, .03, 1.13), f=(-.1, .5, 1), **LK), 'lf': ft('h', (.09, .10, .20), (66, 0, 0)), 'rf': ft('h', (-.09, .14, .22), (70, 0, 0))}
    dn1 = {**dn0, 'hr': (26, 0, 0), 'cr': (46, 0, 0), 'dr': (18, 0, 0), 'la': la('c', (.025, -.36, .72), f=(-.1, -1, -.3), **LK), 'ra': ra('c', (.025, -.36, .72), f=(-.1, -1, -.3), **LK), 'lf': ft('h', (.09, -.14, .30), (40, 0, 0), (.1, -1, .6)), 'rf': ft('h', (-.09, -.08, .27), (46, 0, 0), (-.1, -1, .6))}
    u0, u1 = up or (up0, up1); d0, d1 = down or (dn0, dn1)
    return {'juggle': (.38, False, [(0, u0, 's'), (.015, u0, 's'), (.105, u1, 's'), (.17, u1, 's'), (.38, AIR, 's')]), 'spike': (.54, False, [(0, AIR, 's'), (.075, d0, 's'), (.165, d1, 'i'), (.30, d1, 's'), (.54, AIR, 's')])}
def flying(u):
    """After him: body stretched into the flight, one knee up, one arm already drawn back."""
    b = .01*sin(u); return {**AIR, 'pt': (.5, 1), 'hp': (0, -.04, b), 'hr': (34, 0, -14), 'cr': (44, 0, -30), 'dr': (-26, 0, 4), 'fl': .7, 'fr': 1, 'la': la('c', (.13, -.27, .80), pole=(.7, .3, -.7), f=(-.2, -1, .2), n=DN), 'ra': ra('c', (.24, .14, .66), pole=(.5, 1, .1), f=(.1, -.5, -.6), n=(-.8, 0, -.3)), 'lf': ft('h', (.07, -.13, .33+b), (56, 0, 0), (.1, -1, .7)), 'rf': ft('h', (-.07, .22, .10), (72, 0, 0))}

# ---- taking it: the head goes first, then the shoulders, and a foot catches the weight
LOOSE_ = dict(f=(.5, -.6, -.5))
def struck(B):
    def side(sg):                                                                # sg 1: thrown to his own left
        q = {**B, 'hp': (.025, .055, B['hp'][2]-.02), 'hr': (-3, 8, 6), 'cr': (-8, 16, 24), 'dr': (-8, 24, 48), 'fl': .4, 'fr': .4, 'la': la('c', (.22, -.05, .70), **LOOSE_), 'ra': ra('c', (.17, -.20, .72), **LOOSE_), 'lf': ft('w', (.12, -.06, .025), (10, 0, 14)), 'rf': ft('w', (-.10, .16, .025), (30, 0, -30))}
        return q if sg > 0 else mirror(q)
    def fall(p, back): return [(0, B, 's'), (.055, p, 'o'), (.14, {**p, 'hp': (p['hp'][0]*1.2, p['hp'][1]+back, p['hp'][2]-.015), 'dr': tuple(x*.7 for x in p['dr'])}, 's'), (.40, B, 's')]
    fold = {**B, 'hp': (0, .10, B['hp'][2]-.05), 'hr': (26, 0, -14), 'cr': (52, -4, -18), 'dr': (40, 0, 4), 'fl': .6, 'fr': .6, 'la': la('c', (.10, -.17, .58), pole=(.8, .5, -.4), f=(-.8, -.3, 0), n=(0, 1, 0)), 'ra': ra('c', (.12, -.15, .60), pole=(.8, .5, -.4), f=(-.8, -.3, 0), n=(0, 1, 0)), 'lf': ft('w', (.10, -.07, .025), (14, 0, 6)), 'rf': ft('w', (-.11, .15, .025), (34, 0, -30))}
    back = {**HIT, 'hp': (0, .06, min(-.04, B['hp'][2])), 'lf': ft('w', (.09, -.07, .025), (4, 0, 4)), 'rf': ft('w', (-.10, .17, .025), (30, 0, -34))}
    return {'hit': (.4, False, fall(back, .02)), 'hit_l': (.4, False, fall(side(1), .015)), 'hit_r': (.4, False, fall(side(-1), .015)), 'hit_body': (.4, False, fall(fold, .02))}

def round_again(p, turns=1): return {**p, **{n: (p[n][0], p[n][1], p[n][2]+360*turns) for n in ('hr', 'cr', 'dr')}, **{n: (*p[n][:2], (p[n][2][0], p[n][2][1], p[n][2][2]+360*turns), p[n][3]) for n in ('lf', 'rf')}}
def back_fist(B, at=.11, end=.39, open_=False):
    """All the way round to his left, the far hand arriving with the whole turn behind it."""
    G_ = arms_up(.76); z = B['hp'][2]*.7
    a = {**B, **G_, 'hp': (0, -.04, z), 'hr': (4, 0, 120), 'cr': (6, 0, 146), 'dr': (4, 0, 190), 'lf': ft('w', (.03, -.14, .025), (30, 0, 110)), 'rf': ft('w', (.0, -.04, .05), (34, 0, 130))}
    b = {**a, 'hp': (0, -.07, z), 'hr': (3, 0, 236), 'cr': (3, 0, 268), 'dr': (2, 0, 340), 'fl': 0 if open_ else 1, 'la': la('c', (.45, -.02, .84), pole=(.4, 1, 0), f=(1, -.1, 0), n=(0, 1, .2)), 'lf': ft('w', (.05, -.15, .025), (26, 0, 270)), 'rf': ft('w', (-.06, .02, .025), (16, 0, 280))}
    c = {**b, 'hr': (3, 0, 276), 'cr': (4, 0, 306), 'dr': (3, 0, 352), 'la': la('c', (.38, .08, .74), pole=(.4, 1, 0), f=(1, .1, -.2), n=(0, 1, .2)), 'lf': ft('w', (.07, -.14, .025), (20, 0, 320)), 'rf': ft('w', (-.09, .07, .025), (12, 0, 318))}
    return [(0, B, 's'), (at*.55, a, 's'), (at, b, 'l'), (at+.07, c, 's'), (end, round_again(B), 's')]
def rebase(old, new):
    """A style built on another one stands differently: every clip that starts or ends in the old guard now does in the new one."""
    for n, (t, loop, src) in list(CLIPS.items()):
        if not callable(src): CLIPS[n] = (t, loop, [(s, new if p == old else p, e) for s, p, e in src])
def strings(B, k1=None, k2=None, heavy=None, l4=None, l5=None, up=None, down=None):
    """Everything a style needs beyond its own l1, l2, l3: pass (poses) to use another blow in a place."""
    CLIPS.update({
        'l4': (.36, False, l4 if isinstance(l4, list) else hand_clip(B, *(l4 or body_hook(B)), .10, .36)), 'l5': (.39, False, l5 if isinstance(l5, list) else hand_clip(B, *(l5 or overhand(B)), .11, .39)),
        'k1': (.41, False, kick_clip(B, k1 or round_kick(B, .34), .12, .41)), 'k2': (.49, False, k2 if isinstance(k2, list) else other(kick_clip(B, k2 or round_kick(B, .60, 4), .15, .49))),
        'chase': (.8, True, flying), **aerial(B, up, down), **struck(B)})
    if heavy: CLIPS['heavy'] = (.7, False, kick_clip(B, heavy, .25, .7, .05))
SHOTS.update({'l4': (.05, .11), 'l5': (.05, .12), 'k1': (.045, .085, .125, .27), 'k2': (.055, .105, .155, .30), 'juggle': (.03, .12), 'spike': (.09, .18), 'chase': (0,), 'hit_l': (.07,), 'hit_r': (.07,), 'hit_body': (.1,), 'hit': (.07,)})
