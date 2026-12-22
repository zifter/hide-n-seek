// Runs the room's bots (spec bot-players, rebuild-on-babylon D8): each tick builds every bot's
// percept, asks its brain for an intent, moves its body with the shared `step()` at the fixed rate,
// and hands the result to the engine through the same checks as a human's messages. Bots act only
// while a human is connected; their randomness comes from seeds of the room code, round and bot id.
import { BOT_LEVEL, BOT_SEARCHES_PER_TICK, BOT_TUNING, BODY, DISGUISE, HOP_SOUND, MOVE } from "../../shared/constants";
import { propBox, propSources, tailTip, wobbleAt } from "../../shared/disguise";
import type { Vec3 } from "../../shared/geom";
import { lineOfSight } from "../../shared/los";
import { step, stepGhost, type Body } from "../../shared/physics";
import { hash, type Player, type RoomEngine } from "../engine";
import { assignSpots, MouseBrain, rng, SeekerBrain, type Brain, type SpotClaims, type Work } from "./brain";
import { EYE, lookable, noticeTimes, objectOnScreen, pointsOnScreen, Sight, tailInView, type Seeable, type SeeableObject } from "./perceive";

interface BotState {
  brain: Brain;
  body: Body;
  sight: Sight;
  /** The objects a seeker bot looks at. */
  objects: Sight;
  role: Player["role"];
}

