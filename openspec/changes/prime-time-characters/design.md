# Design

## Context

Review baseline f7ea30e, PR #12. Inspect the character sheet and net close-up alongside `src/client/art/characters.ts`, `game/avatar.ts`, `game/game.ts` and `game/net.ts` under the client. The separated grip is already visible at rest. The following problems survive a change of lighting.

| Observation | Cause and consequence |
| --- | --- |
| The seeker looks like a stack of toys | A 36 cm wide head above a 40 cm wide oval body, 27 cm straight legs and nearly vertical arms give a parallel silhouette. The high brim swallows the triangles of the ears. A tall cone dominates the outline. The small green eyes have static lids. At phone size the intention disappears. The overlapping belly ellipsoid breaks through the orange in a jagged edge. |
| The net performs separately | Despite the arm comment, the net is a torso child at (0.25, 0.4, −0.18) in torso space. The right arm's −0.9 rad X rotation sends the down-pointing paw **back** along +Z. Even idle leaves about 35 cm of depth between paw and grip. Body twist compounds the independent pivot sweep. The bag already has a weighted spring and the trail already exists. Neither solves the missing grip. |
| The run skates | Eight samples of a sine rotate each rigid leg about the hip. No knee, ankle, toe or stance interval. The 0.5 s loop advances 0.75 m per step at 3 m/s while ±0.6 rad on a 0.28 m lever gives only 0.316 m of fore-aft travel. At full reach the paw is rising, with no plane constraint. The absolute-sine bounce shifts the torso alone. The mouse's 55 mm lever at ±0.9 rad gives about 86 mm vs 510 mm per step. |
| The acting feels mechanical | A reset crossfade above 0.25 m/s always plays the same run. Both legs pass vertical together. The same 2.4 s idle repeats without a decision, blink or hold. The catch rotates arms, torso and legs between four evenly interpolated poses, with feet swinging under a fixed hip. Its full-body fade evicts the run. The body starts from receipt while the pivot uses elapsed time. The 0.6 s jump loops during airtime. |
| Mouse and ghost lose weight and identity | Round eyes, stacked head and belly and short sticks leave little elbow space. Two scarf ends share one hinge, the pack has no animated track and the cheese is fixed to the avatar root. A stationary carrier still pedals at a 0.42 s cycle. Mouse ears and tail already move, but the tip starts 30 mm above the first segment's end. Ghost idle linearly reverses at its apex, the single wisp pivots like a paddle, and overlapping translucent surfaces show through the scarf. No exit, landing or prank pose. |

## Goals / Non-Goals

A viewer should read who is bluffing, who is hunting and when to dodge on a muted phone. Keep the warm house materials and give the cast the timing of contestants playing to a live studio audience. Preserve collision, reach, clocks, visibility, controls and all network messages. No crouch or new player ability. The older rich-house-art crouch scenario conflicts with #10 and living-hall-art. Resolve that stale text in the parent changes before archival.

## Decisions

### Character sheets

Use height H from sole to crown excluding ears, cap and antenna. H is 0.36 m for mouse, 1 m for cat. The ghost reuses mouse measurements. Local forward is −Z. Numbers are blocking targets, never collision changes.

