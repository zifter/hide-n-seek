// The map the game runs on. The live game plays the flat; a development server started with
// `DEV_MAP=house:…` (.dev.vars or the environment) plays the grey-box house (nooks-house-level D5). The switch is a
// build constant shared by the client and the Worker, so both always hold the same map, and a
// production build drops the house altogether.
import { FLAT } from "./flat";
import type { MapDef } from "./types";

declare const __DEV_MAP__: string | undefined;

export const MAP: MapDef = typeof __DEV_MAP__ === "string" && __DEV_MAP__ ? (await import("./house")).houseNamed(__DEV_MAP__) : FLAT;
