import { DEEP_LINK_PATH } from "../shared/roomCode";
import type { Env } from "./env";

export { Room } from "./room";

const API_FEATURES = "/api/features";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === API_FEATURES && request.method === "GET") return json({ bots: env.BOTS_ENABLED === "1" });

    if (DEEP_LINK_PATH.test(path) && (request.method === "GET" || request.method === "HEAD")) {
      // Room deep link: serve the client entry; the client reads the code from the path.
      const res = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "no-cache");
      return new Response(res.body, { status: res.status, headers });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