| Sheet | Front and face | Profile and rear | Expression keys |
| --- | --- | --- | --- |
| Mouse • card sharp | 3.1 heads tall. Hip .32H, shoulder .61H, head width .47H. Two disc ears Ø.28H, one tipped back. Warm grey fur, ivory muzzle, dark tapered brows. Saturated scarf .10H high. | Nose projects .14H, chest ahead of hips. Tail .82H with an S bend. Offset scarf knot opposite a .33H wide rounded rectangular player-colour pack, darker flap and brass clasp. Keep the scarf visible round the sides. | Listening with one ear raised, side-eye and crooked grin for a bluff, cheeks tight under cheese, tiny pupils and flattened ears when busted. |
| Cat • exhausted host | 3.6 heads tall. Hip .33H, shoulder .57H, cheek span .44H over a .39H pear. Cream bib cut into the surface, ginger wedges, cinnamon stripes, lime eyes under heavy dark brows. Wide cream mitts. | Project muzzle .19H from skull centre. Flared triangular ears frame a low indigo and cream striped cap folding away from the net. Bell on player-colour collar. Broad striped tail .68H ending in cream. Bent supporting leg and uneven shoulders even at rest. | Sceptical low lids, one raised brow on a sound, two narrow wedges on pursuit, wide eyes before release, deadpan double take on a miss. |
| Ghost • heckler | Reuse the mouse skull, ears, brow break and scarf colour. A pale periwinkle shell narrows from .46H across the shoulders into a single point. No feet, pack or blob. | Hook the last .55H of wisp back up. Offset its tip from the scarf in rear view. Hover base .15H above the displayed root. Remove hidden internal faces and use a front-facing translucent shell with depth testing and no depth writes. | Dazed asymmetric blink on arrival, conspiratorial squint, delighted open mouth after a prank. |

Produce front, side, rear, three-quarter and black silhouette on one scale plus the expression strip for each. Check the antenna above either ear and spare a clear corner for the cap pom. Use broad colour boundaries and paired lid wedges. No linework essential below 64 px.

### Skeleton and authoring

Build indexed elliptical sections, wedge accents and tapered tubes in deterministic TypeScript. Share topology by role. Generate vertex colours and skin weights once per variant, instance skeletons separately. Keep the existing single-body draw. Split triangles at fur boundaries instead of laying a second belly across the surface. Rigid weights for the face and solids, two adjacent weights on shoulders, knees, fabric and tail rings so hinges close. A fully procedural sine cannot choose a comic hold. An exported rig would add another build tool. Author timed poses in tables, interpolate rotations by shortest-arc quaternion with eased timing and monotone translation curves, then solve contacts and delayed motion in code.

- root (network) → pose (visual offsets) → pelvis → spine → chest → neck → head → ear L/R, brow L/R, paired lid control, jaw. Head → brim → fold → pom. Antenna attaches to skull. Pelvis → thigh → shin → foot → toe per side. Chest → upper arm → forearm → paw → grip per side. Arm and knee pole vectors follow the torso and hip respectively. Cap at 48 body bones.
- Chest → scarf knot → each end base → tip. Chest → strap anchor → pack → flap. Pelvis → tail base → mid → bend → tip. Ghost replaces legs and pack with three wisp links. Weld consecutive ring centres. Keep scarf roots and straps fixed. Offset ears one frame, flap and fold two, pom three, tail wave one per segment. Model pack travel as a critically damped local vertical spring with 0.025H limit. Reset on discontinuities.
- Seeker grip → net frame → hoop → bag top → bag bottom. Butt sits 10.5 cm behind paw centre on handle axis. Animate grip target, solve arm back to shoulder, attach shaft once. Preserve PR #12 weave, alpha test and trail. Rim weight zero, hem fully delayed. Transform acceleration into hoop space and damp bag bend to ±35°, integrate at up to 1/60 s per substep. Keep cloth above ground. Sample trail from actual rim history only during sweep.

### Exposure sheet

30 fps authoring. F0 is entry. N is the exclusive end of a loop or the final key of a one-shot. Durations are presentation choices except where anchored to shared game events. M = mouse, C = cat, G = ghost. Mirror the second half of a stride, keeping the net in the same hand.

