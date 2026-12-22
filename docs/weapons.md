# Weapons: rifle, pistol, arrow, wrist lasers and wrist launcher

Made so far: rifle, pistol, arrow and both wrist lasers (art in `assets/prop-art`, models in `assets/props`). Only the optional launcher is missing. The prompts below are for making them again.

| Weapon | Used by | File |
| --- | --- | --- |
| Laser rifle | Thailog, Demona, Xanatos | `assets/props/rifle.glb` |
| Pistol | Elisa | `assets/props/pistol.glb` |
| Arrow | Hunter's special | `assets/props/arrow.glb` |
| Wrist laser, silver | Coyote | `assets/props/wrist-laser-coyote.glb` |
| Wrist laser, red plate | Xanatos | `assets/props/wrist-laser-xanatos.glb` |
| Wrist launcher (optional) | Hunter | `assets/props/launcher.glb` |

Hunter's model already has a small crossbow on the left wrist, and the arrows leave from there. Make the launcher only if you want a bigger one: it sits on top of that crossbow and mostly covers it.

**The one rule that matters:** the first picture is a side view with the front end pointing to the **right**. The game uses that to know which way the weapon points. Size does not matter, the game sets it.

Lasers, muzzle flashes and magic stay as effects made by the game, so keep them out of the pictures.

## Laser rifle

> Create a weapon turnaround sheet of an original futuristic laser rifle. One single design shown four times on a plain light grey background, evenly spaced, all at the same scale: right side view with the muzzle pointing to the right, left side view with the muzzle pointing to the left, view from directly above, view straight at the muzzle.
>
> Design: a heavy two-handed energy rifle. Matte black and dark gunmetal armour plates, a thick square barrel shroud with cooling slots, a solid shoulder stock, a short blocky scope on top, a front hand grip below the barrel. The pistol grip and trigger sit slightly behind the middle of the rifle. One narrow glowing red energy strip runs along each side. Solid, chunky shapes that read clearly from far away.
>
> Style: realistic 3D render with physically believable metal, soft even studio light, no harsh shadows. The rifle is perfectly level. No hands, no person, no sling, no cables, no laser beam, no muzzle flash, no text, no labels, no logos.

## Pistol

> Create a weapon turnaround sheet of an original police service pistol. One single design shown four times on a plain light grey background, evenly spaced, all at the same scale: right side view with the muzzle pointing to the right, left side view with the muzzle pointing to the left, view from directly above, view straight at the muzzle.
>
> Design: a compact modern semi-automatic handgun, matte black slide, dark grey frame, textured black grip at the very back, closed trigger guard. Simple, solid shapes.
>
> Style: realistic 3D render with physically believable metal, soft even studio light, no harsh shadows. The barrel is perfectly level. No hand, no person, no holster, no bullets, no muzzle flash, no text, no labels, no logos.

## Arrow

> Create a prop turnaround sheet of an original high-tech crossbow bolt. One single design shown three times on a plain light grey background, evenly spaced, all at the same scale: side view with the tip pointing to the right, view from directly above with the tip pointing to the right, view straight at the tip.
>
> Design: a short, thick bolt, about eight times longer than it is wide. Dark steel shaft, a large three-bladed silver arrowhead with a thin glowing red ring behind it, three short stiff red fins at the back. Everything is solid and thick, nothing thin or feathery.
>
> Style: realistic 3D render with physically believable metal, soft even studio light, no harsh shadows. The bolt is perfectly level. No bow, no hand, no motion blur, no text, no labels, no logos.

## Wrist laser for Coyote

In the game Coyote's wrist laser is built in code, out of the yellow forearm armour (`Forearm` in `src/app/game/ranged.ts`); the model file is a spare.

In the show it is hidden in the forearm armour and rises out of the top. So this is only the part that comes up: the game slides it out of the right forearm when he fires.

> Create a prop turnaround sheet of an original pop-up laser gun that rises out of an armoured forearm. One single design shown four times in one row on a plain light grey background, evenly spaced with clear gaps, all at the same scale: right side view with the muzzle pointing to the right, left side view with the muzzle pointing to the left, view from directly above, view straight at the muzzle.
>
> Design: a short, stubby, silver-grey laser gun, about twice as long as it is tall. A thick round body with chunky ribbed rings, a shorter and narrower round barrel in front with a flared collar at the muzzle, and a small dark red glass lens inside the muzzle. It stands on one short, thick, dark steel lifting block with a flat bottom. No trigger and no grip.
>
> Style: realistic 3D render with physically believable brushed metal, soft even studio light, no harsh shadows. The barrel is perfectly level. No hand, no arm, no person, no armour, no laser beam, no text, no labels, no logos.

## Wrist laser for Xanatos

In the show the gauntlet itself splits: the top plate lifts on struts and the laser lies underneath.

> Create a prop turnaround sheet of an original laser weapon hidden inside a gauntlet panel, shown open. One single design shown four times in one row on a plain light grey background, evenly spaced with clear gaps, all at the same scale: right side view with the muzzle pointing to the right, left side view with the muzzle pointing to the left, view from directly above, view straight at the muzzle.
>
> Design: long, low and sleek, about three times as long as it is tall. At the bottom a flat dark steel tray. On the tray lies a silver laser barrel with a rail on each side and a small dark red glass lens at the muzzle. Above it a glossy deep red armour plate with a black edge, curved like the top of a gauntlet, is held up by four short thick silver struts, so there is a clear gap between the plate and the barrel. The plate is pointed at the back end. Everything is solid and connected.
>
> Style: realistic 3D render with physically believable painted metal, soft even studio light, no harsh shadows. The barrel is perfectly level. No hand, no arm, no person, no laser beam, no text, no labels, no logos.

## Wrist launcher (optional)

> Create a prop turnaround sheet of an original wrist-mounted bolt launcher. One single design shown four times on a plain light grey background, evenly spaced, all at the same scale: right side view with the launch end pointing to the right, left side view with the launch end pointing to the left, view from directly above, view straight at the launch end.
>
> Design: a low, sleek launcher that lies flat on top of a forearm. A slightly curved dark steel base plate at the bottom, three short launch tubes side by side on top, folded crossbow arms along the sides, worn gunmetal and dark brown leather with thin deep red accents. It is about twice as long as it is wide. The underside is open: no straps, no cuff and no arm.
>
> Style: realistic 3D render with physically believable metal and leather, soft even studio light, no harsh shadows. No hand, no arm, no person, no arrows in flight, no text, no labels, no logos.

## In Tripo

1. Make the model from the **right side view** picture. If you use the multi-view option, that picture goes in the **front** slot, the left side view in the **back** slot, and the view straight at the front end in the slot for the side that end is on.
2. About 10,000 faces for the rifle, 5,000 for the others.
3. Export as GLB with the texture. No rigging.
4. Save it under the file name above and reload the game.
