// Runs the room's bots (spec bot-players, rebuild-on-babylon D8): each tick builds every bot's
// percept, asks its brain for an intent, moves its body with the shared `step()` at the fixed rate,
// and hands the result to the engine through the same checks as a human's messages. Bots act only
// while a human is connected; their randomness comes from seeds of the room code, round and bot id.
import { BOT_LEVEL, BODY, MOVE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import { step, type Body } from "../../shared/physics";
import { hash, type Player, type RoomEngine } from "../engine";
import { MouseBrain, rng, SeekerBrain, type Brain } from "./brain";
import { lookable, onScreen, Sight, type Seeable } from "./perceive";

interface BotState {
  brain: Brain;
  body: Body;
  sight: Sight;
  role: Player["role"];
}

export class BotDriver {
  private bots = new Map<string, BotState>();
  private round = -1;
  private last = 0;
  private acc = 0;

  /** One tick at server time `now`. */
  tick(e: RoomEngine, now: number): void {
    const s = e.state;
    const active = e.inRound() && e.connectedHumans().some((p) => p.graceUntil === null);
    if (!active) {
      // Frozen: no humans to play with, or no round.
      this.last = now;
      this.acc = 0;
      if (!e.inRound()) this.bots.clear();
      return;
    }
    if (s.round !== this.round) this.newRound(e);
    const dt = MOVE.dt * 1000;
    this.acc = Math.min(this.acc + (this.last ? now - this.last : 0), 250);
    this.last = now;
    const steps = Math.floor(this.acc / dt);
    this.acc -= steps * dt;
    const others: Seeable[] = e.players
      .filter((p) => !p.left && (p.role === "seeker" || p.role === "hider"))
      .map((p) => ({ id: p.id, kind: p.role === "seeker" ? "cat" : "mouse", pos: p.pos }));
    const miceLeft = e.hidersInPlay().length;
    for (const bot of e.bots()) {
      const st = this.bots.get(bot.id);
      if (!st || bot.left) continue;
      if (bot.role !== st.role) {
        st.role = bot.role;
        st.sight.reset();
      }
      if (bot.role !== "seeker" && bot.role !== "hider") continue;
      // The engine has the last word on where the bot is.
      if (bot.pos.some((v, i) => Math.abs(v - st.body.pos[i]!) > 1e-6)) st.body = { pos: [...bot.pos] as Vec3, vy: 0, onGround: !bot.air };
      const kind = bot.role === "seeker" ? "cat" : "mouse";
      const visible = lookable(bot.role, s.phase, others.filter((o) => o.id !== bot.id)).filter((o) => onScreen(kind, bot.pos, bot.yaw, o, e.map.boxes, s.settings.difficulty));
      const seen = st.sight.update(now, visible, BOT_LEVEL[s.settings.difficulty].reactionMs);
      const intent = st.brain.think({ phase: s.phase, now, self: { pos: bot.pos, yaw: bot.yaw, onGround: st.body.onGround }, seen, miceLeft, difficulty: s.settings.difficulty }, st.body);
      const dims = bot.role === "seeker" ? BODY.cat : BODY.mouse;
      let body = st.body;
      for (let i = 0; i < steps; i++) body = step(body, { vx: intent.vx, vz: intent.vz, jump: i === 0 && intent.jump }, MOVE.dt, e.map, dims);
      st.body = body;
      e.move(bot, body.pos, intent.yaw, !body.onGround, now);
      if (intent.swing) e.startSwing(bot, intent.yaw, now);
    }
  }

  private newRound(e: RoomEngine): void {
    this.round = e.state.round;
    this.bots.clear();
    const seed = hash(`${e.state.code}:${e.state.round}`);
    // Each mouse bot gets a different hiding spot (spec bot-players, spread out).
    const spots = [...e.map.hidingSpots];
    const r = rng(seed);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [spots[i], spots[j]] = [spots[j]!, spots[i]!];
    }
    let next = 0;
    for (const bot of e.bots()) {
      const random = rng(hash(`${e.state.code}:${e.state.round}:${bot.id}`));
      const brain: Brain = bot.role === "seeker" ? new SeekerBrain(e.map, random) : new MouseBrain(e.map, spots[next++ % spots.length]!);
      this.bots.set(bot.id, { brain, body: { pos: [...bot.pos] as Vec3, vy: 0, onGround: true }, sight: new Sight(), role: bot.role });
    }
  }
}
