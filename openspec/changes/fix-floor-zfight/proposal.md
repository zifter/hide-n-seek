# Proposal: Fix floor z-fighting

## Why

The owner saw flickering floors in production (ed7e0de). In the dressed house, several horizontal
surfaces of different materials lie in the same plane and overlap:
- in tier LG, the garden's floor and ceiling cover the shed, whose own floor and ceiling are drawn at
  the same heights (about 23 m² each);
- in tiers M, L and LG, drawn stair step boxes end exactly at 3.0 m and 5.6 m, level with collider
  placeholders at the landings (2.25 m² and 0.41 m²), and steps end level with floors and ceilings
  elsewhere.

## What Changes

- `archPanels` cuts a smaller zone on the same floor (the shed inside the garden) out of the outer
  zone's floor and ceiling, so the shed draws its own and nothing is drawn twice.
- `stairDrawBoxes` pulls the drawn step boxes in by 2 mm at the top and bottom, so a step never
  shares a plane with a floor, a ceiling or a placeholder.
- A test scans every shipped level and tier for same-facing horizontal surfaces of different sources
  within 1 mm of each other that overlap in plan (zone floors and ceilings, stairs, placeholders),
  with a fixture that must fail.

## Impact

`src/shared/art/arch.ts`; `test/shared/art/coplanar.test.ts`, `test/shared/art/arch-holes.test.ts`.
No collision, level data or art pack change; the halt (no stairs, no nested zones) is unaffected.
