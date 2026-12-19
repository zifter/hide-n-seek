import { describe, expect, it } from "vitest";
import { parseSliceClientMsg } from "../../src/shared/slice";

describe("slice protocol", () => {
  it("accepts a join and rejects other versions", () => {
    expect(parseSliceClientMsg(JSON.stringify({ v: 1, t: "join", name: "Masha" }))).toEqual({ v: 1, t: "join", name: "Masha" });
    expect(parseSliceClientMsg(JSON.stringify({ v: 2, t: "join", name: "Masha" }))).toBeNull();
    expect(parseSliceClientMsg("not json")).toBeNull();
  });
});
