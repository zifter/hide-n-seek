import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

/**
 * One room (one Durable Object per room code). The skeleton only exists so the binding resolves;
 * rooms, lobby and rounds arrive with rebuild-on-babylon task 5.1.
 */
export class Room extends DurableObject<Env> {
  override async fetch(): Promise<Response> {
    return new Response("Not implemented", { status: 501 });
  }
}
