// Determinism and replay (add-solo-bots D10). Recorded inputs are only what comes from outside the
// engine: human messages with their arrival times, connection opens and closes, and every timer
// event with its firing time (alarms, snapshot loop ticks, swing and popper timers). Bot intents
// are not inputs: they are an expected output trace, checked after every tick together with a
// state hash. Replay feeds the inputs to a fresh engine and reports the first diverging tick and bot.
import type { ClientMsg } from "../../shared/protocol";
import { hashString } from "../../shared/rng";
import type { IntentRecord } from "./driver";
import type { CreateOptions, EngineOptions, RoomEngine } from "../engine";
import type { Posture } from "../../shared/constants";
import type { Vec3 } from "../../shared/map";
import type { RoomState } from "../../shared/state";
import type { Checkpoint } from "../../shared/volatile";

export type RecordedInput =
  | { at: number; kind: "create"; code: string; ticketHash: string; opts: CreateOptions }
  | { at: number; kind: "join"; msg: Extract<ClientMsg, { t: "join" }>; tokenHash: string; ticketHash: string | null }
  | { at: number; kind: "rejoin"; tokenHash: string }
  | { at: number; kind: "disconnect"; player: string; epoch: number }
  | { at: number; kind: "msg"; player: string; msg: ClientMsg }
  | { at: number; kind: "tick" }
  | { at: number; kind: "timers" }
  | { at: number; kind: "alarm" }
  /** A wake or cold restart: the stored state and checkpoint and the live sockets, as the Room loads them. */
  | { at: number; kind: "restart"; state: RoomState; ckpt: Checkpoint | null; live: [string, { epoch: number; pos?: Vec3; at?: number; yaw?: number; posture?: Posture }][] };

export interface TickTrace {
  at: number;
  hash: string;
  intents: IntentRecord[];
}

export interface Recording {
  inputs: RecordedInput[];
  expected: TickTrace[];
}

/** Hash of the persisted state and the volatile data that the round depends on. */
export function stateHash(e: RoomEngine): string {
  const v = e.vol;
  const json = JSON.stringify({ s: e.state, pos: v.pos, pieces: v.pieces, swing: v.swing, takes: v.takes, objects: v.objects, held: v.heldUntil });
  return (hashString(json) >>> 0).toString(16).padStart(8, "0") + ":" + json.length.toString(16);
}

/**
 * Records every call the Room makes into an engine, at the time the Room makes it: socket
 * messages, joins and closes, snapshot ticks, in-memory timer fires (swing resolution, poppers),
 * alarms and restarts. Nothing is synthesized: a timer is recorded only when it really fires.
 */
export function recordInputs(e: RoomEngine, sink: (i: RecordedInput, after: () => void) => void): void {
  const wrap = <K extends keyof RoomEngine>(name: K, input: (...args: never[]) => RecordedInput | null) => {
    const orig = (e[name] as (...a: unknown[]) => unknown).bind(e);
    (e as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      const i = input(...(args as never[]));
      let result: unknown;
      if (!i) return orig(...args);
      sink(structuredClone(i), () => (result = orig(...args)));
      return result;
    };
  };
  wrap("create", (code: string, at: number, ticketHash: string, opts: CreateOptions = {}) => ({ at, kind: "create", code, ticketHash, opts }));
  wrap("join", (at: number, msg: Extract<ClientMsg, { t: "join" }>, tokenHash: string, ticketHash: string | null) => ({ at, kind: "join", msg, tokenHash, ticketHash }));
  wrap("rejoin", (at: number, tokenHash: string) => ({ at, kind: "rejoin", tokenHash }));
  wrap("disconnect", (at: number, player: string, epoch: number) => ({ at, kind: "disconnect", player, epoch }));
  wrap("handle", (at: number, player: string, msg: ClientMsg) => (e.bots.inside ? null : { at, kind: "msg", player, msg }));
  wrap("tick", (at: number) => ({ at, kind: "tick" }));
  wrap("runTimers", (at: number) => ({ at, kind: "timers" }));
  wrap("wake", (state: RoomState, ckpt: Checkpoint | null, live: Map<string, never>, at: number) => ({ at, kind: "restart", state, ckpt, live: [...live] }));
  // Alarms: the Room calls advance() from alarm(); internal advance() calls from other entry
  // points are not inputs and are not recorded.
  const origAlarm = e.advance.bind(e);
  e.alarm = (at: number) => {
    sink({ at, kind: "alarm" }, () => origAlarm(at));
  };
}

/** Records a run: the engine's inputs and, after every tick, the state hash and bot intents. */
export class Recorder {
  readonly rec: Recording = { inputs: [], expected: [] };

  constructor(readonly e: RoomEngine) {
    e.bots.trace = [];
    recordInputs(e, (i, apply) => {
      this.rec.inputs.push(i);
      apply();
      if (i.kind === "tick") this.rec.expected.push({ at: i.at, hash: stateHash(this.e), intents: this.e.bots.trace!.splice(0) });
      this.e.drain();
    });
  }
}

export function applyInput(e: RoomEngine, i: RecordedInput): void {
  switch (i.kind) {
    case "create":
      e.create(i.code, i.at, i.ticketHash, i.opts);
      break;
    case "join":
      e.join(i.at, i.msg, i.tokenHash, i.ticketHash);
      break;
    case "rejoin":
      e.rejoin(i.at, i.tokenHash);
      break;
    case "disconnect":
      e.disconnect(i.at, i.player, i.epoch);
      break;
    case "msg":
      e.handle(i.at, i.player, i.msg);
      break;
    case "tick":
      e.tick(i.at);
      break;
    case "timers":
      e.runTimers(i.at);
      break;
    case "alarm":
      e.alarm(i.at);
      break;
    case "restart":
      e.wake(structuredClone(i.state), structuredClone(i.ckpt), new Map(i.live), i.at);
      break;
  }
}

export type ReplayResult = { ok: true; ticks: number } | { ok: false; tick: number; at: number; bot: string | null; reason: string };

/** Replays the inputs into a fresh engine and checks every tick against the expected trace. */
export function replay(rec: Recording, make: (opts?: EngineOptions) => RoomEngine): ReplayResult {
  const e = make();
  e.bots.trace = [];
  let tick = 0;
  for (const i of rec.inputs) {
    applyInput(e, i);
    e.drain();
    if (i.kind !== "tick") continue;
    const exp = rec.expected[tick];
    const got = e.bots.trace.splice(0);
    if (!exp) return { ok: false, tick, at: i.at, bot: null, reason: "more ticks than recorded" };
    const n = Math.max(exp.intents.length, got.length);
    for (let k = 0; k < n; k++) {
      const a = exp.intents[k];
      const b = got[k];
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        return { ok: false, tick, at: i.at, bot: (a ?? b)!.bot, reason: `intent ${k}: expected ${JSON.stringify(a)}, got ${JSON.stringify(b)}` };
      }
    }
    const hash = stateHash(e);
    if (hash !== exp.hash) return { ok: false, tick, at: i.at, bot: null, reason: `state hash ${hash} != ${exp.hash}` };
    tick++;
  }
  return tick === rec.expected.length ? { ok: true, ticks: tick } : { ok: false, tick, at: NaN, bot: null, reason: "fewer ticks than recorded" };
}
