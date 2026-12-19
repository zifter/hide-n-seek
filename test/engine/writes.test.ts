import { describe, expect, it } from "vitest";
import { nextAlarmAt } from "../../src/shared/advance";
import { ROUND } from "../../src/shared/constants";
import { isActive } from "../../src/shared/state";
import { Harness } from "./harness";

/** Emulates Room.commit() write accounting: state on change, alarm on change, checkpoint every 5 s. */
class Counter {
  state = 0;
  alarm = 0;
  ckpt = 0;
  private lastJson = "";
  private armed: number | null = null;
  private lastCkpt = -Infinity;
  commit(h: Harness) {
    const s = h.e.state!;
    const json = JSON.stringify(s);
    if (json !== this.lastJson) {
      this.lastJson = json;
      this.state++;
    }
    if (isActive(s.phase) && (h.e.checkpointNow || h.t - this.lastCkpt >= ROUND.checkpointMs)) {
      h.e.checkpointNow = false;
      this.lastCkpt = h.t;
      this.ckpt++;
    }
    const next = nextAlarmAt(s);
    if (next !== this.armed) {
      this.armed = next;
      this.alarm++;
    }
  }
  get total() {
    return this.state + this.alarm + this.ckpt;
  }
}

describe("write budget (design D13)", () => {
  it("stress hour: cheese cycling every second, maximum disguise use with spare charges, purchases: under 4,000 writes", () => {
    const h = new Harness({ seed: 9 });
    const names = "abcdefghij".split("");
    h.startWith(names);
    const w = new Counter();
    w.commit(h);
    const hour = h.t + 3_600_000;
    let rounds = 0;
    while (h.t < hour) {
      const s = h.e.state!;
      if (s.phase === "results") {
        rounds++;
        // Everyone buys what they can (spare charges for hiders, traps for the seeker).
        for (const n of names) {
          h.send(n, { t: "buy", item: "spare" });
          h.send(n, { t: "buy", item: "mousetrap" });
          w.commit(h);
        }
        h.send("a", { t: "nextRound" });
        w.commit(h);
        continue;
      }
      h.t += 100;
      h.e.runTimers(h.t);
      h.e.tick(h.t);
      w.commit(h);
      const r = h.e.state!.round;
      if (!r) continue;
      const sec = Math.floor(h.t / 1000);
      // Disguise as often as charges allow; return after 3 s.
      if (h.t % 1000 === 0) {
        for (const id of r.hiderOrder) {
          const name = [...h.ids.entries()].find(([, x]) => x === id)![0];
          const hr = r.hiders[id]!;
          if (hr.status !== "in") continue;
          if (hr.disguise && h.t - hr.disguise.since >= 3000) h.send(name, { t: "undisguise" });
          else if (!hr.disguise) {
            h.place(name, [2.6 + (sec % 3) * 0.4 + r.hiderOrder.indexOf(id) * 0.5, 0, -1.2 - r.hiderOrder.indexOf(id) * 0.4]);
            h.send(name, { t: "disguise" });
          }
          w.commit(h);
        }
        // Cycle every free piece: a hider picks it up and drops it again.
        if (s.phase === "seeking") {
          for (const [i, piece] of h.e.vol.pieces.entries()) {
            const id = r.hiderOrder[i]!;
            const name = [...h.ids.entries()].find(([, x]) => x === id)![0];
            if (r.hiders[id]!.status !== "in" || r.hiders[id]!.disguise) continue;
            if (piece.state === "carried" && piece.carrier === id) h.send(name, { t: "dropCheese" });
            else if (piece.state !== "delivered" && piece.state !== "carried") {
              h.place(name, [piece.pos[0] + 0.3, piece.pos[1], piece.pos[2]]);
              h.send(name, { t: "takeStart", piece: piece.id });
            }
            w.commit(h);
          }
        }
      } else if (h.t % 1000 === 500) {
        for (const id of Object.keys(h.e.vol.takes)) {
          const name = [...h.ids.entries()].find(([, x]) => x === id)![0];
          h.t += 500;
          h.send(name, { t: "takeCommit" });
          h.t -= 500;
        }
      }
    }
    expect(rounds).toBeGreaterThanOrEqual(13);
    expect(w.ckpt).toBeLessThanOrEqual(760);
    expect(w.total).toBeLessThan(4000);
  }, 60_000);

  it("1,000 moves and 100 ticks with unchanged deadlines cause no state or alarm writes", () => {
    const h = new Harness();
    const seeker = h.startWith(["a", "b"]);
    const hider = seeker === "a" ? "b" : "a";
    h.toSeeking();
    const w = new Counter();
    w.commit(h);
    const base = { state: w.state, alarm: w.alarm };
    const start = h.e.vol.pos[h.id(hider)]!.pos;
    for (let i = 0; i < 1000; i++) {
      h.t += 10;
      h.move(hider, [start[0], start[1], start[2] + (i % 2) * 0.02]);
      if (i % 10 === 0) h.tick();
      w.commit(h);
    }
    expect(w.state - base.state).toBe(0);
    expect(w.alarm - base.alarm).toBe(0);
  });
});
