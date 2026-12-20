// The build this code was deployed as (build-version-refresh): the short git sha, baked in by Vite
// (`define: { __BUILD__ }`) into both the client and the Worker. "dev" in tests and unbuilt runs.
declare const __BUILD__: string | undefined;

export const BUILD: string = typeof __BUILD__ === "string" && __BUILD__ ? __BUILD__ : "dev";

/** Whether a peer runs another build than this one ("dev" never counts as different). */
export function isOtherBuild(mine: string, theirs: string | undefined | null): boolean {
  return !!theirs && theirs !== "dev" && mine !== "dev" && theirs !== mine;
}
