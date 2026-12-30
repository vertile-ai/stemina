# STEMina Champion studies

Landing calls these characters Champions. Play calls them Companions. The species IDs in `packages/shared/src/companions.ts` identify the same characters on both sites.

## Drawing index

Each outfit has nine drawings for each character. Use the three full figures as acting keys and the three portraits as close-ups. Read each row from left to right.

| Study | First | Second | Third |
| --- | --- | --- | --- |
| Signature move | `ready` anticipates | `action` commits | `finish` settles |
| Expression | `focus` studies the problem | `encourage` supports a retry | `cheering` celebrates success |
| Model reference | `front` | `side` | `back` |

Landing and Play resolve `design/shared/assets/<classic|christmas>/champions/<id>-<pose>.webp` through `design/shared/champions.ts`. Keep the existing neutral portraits, idle motion and holiday travel poses. The six design sheets in `turnarounds/` stay outside the runtime asset glob. Rows show front, side and back. Columns follow this order.

- `starters` — koala, platypus, quokka, echidna
- `explorers` — wombat, kookaburra, penguin, dingo
- `masters` — possum, axolotl, cockatoo, kangaroo

## Acting notes

| Champion | Classic | Aussie Christmas |
| --- | --- | --- |
| Kora (`koala`) | Check the calculator, kick a glowing arc into the air and tuck the calculator away. | Tap the keys, trace the answer with a paw and take a bow. |
| Pip (`platypus`) | Add a drop, recoil from the fizz and laugh through a foam moustache. | Blow one bubble, tip back to catch it and balance it on the bill. |
| Quinn (`quokka`) | Cradle the atom, turn upside down on one paw and land with arms wide. | Gather the atom, leap high and spin it on one finger. |
| Echo (`echidna`) | Study a butterfly, reach for it and let it perch on the nose. | Track a leaf through the lens, look up and balance it on the nose. |
| Dig (`wombat`) | Brace against a battery, roll with it and prop it upright. | Grip the gift, press it overhead and sit down to hug it. |
| Sage (`kookaburra`) | Lean over the book, sweep up the loose pages and land on the cover. | Read closely, spread both wings over a rising star and let it settle on a wing. |
| Frost (`penguin`) | Set the probe, slip backwards and show off the sample. | Crouch in the float, dive beak first and sit up with a flipper raised. |
| Dash (`dingo`) | Stretch low, trace an arc with a high kick and square the shoulders. | Coil at the starting line, hurdle the protractor and point ahead. |
| Spark (`possum`) | Charge the magnet, tip upside down on the tail and flop onto the belly. | Take aim, pull in the chain and dangle the catch from the magnet. |
| Lotl (`axolotl`) | Cup the molecule, glide after a helix and present it with a wink. | Balance on one foot, turn with frills wide and offer the helix with a bow. |
| Cleo (`cockatoo`) | Dip the crest, balance on one wing and finish with wings folded. | Peek over the fan of cards, toss them into the air and bow to the audience. |
| Cap (`kangaroo`) | Check on the joey, sweep the flag overhead and salute. | Lean into the run, bound forward and hand the pennant to the joey. |

## Handoff to animation and modelling

- Match the everyday and holiday proportions to the approved front view. Check the profile and back for silhouette, markings, clothing seams and attachment points. Resolve differences in accessories, foreshortening and height before modelling. These are concept views without measured orthographic registration.
- Block the centre of mass, foot or wing contact and prop path before drawing the in-betweens. Fix a ground line and pivot per character. The crop bounds vary. Do not use the image edges to infer motion.
- Track the gaze before the head turn. Follow through with ears, crest, tail or frills after the main gesture lands. Check the three close-ups at 32–44 px.
- The drawings are individual poses. Continuous animation, separate geometry, facial controls and rigging remain production work.
