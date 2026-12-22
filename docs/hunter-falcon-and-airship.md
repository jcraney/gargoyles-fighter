# Hunter's falcon and airship

Both are made (art in `assets/prop-art`, models in `assets/props`). To make one again:

Make one turnaround sheet per prop in Gemini, turn each sheet into a model in Tripo, then save the files here:

| Prop | File | Front must face |
| --- | --- | --- |
| Falcon | `assets/props/falcon.glb` | the camera in Tripo's front view |
| Airship | `assets/props/airship.glb` | the camera in Tripo's front view |

The game picks each file up on the next page load and sizes it by itself. Until then it shows a plain stand-in.
Neither prop needs a skeleton: the game bends the falcon's wings itself.

## Falcon, Gemini prompt

> Create a character turnaround sheet of an original robotic hunting falcon. One single design shown four times on a plain light grey background, evenly spaced, all at the same scale: front view, left side view, right side view, back view.
>
> Pose: identical in every view. The body is level, as in flight. Both wings are fully spread straight out to the sides, flat and symmetrical, not raised and not folded. The tail is fanned out behind. The legs are tucked against the belly with the talons closed.
>
> Design: a real peregrine falcon's proportions, built as a machine. Matte charcoal and dark gunmetal armour plates, layered blade-like metal feathers that are thick and overlap with no gaps between them, a hooked steel beak, two small glowing red eyes, a narrow deep red stripe along each wing, small thruster vents at the back of the body. Heavy, solid and dangerous, not cute.
>
> Style: realistic 3D render with physically believable metal, soft even studio light, no harsh shadows, no motion blur. No text, no labels, no logos, no perch, no person, no smoke or fire.

If the wings come out thin or see-through, add: *Every feather is a solid thick metal blade. The wing is one closed surface.*

## Airship, Gemini prompt

> Create a vehicle turnaround sheet of an original high-tech stealth airship. One single design shown four times on a plain light grey background, evenly spaced, all at the same scale: front view, left side view, right side view, back view.
>
> Design: a long, sleek, armoured airship. A pointed matte black and dark grey hull made of large angular armour panels, about four times longer than it is wide. An armoured command cabin is built into the underside near the front, with one narrow band of glowing pale blue windows. Two large engine pods sit on short thick wings at the back, one on each side, with four strong tail fins. Under the belly are two closed bomb bay doors and a row of missile launchers. Thin deep red accent lines. It looks fast, military and expensive.
>
> Keep everything attached to the hull: no ropes, no cables, no thin antennas, no propeller blades, no floating parts.
>
> Style: realistic 3D render with physically believable painted metal, soft even studio light, no harsh shadows. No text, no labels, no logos, no people, no sky, no clouds.

The camera looks up at the ship, so ask for one more picture if the belly matters to you:

> Now show the same airship from directly below, same scale, same light, same background.

## In Tripo

1. Cut the sheet into front, left, back and right pictures and use the multi-view option.
2. Falcon: about 15,000 faces is enough. Airship: about 30,000.
3. Export as GLB with the texture. Do not pay for rigging on either one.