| Role / clip | N | Keys and spacing |
| --- | ---: | --- |
| M idle / ear check | 72 / 22 | 0 poised, 26 inhale, 49 settle, 72 match. Fidget 0 freeze, 3 ear snaps, 7 nose follows, 15 blink, 22 release. |
| C idle / double take | 90 / 60 | 0 weight back, 22 chest up, 53 exhale, 90 match. Overlay at 12, local 4 blink, 5 cut sideways, 22 hold, 29 look back, 48 suspicious hold, 58 unwind, 60 rest. Alternate fidgets every 2–4 idle loops with stable avatar seed. |
| M / C walk | 18 / 24 | Contact 0, down 2/3, pass 5/6, heel lift 7/9, opposite contact 9/12. Tail counterbalances, net stays low. |
| M / C run | 10 / 14 | Reach 0, compress 1/1.5, release 2/4, tucked flight 3/5.5, opposite reach 5/7. Mouse bounds with both elbows driving, cat keeps gaze level and free fist forward opposite the lead leg. |
| M / C jump start | 3 / 4 | Airborne edge 0 ankles extend from current contact, 1 ears lag, 3/4 legs fold. Never delay simulation for anticipation. |
| M / C air | 8 | 0 rise, 3 asymmetric tuck, 5 apex hold, 8 reach for floor. Scrub by vertical velocity, hold fall on long drops. |
| M / C land | 6 / 8 | Ground edge 0 plant, 2 absorb, 4/5 rebound, 6/8 return. Skip unfinished phases on early contact. |
| M carry | 6 + gait + 5 | 0 pickup, 3 elbows flare, 6 overhead. Lock paws to two sockets on the load, lower chest at down key, pack follows two frames later. At rest use breathing only. On drop release immediately, elbows down 3, neutral 5. |
| M disguise in / out | 10.5 / 8 | In 0 glance, 3 squash, 7 half spin, 10.5 vanish as prop grows over existing 350 ms. Out 0 remove prop on state edge, 2 stretch up, 5 overshoot ears, 8 settle. Interrupt from sampled pose. Only existing flaw may persist. |
| C swing / miss | 24.9 | 0 eye lock, 3 hips load, 4.5 coil extreme, 6 elbow leads, 8.25 cross centre, 12 opposite reach, 14 overbalance, 17 dead stare, hold until 19.5 unless interrupted, 24.9 recover. Derive fractional keys from shared wind-up and sweep (currently 150 + 250 ms). No rounding the active window. |
| C confirmed catch | 16 | Overlay after confirmed hit and sweep end. 0 check bag, 3 lift, 7 smug brow, 12 hold, 16 reset. Never put a visible player in the bag. Cancel on next attack. |
| M / C emote | 30 / 36 | Round result only. 0 spot audience, 4 wind-up, 8 mouse tips ear or cat salutes with free paw, 20/25 hold, 30/36 exit. |
| M caught → G arrival | 24 | 0 stop, 3 pop, 8 half turn, 13 full turn, 17 flop, 24 ears settle. Leave mouse at catch point. For eligible viewers start ghost at 0, rise at 6, blink 14, float 24. |
| G float / drift | 60 / 24 | Float 0 low, 15 pass, 30 suspended, 45 descend, 60 match with flat tangents. Drift 0 reach, 6 belly follows, 12 wisp flick, 18 straighten, 24 match. Bank with 3D velocity including pure vertical. |
| G prank | 18 | 0 pinch, 3 snap, 5 recoil, 10 laugh, 18 float. Door swing gets broad wrist turn, lamp flicker two finger beats at 3/6, wobble/fall a nudge, trap snap a flinch. Object timing stays authoritative. |

The prank broadcast contains object ID, animation and time only. Drive the local ghost's brief translucent paw gesture on its own cooldown advancing after input. Use a generic snap when the object kind is ambiguous. Never infer a remote actor from proximity. No gesture on rejection. Ghost free camera stays fixed.

### Travel, blending and contacts

Sample interpolated horizontal displacement before visual offsets. Project into facing space, filter speed with exponential time constant 80 ms for weights only. Enter locomotion above .18 m/s and settle below .10. Blend walk into run over .65–1.35 m/s (M) or 1.1–2.1 (C). Advance normalized phase by actual distance / interpolated full stride. Reference strides M .36/1.0 m and C .72/1.4 m give the table timings at .6/.9 m/s walk respectively and 3 m/s run. Shorten stride below reference walk to avoid hanging in pass. A loaded mouse at 2.25 m/s and .90 m stride takes 12 frames. No motion at zero. Rotate foot paths into travel direction, reverse contacts for backward steps and shorten crossing steps on strafes.

