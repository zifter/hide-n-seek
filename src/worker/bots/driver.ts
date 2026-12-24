// Runs the room's bots (spec bot-players, rebuild-on-babylon D8): each tick builds every bot's
// percept, asks its brain for an intent, moves its body with the shared `step()` at the fixed rate,
// and hands the result to the engine through the same checks as a human's messages. Bots act only
// while a human is connected; their randomness comes from seeds of the room code, round and bot id.
import { isFree } from "../../shared/cheese";
import { BOT_ITEMS, BOT_LEVEL, BOT_PACK, BOT_SEARCHES_PER_TICK, BOT_TUNING, BODY, CHEESE, DISGUISE, ECONOMY, HOP_SOUND, INFECTION, MOVE } from "../../shared/constants";
import { propBox, propSources, tailTip, wobbleAt } from "../../shared/disguise";
import type { Vec3 } from "../../shared/geom";
import type { EchoWave } from "../../shared/echo";
import { inFinale } from "../../shared/finale";
import { lineOfSight } from "../../shared/los";
import { netAt } from "../../shared/net-gun";
import { roomAt } from "../../shared/lights";
import { insideForGhost, step, stepGhost, type Body } from "../../shared/physics";
import { isPranked, prankTargets } from "../../shared/pranks";
import { canOpen, inCage, isSafe, openers } from "../cage";
import { hash, type Player, type RoomEngine } from "../engine";
import { lampsView } from "../lamps";
import { assignSpots, MouseBrain, rng, SeekerBrain, type Brain, type Pack, type SpotClaims, type Work } from "./brain";
import { isHeld, itemsFor, left } from "../items";
import { GhostBrain } from "./ghost";
import { levelFor, packLevel } from "./level";
import { EYE, lookable, noticeTimes, objectOnScreen, pointOnScreen, pointsOnScreen, Sight, tailInView, type Seeable, type SeeableObject } from "./perceive";
import type { CheesePercept, EchoPercept, ItemsPercept } from "./types";

interface BotState {
  brain: Brain;
  body: Body;
  sight: Sight;
  /** The objects a seeker bot looks at. */
  objects: Sight;
  role: Player["role"];
  /** Since when a mouse bot has each trap in view. */
  traps: Map<string, number>;
  /** The same for the nets of the net gun. */
  nets: Map<string, number>;
  /** Its mind once it is caught. */
  ghost: GhostBrain;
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
  /** What the room's mouse bots share. */
  private claims: SpotClaims | null = null;
  /** The last echo everybody heard. */
  private wave: EchoWave | null = null;
  private wobbles = new Map<string, number>();
  /** The crumbs lying about, as the page of each cat draws them, and where each carrier dropped its last one. */
  private crumbs = new Map<string, { lying: { pos: Vec3; at: number }[]; last: Map<string, Vec3> }>();
  /** What the bot cats tell each other, in a round with several. */
  private pack: Pack | null = null;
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
      .map((p) => ({ id: p.id, kind: p.role === "seeker" ? "cat" : "mouse", pos: p.pos, yaw: p.yaw, ...(e.carriedBy(p) ? { cheese: true } : {}), ...(isSafe(p, now) ? { safe: true } : {}) }));
    for (const o of others) {
      const was = this.seenAt.get(o.id);
      const moved = !was || Math.hypot(o.pos[0] - was.pos[0], o.pos[1] - was.pos[1], o.pos[2] - was.pos[2]) > 0.02;
      this.seenAt.set(o.id, { pos: [...o.pos] as Vec3, movedAt: moved ? now : was.movedAt });
    }
    this.dropCrumbs(e, now);
    this.searchesLeft = BOT_SEARCHES_PER_TICK;
    const lvl = BOT_LEVEL[s.settings.difficulty];
    // Everyone who was a mouse when the round began counts, the caught ones too.
    const level = levelFor(e.map, Math.max(1, e.players.filter((p) => p.role === "hider" || p.turnedAt || p.role === "caged" || p.role === "ghost").length), s.settings.difficulty);
    const catLevel = s.infection ? packLevel(level, e.players.filter((p) => p.role === "seeker" && !p.left).length, s.settings.difficulty) : level;
    // A disguised mouse hides what is behind it, as a real object does.
    const solid = [...e.map.boxes, ...e.hidersInPlay().flatMap((h) => (h.mask ? [{ ...propBox(e.map, { slot: h.mask.slot, pos: h.pos, turn: h.mask.turn })!, slot: `mouse:${h.id}` }] : []))];
    const objects = s.phase === "seeking" && e.bots().some((b) => b.role === "seeker") ? this.objectsIn(e, now) : [];

