# Proposal: Jumping and turning while disguised

## Why

The owner played a mouse disguised as a book and wants to jump the same as before, and to turn the object
so that it lines up with the real ones. The approved rule said that a disguised mouse does not jump, and
the object kept the angle of the one it copied.

## What Changes

- **Jump**: a disguised mouse jumps exactly like a mouse: same height, same control on desktop and touch,
  same grace before landing. It stays disguised in the air and after landing, also up on furniture.
- **Speed**: 40% of a mouse's on the ground, as before; 70% in the air (2.1 m/s), so a hop can be steered.
- **Turn**: Z and C or the mouse wheel on desktop, two small buttons on touch while disguised. Any angle,
  standing, sliding or in the air; it stays when let go. The camera does not turn the object. The server
  holds the angle and everyone sees it; the collision and net body follow it.
- **Look and sound**: the object leans and stretches a little in a hop, squashes for a moment on landing,
  and lands with its own knock.
- **Cat bot**: notices an object that hops or turns in its view, and goes to look where it hears one hop, no
  farther than a person hears it. It is no longer fooled by an object that moves on after its swing.
- **Mouse bots** pick an angle along the furniture, a little off, when they turn into an object.
- **Hints**: the prompt while disguised names the turn controls; the lobby rule says that an object can jump
  and turn, and that it gives itself away.
- **Fixed on the way**: a disguised mouse on top of a low one no longer holds it in place.
- **Protocol version 3**: the shared movement changes, so an old page cannot join a new server.

## Out of scope

Ordinary mouse jumps and steps stay unheard by cat bots. Mouse bots do not hop, slide or turn once they are
disguised. Snapping to the angle of a real object. Charges, duration and the overlap rules do not change.

## Impact

`shared/disguise.ts`, `protocol.ts`, `move()` in `engine.ts`, `session.ts`, a new `turner.ts`, input and touch
controls, `scene/disguise.ts`, `sounds.ts`, `feedback.ts`, the bot driver and brains. No new downloads.
