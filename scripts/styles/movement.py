"""Ways to get about, shared by every style: running upright, and for winged fighters all fours, climbing, perching and striking out of a glide.
Run inside rig_tarn.py, with its pose helpers. In the air the game tilts and rolls the whole body (fighter.ts); here he is drawn upright.
"""
GRIP = dict(pole=(.75, .55, .15), f=(.1, -1, -.15), n=DN)
def hand(sg, p, h, **k):
    """A hand on a spot in the world, whatever the hips do."""
    return arm(sg, 'w', (p[0]-sg*h[0], p[1]-h[1], p[2]-h[2]-.05), **{**GRIP, **k})
def paw(x, y0, amp, lift, duty):
    """One foot's round: 0..duty on the ground sliding back, the rest swinging forward through the air. -> y, height, how far through the swing (0 on the ground)"""
    x %= 1
    if x < duty: return y0-amp+2*amp*x/duty, 0, 0
    t = (x-duty)/(1-duty); return y0+amp-2*amp*ease(t), lift*math.sin(math.pi*t), t

def run(u):
    def leg(sg, ph):
        y, z, t = paw(ph, -.01, .21, .15, .36); up = math.sin(math.pi*t)
        return ft('w', (sg*.06, y, .025+z), ((18+34*min(1, (ph % 1)/.36)) if t == 0 else 52-34*ease(t)+34*up, 0, -sg*2))
    s = sin(u+.1); pump = dict(pole=(.35, 1, -.2), f=(-.1, -.8, .5), n=(-1, 0, -.2))
    return g(pt=(0, 0), hp=(0, -.03, -.055+.022*cos(2*u+.55)), hr=(20, 0, 11*s), cr=(28, 0, -15*s), dr=(8, 0, 0), fl=.45, fr=.45, lf=leg(1, u), rf=leg(-1, u+.5),
             la=la('c', (.17, -.04+.16*s, .66-.05*s), **pump), ra=ra('c', (.17, -.04-.16*s, .66+.05*s), **pump))
def on_fours(u, hind, fore, h, hr, cr, dr, duty, feet):
    def leg(sg, ph):
        y, z, t = paw(ph, feet[0], feet[1], feet[2], duty); return ft('w', (sg*.095, y, .025+z), (34+22*math.sin(math.pi*t), 0, -sg*8), (sg*.35, -1, 0))
    def fore_(sg, ph):
        y, z, t = paw(ph, feet[3], feet[4], feet[5], duty); lift = math.sin(math.pi*t)
        return hand(sg, (.10, y, .045+z), h, f=(.05, -1+.5*lift, -.1-.8*lift), n=(0, -.5*lift, -1))
    return dict(pt=(0, 0), hp=h, hr=hr, cr=cr, dr=dr, fl=.12, fr=.12, lf=leg(1, u+hind[0]), rf=leg(-1, u+hind[1]), la=fore_(1, u+fore[0]), ra=fore_(-1, u+fore[1]))
def run4(u):
    """A bounding gallop: the hind legs drive together, the spine opens, the hands catch."""
    b = sin(u+.12); return on_fours(u, (0, .09), (.46, .56), (0, .13+.02*b, -.17+.03*cos(u-.28)), (62+20*b, 0, 0), (76-14*b, 0, 0), (8-6*b, 0, 0), .36, (.16, .25, .12, -.25, .24, .13))
