// My side of the cheese heist (spec cheese-heist): what the room said about the pieces, and what the
// cheese control does with them. A take is a second of holding still next to a piece. The server
// counts it too and has the last word; this only shows it and lets go when I do.
import { nearestPiece, stillAt, type CheeseView, type PieceView } from "../../shared/cheese";
import { CHEESE } from "../../shared/constants";
import type { Box, Vec3 } from "../../shared/geom";
import type { ClientMsg } from "../../shared/protocol";

/** An answer that never came is not waited for longer than this, ms. */
const ANSWER_MS = 1500;
/** After a refusal a control still held tries again this much later, ms. */
const RETRY_MS = 700;

export interface HandsFrame {
  held: boolean;
  /** A mouse in play during seeking, and not disguised. */
  able: boolean;
  pos: Vec3;
  onGround: boolean;
  /** Horizontal speed, m/s. */
  speed: number;
  /** Server time, ms. */
  now: number;
}

export class CheeseHands {
  view: CheeseView | null = null;
  private taking: { piece: string; at: number; from: Vec3 } | null = null;
  private dropAsked = -Infinity;
  private wasHeld = false;
  private able = false;
  private failedAt = -Infinity;
  /** The piece in reach now. */
  near: PieceView | null = null;

  constructor(
    private readonly boxes: () => readonly Box[],
    private readonly send: (m: ClientMsg) => void,
  ) {}

  set(view: CheeseView | null, me: string): void {
    this.view = view;
    this.dropAsked = -Infinity;
    const t = this.taking;
    // Mine now, or no longer there to take.
    if (t && (this.carrying(me) || !view?.pieces.some((p) => p.id === t.piece && p.by === undefined))) this.taking = null;
  }

  /** A new connection or a restarted room: the server knows of no take any more. */
  forget(): void {
    this.taking = null;
    this.dropAsked = -Infinity;
  }

  /** The server refused or cancelled my take. True when the player was still trying. */
  refused(now: number): boolean {
    const trying = this.taking !== null;
    this.taking = null;
    this.failedAt = now;
    return trying;
  }

  carrying(me: string): boolean {
    return this.view?.pieces.some((p) => p.by === me) ?? false;
  }

  /** How far my take is, 0..1; null when I am not taking anything. */
  progress(now: number): number | null {
    return this.taking ? Math.max(0, Math.min(1, (now - this.taking.at) / CHEESE.holdMs)) : null;
  }

  /** Whether my body moves as a carrier's: also between the end of a take and the server's word on it. */
  loaded(me: string, now: number): boolean {
    return this.carrying(me) || (this.progress(now) ?? 0) >= 1;
  }

  /** One frame of the control. `beforeTake` tells the server where I stand. */
  update(f: HandsFrame, me: string, beforeTake: () => void): void {
    const pressed = f.held && !this.wasHeld;
    this.wasHeld = f.held;
    const carrying = this.carrying(me);
    this.able = f.able && !carrying;
    this.look(f.pos);
    if (carrying) {
      if (pressed && f.now - this.dropAsked > ANSWER_MS) {
        beforeTake();
        this.send({ t: "drop" });
        this.dropAsked = f.now;
      }
      return;
    }
    const t = this.taking;
    if (t) {
      const done = f.now - t.at >= CHEESE.holdMs;
      // Once the time is up the server decides; until then I can let go.
      if (done ? f.now - t.at > ANSWER_MS + CHEESE.holdMs : !f.held || !f.able || !f.onGround || !stillAt(t.from, f.pos)) {
        this.taking = null;
        this.send({ t: "letGo" });
      }
      return;
    }
    if (!f.held || !this.near || !f.onGround || f.speed > 0.1 || f.now - this.failedAt < RETRY_MS) return;
    beforeTake();
    this.taking = { piece: this.near.id, at: f.now, from: [...f.pos] as Vec3 };
    this.send({ t: "take", piece: this.near.id });
  }

  /** What is in reach from `pos`, also after the step of this frame: the screen shows that, and a press goes by it. */
  look(pos: Vec3): void {
    this.near = this.able && this.view ? nearestPiece(this.boxes(), pos, this.view.pieces) : null;
  }

  reset(): void {
    this.view = null;
    this.taking = null;
    this.near = null;
    this.dropAsked = this.failedAt = -Infinity;
  }
}
