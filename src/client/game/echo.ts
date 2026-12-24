// My side of the cat's echo (spec echolocation): the cat's control and its rest, the last wave and what it showed. The room
// server has the last word and decides what the cat is shown.
import { ECHO } from "../../shared/constants";
import { echoStrength, type EchoFound, type EchoWave } from "../../shared/echo";
import type { Vec3 } from "../../shared/geom";
import type { ClientMsg } from "../../shared/protocol";

/** An answer that never came is not waited for longer than this, ms. */
const ANSWER_MS = 1000;

/** What the HUD shows of the control: ms until the next call, 0 when it is ready, and whether this cat has called yet. */
export interface EchoHud {
  left: number;
  used: boolean;
}

export class EchoSide {
  wave: EchoWave | null = null;
  private readyAt = 0;
  private askedAt = -Infinity;
  private used = false;
  private found: { at: number; pos: Vec3 }[] = [];

  constructor(private readonly send: (m: ClientMsg) => void) {}

  /** The word of the server: a wave, my own rest, or both. Whether the wave is a new one: after a reconnect it comes again. */
  news(m: { wave?: EchoWave; readyAt?: number }): boolean {
    if (m.readyAt !== undefined) {
      this.readyAt = m.readyAt;
      this.askedAt = -Infinity;
      this.used ||= !!m.wave;
    }
    if (!m.wave || m.wave.at === this.wave?.at) return false;
    this.wave = m.wave;
    this.found = [];
    return true;
  }

  /** Whether it is new: after a reconnect the server sends again what I may still see. All that a moment found is in one message. */
  show(f: EchoFound): boolean {
    if (this.found.some((x) => x.at === f.at)) return false;
    this.found.push(...[...f.mice.map((m) => m.pos), ...f.spots].map((pos) => ({ at: f.at, pos })));
    return true;
  }

  /** The cat's control went down. `before` tells the server where I am. */
  press(now: number, before: () => void): void {
    if (now < this.readyAt || now - this.askedAt < ANSWER_MS) return;
    before();
    this.askedAt = now;
    this.send({ t: "echo" });
  }

  /** Where the cat is shown something now, and how clearly. */
  shown(now: number): { id: string; pos: Vec3; strength: number }[] {
    return this.found.flatMap((f, i) => (now < f.at + ECHO.showMs ? [{ id: `echo-${i}`, pos: f.pos, strength: echoStrength(now - f.at) }] : []));
  }

  hud(now: number): EchoHud {
    return { left: Math.min(ECHO.cooldownMs, Math.max(0, this.readyAt - now)), used: this.used };
  }

  reset(): void {
    this.wave = null;
    this.readyAt = 0;
    this.askedAt = -Infinity;
    this.used = false;
    this.found = [];
  }
}
