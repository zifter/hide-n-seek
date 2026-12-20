import { Posture } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/map";
import type { ClientMsg, ServerMsg } from "../../src/shared/protocol";
import { mulberry32 } from "../../src/shared/rng";
import { RoomEngine, type EngineOptions, type Out } from "../../src/worker/engine";

type NoV<T> = T extends unknown ? Omit<T, "v"> : never;

/** Drives a RoomEngine with a manual clock and records messages per player. */
export class Harness {
  e: RoomEngine;
  t = 1_000_000;
  inbox = new Map<string, ServerMsg[]>();
  closes: { id: string; epoch: number; code: number }[] = [];
  ids = new Map<string, string>(); // name -> player id
  epochs = new Map<string, number>();

  constructor(opts: { economy?: boolean; seed?: number; level?: string; engine?: Omit<EngineOptions, "random" | "economy"> } = {}) {
    this.e = new RoomEngine({ random: mulberry32(opts.seed ?? 1), economy: opts.economy ?? true, ...opts.engine });
    this.e.create("ABCD", this.t, "ticket-hash", opts.level ? { level: opts.level } : {});
  }

  private lastJson = "";

  /** Mirrors Room.commit(): roomState to everyone after a persisted change. */
  private collect(): void {
    const json = this.e.state ? JSON.stringify(this.e.state) : "";
    if (json !== this.lastJson) {
      this.lastJson = json;
      this.e.broadcastRoom(this.t);
    }
    for (const o of this.e.drain() as Out[]) {
      if ("close" in o) this.closes.push({ id: o.close, epoch: o.epoch, code: o.code });
      else (this.inbox.get(o.to) ?? this.inbox.set(o.to, []).get(o.to)!).push(o.msg);
    }
  }

  at(t: number): this {
    this.t = t;
    return this;
  }

  advanceBy(ms: number): this {
    this.t += ms;
    this.e.advance(this.t);
    this.e.runTimers(this.t);
    this.collect();
    return this;
  }

  tick(): this {
    this.e.tick(this.t);
    this.collect();
    return this;
  }

  /** Steps time in 100 ms ticks, running timers like the Room does. */
  run(ms: number): this {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 100);
      this.e.runTimers(this.t);
      this.e.tick(this.t);
    }
    this.collect();
    return this;
  }

  join(name: string, color = this.ids.size, ticket: string | null = null, features?: string[]) {
    const r = this.e.join(this.t, { v: 2, t: "join", name, color, ...(features ? { features } : {}) }, `tok-${name}`, ticket);
    this.collect();
    if (r.ok) {
      this.ids.set(name, r.playerId);
      this.epochs.set(name, r.epoch);
    }
    return r;
  }

  rejoin(name: string, features?: string[]) {
    const r = this.e.rejoin(this.t, `tok-${name}`, features);
    this.collect();
    if (r.ok) this.epochs.set(name, r.epoch);
    return r;
  }

  drop(name: string) {
    this.e.disconnect(this.t, this.id(name), this.epochs.get(name)!);
    this.collect();
  }

  id(name: string): string {
    return this.ids.get(name)!;
  }

  send(name: string, msg: NoV<ClientMsg>) {
    this.e.handle(this.t, this.id(name), { v: 2, ...msg } as ClientMsg);
    this.collect();
  }

  move(name: string, p: Vec3, yaw = 0, posture: Posture = Posture.standing) {
    this.send(name, { t: "move", p, yaw, pitch: 0, posture });
  }

  /** Moves a player there in legal steps (100 ms apart). */
  walkTo(name: string, p: Vec3, speed = 2.9) {
    const id = this.id(name);
    for (let i = 0; i < 400; i++) {
      const cur = this.e.vol.pos[id]!.pos;
      const d = Math.hypot(p[0] - cur[0], p[1] - cur[1], p[2] - cur[2]);
      if (d < 1e-6) return;
      const step = Math.min(d, speed * 0.1);
      this.t += 100;
      this.move(name, [cur[0] + ((p[0] - cur[0]) / d) * step, cur[1] + ((p[1] - cur[1]) / d) * step, cur[2] + ((p[2] - cur[2]) / d) * step]);
    }
  }

  /** Puts a player at an exact position (bypassing the speed check, for setup). */
  place(name: string, p: Vec3, yaw = 0) {
    const ps = this.e.vol.pos[this.id(name)]!;
    ps.pos = [...p] as Vec3;
    ps.yaw = yaw;
    ps.at = this.t;
  }

  msgs<T extends ServerMsg["t"]>(name: string, t: T): Extract<ServerMsg, { t: T }>[] {
    return (this.inbox.get(this.id(name)) ?? []).filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
  }

  last<T extends ServerMsg["t"]>(name: string, t: T): Extract<ServerMsg, { t: T }> | undefined {
    const m = this.msgs(name, t);
    return m[m.length - 1];
  }

  clear(): this {
    this.inbox.clear();
    return this;
  }

  get s() {
    return this.e.state!;
  }

  /** Creator (with ticket) + players, starts a round; returns the seeker's name. */
  startWith(names: string[], features?: string[]): string {
    this.join(names[0]!, 0, "ticket-hash", features);
    names.slice(1).forEach((n, i) => this.join(n, i + 1, null, features));
    this.send(names[0]!, { t: "start" });
    const seekerId = this.s.round!.seekerId;
    return [...this.ids.entries()].find(([, id]) => id === seekerId)![0];
  }

  toSeeking(): this {
    this.advanceBy(this.s.phaseEndsAt! - this.t);
    return this;
  }
}