export class BotDriver {
  private bots = new Map<string, BotState>();
  private round = -1;
  private last = 0;
  private acc = 0;
  /** Where each player was and when it last moved: a still mouse is harder to notice. */
  private seenAt = new Map<string, { pos: Vec3; movedAt: number }>();
  /** Which disguised mice were in the air, to hear them take off and land. */
  private inAir = new Map<string, boolean>();
  private searchesLeft = 0;
  /** The route searches the room's bots share in a tick; a bot that gets none keeps its plan. */
  private readonly work: Work = {
    search: (n = 1) => {
      if (this.searchesLeft < n) return false;
      this.searchesLeft -= n;
      return true;
    },
  };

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
      .filter((p) => !p.mask)
      .map((p) => ({ id: p.id, kind: p.role === "seeker" ? "cat" : "mouse", pos: p.pos, yaw: p.yaw }));
    for (const o of others) {
      const was = this.seenAt.get(o.id);
      const moved = !was || Math.hypot(o.pos[0] - was.pos[0], o.pos[1] - was.pos[1], o.pos[2] - was.pos[2]) > 0.02;
      this.seenAt.set(o.id, { pos: [...o.pos] as Vec3, movedAt: moved ? now : was.movedAt });
    }
    this.searchesLeft = BOT_SEARCHES_PER_TICK;
    const lvl = BOT_LEVEL[s.settings.difficulty];
    // A disguised mouse hides what is behind it, as a real object does.
    const solid = [...e.map.boxes, ...e.hidersInPlay().flatMap((h) => (h.mask ? [{ ...propBox(e.map, { slot: h.mask.slot, pos: h.pos, turn: h.mask.turn })!, slot: `mouse:${h.id}` }] : []))];
    const objects = s.phase === "seeking" && e.bots().some((b) => b.role === "seeker") ? this.objectsIn(e, now) : [];
    const hops = this.hops(e);
    const miceLeft = e.hidersInPlay().length;
    for (const bot of e.bots()) {
      const st = this.bots.get(bot.id);
      if (!st || bot.left) continue;
      if (bot.role !== st.role) {
        st.role = bot.role;
        st.sight.reset();
        st.objects.reset();
      }
      if (bot.role === "ghost") {
        this.ghost(e, bot, st, steps, now);
        continue;
      }
      if (bot.role !== "seeker" && bot.role !== "hider") continue;
      // The engine has the last word on where the bot is.
      if (bot.pos.some((v, i) => Math.abs(v - st.body.pos[i]!) > 1e-6)) st.body = { pos: [...bot.pos] as Vec3, vy: 0, onGround: !bot.air };
      const kind = bot.role === "seeker" ? "cat" : "mouse";
      const visible: Seeable[] = [];
      const cover = bot.mask ? solid.filter((x) => x.slot !== `mouse:${bot.id}`) : solid;
      for (const o of lookable(bot.role, s.phase, others)) {
        if (o.id === bot.id) continue;
        const points = pointsOnScreen(kind, bot.pos, bot.yaw, o, cover, s.settings.difficulty);
        if (!points) continue;
        // Humans report their place every 100 ms: a mouse counts as moving for a little longer.
        const moving = now - this.seenAt.get(o.id)!.movedAt < 250;
        visible.push(kind === "cat" ? { ...o, notice: noticeTimes(Math.hypot(o.pos[0] - bot.pos[0], o.pos[2] - bot.pos[2]), lvl.viewRange, moving, points) } : o);
      }
      const seen = st.sight.update(now, visible, lvl.reactionMs);
      const taken = kind === "mouse" ? this.takenSpots(e, bot) : [];
      const things =
        bot.role === "seeker"
          ? st.objects.objects(now, objects.filter((o) => objectOnScreen(bot.pos, bot.yaw, o, cover, s.settings.difficulty)), lvl.reactionMs, (o) => tailInView(bot.pos, bot.yaw, o, cover))
          : [];
      const knocks = bot.role === "seeker" && s.phase === "seeking" ? hops.filter((h) => this.hears(e, bot, h)).map((h) => h.pos) : [];
      const mask = { on: !!bot.mask, ready: bot.role === "hider" && !bot.mask && bot.charges > 0 && now >= bot.changeUntil && typeof e.maskFor(bot) === "string" };
      const intent = st.brain.think({ taken, phase: s.phase, now, self: { pos: bot.pos, yaw: bot.yaw, onGround: st.body.onGround }, seen, objects: things, knocks, mask, miceLeft, difficulty: s.settings.difficulty }, st.body, this.work);
      if (intent.mask !== undefined && intent.mask !== !!bot.mask) e.setMask(bot, intent.mask, now, intent.turn);
      // An object slides slowly, for bots too. They never hop as one: it would give them away.
      const slow = bot.mask ? DISGUISE.speedFactor : 1;
      const walls = e.collisionFor(bot);
      const dims = bot.role === "seeker" ? BODY.cat : BODY.mouse;
      let body = st.body;
      for (let i = 0; i < steps; i++) body = step(body, { vx: intent.vx * slow, vz: intent.vz * slow, jump: i === 0 && intent.jump && !bot.mask }, MOVE.dt, walls, dims);
      st.body = body;
      e.move(bot, body.pos, intent.yaw, !body.onGround, now);
      if (intent.swing) e.startSwing(bot, intent.yaw, now);
    }
  }

  /** The take-offs and landings of disguised mice since the last tick. */
  private hops(e: RoomEngine): { pos: Vec3; range: number }[] {
    const out: { pos: Vec3; range: number }[] = [];
    for (const h of e.hidersInPlay()) {
      const was = this.inAir.get(h.id);
      if (!h.mask) this.inAir.delete(h.id);
      else this.inAir.set(h.id, h.air);
      if (h.mask && was !== undefined && was !== h.air) out.push({ pos: [...h.pos] as Vec3, range: h.air ? HOP_SOUND.jump : HOP_SOUND.land });
    }
    return out;
  }

  /** Whether the cat hears a sound: as far as a person would, and less through something solid. */
  private hears(e: RoomEngine, cat: Player, { pos, range }: { pos: Vec3; range: number }): boolean {
    const ear: Vec3 = [cat.pos[0], cat.pos[1] + EYE.cat, cat.pos[2]];
    const d = Math.hypot(pos[0] - ear[0], pos[1] - ear[1], pos[2] - ear[2]);
    return d < range * BOT_TUNING.muffled || (d < range && lineOfSight(ear, [pos[0], pos[1] + 0.2, pos[2]], e.map.boxes));
  }

  /** The hiding spots where this mouse bot can see a person's mouse. */
  private takenSpots(e: RoomEngine, bot: Player): string[] {
    const eye: Vec3 = [bot.pos[0], bot.pos[1] + EYE.mouse, bot.pos[2]];
    const range = BOT_LEVEL[e.state.settings.difficulty].viewRange;
    const people = e.players.filter((p) => !p.bot && !p.left && p.role === "hider" && Math.hypot(p.pos[0] - eye[0], p.pos[2] - eye[2]) <= range && lineOfSight(eye, [p.pos[0], p.pos[1] + EYE.mouse, p.pos[2]], e.map.boxes));
    return people.length ? e.map.hidingSpots.filter((s) => people.some((p) => Math.hypot(p.pos[0] - s.pos[0], p.pos[1] - s.pos[1], p.pos[2] - s.pos[2]) < 0.6)).map((s) => s.id) : [];
  }

  /**
   * Every object a mouse could be, real or not, in one form. Wobbles are read here once per tick for
   * the whole room, from the schedule the clients draw.
   */
  private objectsIn(e: RoomEngine, now: number): SeeableObject[] {
    const out: SeeableObject[] = [];
    for (const [slot, src] of propSources(e.map)) out.push({ id: `map:${slot}`, own: slot, pos: src.placement.pos, yaw: src.placement.yaw, box: propBox(e.map, { slot, pos: src.placement.pos, turn: 0 })!, wobble: null, tail: null });
    for (const h of e.hidersInPlay()) {
      if (!h.mask) continue;
      const { slot, seed, tail, turn } = h.mask;
      const body = { slot, pos: h.pos, turn };
      out.push({ id: `mouse:${h.id}`, own: `mouse:${h.id}`, pos: h.pos, yaw: propSources(e.map).get(slot)!.placement.yaw + turn, box: propBox(e.map, body)!, wobble: wobbleAt(seed, now)?.id ?? null, tail: tailTip(e.map, body, tail) });
    }
    return out;
  }

  /** A caught bot drifts up above the furniture toward the middle of the map, out of everyone's way. */
  private ghost(e: RoomEngine, bot: Player, st: BotState, steps: number, now: number): void {
    const b = e.map.bounds;
    const target: Vec3 = [(b.min[0] + b.max[0]) / 2, b.max[1] - 0.2, (b.min[2] + b.max[2]) / 2];
    let pos: Vec3 = [...bot.pos] as Vec3;
    for (let i = 0; i < steps; i++) {
      const d: Vec3 = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]];
      const len = Math.hypot(d[0], d[1], d[2]);
      if (len < 0.05) break;
      const v = Math.min(MOVE.ghostSpeed * 0.5, len / MOVE.dt) / len;
      pos = stepGhost(pos, [d[0] * v, d[1] * v, d[2] * v], MOVE.dt, e.map);
    }
    st.body = { pos, vy: 0, onGround: false };
    if (pos.some((v, i) => Math.abs(v - bot.pos[i]!) > 1e-6)) e.move(bot, pos, bot.yaw, true, now);
  }

  private newRound(e: RoomEngine): void {
    this.round = e.state.round;
    this.bots.clear();
    this.seenAt.clear();
    this.inAir.clear();
    const owners = new Map<string, string>();
    const claims: SpotClaims = {
      claim: (bot, spot) => {
        for (const [k, v] of owners) if (v === bot) owners.delete(k);
        owners.set(spot, bot);
      },
      takenBy: (spot) => owners.get(spot) ?? null,
    };
    // Each mouse bot gets a different hiding spot (spec bot-players, spread out), better ones for
    // harder bots.
    const mice = e.bots().filter((b) => b.role === "hider");
    const spots = assignSpots(e.map, mice.length, e.state.settings.difficulty, rng(hash(`${e.state.code}:${e.state.round}`)));
    let next = 0;
    for (const bot of e.bots()) {
      const random = rng(hash(`${e.state.code}:${e.state.round}:${bot.id}`));
      // Ghosts (after a restore mid-round) only drift: no brain, no hiding spot, no claim.
      const brain: Brain =
        bot.role === "seeker" ? new SeekerBrain(e.map, random) : bot.role === "hider" && spots[next] ? new MouseBrain(e.map, spots[next++]!, bot.id, claims, random) : { think: (p) => ({ vx: 0, vz: 0, jump: false, swing: false, yaw: p.self.yaw }) };
      this.bots.set(bot.id, { brain, body: { pos: [...bot.pos] as Vec3, vy: 0, onGround: true }, sight: new Sight(), objects: new Sight(), role: bot.role });
    }
  }
}
