// The map features this client can play (add-map-choice D2). Sent on join, on rejoin and in the solo
// creation body; a server refuses a client that lacks a feature the round in play needs, and leaves
// maps this client cannot draw out of the next round's choice. A feature is named here together
// with the client code that supports it.
export const CLIENT_FEATURES: readonly string[] = [
  // Belts: surface velocity in the walker, the boarding upload and belt corrections (add-halt-s-tier D6).
  "belt",
];