def crawl(u): return on_fours(u, (0, .5), (.25, .75), (.012*sin(u), .13, -.245+.008*cos(2*u)), (66, 4*sin(u), 5*sin(u)), (76, -5*sin(u), -6*sin(u)), (6, 0, 4*sin(u)), .66, (.13, .10, .05, -.23, .10, .06))
def climb(u):
    """Claws in the stone: opposite hand and foot reach while the other two hold. One round climbs CLIMB body heights."""
    WALL = -.235; h = (.022*sin(u), .0, -.03)
    def up(ph, z0, amp, out):
        x = ph % 1
        if x < .62: return z0+amp-2*amp*x/.62, 0
        t = (x-.62)/.38; return z0-amp+2*amp*ease(t), out*math.sin(math.pi*t)
    def h_(sg, ph): z, o = up(ph, .90, .13, .07); return hand(sg, (.15, WALL+o, z), h, pole=(.8, .5, -.6), f=(0, -.25, 1), n=(0, -1, -.1))
    def f_(sg, ph): z, o = up(ph, .27, .13, .07); return ft('k', (sg*.13, WALL+.13+o, z), (-22, 0, -sg*22), (sg*.9, -1, .3))
    return dict(pt=(0, 0), hp=h, hr=(10, 5*sin(u), 6*sin(u)), cr=(4, -6*sin(u), -7*sin(u)), dr=(-26, 0, 0), fl=.3, fr=.3, la=h_(1, u), ra=h_(-1, u+.5), lf=f_(1, u+.5), rf=f_(-1, u))
def perch(u):
    b = .006*sin(u); h = (0, .06, -.29+b)
    return dict(pt=(0, 0), hp=h, hr=(34, 0, 0), cr=(52+2*sin(u), 0, 3*sin(u-.1)), dr=(4, 0, 9*sin(u-.2)), fl=.35, fr=.35, lf=ft('w', (.15, .0, .025), (16, 0, 26), (.6, -1, .2)), rf=ft('w', (-.15, .0, .025), (16, 0, -26), (-.6, -1, .2)),
                la=hand(1, (.055, -.17, .045), h), ra=hand(-1, (.055, -.17, .045), h))

# ---- out of the glide
FLY = soar(0)
SPREAD = dict(pole=(.3, 1, 0), f=(.8, .1, .5), n=(0, -1, 0))
RAKE0 = {**FLY, 'cr': (-20, 0, 0), 'fl': -.1, 'fr': -.1, 'la': la('c', (.27, .02, 1.02), **SPREAD), 'ra': ra('c', (.27, .02, 1.02), **SPREAD)}
SLASH = dict(pole=(.8, -.1, .3), f=(-.35, -.7, .5), n=(-.5, .4, -.6))
RAKE1 = {**FLY, 'cr': (16, 0, 0), 'dr': (-34, 0, 0), 'fl': .1, 'fr': .1, 'la': la('c', (.02, -.26, .96), **SLASH), 'ra': ra('c', (.06, -.29, .88), **SLASH)}
RAKE2 = {**FLY, 'cr': (26, 0, 0), 'dr': (-30, 0, 0), 'fl': .3, 'fr': .3, 'la': la('c', (-.07, -.19, .66), **SLASH), 'ra': ra('c', (-.03, -.22, .62), **SLASH)}
BACKARMS = dict(la=la('c', (.32, .06, .84), **SPREAD), ra=ra('c', (.32, .06, .84), **SPREAD), fl=0, fr=0)
TAL0 = {**FLY, **BACKARMS, 'hr': (14, 0, 0), 'cr': (18, 0, 0), 'dr': (0, 0, 0), 'pt': (0, 0), 'lf': ft('h', (.08, -.20, .40), (30, 0, 6), (.2, -1, .8)), 'rf': ft('h', (-.08, -.20, .40), (30, 0, -6), (-.2, -1, .8))}
TAL1 = {**FLY, **BACKARMS, 'hr': (-18, 0, 0), 'cr': (4, 0, 0), 'dr': (22, 0, 0), 'pt': (0, 0), 'lf': ft('h', (.07, -.39, .33), (-42, 0, 4), (.2, -.6, 1)), 'rf': ft('h', (-.07, -.39, .33), (-42, 0, -4), (-.2, -.6, 1))}
CROSS = dict(pole=(.6, -.2, -1), f=(-.6, -.1, .7), n=(0, 1, 0))
ROLL0 = {**FLY, 'cr': (6, 0, 0), 'dr': (-30, 0, 0), 'fl': .6, 'fr': .6, 'la': la('c', (-.03, -.15, .80), **CROSS), 'ra': ra('c', (.0, -.18, .76), **CROSS)}
TUCKED = {**FLY, 'hr': (10, 0, 0), 'cr': (40, 0, 0), 'dr': (52, 0, 0), 'pt': (.6, .6), 'fl': .8, 'fr': .8, 'la': la('c', (.13, -.23, .62), pole=(.9, .2, -.4), f=(-.5, -.5, -.3), n=(-.4, .8, 0)), 'ra': ra('c', (.13, -.23, .62), pole=(.9, .2, -.4), f=(-.5, -.5, -.3), n=(-.4, .8, 0)),
          'lf': ft('h', (.08, -.11, .37), (60, 0, 0), (.3, -1, 1)), 'rf': ft('h', (-.08, -.11, .37), (60, 0, 0), (-.3, -1, 1))}
