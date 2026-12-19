// Types for `cloudflare:workers` exports and `cloudflare:test` env in this project.
type NooksEnv = import("./env").Env;
type NooksMain = typeof import("./index");

declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: NooksMain;
    durableNamespaces: "Room";
  }
  interface Env extends NooksEnv {}
}
