// Per-tab session data in sessionStorage: reconnect token and host ticket per room code.
// A new tab has an empty sessionStorage and therefore always joins fresh (design D4).
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export class Session {
  constructor(private readonly store: KV) {}
  token(code: string): string | null {
    return this.store.getItem(`nooks:token:${code}`);
  }
  setToken(code: string, token: string): void {
    this.store.setItem(`nooks:token:${code}`, token);
  }
  clearToken(code: string): void {
    this.store.removeItem(`nooks:token:${code}`);
  }
  ticket(code: string): string | null {
    return this.store.getItem(`nooks:ticket:${code}`);
  }
  setTicket(code: string, ticket: string): void {
    this.store.setItem(`nooks:ticket:${code}`, ticket);
  }
  clearTicket(code: string): void {
    this.store.removeItem(`nooks:ticket:${code}`);
  }
}

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
