// Everything that needs Babylon.js, behind one dynamic import (improve-rendering D10): the menus never
// wait for it. main.ts asks for it as soon as the first screen is up.
import type { Light } from "../../shared/lights";
import { MAP, MAPS } from "../../shared/maps/active";
import type { JoinInfo } from "../net/socket";
import type { RoomFiles } from "../scene/downloads";
import type { Quality } from "../scene/quality";
import "../scene/scene-code";
import { createStage, type Stage } from "../scene/stage";
import { backdropCamera, createWorld, type World } from "../scene/world";
import { statsOverlay } from "../ui/stats";
import type { LocalRole } from "./local-player";
import { GameSession, type SessionContext } from "./session";
import { startWalkabout } from "./walkabout";

export interface Game {
  stage: Stage;
  world: World;
  /** Every model is in and compiled, or it took too long and placeholders stand in. */
  complete: Promise<void>;
  /** How much of the room is in, 0 to 1. */
  progress(): number;
  backdrop(still: () => boolean): () => void;
  session(ctx: Omit<SessionContext, "stage" | "world" | "loadMap" | "showMap">, code: string, join: JoinInfo): GameSession;
  walkabout(role: LocalRole): void;
  stats(): void;
}

/** The room counts as complete after this long even if something is still missing. */
const LONGEST_MS = 30_000;
const CHECK_MS = 100;

/** Resolves when the room looks finished, or `longest` ms after `since`, the beginning of the load. */
export function whenComplete(scene: { isReady(): boolean }, view: { readonly settled: boolean }, since = performance.now(), longest = LONGEST_MS): Promise<void> {
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      if (!(view.settled && scene.isReady()) && performance.now() - since < longest) return;
      clearInterval(timer);
      resolve();
    }, CHECK_MS);
  });
}

export async function createGame(canvas: HTMLCanvasElement, quality: Quality, files: RoomFiles): Promise<Game> {
  const since = performance.now();
  const stage = createStage(canvas, quality);
  const world = await createWorld(stage, MAP, quality, files).catch((e: unknown) => {
    // Whoever tries again makes a new engine on the same canvas.
    stage.dispose();
    throw e;
  });
  const complete = whenComplete(stage.scene, world.view, since);
  // The server is told only what is true: it has its own limit for a slow player.
  const loaded = whenComplete(stage.scene, world.view, since, Infinity);
  const loadMap = async (id: string, light: Light): Promise<boolean> => {
    const map = MAPS.byId(id);
    if (!map) return false;
    if (map === MAP) await loaded;
    await world.load(map, light);
    return true;
  };
  const showMap = (id: string, light: Light): boolean => {
    const map = MAPS.byId(id);
    if (map) world.show(map, light);
    return !!map;
  };
  return {
    stage,
    world,
    complete,
    progress: () => world.view.progress,
    backdrop: (still) => {
      // The look around the menus is made for the first map.
      world.show(MAP);
      return backdropCamera(stage, still);
    },
    session: (ctx, code, join) => {
      // Not a spread: `touch` is a getter that changes when a finger touches the screen.
      const full = Object.create(ctx, { stage: { value: stage }, world: { value: world }, loadMap: { value: loadMap }, showMap: { value: showMap } }) as SessionContext;
      return new GameSession(full, code, join);
    },
    walkabout: (role) => void startWalkabout(stage, world, role),
    stats: () => void statsOverlay(stage.engine, stage.scene, () => (world.view.setBoxesVisible(!world.view.boxesVisible), world.view.boxesVisible)),
  };
}
