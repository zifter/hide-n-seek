// The map features this client can play (add-map-choice D2). Sent on join, on rejoin and in the solo
// creation body; a server refuses a client that lacks a feature the round in play needs, and leaves
// maps this client cannot draw out of the next round's choice. None yet: the first feature map (the
// halt's lift) adds its name here together with the client code that draws it.
export const CLIENT_FEATURES: readonly string[] = [];
