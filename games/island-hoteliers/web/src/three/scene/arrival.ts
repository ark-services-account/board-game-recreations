import type { OrthographicCamera } from "three";

// Two banks of sunlit clouds travel at different speeds across the lens.
let texture = "";
function cloudBank() {
  if (texture) return texture;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 640;
  const ctx = canvas.getContext("2d")!;
  let seed = 3024;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const img = ctx.createImageData(640, 640),
    h = new Float32Array(640 * 640);
  for (let freq = 4; freq <= 256; freq *= 2) {
    const side = freq + 1,
      grid = Float32Array.from({ length: side * side }, random);
    for (let y = 0; y < 640; y++) {
      const v = (y * freq) / 640,
        b = Math.floor(v),
        dy = v - b,
        ty = dy * dy * (3 - 2 * dy);
      for (let x = 0; x < 640; x++) {
        const u = (x * freq) / 640,
          a = Math.floor(u),
          dx = u - a,
          tx = dx * dx * (3 - 2 * dx),
          i = b * side + a;
        h[y * 640 + x] +=
          ((1 - ty) * (grid[i] * (1 - tx) + grid[i + 1] * tx) +
            ty * (grid[i + side] * (1 - tx) + grid[i + side + 1] * tx) -
            0.5) *
          Math.pow(4 / freq, 0.84);
      }
    }
  }
  for (let i = 0; i < h.length; i++) {
    const x = i % 640,
      y = Math.floor(i / 640);
    const density =
      (1 - x / 640) * 1.45 + 0.45 * h[i] + 0.04 * Math.sin(y / 33);
    const light = Math.min(
      1,
      Math.max(0, 0.65 + h[i] * 0.68 + ((h[i + 3204] ?? h[i]) - h[i]) * 2),
    );
    img.data.set(
      [
        164 + 91 * light,
        200 + 55 * light,
        222 + 33 * light,
        255 * Math.min(1, Math.max(0, (density - 0.28) * 3.4)),
      ],
      4 * i,
    );
  }
  ctx.putImageData(img, 0, 0);
  return (texture = canvas.toDataURL());
}
export function arrival(host: HTMLElement, camera: OrthographicCamera) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cover = document.createElement("div");
  cover.style.cssText =
    "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:2";
  const banks = reduced
    ? []
    : [0, 1, 2, 3].map((i) => {
        const img = new Image();
        img.src = cloudBank();
        img.style.cssText =
          "position:absolute;top:-20%;left:-15%;width:130%;height:140%;max-width:none";
        cover.appendChild(img);
        return img;
      });
  host.appendChild(cover);
  let start = 0,
    elapsed = 0,
    exiting = false,
    active = !reduced,
    zoom = 1;
  function finish() {
    if (!active || exiting) return;
    active = false;
    cover.hidden = true;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  }
  host.addEventListener("pointerdown", finish, true);
  host.addEventListener("wheel", finish, true);
  return {
    finish,
    depart() {
      if (!reduced) {
        start = 0;
        exiting = true;
        active = true;
        cover.hidden = false;
        zoom = camera.zoom;
      }
      return reduced ? 0 : 780;
    },
    frame(now: number) {
      if (!active) return;
      if (!start) {
        start = now;
        elapsed = 0;
      }
      elapsed += exiting ? now - start : Math.min(85, now - start);
      start = now;
      const k = Math.min(
        1,
        Math.max(0, elapsed - (exiting ? 0 : 180)) / (exiting ? 710 : 1650),
      );
      const p = exiting ? 1 - k : k,
        t = p * p * (3 - 2 * p);
      camera.zoom = exiting ? zoom * (0.74 + 0.26 * t) : 0.73 + 0.27 * t;
      camera.updateProjectionMatrix();
      banks.forEach((img, i) => {
        const dir = i % 2 === 0 ? -1 : 1;
        img.style.transform =
          "translate3d(" +
          dir * (t * (i < 2 ? 108 : 84) + (i < 2 ? 0 : 16)) +
          "%," +
          (i < 2 ? -1 : 1) * t * 14 +
          "%,0) scale(" +
          -dir +
          "," +
          (i < 2 ? 1 : -1) +
          ")";
        img.style.opacity = String(Math.min(1, (1 - p) * 3.6));
      });
      if (k === 1) finish();
    },
    dispose() {
      cover.remove();
      host.removeEventListener("pointerdown", finish, true);
      host.removeEventListener("wheel", finish, true);
    },
  };
}
