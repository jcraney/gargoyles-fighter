"""Commander: the same upright bearing as operative.py with a plainer, heavier hand. A fencer's lead, straight punches from the shoulder, one long front kick, and the armour does the rest.
Run inside rig_tarn.py after movement.py. Timing follows MOVES in src/app/game/fighter.ts.
"""
FISTS = dict(pole=(.55, .35, -1), f=(-.1, -.7, .7), n=(-1, 0, -.1)); PUN = dict(f=FWD, n=DN)
U_ = dict(pt=(0, 0), hp=(0, .008, -.022), hr=(0, 0, -26), cr=(-1, 0, -32), dr=(-3, 0, -2), fl=.9, fr=1, la=la('w', (.075, -.29, .72), **FISTS), ra=ra('w', (.075, -.15, .73), **FISTS), lf=ft('w', (.08, -.12, .025), (0, 0, -4)), rf=ft('w', (-.09, .09, .025), (6, 0, -46)))
use('upright')
def ready(u):
    b = cos(2*u)
    return tall(hp=(0, .008, -.022-.004*b), la=la('w', (.075, -.29, .72+.006*sin(u)), **FISTS), ra=ra('w', (.075, -.15, .73+.006*sin(u+.3)), **FISTS))
UU = ready(0)
LEAD = dict(lf=ft('w', (.08, -.20, .025), (0, 0, -4)), rf=ft('w', (-.09, .07, .025), (30, 0, -34)))
GR = ra('w', (.075, -.13, .78), **FISTS); GL = la('w', (.075, -.16, .78), **FISTS)
JB = tall(hp=(0, -.05, -.026), hr=(1, 0, -40), cr=(1, 0, -62), dr=(0, 0, 0), la=la('w', (0, -.46, .83), **PUN), ra=GR, **LEAD)
CX0 = tall(hp=(0, -.02, -.03), hr=(1, 0, -32), cr=(1, 0, -52), ra=ra('w', (.12, -.06, .76), **FISTS), **LEAD)
CX = tall(hp=(0, -.085, -.028), hr=(3, 0, 22), cr=(4, 0, 50), dr=(0, 0, 0), ra=ra('w', (-.01, -.47, .83), **PUN), la=GL, lf=LEAD['lf'], rf=ft('w', (-.09, .05, .025), (44, 0, 0)))
UC0 = tall(hp=(0, -.03, -.06), hr=(3, 0, -24), cr=(6, 0, -42), ra=ra('w', (.12, -.12, .54), pole=(.5, 1, -.4), f=(0, -.9, .3), n=(0, .3, 1)), la=GL, **LEAD)
UC = tall(hp=(0, -.08, .002), hr=(-3, 0, 22), cr=(-6, 0, 42), dr=(-6, 0, 0), ra=ra('w', (0, -.33, .96), pole=(.3, .1, -1), f=(0, -.2, 1), n=(0, 1, .1)), la=GL, lf=LEAD['lf'], rf=ft('w', (-.09, .05, .025), (48, 0, 0)))
FK0 = tall(hp=(0, -.02, -.02), hr=(-2, 0, -4), cr=(0, 0, -10), la=GL, ra=GR, lf=ft('w', (.05, -.10, .025), (2, 0, 12)), rf=ft('k', (-.06, -.18, .46), (40, 0, 0), (0, -1, 1)))
FK1 = tall(hp=(0, -.08, -.005), hr=(-14, 0, 14), cr=(-4, 0, 6), dr=(4, 0, 0), la=la('c', (.14, -.16, .72), **FISTS), ra=ra('c', (.17, -.06, .64), **FISTS), lf=ft('w', (.05, -.10, .025), (12, 0, 20)), rf=ft('k', (-.02, -.52, .58), (-24, 0, 0), (0, -.5, 1)))
JKK = {**AIR, 'hp': (0, -.05, 0), 'hr': (-6, 0, 6), 'cr': (0, 0, 4), 'dr': (2, 0, 0), 'fl': 1, 'fr': 1, 'la': la('c', (.12, -.18, .74), **FISTS), 'ra': ra('c', (.14, -.10, .70), **FISTS), 'rf': ft('h', (-.04, -.42, .32), (-10, 0, 0), (0, -.5, 1)), 'lf': ft('h', (.08, -.04, .30), (50, 0, 0), (0, -1, .6))}
BL = tall(hp=(0, .02, -.03), hr=(0, 0, -20), cr=(2, 0, -24), dr=(6, 0, 0), la=la('w', (.03, -.22, .88), pole=(.6, -.4, -1), f=(-.3, 0, 1), n=(0, 1, 0)), ra=ra('w', (.03, -.19, .86), pole=(.6, -.4, -1), f=(-.3, 0, 1), n=(0, 1, 0)))
# won: hands folded behind him, a slow nod
BEH = dict(la=la('w', (.03, .15, .54), pole=(1, .5, 0), f=(-.8, .2, -.4), n=(0, 1, 0)), ra=ra('w', (.03, .17, .52), pole=(1, .5, 0), f=(-.8, .2, -.4), n=(0, 1, 0)))
B0 = {**RX, **BEH, 'cr': (-5, 0, 0), 'dr': (-6, 0, 0)}
WONC = [(0, RX, 's'), (.6, B0, 's'), (1.4, {**B0, 'dr': (-8, 0, 18)}, 's'), (2.0, {**B0, 'dr': (-6, 0, 0)}, 's'), (2.4, {**B0, 'dr': (10, 0, 0)}, 's'), (2.9, B0, 's'), (3.3, B0, 's'), (3.8, RX, 's')]
upright_clips(UU, ready)
SPAN = .85
CLIPS.update({
    'stance': (2.4, True, ready), 'emote': (3.8, False, WONC),
    'l1': (.32, False, [(0, UU, 's'), (.07, JB, 'i'), (.13, JB, 's'), (.32, UU, 's')]), 'l2': (.34, False, [(0, UU, 's'), (.03, CX0, 's'), (.085, CX, 'i'), (.16, CX, 's'), (.34, UU, 's')]),
    'l3': (.5, False, [(0, UU, 's'), (.06, UC0, 'o'), (.12, UC, 'i'), (.25, UC, 's'), (.5, UU, 's')]),
    'heavy': (.7, False, [(0, UU, 's'), (.14, FK0, 's'), (.25, FK1, 'i'), (.38, FK1, 's'), (.5, FK0, 's'), (.7, UU, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.09, JKK, 'o'), (.32, JKK, 's'), (.44, AIR, 's')]),
    'rush': (1.1, False, [(0, UU, 's'), (.24, CX0, 's'), (.32, CX, 'i'), (.44, JB, 's'), (.52, CX0, 's'), (.60, CX, 'i'), (.69, UC0, 's'), (.77, UC, 'i'), (.88, UC, 's'), (1.1, UU, 's')]),
    'block': (.1, False, [(0, UU, 's'), (.1, BL, 'o')]), 'flurry': (SPAN, True, round_of([(JB, None), (CX, None), (JB, None), (UC, UC0), (JB, None), (CX, None), (JB, None), (CX, None), (UC, UC0), (JB, None)], SPAN)),
})
SHOTS.update({'stance': (0,), 'relax': (0,), 'emote': (1.0, 2.4), 'l1': (.09,), 'l2': (.12,), 'l3': (.06, .16), 'heavy': (.14, .3), 'air_attack': (.2,), 'rush': (.35,), 'block': (.1,), 'walk_fwd': (.1,), 'fire_arm': (.18,)})
strings(UU, k1=push_kick(UU, .40), k2=side_kick(UU, .58), heavy=push_kick(UU, .66, heel=True), l4=body_hook(UU), l5=overhand(UU))
