import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5208/openspec/changes/prime-time-characters/review/");
  const { png, csv } = await page.evaluate(async () => {
    const { makeSeeker, makeNet, makeMouse, makeGhost } = await import("/src/client/art/characters.ts");
    const { Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight, MeshBasicMaterial, Color, Vector3 } =
      await import("/node_modules/three/build/three.module.js");
    const sheet = document.createElement("canvas"),
      ctx = sheet.getContext("2d");
    sheet.width = 2000;
    sheet.height = 1120;
    ctx.fillStyle = "#221d35";
    ctx.fillRect(0, 0, 2000, 1120);
    ctx.fillStyle = "#fff7db";
    ctx.font = "bold 24px system-ui";
    const renderer = new WebGLRenderer({ antialias: true });
    const rows = [makeMouse(0xdc2551), makeSeeker(0xf53141, false, makeNet()), makeGhost(0x10ad80)];
    const scene = new Scene(),
      sun = new DirectionalLight(0xffefda, 2);
    sun.position.set(-2, 4, -3);
    scene.add(sun, new HemisphereLight(0xfffaff, 0xffccb9, 1.55));
    scene.background = new Color(0xffe6d4);
    const solid = new MeshBasicMaterial({ color: 0x151020 });
    let csv = "role,hz,frame,x,z,yaw,leftX,leftY,leftZ,rightX,rightY,rightZ\n";
    for (const [j, rig] of rows.entries()) {
      scene.add(rig.root);
      const blob = rig.root.getObjectByName("blob");
      if (blob) blob.visible = false;
      const h = rig.net ? 1 : 0.36;
      const camera = new OrthographicCamera(-1.35 * h, 1.35 * h, 1.1 * h, -1.1 * h, 0.01, 10);
      camera.position.set(0, h * 0.6, -4);
      camera.lookAt(0, h * 0.6, 0);
      for (const [i, yaw] of [0, 0.8, Math.PI / 2, Math.PI, 0.8].entries()) {
        rig.root.rotation.y = yaw;
        rig.root.position.x = rig.net && i === 2 ? 0.35 : 0;
        rig.update(1 / 30, { speed: 0, airborne: false });
        const small = i === 4;
        scene.overrideMaterial = small ? solid : null;
        renderer.setSize(small ? 78 : 392, small ? 64 : 320);
        renderer.render(scene, camera);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(renderer.domElement, 4 + i * 400, 64 + j * 348, 392, 320);
        if (!j) ctx.fillText(["Front", "Three-quarter", "Side", "Rear", "64 px silhouette"][i], 20 + i * 400, 42);
      }
      scene.remove(rig.root);
      if (rig.kind !== "ghost")
        for (const hz of [30, 60]) {
          const actor = rig.net ? makeSeeker(1, false, makeNet()) : makeMouse(1);
          for (let i = 0; i < 4 * hz; i++) {
            const t = i / hz;
            actor.root.rotation.y = 0.35 * Math.sin(t);
            actor.root.position.set(0.35 * Math.cos(t), 0, -Math.min(3, t) * 1.25);
            if (t >= 3) actor.root.position.x = 0.35 * Math.cos(3);
            actor.update(1 / hz, { world: true, airborne: false, speed: t >= 3 ? 0 : 1.25, distance: t * 5 });
            const foot = (key) => actor.root.getObjectByName(key).getWorldPosition(new Vector3()).toArray();
            csv +=
              [actor.kind, hz, i, actor.root.position.x, actor.root.position.z, actor.root.rotation.y, ...foot("footL"), ...foot("footR")].join(",") + "\n";
          }
          actor.dispose();
        }
      rig.dispose();
    }
    return { png: sheet.toDataURL().split(",")[1], csv };
  });
  writeFileSync("cast-sheet.png", Buffer.from(png, "base64"));
  writeFileSync("foot-traces.csv", csv);
} finally {
  await browser.close();
}