AXE = {**FLY, **BACKARMS, 'hr': (-10, 0, 0), 'cr': (6, 0, 0), 'dr': (20, 0, 0), 'pt': (.6, 0), 'lf': ft('h', (.07, -.02, .16), (50, 0, 0)), 'rf': ft('h', (-.05, -.40, .42), (-14, 0, 0), (0, -.5, 1))}
CLASP = dict(pole=(.8, -.2, .3), f=(-.25, -.1, 1), n=(-1, 0, 0))
BOMB = {**FLY, 'cr': (2, 0, 0), 'dr': (-26, 0, 0), 'pt': (1, 1), 'fl': 1, 'fr': 1, 'la': la('c', (.025, -.10, 1.08), **CLASP), 'ra': ra('c', (.025, -.10, 1.08), **CLASP), 'lf': ft('h', (.05, .03, .06), (70, 0, 0)), 'rf': ft('h', (-.05, .05, .07), (70, 0, 0))}
SL = (0, .07, -.27)
SLAM = dict(pt=(0, 0), hp=SL, hr=(48, 0, 0), cr=(74, 0, 0), dr=(30, 0, 0), fl=1, fr=1, la=hand(1, (.06, -.30, .06), SL, f=(-.1, -.4, -1), n=(-1, 0, 0)), ra=hand(-1, (.06, -.30, .06), SL, f=(-.1, -.4, -1), n=(-1, 0, 0)), lf=ft('w', (.14, -.04, .025), (20, 0, 18)), rf=ft('w', (-.13, .16, .025), (40, 0, -18)))

CLIPS.update({
    'run': (.52, True, run), 'run4': (.46, True, run4), 'crawl': (1.0, True, crawl), 'climb': (.8, True, climb), 'perch': (3.0, True, perch), 'glide': (4, True, soar),
    'g_rake': (.46, False, [(0, FLY, 's'), (.09, RAKE0, 'o'), (.17, RAKE1, 'i'), (.26, RAKE2, 'o'), (.46, FLY, 's')]),
    'g_talon': (.62, False, [(0, FLY, 's'), (.12, TAL0, 's'), (.20, TAL1, 'i'), (.40, TAL1, 's'), (.62, FLY, 's')]),
    'g_roll': (.62, False, [(0, FLY, 's'), (.10, ROLL0, 'o'), (.44, ROLL0, 's'), (.62, FLY, 's')]),
    'g_flip': (.66, False, [(0, FLY, 's'), (.14, TUCKED, 'o'), (.22, TUCKED, 's'), (.30, AXE, 'i'), (.42, AXE, 's'), (.66, FLY, 's')]),
    'g_bomb': (.3, False, [(0, FLY, 's'), (.14, BOMB, 'o'), (.3, BOMB, 's')]),
    'slam': (.6, False, [(0, SLAM, 's'), (.06, {**SLAM, 'cr': (80, 0, 0), 'dr': (42, 0, 0)}, 's'), (.26, SLAM, 's'), (.6, GG, 's')]),
})
SHOTS.update({'run': (0, .13, .26), 'run4': (0, .12, .23, .35), 'crawl': (0, .25), 'climb': (0, .2, .4), 'perch': (0,), 'g_rake': (.09, .17, .26), 'g_talon': (.12, .3), 'g_roll': (.2,), 'g_flip': (.18, .36), 'g_bomb': (.3,), 'slam': (.2,)})
