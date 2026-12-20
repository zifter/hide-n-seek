// Feed two real Game clients the recipient-specific messages from the same round.
// No sockets or server state are involved.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  page.on("pageerror", console.error);
  const url = "http://127.0.0.1:5208/openspec/changes/prime-time-characters/review/";
  await page.goto(url);
  const result = await page.evaluate(async () => {
    const { Game } = await import("/src/client/game/game.ts");
    const { DEFAULT_SETTINGS } = await import("/src/client/settings.ts");
    const { attack } = await import("/src/client/game/net.ts");
    const { PRANK } = await import("/src/shared/constants.ts");
    const checks = [];
    const check = (condition, label) => {
      if (!condition) throw Error(label);
      checks.push(label);
    };
    const players = ["seeker", "ghost", "hider"].map((id, color) => ({ id, name: id, role: id, color }));
    const clients = ["seeker", "ghost"].map((role) => {
      const game = new Game(document.body, { settings: () => ({ ...DEFAULT_SETTINGS, quality: "low" }), serverNow: () => 1250, send() {}, pause() {} });
      game.setRoom({
        phase: "seeking",
        roundId: 1,
        level: "kitchen-pilot",
        tier: "S",
        seekerId: "seeker",
        players,
        self: { id: role, role, swingReadyAt: 0, prankReadyAt: 0 },
      });
      return game;
    });
    const [cat, ghost] = clients;
    for (let i = 0; i < 200 && clients.some((g) => !g.kit()); i++) await new Promise((r) => setTimeout(r, 25));
    function step(g) {
      g.lastFrame = performance.now() - 16;
      g.frame();
    }
    function snap(g, at, players) {
      g.message({ v: 2, t: "snapshot", at, players, cheese: [] });
      step(g);
    }
    const mouse = ["hider", 1, 0, 1, 0, 0, 0, "mug", 0, "", 0, "a", 7];
    const seeker = ["seeker", 0, 0, 0, 0, 0, 0, "", 0, "", 0];
    for (const g of clients) {
      check(!!g.kit(), g.role + " loaded dress");
      snap(g, 1100, [mouse, seeker]);
      const av = g.remotes.get("hider").avatar;
      check(!av.rig.root.visible && av.root.getObjectByName("disguiseModel").parent.scale.x === 1, g.role + " silent initial mug");
      g.message({ v: 2, t: "swing", seeker: "seeker", startAt: 1000, resolveAt: 1150, yaw: 0 });
      step(g);
    }
    check(ghost.remotes.get("seeker").avatar.rig.current === "catch", "late swing");
    for (const g of clients) g.message({ v: 2, t: "caught", ids: ["hider"], names: ["hider"], remaining: 1, pos: [] });
    snap(cat, 1200, [seeker]);
    snap(ghost, 1200, [seeker, ["hider", 1, 0, 1, 0, 0, 0, "", 0, "", 4]]);
    check(!cat.remotes.has("hider") && cat.retiring.size === 1 && ![...cat.retiring.keys()][0].root.visible, "seeker gets only departing body");
    check(ghost.remotes.get("hider").avatar.rig.current === "arrival", "ghost sees arrival");
    ghost.input.edges.add("prank");
    step(ghost);
    ghost.message({ v: 2, t: "error", code: "prank_nothing_near" });
    step(ghost);
    check(!ghost.hands.root.visible, "denied prank stays silent");
    ghost.input.edges.add("prank");
    step(ghost);
    for (const g of clients) g.message({ v: 2, t: "objectEvent", id: "lamp", anim: "flicker", startAt: 1250 });
    ghost.setRoom({ ...ghost.room, self: { ...ghost.room.self, prankReadyAt: 1250 + PRANK.ghostCooldownMs } });
    for (const g of clients) step(g);
    check(
      ghost.hands.root.visible && ghost.hands.gesture === "flicker" && ghost.hands.ghost.visible && !cat.hands.ghost.visible,
      "confirmed gesture remains local",
    );
    const oldSeeker = ghost.remotes.get("seeker").avatar;
    ghost.setQuality("medium", true);
    ghost.message({ v: 2, t: "swing", seeker: "seeker", startAt: 1100, resolveAt: 1250, yaw: 0 });
    for (let i = 0; i < 200 && !ghost.kit(); i++) await new Promise((r) => setTimeout(r, 25));
    snap(ghost, 1250, [seeker, mouse]);
    const replacement = ghost.remotes.get("seeker").avatar;
    check(
      replacement !== oldSeeker &&
        replacement.rig?.current === "catch" &&
        Math.abs(replacement.net.getObjectByName("netPivot").rotation.y - attack(150).angles[1]) < 1e-5,
      "swing during art rebuild preserves phase",
    );
    const restricted = { ...ghost.room, roundId: 2, self: { ...ghost.room.self, role: "spectator" } };
    ghost.setRoom(restricted);
    ghost.message({ v: 2, t: "welcome", room: restricted, seed: null });
    step(ghost);
    check(!ghost.remotes.size && !ghost.retiring.size && !ghost.myAvatar && !ghost.hands.root.visible, "restricted reconnect before snapshot");
    for (const g of clients) g.destroy();
    return checks;
  });
  console.log(result);
  await page.goto(url + "?characters=legacy");
  await page.evaluate(async () => {
    const { Game } = await import("/src/client/game/game.ts");
    const { DEFAULT_SETTINGS } = await import("/src/client/settings.ts");
    const game = new Game(document.body, { settings: () => ({ ...DEFAULT_SETTINGS, quality: "low" }), serverNow: () => 1250, send() {}, pause() {} });
    game.setRoom({
      roundId: 1,
      phase: "seeking",
      level: "kitchen-pilot",
      tier: "S",
      seekerId: "cat",
      players: [],
      self: { id: "cat", role: "seeker", swingReadyAt: 0, prankReadyAt: 0 },
    });
    for (let i = 0; i < 200 && !game.kit(); i++) await new Promise((r) => setTimeout(r, 25));
    game.message({ v: 2, t: "snapshot", at: 1200, players: [["m", 1, 0, 1, 0, 0, 0, "mug", 0, "", 0, "a", 7]], cheese: [] });
    game.lastFrame = performance.now() - 16;
    game.frame();
    const mouse = game.remotes.get("m").avatar;
    if (!mouse.rig?.mixer || mouse.rig.root.visible || !game.hands.net.visible || game.hands.right.visible) throw Error("legacy factory and camera");
    mouse.setDisguise(null, 0, false);
    mouse.animate(0.2);
    if (!mouse.rig.root.visible || mouse.rig.current !== "idle") throw Error("legacy reveal");
    for (const actor of [game.kit().seeker(1, false, null), game.kit().ghost(1, false)]) {
      if (!actor.mixer) throw Error("legacy " + actor.kind);
      actor.update(1 / 30, { speed: 0, airborne: false });
      actor.dispose();
    }
    game.destroy();
  });
  console.log("Legacy factory and camera rollback passed");
} finally {
  await browser.close();
}