    const hops = this.hops(e);
    const miceLeft = e.hidersInPlay().length;
    const inside = inCage(e).length;
    const creak = Math.min(...openers(e).map((p) => p.opening!.at), Infinity);
    for (const bot of e.bots()) {
      const st = this.bots.get(bot.id);
      if (!st || bot.left) continue;
      if (bot.role !== st.role) {
        // Out of the cage it begins anew: it needs another place to hide.
        if (bot.role === "hider") st.brain = this.freed(e, bot);
        if (bot.role === "caged") this.claims?.leave(bot.id);
        // It has turned (Infection): from now on it hunts.
        if (bot.role === "seeker") {
          this.claims?.leave(bot.id);
          const brain = new SeekerBrain(e.map, rng(hash(`${s.code}:${s.round}:${bot.id}:cat`)), this.pack && { id: bot.id, all: this.pack });
          this.beginCat(e, brain);
          st.brain = brain;
        }
        st.role = bot.role;
        st.sight.reset();
        st.objects.reset();
        st.traps.clear();
        st.nets.clear();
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
        if (o.id === bot.id || !e.canSee(bot, e.player(o.id)!)) continue;
        const points = pointsOnScreen(kind, bot.pos, bot.yaw, o, cover, s.settings.difficulty);
        if (!points) continue;
        // Humans report their place every 100 ms: a mouse counts as moving for a little longer.
        const moving = now - this.seenAt.get(o.id)!.movedAt < 250;
        const far = Math.hypot(o.pos[0] - bot.pos[0], o.pos[2] - bot.pos[2]);
        visible.push(kind === "cat" ? { ...o, notice: noticeTimes(far, lvl.viewRange, moving, points), plain: !moving && points > 2 && far < BOT_TUNING.plainWithin } : o);
      }
      if (isHeld(bot, now)) {
        bot.take = null;
        st.body = { pos: [...bot.pos] as Vec3, vy: 0, onGround: true };
        e.move(bot, bot.pos, bot.yaw, false, now);
        continue;
      }
      const seen = st.sight.update(now, visible, kind === "cat" ? catLevel.reactionMs : lvl.reactionMs, kind === "cat" ? BOT_TUNING.lostMs : 0);
      const taken = kind === "mouse" ? this.takenSpots(e, bot) : [];
      const things =
        bot.role === "seeker"
          ? st.objects.objects(now, objects.filter((o) => !e.tooDark(bot, o.pos) && objectOnScreen(bot.pos, bot.yaw, o, cover, s.settings.difficulty)), catLevel.reactionMs, (o) => tailInView(bot.pos, bot.yaw, o, cover))
          : [];
      const dim = bot.role === "seeker" && s.phase === "seeking" ? this.dimAround(e, bot, catLevel.reactionMs, now) : null;
      const knocks = bot.role === "seeker" && s.phase === "seeking" ? hops.filter((h) => !e.tooDark(bot, h.pos) && this.hears(e, bot, h)).map((h) => h.pos) : [];
      const carrying = !!e.carriedBy(bot);
      const cheese = this.cheeseOf(e, bot, carrying, cover);
      const mask = { on: !!bot.mask, ready: bot.role === "hider" && !bot.mask && !carrying && bot.charges > 0 && now >= bot.changeUntil && typeof e.maskFor(bot) === "string" };
      const lights = s.lamps ? { ...lampsView(s.lamps, e.map), cord: e.pullableBy(bot, now)?.id ?? null } : undefined;
      const items = e.economy && s.phase === "seeking" ? this.itemsOf(e, bot, st, cover, lvl.reactionMs, now) : undefined;
      const echo = s.echo && s.phase === "seeking" ? this.echoOf(e, bot, now) : undefined;
      const cage = e.cage && e.map.cage && s.phase === "seeking" ? { inside, creak: creak === Infinity ? null : creak, can: bot.role === "hider" && (!!bot.opening || canOpen(e, bot, now)), opening: bot.opening?.at ?? null } : undefined;
      const intent = st.brain.think({ taken, phase: s.phase, now, self: { pos: bot.pos, yaw: bot.yaw, onGround: st.body.onGround }, seen, objects: things, knocks, ...(dim ? { dim } : {}), mask, cheese, miceLeft, difficulty: s.settings.difficulty, level: kind === "cat" ? catLevel : level, ...(lights ? { lights } : {}), ...(items ? { items } : {}), ...(echo ? { echo } : {}), ...(cage ? { cage, left: s.deadline! - now } : {}), finale: inFinale(e.finaleAt, now), ...(s.infection ? { infection: true, ...(kind === "cat" ? { cats: this.catsInView(e, bot, cover), ...(bot.turnedAt ? { speed: INFECTION.newCatSpeed } : {}) } : {}) } : {}) }, st.body, this.work);
      if (intent.mask !== undefined && intent.mask !== !!bot.mask) e.setMask(bot, intent.mask, now, intent.turn);
      // Holding the cheese control, or letting go of it.
      if (intent.take && !carrying) {
        if (bot.take?.piece !== intent.take) e.startTake(bot, intent.take, now);
      } else bot.take = null;
      if (intent.open) e.startOpening(bot, now);
      else e.stopOpening(bot, now);
      if (intent.drop) e.drop(bot, now);
      if (intent.pull) e.pull(bot, intent.pull, now);
      if (intent.echo) e.callEcho(bot, now);
      if (intent.use) e.use(bot, intent.use.item, intent.use.yaw, intent.use.pitch, now);
      // An object slides slowly, a mouse with cheese is slower, and neither jumps, for bots too
      // (an object could, but a bot does not: it would give it away).
      const loaded = !!e.carriedBy(bot);
      const slow = bot.mask ? DISGUISE.speedFactor : loaded ? Math.min(1, MOVE.carrierSpeed / Math.max(1e-6, Math.hypot(intent.vx, intent.vz))) : 1;
      const walls = e.collisionFor(bot);
      const dims = bot.role === "seeker" ? BODY.cat : BODY.mouse;
      let body = st.body;
      for (let i = 0; i < steps; i++) body = step(body, { vx: intent.vx * slow, vz: intent.vz * slow, jump: i === 0 && intent.jump && !bot.mask && !loaded }, MOVE.dt, walls, dims);
      st.body = body;
      e.move(bot, body.pos, intent.yaw, !body.onGround, now);
      if (intent.swing) e.startSwing(bot, intent.yaw, now, intent.pitch);
      // The hoop comes down where it looks then: it follows the mouse with it.
      else if (bot.swing?.aim && intent.pitch !== undefined) bot.swing.aim = { yaw: intent.yaw, pitch: intent.pitch };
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

  /** Crumbs fall behind every carrier a cat is sent, by the rule the clients draw them with (scene/cheese.ts). */
  private dropCrumbs(e: RoomEngine, now: number): void {
    for (const cat of e.players) {
      if (cat.role !== "seeker" || cat.left) {
        this.crumbs.delete(cat.id);
        continue;
      }
      let c = this.crumbs.get(cat.id);
      if (!c) this.crumbs.set(cat.id, (c = { lying: [], last: new Map() }));
      c.lying = c.lying.filter((x) => now - x.at < CHEESE.crumbMs);
      const walking = new Set<string>();
      for (const { carrier } of e.state.cheese) {
        const p = carrier ? e.player(carrier) : undefined;
        if (!p || !e.canSee(cat, p)) continue;
        walking.add(p.id);
        const last = c.last.get(p.id);
        if (p.air || (last && Math.hypot(p.pos[0] - last[0], p.pos[2] - last[2]) < CHEESE.crumbStep)) continue;
        c.last.set(p.id, [...p.pos] as Vec3);
        c.lying.push({ pos: [...p.pos] as Vec3, at: now });
      }
      for (const id of c.last.keys()) if (!walking.has(id)) c.last.delete(id);
    }
  }

  /** The other cats this cat has in front of it, with nothing between them. */
  private catsInView(e: RoomEngine, bot: Player, cover: Parameters<typeof pointOnScreen>[4]): Vec3[] {
    const range = BOT_LEVEL[e.state.settings.difficulty].viewRange;
    return e.players.filter((p) => p !== bot && p.role === "seeker" && !p.left && pointOnScreen(bot.pos, bot.yaw, [p.pos[0], p.pos[1] + EYE.cat, p.pos[2]], range, cover)).map((p) => [...p.pos] as Vec3);
  }

  /** What this bot knows of the cheese: a mouse its marks and hands, the cat only what is on its screen. */
  private cheeseOf(e: RoomEngine, bot: Player, carrying: boolean, cover: Parameters<typeof pointOnScreen>[4]): CheesePercept {
    const all = e.state.cheese;
    const delivered = all.filter((c) => c.state === "delivered").length;
    if (bot.role !== "seeker") return { delivered, carrying, pieces: all.filter(isFree).map((c) => ({ id: c.id, pos: c.pos })), spots: [], crumbs: [] };
    if (!all.length) return { delivered, carrying, pieces: [], spots: [], crumbs: [] };
    const range = BOT_LEVEL[e.state.settings.difficulty].viewRange;
    const spots = e.map.cheeseSpots.filter((s) => !e.tooDark(bot, s.pos) && pointOnScreen(bot.pos, bot.yaw, [s.pos[0], s.pos[1] + 0.1, s.pos[2]], range, cover)).map((s) => ({ id: s.id, full: all.some((c) => c.spot === s.id && c.state === "home") }));
    const crumbs = (this.crumbs.get(bot.id)?.lying ?? []).filter((c) => !e.tooDark(bot, c.pos) && pointOnScreen(bot.pos, bot.yaw, [c.pos[0], c.pos[1] + 0.02, c.pos[2]], BOT_TUNING.crumbSight, cover)).map((c) => c.pos);
    return { delivered, carrying, pieces: [], spots, crumbs: crumbs.sort((a, b) => a[0] - b[0] || a[2] - b[2]) };
  }

  /** What this bot knows of the cat's items: what its screen shows, a mouse only the traps it has had in view for a moment. */
  private itemsOf(e: RoomEngine, bot: Player, st: BotState, cover: Parameters<typeof pointOnScreen>[4], reactionMs: number, now: number): ItemsPercept {
    const { traps, held, nets = [] } = itemsFor(e, bot, now);
    if (bot.role === "seeker") {
      const shown = bot === e.seeker() ? e.state.items?.shown : undefined;
      return { have: { mousetrap: left(bot, "mousetrap"), popper: left(bot, "popper"), netgun: left(bot, "netgun") }, gunReady: now >= (e.state.items?.gunAt ?? 0), traps, shown: shown && now - shown.at < ECONOMY.revealMs ? shown.pos : [], held: held.map((h) => [...e.player(h.id)!.pos] as Vec3) };
    }
    const eye: Vec3 = [bot.pos[0], bot.pos[1] + EYE.mouse, bot.pos[2]];
    const seen = traps.filter((t) => Math.hypot(t.pos[0] - eye[0], t.pos[2] - eye[2]) <= BOT_ITEMS.trapSight && lineOfSight(eye, [t.pos[0], t.pos[1] + 0.05, t.pos[2]], cover));
    const inView = nets.filter((n) => lineOfSight(eye, netAt(n, now), cover));
    const since = (all: Map<string, number>, things: readonly { id: string }[]) => {
      for (const id of [...all.keys()]) if (!things.some((t) => t.id === id)) all.delete(id);
      for (const t of things) if (!all.has(t.id)) all.set(t.id, now);
    };
    since(st.traps, seen);
    since(st.nets, inView);
    return { have: {}, traps: seen.filter((t) => now - st.traps.get(t.id)! >= reactionMs), shown: [], held: [], nets: inView.filter((n) => now - st.nets.get(n.id)! >= reactionMs) };
  }

  /** The echo as this bot's own screen has it: the cat what the server showed it, a mouse the wave. */
  private echoOf(e: RoomEngine, bot: Player, now: number): EchoPercept {
    const echo = e.state.echo!;
    if (bot.role === "seeker") return bot !== e.seeker() ? { ready: false, found: [], wave: null } : { ready: now >= echo.readyAt, found: echo.found.map((f) => ({ at: f.at, mice: f.mice.map((m) => m.pos), spots: f.spots })), wave: null };
    if (echo.wave && echo.wave.at !== this.wave?.at) this.wave = { at: echo.wave.at, pos: echo.wave.pos };
    return { ready: false, found: [], wave: this.wave && { ...this.wave, reached: echo.reached.includes(bot.id) } };
  }

  /** The hiding spots where this mouse bot can see a person's mouse. */
  private takenSpots(e: RoomEngine, bot: Player): string[] {
    const eye: Vec3 = [bot.pos[0], bot.pos[1] + EYE.mouse, bot.pos[2]];
    const range = BOT_LEVEL[e.state.settings.difficulty].viewRange;
    const people = e.players.filter((p) => !p.bot && !p.left && p.role === "hider" && Math.hypot(p.pos[0] - eye[0], p.pos[2] - eye[2]) <= range && lineOfSight(eye, [p.pos[0], p.pos[1] + EYE.mouse, p.pos[2]], e.map.boxes));
    return people.length ? e.map.hidingSpots.filter((s) => people.some((p) => Math.hypot(p.pos[0] - s.pos[0], p.pos[1] - s.pos[1], p.pos[2] - s.pos[2]) < 0.6)).map((s) => s.id) : [];
  }

  /** Wobbles are numbered as they come, of real objects and of mice alike. */
  private wobbleNo(key: string): number {
    let n = this.wobbles.get(key);
    if (n === undefined) this.wobbles.set(key, (n = this.wobbles.size));
    return n;
  }

  /**
   * Every object a mouse could be, real or not, in one form. Wobbles are read here once per tick for
   * the whole room, from the schedule the clients draw.
   */
  private objectsIn(e: RoomEngine, now: number): SeeableObject[] {
    const out: SeeableObject[] = [];
    const pranked = new Map((e.state.pranks?.objects ?? []).filter((o) => isPranked(o, now)).map((o) => [o.id, o]));
    for (const [slot, src] of propSources(e.map)) {
      const o = pranked.get(slot);
      out.push({ id: `map:${slot}`, own: slot, pos: src.placement.pos, yaw: src.placement.yaw, box: propBox(e.map, { slot, pos: src.placement.pos, turn: 0 })!, wobble: o?.how === "wobble" && now >= o.at ? this.wobbleNo(`${slot} ${o.at}`) : null, tail: null, ...(o?.how === "fall" ? { lying: true } : {}) });
    }
    for (const h of e.hidersInPlay()) {
      if (!h.mask) continue;
      const { slot, seed, tail, turn } = h.mask;
      const body = { slot, pos: h.pos, turn };
      const w = wobbleAt(seed, now);
      out.push({ id: `mouse:${h.id}`, own: `mouse:${h.id}`, pos: h.pos, yaw: propSources(e.map).get(slot)!.placement.yaw + turn, box: propBox(e.map, body)!, wobble: w && this.wobbleNo(`${seed} ${w.id}`), tail: tailTip(e.map, body, tail) });
    }
    return out;
  }

  /** The lamps of the room a cat bot is in, while they go down after a prank and the room is lit. */
  private dimAround(e: RoomEngine, cat: Player, reactionMs: number, now: number): { id: number; pos: Vec3 } | null {
    const o = e.state.pranks?.objects.find((x) => x.how === "dim" && now >= x.at + reactionMs && isPranked(x, now));
    const t = o && prankTargets(e.map).find((x) => x.id === o.id);
    if (!t || roomAt(e.map, cat.pos) !== t.room || lampsView(e.state.lamps!, e.map).dark.some((d) => d.room === t.room)) return null;
    const [x, , z] = t.at[0]!;
    return { id: o.at, pos: [x, e.map.rooms.find((r) => r.id === t.room)!.min[1], z] };
  }

  /** A caught bot drifts up above the furniture toward the middle of the map, out of everyone's way, but for its pranks. */
  private ghost(e: RoomEngine, bot: Player, st: BotState, steps: number, now: number): void {
    const b = e.map.bounds;
    const pranks = e.state.pranks;
    const plan = pranks && st.ghost.think({ now, self: bot.pos, cat: e.seeker()?.pos ?? null, mice: e.hidersInPlay().map((h) => h.pos), targets: e.prankTargets(now, bot), last: pranks.last });
    if (plan?.prank && e.prank(bot, now)) st.ghost.done(now);
    const target = insideForGhost(plan?.to ?? [(b.min[0] + b.max[0]) / 2, b.max[1], (b.min[2] + b.max[2]) / 2], e.map);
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

  /** The mind of a mouse bot that a friend has freed: it runs to a hiding spot nobody has, not beside the cage. */
  private freed(e: RoomEngine, bot: Player): Brain {
    const random = rng(hash(`${e.state.code}:${e.state.round}:${bot.id}:freed`));
    const site = e.map.cage?.pos ?? bot.pos;
    const far = (p: Vec3) => Math.hypot(...p.map((v, i) => v - site[i]!));
    const free = e.map.hidingSpots.filter((s) => far(s.pos) > BOT_TUNING.freedAway && !this.claims?.takenBy(s.id)).sort((a, b) => far(a.pos) - far(b.pos));
    // One of the nearer half: a long way is a way to be seen on.
    const spot = free[Math.floor(random() * Math.ceil(free.length / 2))] ?? e.map.hidingSpots[0]!;
    return new MouseBrain(e.map, spot, bot.id, this.claims!, random);
  }

  private beginCat({ state: s, map }: RoomEngine, brain: SeekerBrain): void {
    brain.begin(s.cheese.filter((c) => c.state === "delivered").length, !!s.lamps && lampsView(s.lamps, map).fuse === "out");
  }

  private newPack(e: RoomEngine): Pack {
    const goes = new Map<string, { at: Vec3; to: Vec3 }>();
    const looks = new Map<string, { cat: string; at: number }[]>();
    return {
      tell: (cat, at, to) => void goes.set(cat, { at: [...at] as Vec3, to: [...to] as Vec3 }),
      others: (cat) => [...goes].filter(([id]) => id !== cat && !e.player(id)?.left).map(([, g]) => g),
      looked: (cat, spot, at) => void looks.set(spot, [...(looks.get(spot) ?? []).filter((l) => l.cat !== cat), { cat, at }]),
      lately: (cat, spot, now) => !!looks.get(spot)?.some((l) => l.cat !== cat && now - l.at < BOT_PACK.latelyMs),
    };
  }

  private newRound(e: RoomEngine): void {
    this.round = e.state.round;
    this.bots.clear();
    this.seenAt.clear();
    this.inAir.clear();
    this.wobbles.clear();
    this.wave = null;
    this.crumbs.clear();
    this.pack = e.state.infection ? this.newPack(e) : null;
    let pulledAt = -Infinity;
    const owners = new Map<string, string>();
    // One bot at a time goes for something, and nobody for a while after it. Whoever was caught on its way leaves the way
    // free, after the same rest.
    const turns = () => {
      let runner: string | null = null;
      let homeAt = -Infinity;
      return {
        run: (bot: string, now: number, rest: number): boolean => {
          if (runner && runner !== bot) {
            if (e.player(runner)?.role === "hider") return false;
            runner = null;
            homeAt = now;
          }
          if (runner !== bot && now - homeAt < rest) return false;
          runner = bot;
          return true;
        },
        home: (bot: string, now: number): void => {
          if (runner !== bot) return;
          runner = null;
          homeAt = now;
        },
      };
    };
    const claims: SpotClaims = {
      ...turns(),
      rescue: turns(),
      leave: (bot) => {
        for (const [k, v] of owners) if (v === bot) owners.delete(k);
      },
      claim: (bot, spot) => {
        for (const [k, v] of owners) if (v === bot) owners.delete(k);
        owners.set(spot, bot);
      },
      takenBy: (spot) => owners.get(spot) ?? null,
      light: (now, pulls) => {
        const free = now - pulledAt >= BOT_TUNING.lampRestMs;
        if (free && pulls) pulledAt = now;
        return free;
      },
    };
    this.claims = claims;
    // Each mouse bot gets a different hiding spot (spec bot-players, spread out), better ones for
    // harder bots.
    const mice = e.bots().filter((b) => b.role === "hider");
    const spots = assignSpots(e.map, mice.length, e.state.settings.difficulty, rng(hash(`${e.state.code}:${e.state.round}`)));
    let next = 0;
    for (const bot of e.bots()) {
      const random = rng(hash(`${e.state.code}:${e.state.round}:${bot.id}`));
      // Ghosts (after a restore mid-round) only drift: no brain, no hiding spot, no claim.
      const brain: Brain =
        bot.role === "seeker" ? new SeekerBrain(e.map, random, this.pack && { id: bot.id, all: this.pack }) : bot.role === "hider" && spots[next] ? new MouseBrain(e.map, spots[next++]!, bot.id, claims, random) : { think: (p) => ({ vx: 0, vz: 0, jump: false, swing: false, yaw: p.self.yaw }) };
      // The server may have been restarted in the middle of the round.
      if (this.pack && brain instanceof SeekerBrain) this.beginCat(e, brain);
      this.bots.set(bot.id, { brain, body: { pos: [...bot.pos] as Vec3, vy: 0, onGround: true }, sight: new Sight(), objects: new Sight(), role: bot.role, traps: new Map(), nets: new Map(), ghost: new GhostBrain(rng(hash(`${e.state.code}:${e.state.round}:${bot.id}:ghost`)), (p) => insideForGhost(p, e.map)) });
    }
  }
}
