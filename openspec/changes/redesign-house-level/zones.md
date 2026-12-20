# Zone sheets

One sheet per zone. Coordinates in meters (x east, z south toward the garden); heights are
above the zone floor. "Clutter" lists gameplay pieces (with colliders, in
`layout/level-layout.json`) first, then **soft decor** (art-only, no collider, no line-of-sight
blocking; the art change may add or move it freely as long as D11 holds). Hiding-spot quality:
**O** obvious (first place a seeker checks; floor level, reached by a net sweep from the edge or walking
around; there is no crouching since `remove-crouch`, so every spot is checked against a standing
mouse (0.36 m) and a standing seeker whose net starts at its chest, 0.70 m), **C** clever (needs attention: disguise clusters, mouse-only pockets, escape hatches),
**R** risky (high and visible; safe only from a lazy seeker; always has a seeker perch).

Tier: S = always open (2-5 players), M = 6+ players; at 9-10 players rounds alternate between
L (attic round: bathroom, sewing room, attic) and LG (garden round: garden and shed). All positions in
`layout/level-layout.json` are world space; hiding spots there are `spots` with `kind: "hide"`.

---

## Ground floor (y = 0, ceiling 2.8 m) — tier S

### Kitchen (x -10..-1, z -8..-1)
- **Landmarks**: cast-iron wood stove (cold, a perch), Welsh dresser with blue plates, long
  counter with a deep sink under the north window.
- **Clutter**: counter + sink 0.9, stove 0.9, east counter 0.9, wall cupboards 1.55-2.3, spice
  shelf 1.35, bread crate 0.45, icebox 1.7, dresser (plate rack 0.9, top 2.4), coal scuttle
  0.45, table 0.75 with 4 chairs 0.45, step stool 0.6, bin 0.5, onion sack 0.35, radiator (0.15 m
  gap, sealed),
  mop bucket 0.4. Soft: rag rug, cat bowl, kettle, bread bin, jars of flour/sugar, tea towels,
  hanging pans, onion braid, calendar, broom, newspaper on a chair.
- **Hiding**: O under the table; O behind the bin. C dresser plate rack (mug disguise among
  cups); C behind the onion sack. R spice shelf (seeker stands on the stove); R jar row on the
  counter (jar disguise; bin or counter perch).
- **Vertical**: crate 0.45 → counter 0.9 → along the stove → spice shelf 1.35; chair 0.45 →
  table 0.75; scuttle 0.45 → plate rack 0.9.
- **Exits / loops**: doors to hall, pantry, living room; mouse crack behind the dresser to the
  living room. Loops: kitchen-pantry-mudroom-hall and kitchen-living-dining-hall.
- **Sightlines**: kitchen door ↔ front door (13 m); kitchen west wall → living room through
  the doorway (18 m).
- **Disguise props**: mug ×4 (dresser, table), jar ×5 (counter, spice shelf), slipper ×2
  (warming by the stove).
- **Cheese**: C1 on the counter by the stove (0.9 m); C4 on the kitchen table (0.75 m), which
  replaced the dining-table spot (too close to the sunroom hole by the east route).
- **Pranks**: 3 doors, pendant lamp, 11 props.
- **Spawns**: hiders 1, 2, 3.

