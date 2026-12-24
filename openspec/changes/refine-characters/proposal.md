## Why

The small mouse loses its face across a room, and both characters are plain from behind. The owner asked for better models of the cat and the mouse. They are what everybody looks at all round.

## What Changes

- New models of the same two characters: the ginger cat with the striped blue nightcap and the net, the grey mouse with the scarf and the backpack in the player's colour. Real shoulders, hips and paws with toes, fur, wool, canvas, leather and metal.
- New clips for everything they do, with weight, blinks, and ears, tail, cap, scarf and net that follow late.
- The first-person paw and net are those of the cat model.
- Ghosts are see-through and a mouse that has just turned into a cat blinks, as the specs already said. The materials ignored it.
- The lighter model takes over sooner on Medium and Low.

Rules, sizes, hit shapes, eye heights and the network stay as they are.

## Capabilities

### New Capabilities

### Modified Capabilities

- `character-performance`: identity from all sides and at both levels of detail, clips on the ground, and what a character may cost.

## Impact

`assets/blender` (the old bake through the browser goes), both character GLBs, `src/client/scene/{avatar,characters,fp-net,world}.ts`. No new dependency.
