// Hider cheese control (hold to take, tap to drop): releasing before 1 s cancels the take and
// never drops; a press while carrying drops at once; a cancelled touch cancels a take.
import { CHEESE } from "../../shared/constants";

export type CheeseAction = { t: "takeStart"; piece: string } | { t: "takeCommit" } | { t: "takeCancel" } | { t: "dropCheese" };

export class CheeseHold {
  private takingSince: number | null = null;

  get taking(): boolean {
    return this.takingSince !== null;
  }

  /** Progress 0..1 of the current take. */
  progress(now: number): number {
    return this.takingSince === null ? 0 : Math.min(1, (now - this.takingSince) / CHEESE.holdMs);
  }

  press(now: number, carrying: boolean, pieceInRange: string | null): CheeseAction | null {
    if (carrying) return { t: "dropCheese" };
    if (!pieceInRange) return null;
    this.takingSince = now;
    return { t: "takeStart", piece: pieceInRange };
  }

  release(): CheeseAction | null {
    if (this.takingSince === null) return null;
    this.takingSince = null;
    return { t: "takeCancel" };
  }

  /** Called every frame while held; commits once after the hold time. Moving cancels (server too). */
  update(now: number, held: boolean, moved: boolean): CheeseAction | null {
    if (this.takingSince === null) return null;
    if (!held || moved) {
      this.takingSince = null;
      return { t: "takeCancel" };
    }
    if (now - this.takingSince >= CHEESE.holdMs + 20) {
      this.takingSince = null;
      return { t: "takeCommit" };
    }
    return null;
  }
}