### Pantry (x -10..-6, z -1..2.5)
- **Landmarks**: floor-to-ceiling shelves of jars; the mesh-fronted cheese safe.
- **Clutter**: west shelves 0.45/0.95 (top 2.2; 0.47 m jar shelf, open top shelf), east shelves
  0.45/0.9, cheese safe 2.1, flour sacks 0.5, pickle barrel 0.8, step ladder 0.5 (a seeker perch). Soft: strings of garlic, hanging
  sausages, crates of apples on the shelves, mousetrap-free floor (no real traps as decor:
  they would confuse the seeker's item).
- **Hiding**: O behind the barrel. C bottom shelf among jars; C under the bottom shelf by the
  floor slot (escape to the cellar). R top shelf 0.95 (ladder perch).
- **Vertical**: floor 0 → jar shelf 0.45; ladder 0.5 → top shelf 0.95; floor slot (0.47 x 1.2 m,
  under the bottom shelf, to the wall) down to the cellar crate stair, two-way, carrier-legal.
- **Exits**: kitchen door, mudroom door, floor slot.
- **Disguise props**: jar ×4 (north end of the west shelves, two per shelf: only four fit outside
  the 6 m spawn circle).
- **Cheese**: C2 on the flour sacks (0.5 m), 1 m from the slot.
- **Pranks**: 2 doors, bulb lamp, 5 jars. **Spawns**: hider 4.

### Mudroom / laundry (x -10..-6, z 2.5..6)
- **Landmarks**: mangle on the washing machine; the laundry chute hatch in the ceiling with a
  heap of sheets under it.
- **Clutter**: washer 0.85, wash tub 0.45, laundry heap 0.3, boot bench 0.45, hanging coats
  0.5-1.6, bucket 0.4, wellies 0.35. Soft: pegs basket, ironing pile, umbrellas, garden gloves,
  dog lead, seed catalogues.
- **Hiding**: O under the boot bench. C in the laundry heap; C behind the hanging coats
  (the net sweeps under them from the floor). R on the washer (tub perch).
- **Vertical**: tub 0.45 → washer 0.85; chute landing (one-way from the bathroom).
- **Exits**: pantry door, hall door, back door with cat flap (garden rounds).
- **Disguise props**: none (inside the seeker's 6 m spawn circle; boots are not a disguise).
- **Pranks**: 3 doors. **Spawns**: hider 5.

### Hall (x -6..-1, z -1..6)
- **Landmarks**: the staircase pair: main stair up (east) and cellar stair down beside it,
  under a tall window; front door with stained glass.
- **Clutter**: console table 0.8 with telephone and lamp, umbrella stand 0.6, coat stand 1.7,
  shoe rack 0.45 (west wall, keeps the stair foot clear), radiator, newspaper stack 0.3, banister
  1.1, full-height wall enclosing the main stair (no side entry past the tier door). Soft: runner rug, mirror,
  walking cane, hat on a hook, letters on the mat.
- **Hiding**: O under the console. C among boots under the shoe rack by the west wall. R on the
  console table by the telephone (umbrella stand perch).
- **Exits**: front door (garden rounds), kitchen, mudroom, dining room, main stair (0.8 m landing at its
  foot; gate opens in M),
  cellar stair. The north vestibule is the house's main chokepoint: four routes meet there.
- **Seeker spawn**: (-4.6, 0, 3.0) facing north; 6 m prop-free circle.
- **Pranks**: front door, console lamp.

### Living room (x -1..10, z -8..-1)
- **Landmarks**: fireplace with a mantel of photo frames; upright piano; sofa on tall legs.
- **Clutter**: fireplace (mantel 1.2), hearth 0.1, log basket 0.75, footstool 0.4, sofa (seat
  0.7, back 1.0, four 0.45 m legs), cushion 0.3, side table 0.6, coffee table 0.45, rocker
  (seat 0.45 on legs, back to 1.0), armchair (seat 0.45, back 0.95), piano 1.2 with keyboard 0.75, bench 0.55, music stack 0.3, bookcase
  0.3/0.8/1.3 (top 2.3; the bottom shelf is a 0.3 m step into a 0.47 m space) with a step 0.6, radiogram 0.9 (to the east wall), floor lamp, yarn basket 0.3,
  curtains. Soft: big oval rug, doilies, knitting needles, photo frames, clock on the mantel,
  fire irons, newspapers, a cat-shaped doorstop.
- **Hiding**: O under the sofa (open front and back: the net reaches the whole underside from either side); O behind the rocker. C bookcase among books; C
  yarn basket; C the crack behind the piano (escape to the kitchen). R on the piano (bench
  perch); R on the mantel (log basket perch).
- **Vertical**: footstool 0.4 → logs 0.75 → mantel 1.2; music 0.3 → bench 0.55 → keys 0.75 →
  piano 1.2; cushion 0.3 → side table 0.6 → sofa 0.7 → sofa back 1.0; chimney chase lands
  here from the bedroom (one-way).
- **Exits**: kitchen door, crack, arch to the dining room, sunroom door, chimney chase in.
- **Sightlines**: 18 m east-west across the room and into the kitchen.
- **Disguise props**: book ×5, mug ×2, cactus ×1, slipper ×2.
- **Cheese**: C3 on the hearth (0.1 m), visible from every door.
- **Pranks**: 2 doors, floor lamp, 10 props. **Spawns**: hiders 6, 7, 8.

### Dining room (x -1..5, z -1..6)
- **Landmarks**: long table with a lace tablecloth (it hangs no lower than 0.6 m, so the net sees under the table); grandfather clock; china cabinet.
- **Clutter**: table 0.75, 6 chairs 0.45 (0.45 m square, so a mouse walks between the legs), china cabinet 1.9,
  sideboard 0.9 with a pouffe 0.45 as its step, clock 2.1, fern stand 0.6, tea trolley 0.8, 0.4 m deep against the
  wall (lower tray 0.35, 0.42 m under the top: a standing mouse fits; the seeker passes beside it). Soft: candlesticks, fruit bowl, napkin rings,
  a fallen napkin on the floor.
- **Hiding**: O under the dining table (the seeker sweeps under it from the edge, cannot walk in). C
  sideboard teacups (mug disguise); C tea trolley lower tray. R on the table among cups.
- **Vertical**: chair 0.45 → table 0.75 (step, carrier-legal down); pouffe 0.45 → sideboard 0.9.
- **Exits**: hall door, wide arch to the living room, double door to the sunroom.
- **Disguise props**: mug ×5, jar ×1.
- **Cheese**: none (the spot moved to the kitchen table).
- **Pranks**: 2 doors, chandelier, 6 props. **Spawns**: hider 9.

### Sunroom (x 5..10, z -1..6)
- **Landmarks**: glass walls; a stepped "plant theatre" of cacti; lemon tree in a pot; the
  **sunroom mouse hole** at the theatre's foot.
- **Clutter**: two wicker chairs 0.45, wicker table 0.5, plant theatre 0.3/0.6 (two 0.45 m deep
  levels), lemon pot
  0.5 (canopy 0.8-1.8 soft), birdcage stand 1.2, watering cans 0.35, seed trays 0.25. Soft:
  hanging baskets, a cat flap-sized vent, sun hat, gardening gloves.
- **Hiding**: O behind the lemon pot. C plant theatre among cacti; C behind the watering cans.
  R on the wicker table in the middle of the glass room.
- **Vertical**: plant theatre steps 0.3 each (no jumps, carrier-legal).
- **Exits**: living room door, dining double door, garden door and vent (garden rounds).
- **Hole**: `hole-sunroom` (9.6, 0, 5.5).
- **Disguise props**: cactus ×6, jar ×1. **Pranks**: 2-3 doors, lantern, 7 props.
  **Spawns**: hider 10.

---

## Cellar (y = -2.6, ceiling 2.4 m) — tier S

### Boiler cellar (x -10..-1, z -1..6)
- **Landmarks**: the glowing boiler; coal chute light from the bulkhead.
- **Clutter**: boiler 1.8, coal bin 0.6, coal sacks 0.35 (0.4 m deep, clear of the crate stair), potato bins 0.5 (moved east to keep
  the bulkhead door clear), old mangle 0.6,
  pillar, crate stair (0.3 rises) up to the pantry slot, hall stair, bulkhead stair (garden rounds).
  Soft: pipes on the ceiling, cobwebs, a broken chair, paint tins, sledge, jam-jar boxes.
- **Hiding**: O behind the boiler; O in the potato bins. C on the crate stair under the slot.
  R on the coal bin.
- **Vertical**: sacks 0.35 → coal bin 0.6; crate stair to the pantry slot (carrier-legal).
- **Exits**: hall stair, pantry slot (mouse, both ways), bulkhead to the garden (garden rounds), two
  arches to the jam cellar.
- **Cheese**: C5 on the coal bin in the west corner (0.6 m); moved there so that every legal
  pickup is at least 10 m from the cellar hole.
- **Pranks**: bulb lamp, bulkhead door. **Spawns**: hider 11.

### Jam cellar (x -1..3, z -1..6)
- **Landmarks**: shelves of jam jars lit from below; wine rack; the **cellar mouse hole**.
- **Clutter**: jam shelves 0.28/0.8 (top 2.4; the jar shelf is a step into a 0.49 m space), wine rack 2.3 (no room on top), workbench 0.85 with paint cans
  0.3 under it, crate 0.4. Soft: bicycle, hanging tools, onion nets, a cobwebbed radio.
- **Hiding**: C jam shelves (jar disguise); C under the workbench by the paint cans. R on the workbench (crate perch).
- **Exits**: two arches (north and south of the dividing wall) to the boiler cellar.
- **Hole**: `hole-cellar` (2.6, -2.6, -0.6) behind the end of the jam shelves.
- **Disguise props**: jar ×6. **Pranks**: bulb lamp, 6 jars. **Spawns**: hider 12.

---

## Upper floor (y = 3.0, ceiling 2.6 m) — landing, bedroom, spare room tier M; bathroom and sewing room in attic rounds (L)

### Landing (x -6..-1, z -1..6)
- **Landmarks**: banister over the stairwell (looks down to the front door); attic stair behind
  a full-height wall with its own door (attic rounds).
- **Clutter**: linen chest 0.5, fern stand 0.6, hall chair 0.45, photo table 0.7, railing 1.1 along the
  stairwell and across its south end, attic stair wall. Soft: runner, family photos, a basket of clothes pegs.
- **Hiding**: O behind the linen chest. C behind the fern stand in the corner. R on the photo table (chair perch).
- **Exits**: main stair, bathroom, sewing room, bedroom, spare room (two doors: by the stair top
  and at the south end past the stairwell, so the upper floor is a loop), attic stair (attic rounds).
- **Sightline**: over the stairwell to the hall.
- **Pranks**: 4-5 doors, sconce.

### Bathroom (x -10..-6, z -1..6) — attic rounds (L)
- **Landmarks**: claw-foot tub; laundry chute hatch.
- **Clutter**: tub 0.5 (a step and the seeker's perch), bath-salt shelves 0.3/0.9 (open toward the
  WC, which is the step and perch for the upper shelf), WC 0.45, pedestal sink 0.85, towel rail,
  hamper 0.6, scale, bath stool 0.45. Soft: rubber duck, toothbrush mug, soap, bath mat,
  shaving brush.
- **Hiding**: O behind the WC. C bath-salt shelf (jar disguise); C under the sink. R on the
  tub rim.
- **Vertical**: shelf 0.45 → tub rim 0.6; laundry chute (one-way down to the mudroom).
- **Exits**: landing door, pipe gap to the sewing room (mouse), laundry chute (mouse, down).
- **Disguise props**: jar ×3. **Pranks**: door, bulb, 3 jars.

### Sewing room (x -10..-4, z -8..-1) — attic rounds (L)
- **Landmarks**: treadle sewing machine; dress form with a half-made dress.
- **Clutter**: machine table 0.75, chair 0.45, dress form 1.5, ironing board 0.85, basket
  0.45, yarn baskets 0.29, bookcase 0.3/0.8, armchair 0.45, fabric pile 0.35, pattern trunk
  0.5. Soft: thread spools, pin cushion, button tins, measuring tape across the floor.
- **Hiding**: O under the treadle. C yarn baskets; C fabric pile by the pipe gap. R on the
  ironing board.
- **Exits**: landing door, bedroom door, pipe gap to the bathroom.
- **Sightline**: 13 m through the bedroom door to the east wall.
- **Disguise props**: book ×3, jar ×2 (button jars), slipper ×2.
- **Pranks**: 2 doors, sewing lamp, 7 props.

### Bedroom (x -4..4, z -8..-1)
- **Landmarks**: brass bed with a quilt; chimney breast; wardrobe with a mirror.
- **Clutter**: bed (0.45 m clearance, top 0.75), bed bench 0.45, nightstands 0.6 with books
  0.3, wardrobe 2.1, chest of drawers 0.9, rocker 0.45, vanity 0.75 and stool, hat-box stack
  0.29/0.58/0.87 (0.4 m per level), vanity stool 0.45 m square, chimney breast. Soft: chamber pot, slippers, alarm clock, knitting, quilts.
- **Hiding**: O under the bed (0.45 m clearance; the net sweeps it from the edge). C slippers by the bed (slipper disguise); C
  hat-box stack. R among the pillows (bed bench perch).
- **Vertical**: books 0.3 → nightstand 0.6 → bed 0.75; stool → vanity; hat boxes in steps.
  Chimney chase: lands from the attic, continues down to the living room (one-way).
- **Exits**: landing, spare room, chimney chase down (a 0.44 x 0.5 m gap in the floor by the
  chest of drawers: mice drop to the living room beside the hearth, the seeker does not fit);
  sewing room door in attic rounds.
- **Disguise props**: slipper ×3, book ×2, mug ×1.
- **Cheese**: C6 on the nightstand (0.6 m) (tier M).
- **Pranks**: 3 doors, bedside lamp, 6 props.

### Spare room (x -1..4, z -1..6)
- **Landmarks**: the dollhouse (a house in the house, open back, two mouse-sized floors);
  rocking horse.
- **Clutter**: narrow bed (0.45 clearance, top 0.65), dollhouse 0.3/0.8 (roof 1.85; the ground floor is a step into a 0.47 m room), toy box
  0.4 in front of the dollhouse (the seeker's perch for its upper room), toy chest 0.5, rocking horse 0.7, blocks 0.35, old pram (by the east wall south of the bed) with a footstool 0.45 beside it (seeker perch), toy shelf 0.45/0.9. Soft: tin
  soldiers, teddy bear, spinning top, marbles.
- **Hiding**: O under the narrow bed. C inside the dollhouse. R on the rocking horse.
- **Exits**: two landing doors (north, and south by the dollhouse), bedroom door.
- **Disguise props**: book ×2. **Pranks**: 2 doors, night light.

---

## Attic (y = 6.0, ridge 2.6 m along z = -1, eaves 0.3 m) — attic rounds (L)
- **Landmarks**: round gable window; chimney; mountains of trunks and suitcases.
- **Roof**: the seeker walks where the roof is ≥ 1.0 m (z -5.9..3.9) and cannot enter the
  lower bands (about 1.95 m deep on each side; a mouse fits up to about z -7.8 and 5.8); the net
  reaches them from the 1.0 m line, so no clutter may stand between that line and the eaves
  (the Christmas boxes, the book crate and the broken chairs moved to keep it clear, and the low
  pocket behind the attic-stair rail is boxed in).
- **Clutter**: trunks 0.5, suitcase tower 0.29/0.58/0.87 (0.4 m per level), old wardrobe 1.5, dress form, rolled
  carpets 0.35, Christmas boxes 0.6 and crate of books 0.3 (both moved 1 m north, off the eave line), rocking horse 0.6, water tank 1.5 (out of reach),
  chimney, leaning mattress 1.2, gramophone 0.6, broken chairs 0.9 (moved 0.9 m south of the north eave line), birdcage 0.6,
  boxed eave 0.75 behind the attic-stair rail, a knee board 0.5 along the south eave beyond z 5.5. Soft:
  lampshades, picture frames, a sewing dummy head, hat boxes, a moth-eaten fur coat.
- **Hiding**: O behind the trunks. C under the eaves (the open east strip, z 5.4); C book crate (book disguise). R top of
  the suitcase tower.
- **Exits**: attic stair (attic-round gate), chimney chase (one-way down to the bedroom).
- **Sightline**: ridge corridor 13 m.
- **Disguise props**: book ×3, jar ×2, mug ×1.
- **Cheese**: C8 on a trunk (0.5 m).
- **Pranks**: hatch door, bulb, 6 props.

---

## Garden and shed (y = 0) — garden rounds (LG)

### Garden (x -14..14, z 6..20)
- **Landmarks**: apple tree; washing line with sheets; vegetable beds; the shed.
- **Clutter**: porch deck 0.2 with rocker and cactus pots, rain barrel 1.2 (clear of the bulkhead), cellar bulkhead (cheek walls 0.6 m, entered at its top end),
  woodpile 1.2 (four log blocks, two 0.42 m tunnels under 0.75 m roofs, 2.0 and 2.4 m long, so the net from a standing
  seeker's chest sees along them),
  cabbage/carrot/strawberry beds 0.4, sheets
  0.4-1.8, birdbath 0.8 with a flowerpot 0.4, wheelbarrow (0.45 clearance), compost 1.2, cold
  frame 0.5, bench 0.45, gnome line-up 0.35, hedges 1.8, picket fence at the bounds. Soft:
  fallen apples, garden hose, watering can, snail shells, stepping stones, clothes pegs.
- **Hiding**: O behind the rain barrel; O among the cabbages; O under the wheelbarrow. C
  woodpile tunnels (open both ends, the net reaches the middle from either end); C cactus pots on the porch; C behind the sheets. R
  on the birdbath rim.
- **Exits to the house**: front door, back door with cat flap, sunroom door, sunroom vent,
  bulkhead to the cellar.
- **Sightlines**: porch → shed (13 m); east-west along the washing line (27 m).
- **Disguise props**: cactus ×3. **Pranks**: porch lamp, 3 doors, 3 props.

### Shed (x 6..11, z 13..18)
- **Landmarks**: potting bench under a cobwebbed window; seed shelves.
- **Clutter**: potting bench 0.9 with a bucket 0.45, seed shelves 0.3/0.8/1.3 (top 2.5),
  flowerpot stack 0.29/0.58/0.87 (0.4 m per level, rising toward the shelves), mower 0.5, compost sacks 0.5. Soft: rakes and hoes on the wall,
  twine, seed packets, a lantern.
- **Hiding**: O behind the mower. C seed jars on the shelf; C at the back gap. R on the potting
  bench.
- **Exits**: door (west), mouse gap (east, back).
- **Disguise props**: jar ×3, cactus ×2.
- **Cheese**: C7 on the potting bench (0.9 m).
- **Pranks**: shed door, lantern, 5 props.
