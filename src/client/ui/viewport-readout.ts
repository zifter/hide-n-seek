// `?viewport`: what the browser tells the page about its size, over the game, to be read from one screenshot of a phone.
import { h } from "./dom";

export function showViewport(canvas: HTMLCanvasElement): void {
  const probe = h("div", { style: "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" });
  const out = h("pre", { style: "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300;margin:0;padding:6px 8px;background:#000c;color:#fff;font:10px/1.35 ui-monospace,Menlo,monospace;pointer-events:none" });
  document.body.append(probe, out);
  let touch = "-";
  // Where a finger is on the screen and in the page: the difference is where the page stands, if the browser tells.
  window.addEventListener("pointerdown", (e) => (touch = `${e.screenX},${e.screenY} in page ${e.clientX},${e.clientY}`), { capture: true, passive: true });
  const px = (n: number) => String(Math.round(n * 10) / 10);
  const look = () => {
    const v = window.visualViewport;
    const c = canvas.getBoundingClientRect();
    const root = document.documentElement;
    const own = getComputedStyle(root);
    out.textContent = [
      `inner ${innerWidth}x${innerHeight} outer ${outerWidth}x${outerHeight} client ${root.clientWidth}x${root.clientHeight}`,
      `visual ${v ? `${px(v.width)}x${px(v.height)} at ${px(v.offsetLeft)},${px(v.offsetTop)} x${px(v.scale)}` : "-"} scroll ${px(scrollX)},${px(scrollY)}`,
      `safe t r b l ${getComputedStyle(probe).padding} covered l ${own.getPropertyValue("--covered-l")} r ${own.getPropertyValue("--covered-r")}`,
      `screen ${screen.width}x${screen.height} x${devicePixelRatio} turned ${window.orientation ?? "-"} ${screen.orientation?.type ?? "-"}`,
      `canvas ${px(c.width)}x${px(c.height)} at ${px(c.left)},${px(c.top)} draws ${canvas.width}x${canvas.height}`,
      `touch ${touch}`,
      (navigator.userAgent.match(/(OS [\d_]+|CriOS\/[\d.]+|Version\/[\d.]+|Chrome\/[\d.]+)/g) ?? []).join(" "),
    ].join("\n");
  };
  look();
  setInterval(look, 500);
}
