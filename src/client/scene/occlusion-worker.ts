// Works out the shade grid of the next round's map beside the game: it takes a second or more for the house.
import type { MapDef } from "../../shared/maps/types";
import { occlusionGrid } from "./occlusion";

onmessage = ({ data }: MessageEvent<Pick<MapDef, "boxes" | "bounds">>) => postMessage(occlusionGrid(data.boxes, data.bounds));
