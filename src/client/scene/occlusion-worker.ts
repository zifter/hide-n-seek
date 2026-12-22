// Works out the shade and light grids of the next round's map beside the game: it takes a second or more for the house.
import type { MapLight } from "./ambient-shade";
import { lightGrid, type LitMap } from "./area-light";
import { occlusionGrid } from "./occlusion";

onmessage = ({ data }: MessageEvent<LitMap>) => postMessage({ shade: occlusionGrid(data.boxes, data.bounds), light: lightGrid(data) } satisfies MapLight);
