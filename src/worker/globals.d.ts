// Types for `cloudflare:workers` exports and `cloudflare:test` env in this project.
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import("./index");
    durableNamespaces: "Room";
  }
  interface Env extends import("./env").Env {}
}