Latch sole in world space at contact. Solve thigh and shin to a level ankle from the inverse current visual transform, rolling onto the toe before release. At 3 m/s the cat offsets +.10 m local Z per planted frame against travel. Use the displayed support plane. Lower hips within .04H before reach limit, then release early and replant on sharp pivots. Clear anchors on lift, teleport, body swap or corrections over half a stride. Blend idle over 5 frames, walk/run over 4 at common phase, jump over 2. Keep gait running under upper-body actions. Apply caught/disguise before jump, then grip/carry, then fidgets. Mask lower-priority conflicts. Stop outgoing actions and clear stale springs. No root motion or visual feedback into collision.

Use the same elapsed attack time for remote pose, hoop, trail and local camera rig. Sample late arrivals in phase. Keep legacy catch entry as swing trigger. For first person hide head and torso, draw matched forearms with cream mitts and ginger cuffs in camera space. Right grip lower right, free paw braces at lower left during load. Align from the current camera net anchor, fit vertical FOV and safe areas, cap idle bob at 1% viewport height. Sweep through centre only during attack. No camera kick. Check near plane, walls, hoop visibility, bag and reticle at 16:9, 19.5:9 and 4:3. Never move the server cone.

### Budgets and review gates

| Tier | Geometry and work |
| --- | --- |
| Near through 8 m | Cat 2,380 body + 480 net + 52 antenna + ≤80 trail, mouse ≤2,500 and ghost ≤1,850 including marker. One body draw, one net at rest, optional blob and active trail separately. Camera arms ≤850 plus same net, replacing local body. |
| Mid 8–15 m | ≤1,800 total. Collapse unseen seams, whiskers and fingers, merge tail weights. Keep ears, colours, net profile and weave. Update contacts and action time every displayed frame. |
| Far beyond 15 m | ≤1,050 total. Coarse rings and solid accents, bake delayed curves. Half-rate secondary pose with accumulated dt, interpolate between samples. Full-rate anchors and action clock. Use 1 m hysteresis and preserve phase across levels. |

Cache meshes by tier. Keep generated data in code. Any external file requires CC0 and per-file provenance. Record compressed delta and enforce existing category caps, 2 MB per file and 8 MB total cold. Ten actors in the busiest Medium view must fit 150 calls and 300k triangles. Measure 60 s after warm-up on Galaxy A52 and iPhone 11, 95th percentile frame time ≤33.34 ms.

Record deterministic 30 and 60 Hz runs, front/side/back and chase views, floor grid and foot traces. Compare 1/4/8/16 m on Low and Medium in hall and living room. Blind review 64 px silhouettes and muted clips for role, load, wind-up and miss. Reject grip separation over 5 mm, floor penetration over 5 mm, stance drift over 1 cm M or 2 cm C on smooth paths, visible joint gaps, flashes at loop seams, double props, cut-off hoop at rest or ghost leakage. Test stop, diagonal reversal, slopes/steps where available, jump interruption, moving attack, late snapshot, denial, catch, reconnect and LOD crossing. Capture a labelled frame strip and side-by-side video before owner approval.

## Risks / Trade-offs

The review study uses adjustable limb lengths, separate parts, a keyed bag and a scrolling floor at one speed. It tests silhouette and timing only. Production needs weighted joints, bounded reach, actual world anchors, camera arms, trail, LODs and device evidence. A flat rim can disappear edge-on, so preserve the dark band. Keep the old factory selectable during review and revert the factory and camera rig together on regression. No new protocol or persistent state to migrate.

## Approved direction

Owner delegation, 2026-12-19. Keep the low folded nightcap and suspicious expression. Use a tunable 250 ms miss hold after the active window. This is interruptible local presentation only. New input can release the hold and a new attack always supersedes recovery. Never change server timing or input acceptance. Proceed to production for all three roles. Use the existing visibility rules and silently initialize existing disguises.
