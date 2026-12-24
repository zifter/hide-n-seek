/** x, y and z in metres. */
type Point = [number, number, number];
export const [
  oak,
  walnut,
  cream,
  ink,
  brass,
  sea,
  coral,
  gold,
  leaf,
  slate,
  milk,
  clay,
  sky,
  plaster,
  tile,
  rug,
] = Array.from({ length: 16 }, (_, i) => i);
export const sides = [-1, 1];
export const tau = 2 * Math.PI;
type Row = [number, number, number?];
// Local metres in the map's left-handed frame. Positive Z faces the room.
export interface Kit {
  readonly low: boolean;
  windowLight(on: boolean): void;
  box(
    t: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r?: number,
    angle?: number,
  ): void;
  lathe(
    t: number,
    x: number,
    y: number,
    z: number,
    rows: Row[],
    n?: number,
    axis?: Point,
  ): void;
  cylinder(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    n?: number,
    axis?: Point,
    top?: number,
  ): void;
  ball(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h?: number,
    n?: number,
    axis?: Point,
  ): void;
  rod(t: number, a: Point, b: Point, r: number, n?: number, top?: number): void;
  arc(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    tube: number,
    angle?: number,
    n?: number,
  ): void;
}
