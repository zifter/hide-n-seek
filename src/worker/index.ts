import type { Env } from "./env";
import { originAllowed } from "./origin";

export { Room } from "./room";

const DEEP_LINK = /^\/[A-Za-z]{4}$/;
const WS_PATH = /^\/ws\/([A-Za-z]{4})$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const ws = WS_PATH.exec(url.pathname);
    if (ws) {
      if (!originAllowed(request, env)) return new Response("Forbidden", { status: 403 });
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Expected WebSocket", { status: 426 });
      }
      const code = ws[1]!.toUpperCase();
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    if (DEEP_LINK.test(url.pathname) && (request.method === "GET" || request.method === "HEAD")) {
      // Room deep link: serve the client entry; the client reads the code from the path.
      const res = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      return new Response(res.body, res);
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
